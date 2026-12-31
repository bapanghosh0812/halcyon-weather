import { CLIMATE_CELLS, CLIMATE_PLACES } from '../../shared/climate-data.js';

/**
 * The usual weather of a town, month by month: averages of weather stations
 * for 1961 to 1990 on a grid of about 18 km (CRU CL 2.0), moved to the town's
 * own height (air cools by about 6.5 °C per kilometre). Built into the pages,
 * never asked for live.
 */

export interface Month {
  /** 0 = January. */
  index: number;
  /** Usual day and night temperatures, °C. */
  high: number;
  low: number;
  /** Rain and melted snow in the whole month, mm. */
  rain: number;
  /** Percent. */
  humidity: number;
  /** km/h */
  wind: number;
  /** Seconds of daylight in the middle of the month. */
  daylight: number;
}

export interface Climate {
  /** Metres above sea level. */
  height: number;
  months: Month[];
  hottest: Month;
  coldest: Month;
  wettest: Month;
  driest: Month;
  longest: Month;
  shortest: Month;
  /** mm in a year. */
  yearRain: number;
  /** Months that are mild and mostly dry, in calendar order; empty when there are none. */
  best: Month[];
  /** The month that comes closest to mild and dry. */
  nearest: Month;
}

const LAPSE_PER_METRE = 0.0065;
/** Beyond this the grid cell says too little about the town (a valley under a high range). */
const MAX_HEIGHT_GAP = 1800;

/** Seconds between sunrise and sunset on a day of the year (sun's upper edge, usual refraction). */
export function dayLength(latitude: number, dayOfYear: number): number {
  const rad = Math.PI / 180;
  const declination = Math.asin(0.39779 * Math.cos((0.98565 * (dayOfYear + 10) + 1.914 * Math.sin(0.98565 * (dayOfYear - 2) * rad)) * rad)) * -1;
  const cos = (Math.sin(-0.833 * rad) - Math.sin(latitude * rad) * Math.sin(declination)) / (Math.cos(latitude * rad) * Math.cos(declination));
  if (cos <= -1) return 86_400;
  if (cos >= 1) return 0;
  return (2 * Math.acos(cos) * 86_400) / (2 * Math.PI);
}

const MID_MONTH = [15, 46, 75, 105, 135, 166, 196, 227, 258, 288, 319, 349];

/** How far a month is from pleasant: 0 when days are 18 to 28 °C and little rain falls. */
const discomfort = (m: Month) => Math.max(0, m.high - 28) + Math.max(0, 18 - m.high) + Math.max(0, m.rain - 60) / 15;

const by = (months: Month[], score: (m: Month) => number) => months.reduce((a, b) => (score(b) > score(a) ? b : a));

export function climateOf(place: { id: number; latitude: number }): Climate | null {
  const entry = CLIMATE_PLACES[String(place.id)];
  const cell = entry ? CLIMATE_CELLS[entry[0]] : undefined;
  if (!entry || !cell) return null;
  const height = entry[1];
  const gap = (cell[0] as number) - height;
  if (Math.abs(gap) > MAX_HEIGHT_GAP) return null;
  const shift = gap * LAPSE_PER_METRE;
  const at = (series: number, month: number) => (cell[1 + series * 12 + month] as number) / 10;
  const months: Month[] = MID_MONTH.map((day, i) => ({
    index: i,
    high: at(0, i) + at(1, i) / 2 + shift,
    low: at(0, i) - at(1, i) / 2 + shift,
    rain: Math.max(0, at(2, i)),
    humidity: at(3, i),
    wind: at(4, i) * 3.6,
    daylight: dayLength(place.latitude, day),
  }));
  return {
    height,
    months,
    hottest: by(months, (m) => m.high),
    coldest: by(months, (m) => -m.low),
    wettest: by(months, (m) => m.rain),
    driest: by(months, (m) => -m.rain),
    longest: by(months, (m) => m.daylight),
    shortest: by(months, (m) => -m.daylight),
    yearRain: months.reduce((sum, m) => sum + m.rain, 0),
    best: months.filter((m) => discomfort(m) === 0),
    nearest: by(months, (m) => -discomfort(m)),
  };
}
