import { LANG_INFO, type Lang } from '../../shared/langs.ts';
import type { City } from '../../shared/cities.ts';
import type { Climate, Month } from './climate.ts';
import type { PageFormat } from './format.ts';
import type { ClimateDict } from './i18n/climate/types.ts';
import { escapeHtml as esc, fill } from './i18n/text.ts';

/** The parts of a town's page about its usual weather: text, chart, table and questions. */

const monthNames = new Map<string, string[]>();
export function monthName(lang: Lang, index: number, style: 'long' | 'short' = 'long'): string {
  const key = `${lang}:${style}`;
  let names = monthNames.get(key);
  if (!names) {
    const format = new Intl.DateTimeFormat(`${LANG_INFO[lang].tag}-u-nu-latn-ca-gregory`, { month: style, timeZone: 'UTC' });
    names = Array.from({ length: 12 }, (_, i) => format.format(Date.UTC(2026, i, 15)));
    monthNames.set(key, names);
  }
  return names[index] as string;
}

/** Inside a sentence, where Vietnamese writes months in lower case. */
const inSentence = (lang: Lang, index: number) => (lang === 'vi' ? monthName(lang, index).toLocaleLowerCase('vi') : monthName(lang, index));

/** Highs that move less than this through the year read as "little change". */
const EVEN_TEMPERATURE = 4;
const EVEN_DAYLIGHT = 45 * 60;
const RARE_RAIN = 120;
const BEST_SHOWN = 5;

interface Input {
  city: City;
  name: string;
  lang: Lang;
  d: ClimateDict;
  fmt: PageFormat;
  climate: Climate;
}

const average = (months: Month[], pick: (m: Month) => number) => months.reduce((sum, m) => sum + pick(m), 0) / months.length;

/* ---------------- Chart ---------------- */

const CHART = { width: 720, height: 250, left: 8, top: 26, plot: 130, rainTop: 178, rain: 44 };

const toneOf = (celsius: number) => (celsius >= 35 ? 't5' : celsius >= 28 ? 't4' : celsius >= 20 ? 't3' : celsius >= 10 ? 't2' : 't1');

/** Day-to-night range as bars and rain below them. Decorative: the table beside it holds the same numbers. */
function chart({ lang, fmt, climate }: Input): string {
  const { months } = climate;
  const top = Math.max(...months.map((m) => m.high));
  const bottom = Math.min(...months.map((m) => m.low));
  const span = Math.max(8, top - bottom);
  const wettest = Math.max(30, climate.wettest.rain);
  const step = (CHART.width - CHART.left * 2) / 12;
  const y = (celsius: number) => Math.round((CHART.top + ((top - celsius) / span) * CHART.plot) * 10) / 10;
  const columns = months
    .map((m) => {
      const x = Math.round((CHART.left + step * m.index + step / 2) * 10) / 10;
      const rain = Math.round((m.rain / wettest) * CHART.rain * 10) / 10;
      return (
        `<rect class="${toneOf(m.high)}" x="${x - 9}" y="${y(m.high)}" width="18" height="${Math.max(6, Math.round((y(m.low) - y(m.high)) * 10) / 10)}" rx="9"/>` +
        `<text x="${x}" y="${y(m.high) - 7}">${esc(fmt.temp(m.high))}</text>` +
        (rain >= 1 ? `<rect class="rain" x="${x - 12}" y="${Math.round((CHART.rainTop + CHART.rain - rain) * 10) / 10}" width="24" height="${rain}" rx="3"/>` : '') +
        `<text class="m" x="${x}" y="${CHART.height - 8}">${esc(monthName(lang, m.index, 'short'))}</text>`
      );
    })
    .join('');
  return `<svg class="year" viewBox="0 0 ${CHART.width} ${CHART.height}" aria-hidden="true" focusable="false">${columns}</svg>`;
}

/* ---------------- Sections ---------------- */

/** `more`: sentences that hold for this town only (see compare.ts). */
export function climateSection(input: Input, more: readonly string[] = []): string {
  const { name, lang, d, fmt, climate, city } = input;
  const { hottest, coldest, wettest, driest, longest, shortest, months } = climate;
  const highs = months.map((m) => m.high);
  const even = Math.max(...highs) - Math.min(...highs) < EVEN_TEMPERATURE;
  const month = (m: Month) => inSentence(lang, m.index);
  const lines = [
    even
      ? fill(d.temperaturesEven, { city: name, high: fmt.tempWithUnit(average(months, (m) => m.high)), low: fmt.tempWithUnit(average(months, (m) => m.low)) })
      : fill(d.temperatures, { city: name, hot: month(hottest), high: fmt.tempWithUnit(hottest.high), cold: month(coldest), low: fmt.tempWithUnit(coldest.low) }),
    climate.yearRain < RARE_RAIN
      ? fill(d.rainRare, { city: name, year: fmt.rain(climate.yearRain) })
      : fill(d.rain, { wet: month(wettest), wetRain: fmt.rain(wettest.rain), dry: month(driest), dryRain: fmt.rain(driest.rain) }),
    longest.daylight - shortest.daylight < EVEN_DAYLIGHT
      ? fill(d.daylightEven, { hours: fmt.duration(average(months, (m) => m.daylight)) })
      : fill(d.daylight, { long: month(longest), longHours: fmt.duration(longest.daylight), short: month(shortest), shortHours: fmt.duration(shortest.daylight) }),
  ];
  const heads = [d.month, d.day, d.night, d.rainMonth, d.humidity, d.wind, d.daylightShort];
  return `<section aria-labelledby="climate"><h2 id="climate">${esc(fill(d.heading, { city: name }))}</h2>
<p>${lines.map((line) => esc(line)).join(' ')}</p>
${more.length ? `<ul class="notes">${more.map((line) => `<li>${esc(line)}</li>`).join('')}</ul>\n` : ''}<div class="card">${chart(input)}</div>
<div class="table" tabindex="0" role="region" aria-labelledby="climate"><table><thead><tr>${heads.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${months
    .map(
      (m) =>
        `<tr><th scope="row">${esc(monthName(lang, m.index))}</th><td>${esc(fmt.temp(m.high))}</td><td>${esc(fmt.temp(m.low))}</td><td>${esc(fmt.rain(m.rain))}</td><td>${esc(fmt.percent(m.humidity))}</td><td>${esc(fmt.wind(m.wind))}</td><td>${esc(fmt.duration(m.daylight))}</td></tr>`,
    )
    .join('')}</tbody></table></div>
<p class="source">${esc(d.source)}</p></section>
<section aria-labelledby="facts"><h2 id="facts">${esc(fill(d.factsTitle, { city: name }))}</h2>
<dl class="facts"><div><dt>${esc(d.population)}</dt><dd>${esc(fmt.number(city.population))}</dd></div><div><dt>${esc(d.height)}</dt><dd>${esc(fmt.height(climate.height))}</dd></div><div><dt>${esc(d.coordinates)}</dt><dd><bdi dir="ltr">${city.latitude.toFixed(2)}, ${city.longitude.toFixed(2)}</bdi></dd></div></dl></section>`;
}

/** Questions people ask about a town's weather, answered from its usual weather. */
export function climateQuestions({ name, lang, d, fmt, climate }: Input): [string, string][] {
  const { hottest, coldest, wettest } = climate;
  const month = (m: Month) => monthName(lang, m.index);
  const best = [...climate.best]
    .sort((a, b) => a.rain - b.rain)
    .slice(0, BEST_SHOWN)
    .sort((a, b) => a.index - b.index);
  return [
    [
      fill(d.qBest, { city: name }),
      best.length
        ? fill(d.aBest, { months: fmt.list(best.map(month)), high: fmt.tempWithUnit(average(best, (m) => m.high)), rain: fmt.rain(average(best, (m) => m.rain)) })
        : fill(d.aBestNone, { month: month(climate.nearest), high: fmt.tempWithUnit(climate.nearest.high), rain: fmt.rain(climate.nearest.rain) }),
    ],
    [fill(d.qHot, { city: name }), fill(d.aHot, { hot: month(hottest), high: fmt.tempWithUnit(hottest.high), low: fmt.tempWithUnit(hottest.low) })],
    [fill(d.qCold, { city: name }), fill(d.aCold, { cold: month(coldest), high: fmt.tempWithUnit(coldest.high), low: fmt.tempWithUnit(coldest.low) })],
    ...(climate.yearRain < RARE_RAIN ? [] : [[fill(d.qWet, { city: name }), fill(d.aWet, { wet: month(wettest), rain: fmt.rain(wettest.rain), year: fmt.rain(climate.yearRain) })] as [string, string]]),
  ];
}
