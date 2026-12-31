import type { ActivityResult } from '../../src/core/insights/activities.ts';
import type { OutfitSegment } from '../../src/core/insights/outfit.ts';
import { bandFor } from '../../src/core/insights/aqi.ts';
import type { Lang } from '../../shared/langs.ts';
import type { PageContent } from './content.ts';
import type { PageFormat } from './format.ts';
import { indiaStations, type Monitor } from './indiaAir.ts';
import { escapeHtml as esc, fill, fillHtml } from './i18n/text.ts';
import type { AqiLabel, CondKey, PageDict, PartKey, PlanLimiter } from './i18n/types.ts';

/**
 * The parts of a weather page that change with the weather: conditions now,
 * air quality, what to wear, when to go out, the hourly and 14-day forecasts
 * and the day's questions. They are drawn in the visitor's browser when the
 * page opens (src/page/main.ts), and put into the page itself by the daily
 * build, from the same code. Nothing here needs the catalogue of places.
 */

export interface SectionInput {
  lang: Lang;
  t: PageDict;
  fmt: PageFormat;
  c: PageContent;
  /** The town's name in the page's language. */
  name: string;
  /** "West Bengal, India" */
  place: string;
  /** The town's air quality page, when it has one. */
  airPath?: string | undefined;
}
type Ctx = SectionInput;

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

/** One plan as a sentence, with the verdict as a coloured badge: "Great: today, 6 – 9 AM." */
function planHtml(ctx: Ctx, result: ActivityResult): string {
  const w = planWords(ctx, result);
  const badge: Record<string, string> = w.verdict ? { verdict: `<span class="verdict v-${w.verdict.toLowerCase()}">${esc(ctx.t.verdicts[w.verdict])}</span>` } : {};
  return `${fillHtml(w.template, w.vars, badge)}${w.held ? ` ${esc(w.held)}` : ''}`;
}

const feelsRange = ({ fmt }: Ctx, s: OutfitSegment) => (s.feelsMax - s.feelsMin >= 1 ? `${fmt.temp(s.feelsMin)}–${fmt.temp(s.feelsMax)}` : fmt.temp(s.feelsMax));

const chips = (t: PageDict, s: OutfitSegment) => `<ul class="chips">${s.items.map((i) => `<li>${esc(t.items[i.id])}</li>`).join('')}</ul>`;

const TONES = ['calm', 'fair', 'notable', 'high', 'severe'] as const;

/** What to do about the air: by the last hour when it is worse than the day's average, since that is what people breathe now. */
function adviceFor({ t, c, lang }: Ctx): string {
  const aqi = c.aqi;
  if (!aqi) return '';
  const day = bandFor(aqi.scale, aqi.value);
  const hour = aqi.now ? bandFor(aqi.scale, aqi.now.value) : day;
  const band = TONES.indexOf(hour.tone) > TONES.indexOf(day.tone) ? hour : day;
  return lang === 'en' ? band.advice : t.advice[band.tone];
}

function airSection(ctx: Ctx): string {
  const { t, fmt, c, name } = ctx;
  const aqi = c.aqi;
  if (!aqi) return '';
  const label = aqiLabel(t, aqi.label);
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
<p>${esc(adviceFor(ctx))}</p>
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
${ctx.airPath ? `<p><a href="${esc(ctx.airPath)}">${esc(fill(t.aqiH1, { city: name }))} ›</a></p>` : ''}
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

/** WHO 2021 24-hour guidelines in µg/m³ (ozone: 8-hour). */
const POLLUTANTS: { key: keyof NonNullable<PageContent['pollutants']>; name: string; who: number }[] = [
  { key: 'pm2_5', name: 'PM2.5', who: 15 },
  { key: 'pm10', name: 'PM10', who: 45 },
  { key: 'nitrogenDioxide', name: 'NO₂', who: 25 },
  { key: 'sulphurDioxide', name: 'SO₂', who: 40 },
  { key: 'ozone', name: 'O₃', who: 100 },
  { key: 'carbonMonoxide', name: 'CO', who: 4000 },
];

/** Whether to expect rain in the next 12 hours, in a sentence. */
function rainSentence({ t, fmt, c, name }: Ctx): string {
  const { wettest } = c;
  // No chances from this source: the wettest hour's own condition answers.
  if (wettest.rain < 0) return `${name}, ${fmt.hour(wettest.t)}: ${condition(t, wettest.code, wettest.day)}`;
  const vars = { city: name, time: fmt.hour(wettest.t), chance: fmt.percent(wettest.rain) };
  if (wettest.rain >= 50) return fill(t.aRainLikely, vars);
  if (wettest.rain >= 25) return fill(t.aRainMaybe, vars);
  return fill(t.aRainUnlikely, { city: name, chance: fmt.percent(Math.max(10, Math.ceil(wettest.rain / 10) * 10)) });
}

function airAnswer(ctx: Ctx): string | null {
  const { t, fmt, c, name } = ctx;
  const aqi = c.aqi;
  if (!aqi) return null;
  return fill(t.aAir, { city: name, label: aqiLabel(t, aqi.label), value: fmt.number(aqi.value), scale: t.scales[aqi.scale], advice: adviceFor(ctx) });
}

export const faqHtml = (rows: readonly [string, string][]) => rows.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('\n');

const updated = ({ t, fmt, c, place }: Ctx) => `<p class="sub">${esc(fill(t.updated, { place, time: fmt.full(c.fetchedAt) }))}</p>`;

/* ---------------- Pictures ---------------- */

/** The picture for a weather code, from /wx.svg. */
export function iconName(code: number, isDay: boolean): string {
  if (code === 0) return isDay ? 'sun' : 'moon';
  if (code === 1 || code === 2) return isDay ? 'sun-cloud' : 'moon-cloud';
  if (code === 3) return 'cloud';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 51 && code <= 57) return 'drizzle';
  return code >= 61 ? 'rain' : 'cloud';
}

const icon = (code: number, isDay: boolean, size = 32) => `<svg class="wx" width="${size}" height="${size}" aria-hidden="true" focusable="false"><use href="/wx.svg#${iconName(code, isDay)}"/></svg>`;

/** The colour of the sky behind the current conditions. */
function skyOf(code: number, isDay: boolean): string {
  const name = iconName(code, isDay);
  if (name === 'storm' || name === 'rain' || name === 'drizzle') return 'sky-rain';
  if (!isDay) return 'sky-night';
  if (name === 'snow' || name === 'fog' || name === 'cloud') return 'sky-cloud';
  return 'sky-day';
}

/** Conditions now, on their own card. */
export function nowSection(ctx: Ctx): string {
  const { t, fmt, c } = ctx;
  const cond = condition(t, c.code, c.isDay);
  return `<section class="now ${skyOf(c.code, c.isDay)}" aria-label="${esc(cond)}">
  <p class="temp"><bdi dir="ltr">${esc(fmt.temp(c.temperature))}<small>${fmt.unit}</small></bdi></p>
  ${icon(c.code, c.isDay, 84)}
  <p class="cond">${esc(cond)}</p>
  <p>${esc(fill(t.feels, { feels: fmt.temp(c.feelsLike), humidity: fmt.percent(c.humidity), wind: fmt.wind(c.wind) }))}</p>
${c.wholeDay ? `  <p>${esc(c.rainToday < 0 ? `${fmt.temp(c.high)} / ${fmt.temp(c.low)}` : fill(t.range, { high: fmt.temp(c.high), low: fmt.temp(c.low), chance: fmt.percent(c.rainToday) }))}</p>\n` : ''}  <p class="source">${esc(c.station ? fill(t.fromStation, { station: c.station.name, distance: fmt.distance(c.station.distanceKm) }) : t.fromModel)}</p>
</section>`;
}

/** Tomorrow in a line, under the words people search with. */
function tomorrowSection({ t, fmt, c, name }: Ctx): string {
  const d = c.days[1];
  if (!d) return '';
  return `<section aria-labelledby="tomorrow"><h2 id="tomorrow">${esc(fill(t.tomorrowTitle, { city: name }))}</h2>
<p class="lead">${esc(condition(t, d.code, true))} · <bdi dir="ltr">${esc(fmt.temp(d.max))} / ${esc(fmt.temp(d.min))}</bdi> ${d.rain < 0 ? '' : ` · ${esc(t.thRain)} ${esc(fmt.percent(d.rain))}`}</p></section>`;
}

/** Everything live on a town's weather page. */
export function liveWeather(ctx: Ctx): string {
  const { t, fmt, c, name } = ctx;
  const sun =
    c.sunrise !== null && c.sunset !== null && c.sunset - c.sunrise > 60
      ? `<section aria-labelledby="sun"><h2 id="sun">${esc(t.sunTitle)}</h2><p>${esc(fill(t.sun, { city: name, sunrise: fmt.time(c.sunrise), sunset: fmt.time(c.sunset), daylight: fmt.duration(c.sunset - c.sunrise) }))}</p></section>`
      : '';
  const top = Math.max(...c.days.map((d) => d.max));
  const bottom = Math.min(...c.days.map((d) => d.min));
  const at = (celsius: number) => Math.round(((celsius - bottom) / Math.max(1, top - bottom)) * 100);
  /** Where the day's range sits in the fortnight's. */
  const bar = (d: PageContent['days'][number]) =>
    `<svg class="bar" viewBox="0 0 100 6" preserveAspectRatio="none" aria-hidden="true" focusable="false"><rect class="track" width="100" height="6" rx="3"/><rect class="range" x="${at(d.min)}" width="${Math.max(4, at(d.max) - at(d.min))}" height="6" rx="3"/></svg>`;
  return `${updated(ctx)}
${nowSection(ctx)}
<p class="lead">${esc(rainSentence(ctx))}</p>
${tomorrowSection(ctx)}
<section aria-labelledby="hourly"><h2 id="hourly">${esc(t.hourly)}</h2>
<ol class="hours" tabindex="0" aria-labelledby="hourly">${c.hours
    .map(
      (h) =>
        `<li><span class="muted">${esc(fmt.hour(h.t))}</span>${icon(h.code, h.day)}<span class="hide">${esc(condition(t, h.code, h.day))}</span><strong>${esc(fmt.temp(h.temp))}</strong>${h.rain < 0 ? '' : `<span class="drop${h.rain >= 30 ? ' wet' : ''}"><span class="hide">${esc(t.thRain)}</span> ${esc(fmt.percent(h.rain))}</span>`}</li>`,
    )
    .join('')}</ol></section>
<section aria-labelledby="daily"><h2 id="daily">${esc(fill(c.days.length < 14 ? t.daily.replace('14', String(c.days.length)) : t.daily, { city: name }))}</h2>
<ol class="days">${c.days
    .map(
      (d, i) =>
        `<li><strong>${esc(i === 0 ? t.today : fmt.day(d.t))}</strong>${icon(d.code, true, 30)}<span class="what">${esc(condition(t, d.code, true))}${d.rain < 0 && d.sum < 0.5 ? '' : ' · '}<span class="drop${d.rain >= 30 ? ' wet' : ''}">${d.rain < 0 ? (d.sum >= 0.5 ? esc(fmt.rain(d.sum)) : '') : `${esc(t.thRain)} ${esc(fmt.percent(d.rain))}${d.sum >= 0.5 ? `, ${esc(fmt.rain(d.sum))}` : ''}`}</span></span>${i === 0 && !c.wholeDay ? '<span class="low">–</span><span class="bar"></span><span class="high">–</span>' : `<span class="low">${esc(fmt.temp(d.min))}</span>${bar(d)}<span class="high">${esc(fmt.temp(d.max))}</span>`}</li>`,
    )
    .join('')}</ol></section>
${airSection(ctx)}
${wearSection(ctx)}
${planSection(ctx)}
${sun}`;
}

/** Everything live on a town's air quality page. */
export function liveAir(ctx: Ctx, monitors: Monitor[] = [], india = false): string {
  const { t, fmt, c, name, lang } = ctx;
  const hourly = (c.aqiAhead?.points ?? []).slice(0, 24);
  const pollutants = c.pollutants ? POLLUTANTS.filter((p) => typeof c.pollutants?.[p.key] === 'number') : [];
  const stations = india ? indiaStations(name, lang, t, fmt, c.aqi?.scale === 'in' ? c.aqi.value : null, monitors) : null;
  const answer = airAnswer(ctx);
  const faq: [string, string][] = [...(answer ? [[fill(t.qAir, { city: name }), answer] as [string, string]] : []), ...(stations?.faq ?? [])];
  return `${updated(ctx)}
${c.aqi ? airSection({ ...ctx, airPath: undefined }) : `<p>${esc(fill(t.aAirNone, { city: name }))}</p>`}
${stations?.html ?? ''}
${
  hourly.length
    ? `<section aria-labelledby="aqi-hourly"><h2 id="aqi-hourly">${esc(t.aqiHourly)}</h2><ol class="hours" tabindex="0" aria-labelledby="aqi-hourly">${hourly
        .map((p) => `<li><span class="muted">${esc(fmt.hour(p.time))}</span><strong>${esc(fmt.number(p.value))}</strong><span class="band tone-${p.tone}"></span><span class="hide">${esc(aqiLabel(t, p.label))}</span></li>`)
        .join('')}</ol></section>`
    : ''
}
${
  pollutants.length
    ? `<section aria-labelledby="pollutants"><h2 id="pollutants">${esc(t.pollutantsTitle)}</h2><div class="table" tabindex="0" role="region" aria-labelledby="pollutants"><table><thead><tr><th scope="col">${esc(t.thPollutant)}</th><th scope="col">${esc(t.thLevel)} (µg/m³)</th><th scope="col">${esc(t.thGuide)}</th></tr></thead><tbody>${pollutants
        .map((p) => `<tr><td>${esc(p.name)}</td><td>${esc(fmt.number(c.pollutants?.[p.key] ?? 0))}</td><td>${esc(fmt.number(p.who))}</td></tr>`)
        .join('')}</tbody></table></div><p class="source">${esc(t.airModel)}</p></section>`
    : ''
}
${faq.length ? `<section class="faq" aria-labelledby="faq-now"><h2 id="faq-now">${esc(fill(t.faqTitle, { city: name }))}</h2>${faqHtml(faq)}</section>` : ''}`;
}
