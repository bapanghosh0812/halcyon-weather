/**
 * The words of the parts of a page that are the same every day: its title, the
 * usual weather month by month, day length, and the questions about them.
 *
 * Templates hold {placeholders}. A translation may leave one out when its
 * grammar doesn't need it, but never adds one the English text doesn't have.
 * Month names, numbers, units and lists come from Intl, so none are written
 * here. City and month names stand in their dictionary form: write sentences
 * that stay correct without declining them.
 */
export interface ClimateDict {
  /** Page title of a town, at most about 60 characters once filled. */
  title: string;
  /** {city} {place} {hot} {high} {cold} {low}: about 150 characters once filled. */
  description: string;
  /** Title and description of a town's air quality page. */
  airTitle: string;
  airDescription: string;

  /** Shown while the live weather is on its way. */
  loading: string;
  /** {retry} becomes a button. */
  failed: string;
  retry: string;
  /** For browsers without JavaScript. */
  needsScript: string;

  /** Heading of the month-by-month table. */
  heading: string;
  /** {city} {hot} {high} {cold} {low} */
  temperatures: string;
  /** For places whose months hardly differ: {city} {high} {low} */
  temperaturesEven: string;
  /** {wet} {wetRain} {dry} {dryRain} */
  rain: string;
  /** For very dry places: {city} {year} */
  rainRare: string;
  /** {long} {longHours} {short} {shortHours} */
  daylight: string;
  /** Near the equator: {hours} */
  daylightEven: string;
  /** Where the numbers come from. */
  source: string;

  /* Table heads */
  month: string;
  day: string;
  night: string;
  rainMonth: string;
  humidity: string;
  wind: string;
  daylightShort: string;

  /* Facts about the town */
  factsTitle: string;
  population: string;
  height: string;
  coordinates: string;

  /* Questions */
  qBest: string;
  /** {months} {high} {rain} */
  aBest: string;
  /** When no month is both mild and dry: {month} {high} {rain} */
  aBestNone: string;
  qHot: string;
  aHot: string;
  qCold: string;
  aCold: string;
  qWet: string;
  /** {wet} {rain} {year} */
  aWet: string;

  /** The months that bring most of the year's rain; {percent} is written like "78%". */
  rainSeason: string;
  rainEven: string;
  /** Against the average of its state, or of its country. */
  warmerThan: string;
  coolerThan: string;
  wetterThan: string;
  drierThan: string;
  /** {months} is a list, often of a single month. */
  veryHot: string;
  frost: string;
  compareTitle: string;
  yearRain: string;
  distance: string;

  /** Above a state's or country's table of towns: {region} */
  regionHeading: string;
  /** Table heads there: the hottest and the coldest month. */
  hottest: string;
  coldest: string;
  wettest: string;
}
