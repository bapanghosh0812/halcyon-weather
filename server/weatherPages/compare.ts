import { CITIES } from '../../shared/cities.ts';
import { citiesInRegion, cityName, cityPath, countryName, distanceKm, regionName, type City } from './catalog.ts';
import { climateOf, type Climate, type Month } from './climate.ts';
import { monthName } from './climateSections.ts';
import type { PageFormat } from './format.ts';
import type { ClimateDict } from './i18n/climate/types.ts';
import { escapeHtml as esc, fill } from './i18n/text.ts';
import type { Lang } from '../../shared/langs.ts';

/**
 * What sets a town apart from the places around it, worked out from the usual
 * weather of all of them: its rainy season, how it differs from its state, and
 * a table with its neighbours. True for this town only, and part of the file,
 * so readers and search engines have it without any script.
 */

interface Average {
  temperature: number;
  rain: number;
}

const yearly = (c: Climate): Average => ({ temperature: c.months.reduce((sum, m) => sum + (m.high + m.low) / 2, 0) / 12, rain: c.yearRain });

/** Too few towns say little about a state. */
const ENOUGH_TOWNS = 8;
const averages = new Map<string, Average | null>();

function averageOf(key: string, towns: () => City[]): Average | null {
  let known = averages.get(key);
  if (known === undefined) {
    const all = towns().flatMap((c) => {
      const climate = climateOf(c);
      return climate ? [yearly(climate)] : [];
    });
    known = all.length < ENOUGH_TOWNS ? null : { temperature: all.reduce((s, a) => s + a.temperature, 0) / all.length, rain: all.reduce((s, a) => s + a.rain, 0) / all.length };
    averages.set(key, known);
  }
  return known;
}

/** Differences smaller than these are not worth a sentence (°C, share of the rain). */
const TEMPERATURE_GAP = 0.8;
const RAIN_GAP = 0.1;
/** A year with less rain than this has no rainy season to speak of (mm). */
const DRY_YEAR = 120;
const HOT = 35;

/** The shortest run of months with 70% of the year's rain, when it is a season (up to six months); "even" when no month stands out. */
export function rainSeason({ months, yearRain, wettest, driest }: Climate): { from: Month; to: Month; share: number } | 'even' | null {
  if (yearRain < DRY_YEAR) return null;
  if (wettest.rain < driest.rain * 2.5) return 'even';
  for (let length = 2; length <= 6; length += 1) {
    let best = { start: 0, sum: 0 };
    for (let start = 0; start < 12; start += 1) {
      let sum = 0;
      for (let k = 0; k < length; k += 1) sum += (months[(start + k) % 12] as Month).rain;
      if (sum > best.sum) best = { start, sum };
    }
    if (best.sum >= yearRain * 0.7) return { from: months[best.start] as Month, to: months[(best.start + length - 1) % 12] as Month, share: best.sum / yearRain };
  }
  return null;
}

/** Months in the order they are lived through: a winter reads "November, December, January", not "January, November, December". */
export function inSeason(months: Month[]): Month[] {
  const has = new Set(months.map((m) => m.index));
  const start = months.find((m) => !has.has((m.index + 11) % 12));
  return start ? [...months].sort((a, b) => ((a.index - start.index + 12) % 12) - ((b.index - start.index + 12) % 12)) : months;
}

interface Input {
  city: City;
  name: string;
  lang: Lang;
  d: ClimateDict;
  fmt: PageFormat;
  climate: Climate;
}

/** Sentences about this town that hold for no other. */
export function townSentences({ city, name, lang, d, fmt, climate }: Input): string[] {
  const month = (m: Month) => (lang === 'vi' ? monthName(lang, m.index).toLocaleLowerCase('vi') : monthName(lang, m.index));
  const out: string[] = [];
  const season = rainSeason(climate);
  if (season === 'even') out.push(fill(d.rainEven, { dryRain: fmt.rain(climate.driest.rain), wetRain: fmt.rain(climate.wettest.rain) }));
  else if (season) out.push(fill(d.rainSeason, { from: month(season.from), to: month(season.to), percent: fmt.percent(season.share * 100) }));

  const hot = climate.months.filter((m) => Math.round(m.high) >= HOT);
  if (hot.length && hot.length <= 6) out.push(fill(d.veryHot, { limit: fmt.tempWithUnit(HOT), months: fmt.list(inSeason(hot).map(month)) }));
  const cold = climate.months.filter((m) => Math.round(m.low) < 0);
  if (cold.length && cold.length <= 8) out.push(fill(d.frost, { months: fmt.list(inSeason(cold).map(month)) }));

  const region = city.regionIndex >= 0 ? regionName(city.regionIndex, lang) : '';
  const area =
    region && region !== name
      ? { label: region, average: averageOf(`r${city.regionIndex}`, () => citiesInRegion(city.regionIndex)) }
      : { label: countryName(city.countryCode, lang), average: averageOf(`c${city.countryCode}`, () => CITIES.filter((c) => c.countryCode === city.countryCode)) };
  if (area.average && area.label !== name) {
    const own = yearly(climate);
    const warmer = own.temperature - area.average.temperature;
    if (Math.abs(warmer) >= TEMPERATURE_GAP) out.push(fill(warmer > 0 ? d.warmerThan : d.coolerThan, { region: area.label, delta: fmt.tempDelta(Math.abs(warmer)) }));
    const wetter = area.average.rain > DRY_YEAR ? own.rain / area.average.rain - 1 : 0;
    if (Math.abs(wetter) >= RAIN_GAP && wetter <= 1) out.push(fill(wetter > 0 ? d.wetterThan : d.drierThan, { region: area.label, percent: fmt.percent(Math.abs(wetter) * 100) }));
  }
  return out;
}

/** The town beside its neighbours: usual heat, cold and rain, and how far they are. */
export function compareTable({ city, name, lang, d, fmt, climate }: Input, nearby: readonly City[], placeWord: string): string {
  // Suburbs in the same spot of the climate grid have the same numbers; a row for each would say nothing.
  const numbers = (c: Climate) => [c.hottest.high, c.coldest.low, c.yearRain].map(Math.round).join();
  const known = new Set([numbers(climate)]);
  const others = nearby
    .flatMap((c) => {
      const usual = climateOf(c);
      if (!usual || known.has(numbers(usual))) return [];
      known.add(numbers(usual));
      return [{ c, usual, km: distanceKm(city, c) }];
    })
    .slice(0, 7);
  if (others.length < 2) return '';
  const extreme = (m: Month, celsius: number) => `${esc(monthName(lang, m.index))} <span class="muted">${esc(fmt.tempWithUnit(celsius))}</span>`;
  const row = (head: string, usual: Climate, km: number | null) =>
    `<tr><th scope="row">${head}</th><td>${km === null ? '–' : esc(fmt.distance(km))}</td><td>${extreme(usual.hottest, usual.hottest.high)}</td><td>${extreme(usual.coldest, usual.coldest.low)}</td><td>${esc(fmt.rain(usual.yearRain))}</td></tr>`;
  const heads = [placeWord, d.distance, d.hottest, d.coldest, d.yearRain];
  return `<section aria-labelledby="compare"><h2 id="compare">${esc(fill(d.compareTitle, { city: name }))}</h2><div class="table" tabindex="0" role="region" aria-labelledby="compare"><table><thead><tr>${heads.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${row(esc(name), climate, null)}${others.map(({ c, usual, km }) => row(`<a href="${esc(cityPath(c, lang))}">${esc(cityName(c, lang))}</a>`, usual, km)).join('')}</tbody></table></div></section>`;
}
