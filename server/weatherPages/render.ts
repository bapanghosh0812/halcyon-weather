import type { ActivityResult } from '../../src/core/insights/activities.ts';
import type { OutfitSegment } from '../../src/core/insights/outfit.ts';
import { LANG_INFO, type Lang } from '../../shared/langs.ts';
import { cityName, cityPath, countryByCode, countryName, countryPath, indexPath, nearbyCities, nearbyInRegions, regionName, regionPath, type City } from './catalog.ts';
import type { PageContent } from './content.ts';
import type { PageFormat } from './format.ts';
import { dictFor, escapeHtml as esc, fill, fillHtml, type PageDict } from './i18n/index.ts';
import type { AqiLabel, CondKey, PartKey, PlanLimiter } from './i18n/types.ts';
import type { CpcbReading } from '../cpcb.ts';
import { indiaAirParts } from './indiaAir.ts';
import { shell, type Alternate } from './shell.ts';

/* ---------------- Words ---------------- */

const KNOWN_CODES = new Set([2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

export function condKey(code: number, isDay: boolean): CondKey {
  if (code === 0 || code === 1) return `${code}${isDay ? 'd' : 'n'}` as CondKey;
  return KNOWN_CODES.has(code) ? (String(code) as CondKey) : 'x';
}

export const condition = (t: PageDict, code: number, isDay: boolean) => t.conditions[condKey(code, isDay)];

export const aqiLabel = (t: PageDict, label: string) => t.aqi[label as AqiLabel] ?? label;

const PARTS: Record<string, PartKey> = {
  now: 'now',
  'today-morning': 'morning',
  'today-afternoon': 'afternoon',
  'today-evening': 'evening',
  'today-night': 'night',
  'tomorrow-morning': 'tomorrowMorning',
  'tomorrow-afternoon': 'tomorrowAfternoon',
  'tomorrow-evening': 'tomorrowEvening',
  'tomorrow-night': 'tomorrowNight',
};

/** "Kolkata, West Bengal" joins differently in some scripts. */
const SEPARATOR: Partial<Record<Lang, string>> = { zh: '，', ja: '、', ar: '، ', fa: '، ', ur: '، ' };
export const joinPlace = (lang: Lang, parts: string[]) => parts.filter(Boolean).join(SEPARATOR[lang] ?? ', ');

/* ---------------- Links into the app ---------------- */

export function appLink(city: City, install = false, lang: Lang = 'en'): string {
  const params = new URLSearchParams({
    lat: String(city.latitude),
    lon: String(city.longitude),
    name: city.name,
    region: city.region,
    country: city.country,
    cc: city.countryCode,
  });
  if (install) params.set('install', '1');
  if (lang !== 'en') params.set('lang', lang);
  return `/?${params}`;
}

/** Every language a city has a page in, English first. */
/** The air quality page of a city. */
/** Towns this size and bigger have air quality pages in search results; smaller places' pages are for visitors only. */
export const AQI_PAGE_MIN_POPULATION = 100_000;
export const aqiIndexed = (city: City) => city.population >= AQI_PAGE_MIN_POPULATION;
export const aqiPath = (city: City, lang: Lang) => `${lang === 'en' ? '' : `/${lang}`}/aqi/${city.slug}`;

/** Every language a city has an air quality page in, English first. */
export const aqiAlternates = (city: City): Alternate[] => (['en', ...city.langs] as Lang[]).map((lang) => ({ lang, path: aqiPath(city, lang) }));

export const cityAlternates = (city: City): Alternate[] => (['en', ...city.langs] as Lang[]).map((lang) => ({ lang, path: cityPath(city, lang) }));

/* ---------------- Pieces ---------------- */

interface Ctx {
  city: City;
  lang: Lang;
  t: PageDict;
  fmt: PageFormat;
  c: PageContent;
  name: string;
}

function dayWord({ t, fmt, c }: Ctx, time: number): string {
  const key = fmt.dayKey(time);
  if (key === c.days[0]?.key) return t.todayWord;
  if (key === c.days[1]?.key) return t.tomorrowWord;
  return fmt.weekday(time);
}

function when(ctx: Ctx, start: number, end: number, startsNow: boolean): string {
  return startsNow ? fill(ctx.t.nowUntil, { end: ctx.fmt.hour(end) }) : fill(ctx.t.span, { day: dayWord(ctx, start), range: ctx.fmt.hourRange(start, end) });
}

interface PlanWords {
  template: string;
  vars: Record<string, string>;
  verdict: ActivityResult['verdict'] | null;
  held: string;
}

function planWords(ctx: Ctx, result: ActivityResult): PlanWords {
  const { t } = ctx;
  const best = result.best;
  if (!best) return { template: t.planNone, vars: {}, verdict: null, held: '' };
  const span = when(ctx, best.start, best.end, best.startsNow);
  const limiter = best.limiter && best.limiter in t.limiters ? t.limiters[best.limiter as PlanLimiter] : null;
  if (best.verdict === 'Poor' && limiter) return { template: t.planPoor, vars: { limiter, when: span }, verdict: null, held: '' };
  return {
    template: t.planWhen,
    vars: { when: span },
    verdict: best.verdict,
    held: limiter && best.verdict !== 'Great' ? fill(t.planHeld, { limiter }) : '',
  };
}

/** One plan as a sentence: "Great: today, 6 – 9 AM." */
export function planSentence(ctx: Ctx, result: ActivityResult): string {
  const w = planWords(ctx, result);
  const line = fill(w.template, { ...w.vars, ...(w.verdict ? { verdict: ctx.t.verdicts[w.verdict] } : {}) });
  return w.held ? `${line} ${w.held}` : line;
}

/** The same with the verdict as a coloured badge. */
function planHtml(ctx: Ctx, result: ActivityResult): string {
  const w = planWords(ctx, result);
  const badge: Record<string, string> = w.verdict ? { verdict: `<span class="verdict v-${w.verdict.toLowerCase()}">${esc(ctx.t.verdicts[w.verdict])}</span>` } : {};
  return `${fillHtml(w.template, w.vars, badge)}${w.held ? ` ${esc(w.held)}` : ''}`;
}

const feelsRange = ({ fmt }: Ctx, s: OutfitSegment) => (s.feelsMax - s.feelsMin >= 1 ? `${fmt.temp(s.feelsMin)}–${fmt.temp(s.feelsMax)}` : fmt.temp(s.feelsMax));

const chips = (t: PageDict, s: OutfitSegment) => `<ul class="chips">${s.items.map((i) => `<li>${esc(t.items[i.id])}</li>`).join('')}</ul>`;

function airSection(ctx: Ctx): string {
  const { t, fmt, c, lang, name } = ctx;
  const aqi = c.aqi;
  if (!aqi) return '';
  const label = aqiLabel(t, aqi.label);
  const advice = lang === 'en' ? aqi.advice : t.advice[aqi.tone];
  const source =
    aqi.source === 'official' && aqi.station
      ? fill(aqi.basis === '24h' ? t.airOfficialDay : t.airOfficial, { station: aqi.station.name, distance: fmt.distance(aqi.station.distanceKm) })
      : aqi.source === 'station' && aqi.station
        ? fill(t.airStation, { station: aqi.station.name, distance: fmt.distance(aqi.station.distanceKm) })
        : t.airModel;
  const ahead = c.aqiAhead && c.aqiAhead.days.length >= 2 ? c.aqiAhead : null;
  const cleanest = c.aqiAhead?.cleanest;
  return `<section class="air" aria-labelledby="air"><h2 id="air">${esc(fill(t.airTitle, { city: name }))}</h2>
<p class="aqi tone-${aqi.tone}"><strong>${esc(fmt.number(aqi.value))}</strong> ${esc(fill(t.airIs, { label, scale: t.scales[aqi.scale] }))}${aqi.dominant ? ` ${esc(fill(t.airMain, { pollutant: aqi.dominant }))}` : ''}</p>
<p>${esc(advice)}</p>
${aqi.now ? `<p>${esc(fill(t.airLatest, { value: fmt.number(aqi.now.value), label: aqiLabel(t, aqi.now.label) }))}</p>` : ''}
<p class="source">${esc(source)}</p>
${
  ahead
    ? `<h3>${esc(t.airAhead)}</h3><div class="table"><table><thead><tr><th>${esc(t.thDay)}</th><th>${esc(t.thWorst)}</th><th>${esc(t.thCleanest)}</th></tr></thead><tbody>${ahead.days
        .map(
          (d, i) =>
            `<tr><td>${esc(i === 0 && d.key === c.days[0]?.key ? t.today : fmt.day(d.time))}</td><td><span class="dot tone-${d.peak.tone}"></span>${esc(fmt.number(d.peak.value))} ${esc(aqiLabel(t, d.peak.label))}</td><td>${esc(fmt.number(d.low))}</td></tr>`,
        )
        .join('')}</tbody></table></div>`
    : ''
}
${cleanest ? `<p>${esc(fill(t.airCleanest, { when: when(ctx, cleanest.start, cleanest.end, false), value: fmt.number(cleanest.value) }))}</p>` : ''}
<p><a href="${esc(aqiPath(ctx.city, lang))}">${esc(fill(t.aqiH1, { city: name }))} ›</a></p>
</section>`;
}

function wearSection(ctx: Ctx): string {
  const { t, name } = ctx;
  const segments = ctx.c.outfit.segments ?? [];
  const first = segments[0];
  if (!first) return '';
  const later = segments
    .slice(1)
    .map((s) => `<p>${esc(fill(t.wearLater, { part: t.parts[PARTS[s.key] ?? 'now'], mood: t.moods[s.mood], feels: feelsRange(ctx, s) }))}</p>${chips(t, s)}`)
    .join('');
  return `<section class="wear" aria-labelledby="wear"><h2 id="wear">${esc(fill(t.wearTitle, { city: name }))}</h2>
<p class="lead">${esc(fill(t.wearNow, { mood: t.moods[first.mood], feels: feelsRange(ctx, first) }))}</p>${chips(t, first)}${later}</section>`;
}

function planSection(ctx: Ctx): string {
  const { t, c, name } = ctx;
  if (!c.plans.length) return '';
  const label = (id: string) => (id === 'run' ? t.run : t.walk);
  return `<section class="plans" aria-labelledby="plans"><h2 id="plans">${esc(fill(t.planTitle, { city: name }))}</h2><ul class="plan">${c.plans
    .map((p) => `<li><strong>${esc(label(p.id))}</strong> ${planHtml(ctx, p)}</li>`)
    .join('')}</ul></section>`;
}

/* ---------------- The page ---------------- */

export function renderCityPage(city: City, lang: Lang, c: PageContent, fmt: PageFormat, site: string): string {
  const t = dictFor(lang);
  const name = cityName(city, lang);
  const ctx: Ctx = { city, lang, t, fmt, c, name };
  const country = countryByCode(city.countryCode);
  const countryLabel = countryName(city.countryCode, lang);
  const regionLabel = city.regionIndex >= 0 ? regionName(city.regionIndex, lang) : '';
  const place = joinPlace(lang, [regionLabel, countryLabel]);
  // "Delhi, Delhi, India" reads oddly: after the city's own name, a state of the same name is left out.
  const namedPlace = joinPlace(lang, [regionLabel === name ? '' : regionLabel, countryLabel]);
  const path = cityPath(city, lang);
  const cond = condition(t, c.code, c.isDay);
  const temp = fmt.tempWithUnit(c.temperature);
  const label = c.aqi ? aqiLabel(t, c.aqi.label) : '';

  const title = fill(t.title, { city: name, temp, cond });
  const description = fill(t.description, {
    city: name,
    place: namedPlace,
    temp,
    cond,
    high: fmt.temp(c.high),
    low: fmt.temp(c.low),
    chance: fmt.percent(c.rainToday),
    air: c.aqi ? fill(t.descAir, { label, value: fmt.number(c.aqi.value) }) : '',
  });

  const wettest = c.wettest;
  const rainAnswer =
    wettest.rain >= 50
      ? fill(t.aRainLikely, { city: name, time: fmt.hour(wettest.t), chance: fmt.percent(wettest.rain) })
      : wettest.rain >= 25
        ? fill(t.aRainMaybe, { city: name, time: fmt.hour(wettest.t), chance: fmt.percent(wettest.rain) })
        : fill(t.aRainUnlikely, { city: name, chance: fmt.percent(Math.max(10, Math.ceil(wettest.rain / 10) * 10)) });
  const tempAnswer = fill(t.aTemp, { city: name, temp: fmt.temp(c.temperature), cond, feels: fmt.temp(c.feelsLike), low: fmt.temp(c.low), high: fmt.temp(c.high) });
  const airAnswer = c.aqi
    ? fill(t.aAir, { city: name, label, value: fmt.number(c.aqi.value), scale: t.scales[c.aqi.scale], advice: lang === 'en' ? c.aqi.advice : t.advice[c.aqi.tone] })
    : fill(t.aAirNone, { city: name });
  const firstWear = c.outfit.segments?.[0];
  const wearAnswer = firstWear ? fill(t.aWear, { mood: t.moods[firstWear.mood], feels: feelsRange(ctx, firstWear), items: fmt.list(firstWear.items.map((i) => t.items[i.id])) }) : '';
  const walk = c.plans.find((p) => p.id === 'walk');
  const walkAnswer = walk ? planSentence(ctx, walk) : '';
  const faq: [string, string][] = [
    [fill(t.qRain, { city: name }), rainAnswer],
    [fill(t.qTemp, { city: name }), tempAnswer],
    [fill(t.qAir, { city: name }), airAnswer],
    ...(wearAnswer ? [[fill(t.qWear, { city: name }), wearAnswer] as [string, string]] : []),
    ...(walkAnswer ? [[fill(t.qWalk, { city: name }), walkAnswer] as [string, string]] : []),
  ];

  const crumbs: [string, string][] = [
    [t.home, '/'],
    [t.byCity, indexPath(lang)],
    ...(country ? [[countryLabel, countryPath(country, lang)] as [string, string]] : []),
    ...(country && city.regionIndex >= 0 ? [[regionLabel, regionPath(country, city.regionIndex, lang)] as [string, string]] : []),
  ];
  const nearby = nearbyCities(city, lang);
  const sun =
    c.sunrise !== null && c.sunset !== null
      ? `<section aria-labelledby="sun"><h2 id="sun">${esc(t.sunTitle)}</h2><p>${esc(fill(t.sun, { city: name, sunrise: fmt.time(c.sunrise), sunset: fmt.time(c.sunset), daylight: fmt.duration(c.sunset - c.sunrise) }))}</p></section>`
      : '';
  const station = c.station;

  const body = `
<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span>›</span> `).join('')}${esc(name)}</nav>
<h1>${esc(fill(t.h1, { city: name }))}</h1>
<p class="sub">${esc(fill(t.updated, { place, time: fmt.full(c.fetchedAt) }))}</p>
<section class="now" aria-label="${esc(cond)}">
  <p class="temp">${esc(fmt.temp(c.temperature))}<small>${fmt.unit}</small></p>
  <div>
    <p class="cond">${esc(cond)}</p>
    <p>${esc(fill(t.feels, { feels: fmt.temp(c.feelsLike), humidity: fmt.percent(c.humidity), wind: fmt.wind(c.wind) }))}</p>
    <p>${esc(fill(t.range, { high: fmt.temp(c.high), low: fmt.temp(c.low), chance: fmt.percent(c.rainToday) }))}</p>
    <p class="source">${esc(station ? fill(t.fromStation, { station: station.name, distance: fmt.distance(station.distanceKm) }) : t.fromModel)}</p>
  </div>
</section>
<section class="get"><p><strong>${esc(fill(t.pitchLead, { city: name }))}</strong> ${esc(fill(t.pitch, { city: name }))}</p><p class="open"><a class="cta big" href="${esc(appLink(city, true, lang))}">${esc(t.install)}</a> <a class="ghost" href="${esc(appLink(city, false, lang))}">${esc(t.openApp)}</a></p></section>
${airSection(ctx)}
${wearSection(ctx)}
${planSection(ctx)}
<section aria-labelledby="hourly"><h2 id="hourly">${esc(t.hourly)}</h2>
<div class="table"><table><thead><tr><th>${esc(t.thTime)}</th><th>${esc(t.thCond)}</th><th>${esc(t.thTemp)}</th><th>${esc(t.thRain)}</th></tr></thead><tbody>
${c.hours.map((h) => `<tr><td>${esc(fmt.hour(h.t))}</td><td>${esc(condition(t, h.code, h.day))}</td><td>${esc(fmt.temp(h.temp))}</td><td>${esc(fmt.percent(h.rain))}</td></tr>`).join('')}
</tbody></table></div></section>
<section aria-labelledby="daily"><h2 id="daily">${esc(fill(t.daily, { city: name }))}</h2>
<div class="table"><table><thead><tr><th>${esc(t.thDay)}</th><th>${esc(t.thCond)}</th><th>${esc(t.thHighLow)}</th><th>${esc(t.thRain)}</th><th>${esc(t.thUv)}</th></tr></thead><tbody>
${c.days
  .map(
    (d, i) =>
      `<tr><td>${esc(i === 0 ? t.today : fmt.day(d.t))}</td><td>${esc(condition(t, d.code, true))}</td><td>${esc(fmt.temp(d.max))} / ${esc(fmt.temp(d.min))}</td><td>${esc(fmt.percent(d.rain))}${d.sum >= 0.5 ? `, ${esc(fmt.rain(d.sum))}` : ''}</td><td>${esc(fmt.number(d.uv))}</td></tr>`,
  )
  .join('')}
</tbody></table></div></section>
${sun}
<section class="faq" aria-labelledby="faq"><h2 id="faq">${esc(fill(t.faqTitle, { city: name }))}</h2>
${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n')}
</section>
${nearby.length ? `<section aria-labelledby="nearby"><h2 id="nearby">${esc(t.nearby)}</h2><ul class="links">${nearby.map((n) => `<li><a href="${esc(cityPath(n, lang))}">${esc(fill(t.cityWeather, { city: cityName(n, lang) }))}</a></li>`).join('')}</ul></section>` : ''}`;

  const url = `${site}${path}`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url,
      dateModified: new Date(c.fetchedAt * 1000).toISOString(),
      inLanguage: LANG_INFO[lang].tag,
      isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site },
      about: {
        '@type': 'Place',
        name,
        ...(city.wikidata ? { sameAs: `https://www.wikidata.org/wiki/${city.wikidata}` } : {}),
        address: { '@type': 'PostalAddress', addressLocality: name, ...(regionLabel ? { addressRegion: regionLabel } : {}), addressCountry: city.countryCode },
        geo: { '@type': 'GeoCoordinates', latitude: city.latitude, longitude: city.longitude },
      },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [...crumbs, [name, path] as [string, string]].map(([text, href], i) => ({ '@type': 'ListItem', position: i + 1, name: text, item: `${site}${href}` })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
    },
  ];

  return shell({ site, lang, path, title, description, body, ld, alternates: cityAlternates(city) });
}

/** Shown when live data can't be had: not indexed, retried in a minute. */
export function renderUnavailable(city: City, lang: Lang, site: string): string {
  const t = dictFor(lang);
  const name = cityName(city, lang);
  const open = `<a href="${esc(appLink(city, false, lang))}">${esc(fill(t.openCity, { city: name }))}</a>`;
  const body = `<h1>${esc(fill(t.h1, { city: name }))}</h1><p class="sub">${fillHtml(t.unavailable, { city: name }, { open })}</p>`;
  return shell({ site, lang, path: cityPath(city, lang), title: `${fill(t.cityWeather, { city: name })} | Halcyon`, description: fill(t.cityWeather, { city: name }), body, ld: [], index: false });
}

/* ---------------- The air quality page ---------------- */

/** WHO 2021 24-hour guidelines in µg/m³ (ozone: 8-hour). */
const POLLUTANTS: { key: keyof NonNullable<PageContent['pollutants']>; name: string; who: number }[] = [
  { key: 'pm2_5', name: 'PM2.5', who: 15 },
  { key: 'pm10', name: 'PM10', who: 45 },
  { key: 'nitrogenDioxide', name: 'NO₂', who: 25 },
  { key: 'sulphurDioxide', name: 'SO₂', who: 40 },
  { key: 'ozone', name: 'O₃', who: 100 },
  { key: 'carbonMonoxide', name: 'CO', who: 4000 },
];

export function renderAqiPage(city: City, lang: Lang, c: PageContent, fmt: PageFormat, site: string, stations: CpcbReading[] = []): string {
  const t = dictFor(lang);
  const name = cityName(city, lang);
  const ctx: Ctx = { city, lang, t, fmt, c, name };
  const country = countryByCode(city.countryCode);
  const countryLabel = countryName(city.countryCode, lang);
  const regionLabel = city.regionIndex >= 0 ? regionName(city.regionIndex, lang) : '';
  const place = joinPlace(lang, [regionLabel, countryLabel]);
  // "Delhi, Delhi, India" reads oddly: after the city's own name, a state of the same name is left out.
  const namedPlace = joinPlace(lang, [regionLabel === name ? '' : regionLabel, countryLabel]);
  const path = aqiPath(city, lang);
  const aqi = c.aqi;
  const label = aqi ? aqiLabel(t, aqi.label) : '';
  const title = aqi ? fill(t.aqiTitle, { city: name, value: fmt.number(aqi.value), label }) : `${fill(t.aqiH1, { city: name })} | Halcyon`;
  const description = aqi ? fill(t.aqiDescription, { city: name, place: namedPlace, value: fmt.number(aqi.value), label }) : fill(t.aAirNone, { city: name });

  const crumbs: [string, string][] = [
    [t.home, '/'],
    [t.byCity, indexPath(lang)],
    ...(country ? [[countryLabel, countryPath(country, lang)] as [string, string]] : []),
    [fill(t.cityWeather, { city: name }), cityPath(city, lang)],
  ];
  const hourly = (c.aqiAhead?.points ?? []).slice(0, 24);
  const pollutants = c.pollutants ? POLLUTANTS.filter((p) => typeof c.pollutants?.[p.key] === 'number') : [];
  const airAnswer = aqi
    ? fill(t.aAir, { city: name, label, value: fmt.number(aqi.value), scale: t.scales[aqi.scale], advice: lang === 'en' ? aqi.advice : t.advice[aqi.tone] })
    : fill(t.aAirNone, { city: name });
  const india = indiaAirParts(city, lang, fmt, aqi && aqi.scale === 'in' ? aqi.value : null, stations);
  const faq: [string, string][] = [[fill(t.qAir, { city: name }), airAnswer], ...(india?.faq ?? [])];
  // Other towns' air quality pages, closest first: the pages search engines index (towns of 100,000 or more).
  const nearAir = nearbyInRegions(city, lang, 8, aqiIndexed);

  const body = `
<nav class="crumbs" aria-label="Breadcrumb">${crumbs.map(([text, href]) => `<a href="${esc(href)}">${esc(text)}</a> <span>›</span> `).join('')}${esc(fill(t.aqiH1, { city: name }))}</nav>
<h1>${esc(fill(t.aqiH1, { city: name }))}</h1>
<p class="sub">${esc(fill(t.updated, { place, time: fmt.full(c.fetchedAt) }))}</p>
${aqi ? airSection(ctx).replace(/<p><a href="[^"]*\/aqi\/[^"]*">[^<]*<\/a><\/p>\n/, '') : `<p>${esc(fill(t.aAirNone, { city: name }))}</p>`}
${
  hourly.length
    ? `<section aria-labelledby="aqi-hourly"><h2 id="aqi-hourly">${esc(t.aqiHourly)}</h2><div class="table"><table><thead><tr><th>${esc(t.thTime)}</th><th>AQI</th></tr></thead><tbody>${hourly
        .map((p) => `<tr><td>${esc(fmt.hour(p.time))}</td><td><span class="dot tone-${p.tone}"></span>${esc(fmt.number(p.value))} ${esc(aqiLabel(t, p.label))}</td></tr>`)
        .join('')}</tbody></table></div></section>`
    : ''
}
${
  pollutants.length
    ? `<section aria-labelledby="pollutants"><h2 id="pollutants">${esc(t.pollutantsTitle)}</h2><div class="table"><table><thead><tr><th>${esc(t.thPollutant)}</th><th>${esc(t.thLevel)} (µg/m³)</th><th>${esc(t.thGuide)}</th></tr></thead><tbody>${pollutants
        .map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(fmt.number(c.pollutants?.[p.key] ?? 0))}</td><td>${esc(fmt.number(p.who))}</td></tr>`)
        .join('')}</tbody></table></div><p class="source">${esc(t.airModel)}</p></section>`
    : ''
}
${india?.html ?? ''}
${nearAir.length ? `<section aria-labelledby="nearby-air"><h2 id="nearby-air">${esc(t.nearbyAir)}</h2><ul class="links">${nearAir.map((n) => `<li><a href="${esc(aqiPath(n, lang))}">${esc(cityName(n, lang))}</a></li>`).join('')}</ul></section>` : ''}
<section class="faq" aria-labelledby="faq"><h2 id="faq">${esc(fill(t.faqTitle, { city: name }))}</h2>${faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('')}</section>
<section class="get"><p><a class="cta big" href="${esc(appLink(city, true, lang))}">${esc(t.install)}</a> <a class="ghost" href="${esc(cityPath(city, lang))}">${esc(fill(t.cityWeather, { city: name }))}</a></p></section>`;

  const url = `${site}${path}`;
  const ld = [
    {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url,
      dateModified: new Date(c.fetchedAt * 1000).toISOString(),
      inLanguage: LANG_INFO[lang].tag,
      isPartOf: { '@type': 'WebSite', name: 'Halcyon Weather', url: site },
      about: { '@type': 'Place', name, geo: { '@type': 'GeoCoordinates', latitude: city.latitude, longitude: city.longitude } },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [...crumbs, [fill(t.aqiH1, { city: name }), path] as [string, string]].map(([text, href], i) => ({ '@type': 'ListItem', position: i + 1, name: text, item: `${site}${href}` })),
    },
    { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ];
  // Without a reading the page has nothing of its own, so it stays out of search results until it does;
  // so do small places, whose page would only repeat the air section of their weather page.
  return shell({ site, lang, path, title, description, body, ld, alternates: aqiAlternates(city), index: aqi !== null && aqiIndexed(city) });
}
