import { CITIES, type City } from '../../shared/cities.ts';
import { resolveAqi, scaleForCountry } from '../../src/core/insights/aqi.ts';
import { apparentTemperature, humidityFrom } from '../../src/core/insights/observe.ts';
import { conditionLabel } from '../../src/core/weather/codes.ts';
import type { AirQuality } from '../../src/core/weather/model.ts';
import { nearestCpcb, readCpcb, withBudget } from './cpcb.ts';
import { nearestMetar, nearestWaqi } from './station.ts';

/**
 * Server-rendered, search-optimised weather pages: /weather and /weather/<city>.
 * Every page is real, current data (model + nearest station + air quality),
 * rendered as plain HTML that any crawler or link preview can read.
 */

const PAGE_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'strict-transport-security': 'max-age=63072000; includeSubDomains',
};

const CACHE_OK = { 'cache-control': 'public, max-age=300', 'netlify-cdn-cache-control': 'public, s-maxage=900, stale-while-revalidate=3600' };

const esc = (value: string | number) =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

interface Units {
  imperial: boolean;
  t: (c: number) => string;
  wind: (kmh: number) => string;
  rain: (mm: number) => string;
  symbol: string;
}

function unitsFor(city: City): Units {
  const imperial = city.countryCode === 'US';
  return {
    imperial,
    symbol: imperial ? '°F' : '°C',
    t: (c) => `${Math.round(imperial ? c * 1.8 + 32 : c)}°`,
    wind: (kmh) => (imperial ? `${Math.round(kmh / 1.609)} mph` : `${Math.round(kmh)} km/h`),
    rain: (mm) => (imperial ? `${(mm / 25.4).toFixed(2)} in` : `${mm < 10 ? mm.toFixed(1) : Math.round(mm)} mm`),
  };
}

function distanceKm(a: City, b: City): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLon = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLon / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

function installLink(city: City): string {
  return `${appLink(city)}&install=1`;
}

function appLink(city: City): string {
  const params = new URLSearchParams({
    lat: String(city.latitude),
    lon: String(city.longitude),
    name: city.name,
    region: city.region,
    country: city.country,
    cc: city.countryCode,
  });
  return `/?${params}`;
}

function shell(opts: { site: string; path: string; title: string; description: string; body: string; ld: unknown[]; index?: boolean }): string {
  const url = `${opts.site}${opts.path}`;
  const indexable = opts.index !== false;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(opts.title)}</title>
<meta name="description" content="${esc(opts.description)}">
<meta name="robots" content="${indexable ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex, follow'}">
${indexable ? `<link rel="canonical" href="${esc(url)}">` : ''}
<meta property="og:type" content="website">
<meta property="og:site_name" content="Halcyon Weather">
<meta property="og:title" content="${esc(opts.title)}">
<meta property="og:description" content="${esc(opts.description)}">
<meta property="og:url" content="${esc(url)}">
<meta property="og:image" content="${esc(opts.site)}/og-image.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(opts.title)}">
<meta name="twitter:description" content="${esc(opts.description)}">
<meta name="twitter:image" content="${esc(opts.site)}/og-image.png">
<meta name="theme-color" content="#0b1430">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/pwa-192x192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/apple-touch-icon-180x180.png">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="stylesheet" href="/seo.css">
${opts.ld.length ? `<script type="application/ld+json">${jsonLd(opts.ld)}</script>` : ''}
</head>
<body>
<header class="top">
  <a class="brand" href="/"><img src="/logo-mark.png" alt="" width="36" height="36"> Halcyon Weather</a>
  <a class="cta" href="/?install=1">Get the app</a>
</header>
<main>${opts.body}</main>
<footer class="foot">
  <p>Forecasts and air quality by <a href="https://open-meteo.com/" rel="noopener">Open-Meteo.com</a> (CC BY 4.0), including CAMS data. Live readings from official airport weather stations (METAR via NOAA Aviation Weather Center), Central Pollution Control Board monitors (data.gov.in) and the World Air Quality Index project. Halcyon’s advisories are interpretations; follow your national weather service for official warnings.</p>
  <p><a href="/weather">Weather in ${CITIES.length} cities</a>  <a href="/">Halcyon Weather app</a></p>
</footer>
</body>
</html>`;
}

interface ForecastData {
  timezone: string;
  current: { time: number; temperature_2m: number; apparent_temperature: number; relative_humidity_2m: number; weather_code: number; is_day: number; wind_speed_10m: number; precipitation: number };
  hourly: { time: number[]; temperature_2m: number[]; precipitation_probability: (number | null)[]; weather_code: number[]; is_day: number[] };
  daily: {
    time: number[];
    weather_code: number[];
    temperature_2m_max: number[];
    temperature_2m_min: number[];
    precipitation_probability_max: (number | null)[];
    precipitation_sum: number[];
    sunrise: number[];
    sunset: number[];
    uv_index_max: number[];
  };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/json' } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface CityKeys {
  waqi?: string | undefined;
  cpcb?: string | undefined;
}

async function loadCity(city: City, keys: CityKeys = {}) {
  const lat = city.latitude;
  const lon = city.longitude;
  const forecastUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,precipitation' +
    '&hourly=temperature_2m,precipitation_probability,weather_code,is_day' +
    '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,sunrise,sunset,uv_index_max' +
    '&timezone=auto&timeformat=unixtime&forecast_days=7';
  const airUrl =
    `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${lat}&longitude=${lon}` +
    '&current=us_aqi,european_aqi&hourly=us_aqi,pm2_5,pm10,nitrogen_dioxide,sulphur_dioxide,ozone,carbon_monoxide' +
    '&timezone=auto&timeformat=unixtime&past_days=1&forecast_days=1';

  const [forecast, airRaw, station, stationAir, official] = await Promise.all([
    fetchJson<ForecastData>(forecastUrl),
    fetchJson<{ current?: Record<string, number | null>; hourly?: Record<string, (number | null)[]> }>(airUrl),
    nearestMetar(lat, lon).catch(() => null),
    keys.waqi ? nearestWaqi(lat, lon, keys.waqi).catch(() => null) : Promise.resolve(null),
    city.countryCode === 'IN' && keys.cpcb ? withBudget(readCpcb(), 3000).then((state) => nearestCpcb(lat, lon, state?.snapshot?.stations ?? null)) : Promise.resolve(null),
  ]);

  let air: AirQuality | null = null;
  if (airRaw?.hourly?.time) {
    const h = airRaw.hourly;
    const time = (h.time ?? []).filter((t): t is number => t !== null);
    const s = (k: string) => (h[k] ?? []).slice(0, time.length);
    air = {
      fetchedAt: Date.now(),
      usAqi: airRaw.current?.us_aqi ?? null,
      europeanAqi: airRaw.current?.european_aqi ?? null,
      pollutants: { pm2_5: null, pm10: null, ozone: null, nitrogenDioxide: null, sulphurDioxide: null, carbonMonoxide: null, dust: null },
      pollen: null,
      hourly: { time, usAqi: s('us_aqi'), pm2_5: s('pm2_5'), pm10: s('pm10'), no2: s('nitrogen_dioxide'), so2: s('sulphur_dioxide'), o3: s('ozone'), co: s('carbon_monoxide') },
    };
  }
  return { forecast, air, station, stationAir, official };
}

/** Model temperature interpolated to a moment, to measure how far off the model is. */
function modelTemperatureAt(f: ForecastData, t: number): number | null {
  const { time, temperature_2m: temp } = f.hourly;
  for (let i = 0; i < time.length - 1; i++) {
    const t0 = time[i] ?? 0;
    const t1 = time[i + 1] ?? 0;
    if (t >= t0 && t <= t1) {
      const v0 = temp[i] ?? 0;
      return v0 + ((t - t0) / (t1 - t0 || 1)) * ((temp[i + 1] ?? v0) - v0);
    }
  }
  return null;
}

function formatters(timeZone: string) {
  const mk = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-IN', { ...o, timeZone });
  const time = mk({ hour: 'numeric', minute: '2-digit', hour12: true });
  const hour = mk({ hour: 'numeric', hour12: true });
  const day = mk({ weekday: 'long', day: 'numeric', month: 'short' });
  const full = mk({ weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', hour12: true });
  return {
    time: (t: number) => time.format(t * 1000),
    hour: (t: number) => hour.format(t * 1000),
    day: (t: number) => day.format(t * 1000),
    full: (t: number) => full.format(t * 1000),
  };
}

export function renderCityPage(city: City, data: Awaited<ReturnType<typeof loadCity>>, site: string): string | null {
  const f = data.forecast;
  if (!f?.current || !f.daily?.time?.length) return null;
  const u = unitsFor(city);
  const fmt = formatters(f.timezone);
  const now = Math.floor(Date.now() / 1000);
  const fresh = data.station && now - data.station.observedAt < 100 * 60 ? data.station : null;
  const modelNow = modelTemperatureAt(f, fresh?.observedAt ?? now) ?? f.current.temperature_2m;
  const bias = fresh ? Math.max(-6, Math.min(6, fresh.temperature - modelNow)) : 0;
  const temperature = fresh?.temperature ?? f.current.temperature_2m;
  const humidity = fresh?.dewPoint != null ? humidityFrom(temperature, fresh.dewPoint) : f.current.relative_humidity_2m;
  const wind = fresh?.windSpeed ?? f.current.wind_speed_10m;
  const feelsLike = fresh ? apparentTemperature(temperature, humidity, wind) : f.current.apparent_temperature;
  const condition = conditionLabel(f.current.weather_code, f.current.is_day === 1);
  const high = Math.max(f.daily.temperature_2m_max[0] ?? temperature, temperature);
  const low = Math.min(f.daily.temperature_2m_min[0] ?? temperature, temperature);
  const rainToday = f.daily.precipitation_probability_max[0] ?? 0;
  const aqi = resolveAqi(data.air, scaleForCountry(city.countryCode), now, data.stationAir, data.official);
  const place = [city.region, city.country].filter(Boolean).join(', ');

  const startIndex = Math.max(0, f.hourly.time.findIndex((t) => t + 3600 > now));
  const hours = f.hourly.time.slice(startIndex, startIndex + 12).map((t, i) => ({
    t,
    temp: (f.hourly.temperature_2m[startIndex + i] ?? 0) + bias * Math.max(0, 1 - Math.max(0, (t - now) / 3600) / 6),
    rain: f.hourly.precipitation_probability[startIndex + i] ?? 0,
    code: f.hourly.weather_code[startIndex + i] ?? 0,
    day: (f.hourly.is_day[startIndex + i] ?? 1) === 1,
  }));
  const wettest = hours.reduce((a, b) => (b.rain > a.rain ? b : a), hours[0] ?? { t: now, rain: 0, temp: 0, code: 0, day: true });

  const rainAnswer =
    wettest.rain >= 50
      ? `Yes, rain is likely in ${city.name}, most likely around ${fmt.hour(wettest.t)} (${Math.round(wettest.rain)}% chance).`
      : wettest.rain >= 25
        ? `There is a ${Math.round(wettest.rain)}% chance of rain in ${city.name} around ${fmt.hour(wettest.t)}; a compact umbrella is sensible.`
        : `Rain is unlikely in ${city.name} over the next 12 hours (chances stay below ${Math.max(10, Math.ceil(wettest.rain / 10) * 10)}%).`;
  const tempAnswer = `It is ${u.t(temperature)}${u.symbol.slice(1)} in ${city.name} right now and ${condition.toLowerCase()}, feeling like ${u.t(feelsLike)}. Today ranges from ${u.t(low)} to ${u.t(high)}.`;
  const airAnswer = aqi
    ? `Air quality in ${city.name} is ${aqi.label.toLowerCase()} with an ${aqi.scaleName} of ${aqi.value}. ${aqi.advice}`
    : `Air-quality readings for ${city.name} are not available right now.`;

  const title = `${city.name} Weather Today: ${u.t(temperature)}${u.symbol.slice(1)}, ${condition} | Live Forecast & AQI`;
  const description = `Live weather in ${city.name}, ${place}: ${u.t(temperature)}${u.symbol.slice(1)} and ${condition.toLowerCase()}, high ${u.t(high)}, low ${u.t(low)}, ${Math.round(rainToday)}% chance of rain.${aqi ? ` Air quality ${aqi.label.toLowerCase()} (${aqi.value}).` : ''} Hourly and 7-day forecast.`;

  const nearby = CITIES.filter((c) => c.slug !== city.slug)
    .map((c) => ({ c, d: distanceKm(city, c) + (c.countryCode === city.countryCode ? 0 : 5000) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 12)
    .map(({ c }) => c);

  const days = f.daily.time.map((t, i) => ({
    t,
    code: f.daily.weather_code[i] ?? 0,
    max: f.daily.temperature_2m_max[i] ?? 0,
    min: f.daily.temperature_2m_min[i] ?? 0,
    rain: f.daily.precipitation_probability_max[i] ?? 0,
    sum: f.daily.precipitation_sum[i] ?? 0,
    uv: f.daily.uv_index_max[i] ?? 0,
  }));
  const sunrise = f.daily.sunrise[0] ?? now;
  const sunset = f.daily.sunset[0] ?? now;
  const path = `/weather/${city.slug}`;

  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span>›</span> <a href="/weather">Weather by city</a> <span>›</span> ${esc(city.name)}</nav>
<h1>${esc(city.name)} weather today</h1>
<p class="sub">${esc(place)}. Updated ${esc(fmt.full(now))} local time.</p>
<section class="now" aria-label="Current conditions">
  <p class="temp">${esc(u.t(temperature))}<small>${esc(u.symbol.slice(1))}</small></p>
  <div>
    <p class="cond">${esc(condition)}</p>
    <p>Feels like ${esc(u.t(feelsLike))}, humidity ${Math.round(humidity)}%, wind ${esc(u.wind(wind))}.</p>
    <p>High ${esc(u.t(high))}, low ${esc(u.t(low))}, ${Math.round(rainToday)}% chance of rain today.</p>
    <p class="source">${fresh ? `Live reading from ${esc(fresh.name)} station, ${fresh.distanceKm} km away.` : 'High-resolution model data.'}</p>
  </div>
</section>
<section class="get" aria-label="Get the app"><p><strong>Check ${esc(city.name)} weather without searching.</strong> Halcyon puts live weather, air quality and rain alerts for ${esc(city.name)} on your home screen. Free, no sign-up.</p><p class="open"><a class="cta big" href="${esc(installLink(city))}">Get the free app</a> <a class="ghost" href="${esc(appLink(city))}">Open in browser</a></p></section>
${aqi ? `<section aria-label="Air quality"><h2>Air quality in ${esc(city.name)}</h2><p class="aqi"><strong>${aqi.value}</strong> ${esc(aqi.label)} on the ${esc(aqi.scaleName)}${aqi.dominant ? `, mostly ${esc(aqi.dominant)}` : ''}.</p><p>${esc(aqi.advice)}</p>${aqi.now ? `<p>Latest hour: ${aqi.now.value} (${esc(aqi.now.label.toLowerCase())}).</p>` : ''}<p class="source">${aqi.source === 'official' && aqi.station ? `${aqi.basis === '24h' ? '24-hour average from the' : 'From the'} official CPCB monitor at ${esc(aqi.station.name)}, ${aqi.station.distanceKm} km away.` : aqi.source === 'station' && aqi.station ? `Measured at ${esc(aqi.station.name)}, ${aqi.station.distanceKm} km away, via the <a href="https://waqi.info/" rel="noopener">World Air Quality Index</a> project.` : 'Estimated by the CAMS atmospheric model (about 40 km resolution).'}</p></section>` : ''}
<section aria-label="Hourly forecast"><h2>Hourly forecast</h2>
<div class="table"><table><thead><tr><th>Time</th><th>Conditions</th><th>Temp</th><th>Rain</th></tr></thead><tbody>
${hours.map((h) => `<tr><td>${esc(fmt.hour(h.t))}</td><td>${esc(conditionLabel(h.code, h.day))}</td><td>${esc(u.t(h.temp))}</td><td>${Math.round(h.rain)}%</td></tr>`).join('')}
</tbody></table></div></section>
<section aria-label="7-day forecast"><h2>7-day forecast for ${esc(city.name)}</h2>
<div class="table"><table><thead><tr><th>Day</th><th>Conditions</th><th>High / Low</th><th>Rain</th><th>UV</th></tr></thead><tbody>
${days.map((d, i) => `<tr><td>${i === 0 ? 'Today' : esc(fmt.day(d.t))}</td><td>${esc(conditionLabel(d.code, true))}</td><td>${esc(u.t(d.max))} / ${esc(u.t(d.min))}</td><td>${Math.round(d.rain)}%${d.sum >= 0.5 ? `, ${esc(u.rain(d.sum))}` : ''}</td><td>${Math.round(d.uv)}</td></tr>`).join('')}
</tbody></table></div></section>
<section aria-label="Sunrise and sunset"><h2>Sunrise and sunset</h2><p>Sunrise in ${esc(city.name)} is at ${esc(fmt.time(sunrise))} and sunset at ${esc(fmt.time(sunset))}, giving ${Math.floor((sunset - sunrise) / 3600)} h ${Math.round(((sunset - sunrise) % 3600) / 60)} min of daylight.</p></section>
<section class="faq" aria-label="Questions"><h2>${esc(city.name)} weather questions</h2>
<h3>Will it rain in ${esc(city.name)} today?</h3><p>${esc(rainAnswer)}</p>
<h3>What is the temperature in ${esc(city.name)} right now?</h3><p>${esc(tempAnswer)}</p>
<h3>How is the air quality in ${esc(city.name)} today?</h3><p>${esc(airAnswer)}</p>
</section>
<section aria-label="Nearby cities"><h2>Weather in nearby cities</h2><ul class="links">${nearby.map((c) => `<li><a href="/weather/${esc(c.slug)}">${esc(c.name)} weather</a></li>`).join('')}</ul></section>`;

  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: `${site}${path}`,
      dateModified: new Date().toISOString(),
      inLanguage: 'en',
      isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site },
      about: {
        '@type': 'Place',
        name: city.name,
        address: { '@type': 'PostalAddress', addressLocality: city.name, addressRegion: city.region, addressCountry: city.countryCode },
        geo: { '@type': 'GeoCoordinates', latitude: city.latitude, longitude: city.longitude },
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${site}/` },
        { '@type': 'ListItem', position: 2, name: 'Weather by city', item: `${site}/weather` },
        { '@type': 'ListItem', position: 3, name: city.name, item: `${site}${path}` },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        [`Will it rain in ${city.name} today?`, rainAnswer],
        [`What is the temperature in ${city.name} right now?`, tempAnswer],
        [`How is the air quality in ${city.name} today?`, airAnswer],
      ].map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];

  return shell({ site, path, title, description, body, ld });
}

export function renderIndexPage(site: string): string {
  const groups = new Map<string, City[]>();
  for (const c of CITIES) {
    const key = c.countryCode === 'IN' ? c.region || 'India' : c.country;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const india = [...groups.entries()].filter(([, list]) => list[0]?.countryCode === 'IN').sort(([a], [b]) => a.localeCompare(b));
  const world = [...groups.entries()].filter(([, list]) => list[0]?.countryCode !== 'IN').sort(([a], [b]) => a.localeCompare(b));
  const list = (entries: [string, City[]][]) =>
    entries
      .map(([group, cities]) => `<section class="group"><h3>${esc(group)}</h3><ul class="links">${cities.sort((a, b) => a.name.localeCompare(b.name)).map((c) => `<li><a href="/weather/${esc(c.slug)}">${esc(c.name)}</a></li>`).join('')}</ul></section>`)
      .join('');
  const title = `Weather Forecast for ${CITIES.length} Cities: Live Temperature, Rain & AQI | Halcyon`;
  const description = `Live weather, hourly and 7-day forecasts and air quality for ${CITIES.length} cities across India and the world, updated every 15 minutes.`;
  const body = `
<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span>›</span> Weather by city</nav>
<h1>Weather by city</h1>
<p class="sub">Live conditions, forecasts and air quality, refreshed every 15 minutes. Any other place, neighbourhood or PIN code is a search away in the <a href="/">Halcyon app</a>.</p>
<h2>India</h2>${list(india)}
<h2>Around the world</h2>${list(world)}`;
  const ld = [
    { '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, description, url: `${site}/weather`, isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site } },
  ];
  return shell({ site, path: '/weather', title, description, body, ld });
}

export async function handleCityRequest(request: Request, siteUrl: string | undefined, keys: CityKeys = {}): Promise<Response> {
  const url = new URL(request.url);
  const site = (siteUrl || url.origin).replace(/\/$/, '');
  const slug = url.pathname.replace(/^\/weather\/?/, '').replace(/\/$/, '').toLowerCase();

  if (!slug) return new Response(renderIndexPage(site), { status: 200, headers: { ...PAGE_HEADERS, ...CACHE_OK } });

  const city = CITIES.find((c) => c.slug === slug);
  if (!city) {
    const body = `<h1>We don’t have a page for that place yet</h1><p class="sub">Search any city, neighbourhood or PIN code in the <a href="/">Halcyon app</a>, or browse <a href="/weather">weather by city</a>.</p>`;
    return new Response(shell({ site, path: url.pathname, title: 'Place not found | Halcyon Weather', description: 'Browse weather by city or search any place in Halcyon.', body, ld: [], index: false }), {
      status: 404,
      headers: { ...PAGE_HEADERS, 'cache-control': 'public, max-age=300' },
    });
  }

  const html = renderCityPage(city, await loadCity(city, { waqi: keys.waqi?.trim() || undefined, cpcb: keys.cpcb?.trim() || undefined }), site);
  if (!html) {
    const body = `<h1>${esc(city.name)} weather</h1><p class="sub">Live data is briefly unavailable. Please try again in a minute, or <a href="${esc(appLink(city))}">open ${esc(city.name)} in the app</a>.</p>`;
    return new Response(shell({ site, path: url.pathname, title: `${city.name} Weather | Halcyon`, description: `Live weather for ${city.name}.`, body, ld: [], index: false }), {
      status: 503,
      headers: { ...PAGE_HEADERS, 'cache-control': 'no-store', 'retry-after': '60' },
    });
  }
  return new Response(html, { status: 200, headers: { ...PAGE_HEADERS, ...CACHE_OK } });
}
