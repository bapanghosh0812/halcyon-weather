import type { Verdict } from '../../../src/core/insights/activities.ts';
import type { AqiScale } from '../../../src/core/insights/aqi.ts';
import type { OutfitItemId, OutfitMood } from '../../../src/core/insights/outfit.ts';

/** Weather codes as the pages name them: 0 and 1 differ by day and night. */
export type CondKey =
  | '0d'
  | '0n'
  | '1d'
  | '1n'
  | '2'
  | '3'
  | '45'
  | '48'
  | '51'
  | '53'
  | '55'
  | '56'
  | '57'
  | '61'
  | '63'
  | '65'
  | '66'
  | '67'
  | '71'
  | '73'
  | '75'
  | '77'
  | '80'
  | '81'
  | '82'
  | '85'
  | '86'
  | '95'
  | '96'
  | '99'
  | 'x';

/** Every band name across the India, European and US scales. */
export type AqiLabel =
  | 'Good'
  | 'Satisfactory'
  | 'Moderate'
  | 'Poor'
  | 'Very poor'
  | 'Severe'
  | 'Fair'
  | 'Extremely poor'
  | 'Unhealthy for sensitive groups'
  | 'Unhealthy'
  | 'Very unhealthy'
  | 'Hazardous';

export type Tone = 'calm' | 'fair' | 'notable' | 'high' | 'severe';

/** The stretches of the day the clothing advice covers. */
export type PartKey = 'now' | 'morning' | 'afternoon' | 'evening' | 'night' | 'tomorrowMorning' | 'tomorrowAfternoon' | 'tomorrowEvening' | 'tomorrowNight';

/** What can hold back a walk or a run. */
export type PlanLimiter = 'rain' | 'storm' | 'snow' | 'heat' | 'cold' | 'humidity' | 'wind' | 'air' | 'uv' | 'dark' | 'fog';

/**
 * The words of the weather pages in one language. Templates hold {placeholders};
 * a translation may leave out a placeholder it doesn't need, but never adds one
 * the English text doesn't have (a test checks).
 *
 * Numbers, dates, times, units, country names and lists are formatted by Intl,
 * so none of them appear here. Sentences avoid putting a count next to a noun,
 * since plural forms differ between languages.
 */
export interface PageDict {
  /* Every page */
  home: string;
  /** Crumb and heading of the index of places. */
  byCity: string;
  getApp: string;
  /** Footer credits: {openMeteo}, {geonames} and {wikidata} become links. */
  credits: string;
  appName: string;
  /** Footer links to the site pages (English-only pages, named in the reader's language). */
  footAbout: string;
  footPrivacy: string;
  footTerms: string;
  footContact: string;
  /** Heading of the list of the same page in other languages. */
  languages: string;
  /** Offered to visitors whose browser prefers this language: "Read this page in {language}". */
  readIn: string;
  /** Label of the button that hides that offer. */
  close: string;

  /* City page: head and current conditions */
  title: string;
  description: string;
  /** Appended to the description when air quality is known. */
  descAir: string;
  h1: string;
  updated: string;
  feels: string;
  range: string;
  fromStation: string;
  fromModel: string;
  pitchLead: string;
  pitch: string;
  install: string;
  openApp: string;

  /* Air quality */
  airTitle: string;
  /** The air quality page (/aqi/<city>). */
  aqiTitle: string;
  aqiDescription: string;
  aqiH1: string;
  aqiHourly: string;
  pollutantsTitle: string;
  thPollutant: string;
  thLevel: string;
  thGuide: string;
  airIs: string;
  airMain: string;
  airLatest: string;
  airOfficialDay: string;
  airOfficial: string;
  airStation: string;
  airModel: string;
  scales: Record<AqiScale, string>;
  aqi: Record<AqiLabel, string>;
  /** What to do, by how bad the air is. */
  advice: Record<Tone, string>;
  airAhead: string;
  airCleanest: string;
  thWorst: string;
  thCleanest: string;

  /* What to wear */
  wearTitle: string;
  wearNow: string;
  wearLater: string;
  moods: Record<OutfitMood, string>;
  parts: Record<PartKey, string>;
  /** As they'd read inside a sentence; the page capitalises them in lists. */
  items: Record<OutfitItemId, string>;

  /* Walk and run */
  planTitle: string;
  walk: string;
  run: string;
  verdicts: Record<Verdict, string>;
  limiters: Record<PlanLimiter, string>;
  planWhen: string;
  planHeld: string;
  planPoor: string;
  planNone: string;
  nowUntil: string;
  span: string;
  todayWord: string;
  tomorrowWord: string;

  /* Forecast tables and the sun */
  hourly: string;
  tomorrowTitle: string;
  daily: string;
  thTime: string;
  thCond: string;
  thTemp: string;
  thRain: string;
  thDay: string;
  thHighLow: string;
  thUv: string;
  today: string;
  sunTitle: string;
  sun: string;

  /* Questions */
  faqTitle: string;
  qRain: string;
  aRainLikely: string;
  aRainMaybe: string;
  aRainUnlikely: string;
  qTemp: string;
  aTemp: string;
  qAir: string;
  aAir: string;
  aAirNone: string;
  qWear: string;
  aWear: string;
  qWalk: string;

  /* Links to other pages */
  nearby: string;
  /** Heading over links to the air quality pages of nearby towns. */
  nearbyAir: string;
  /** Heading over links to the neighbouring states or regions of the same country. */
  nearbyRegions: string;
  cityWeather: string;

  /* Index, country and region pages */
  indexTitle: string;
  indexDescription: string;
  indexSub: string;
  popular: string;
  countries: string;
  countryTitle: string;
  countryDescription: string;
  countryH1: string;
  regionTitle: string;
  regionDescription: string;
  regionH1: string;
  allIn: string;
  /** The heat, cold and rain watch pages (/weather/heatwave/<country>…). */
  heatH1: string;
  coldH1: string;
  rainH1: string;
  monsoonH1: string;
  seasonTitle: string;
  seasonDescription: string;
  seasonSub: string;
  thPlace: string;
  thToday: string;
  thWeek: string;
  heatCount: string;
  coldCount: string;
  rainCount: string;
  officialNote: string;
  watchTitle: string;

  /* Errors */
  notFoundTitle: string;
  notFound: string;
  unavailable: string;
  openCity: string;

  conditions: Record<CondKey, string>;
}
