import type { Dict } from '../../i18n/en.ts';
import { t } from '../../i18n/active.ts';

/** WMO weather interpretation codes, as used by Open-Meteo. */

export type ConditionKind =
  | 'clear'
  | 'partly'
  | 'cloudy'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'sleet'
  | 'snow'
  | 'storm';

export type IconKey =
  | 'sun'
  | 'moon'
  | 'sun-cloud'
  | 'moon-cloud'
  | 'cloud'
  | 'fog'
  | 'drizzle'
  | 'rain'
  | 'heavy-rain'
  | 'sleet'
  | 'snow'
  | 'storm';

export type CondKey = keyof Dict['cond'];

interface CodeInfo {
  /** The condition's name in the dictionary, by day and by night. */
  day: CondKey;
  night: CondKey;
  kind: ConditionKind;
  /** 0 calm · 1 notable · 2 disruptive · 3 dangerous */
  severity: 0 | 1 | 2 | 3;
  wet: boolean;
}

const CODES: Record<number, CodeInfo> = {
  0: { day: 'sunny', night: 'clear', kind: 'clear', severity: 0, wet: false },
  1: { day: 'mostlySunny', night: 'mostlyClear', kind: 'clear', severity: 0, wet: false },
  2: { day: 'partlyCloudy', night: 'partlyCloudy', kind: 'partly', severity: 0, wet: false },
  3: { day: 'overcast', night: 'overcast', kind: 'cloudy', severity: 0, wet: false },
  45: { day: 'fog', night: 'fog', kind: 'fog', severity: 1, wet: false },
  48: { day: 'freezingFog', night: 'freezingFog', kind: 'fog', severity: 2, wet: false },
  51: { day: 'lightDrizzle', night: 'lightDrizzle', kind: 'drizzle', severity: 0, wet: true },
  53: { day: 'drizzle', night: 'drizzle', kind: 'drizzle', severity: 1, wet: true },
  55: { day: 'heavyDrizzle', night: 'heavyDrizzle', kind: 'drizzle', severity: 1, wet: true },
  56: { day: 'freezingDrizzle', night: 'freezingDrizzle', kind: 'sleet', severity: 2, wet: true },
  57: { day: 'heavyFreezingDrizzle', night: 'heavyFreezingDrizzle', kind: 'sleet', severity: 2, wet: true },
  61: { day: 'lightRain', night: 'lightRain', kind: 'rain', severity: 1, wet: true },
  63: { day: 'rain', night: 'rain', kind: 'rain', severity: 1, wet: true },
  65: { day: 'heavyRain', night: 'heavyRain', kind: 'heavy-rain', severity: 2, wet: true },
  66: { day: 'freezingRain', night: 'freezingRain', kind: 'sleet', severity: 2, wet: true },
  67: { day: 'heavyFreezingRain', night: 'heavyFreezingRain', kind: 'sleet', severity: 3, wet: true },
  71: { day: 'lightSnow', night: 'lightSnow', kind: 'snow', severity: 1, wet: true },
  73: { day: 'snow', night: 'snow', kind: 'snow', severity: 2, wet: true },
  75: { day: 'heavySnow', night: 'heavySnow', kind: 'snow', severity: 3, wet: true },
  77: { day: 'snowGrains', night: 'snowGrains', kind: 'snow', severity: 1, wet: true },
  80: { day: 'lightShowers', night: 'lightShowers', kind: 'rain', severity: 1, wet: true },
  81: { day: 'showers', night: 'showers', kind: 'rain', severity: 1, wet: true },
  82: { day: 'violentShowers', night: 'violentShowers', kind: 'heavy-rain', severity: 3, wet: true },
  85: { day: 'snowShowers', night: 'snowShowers', kind: 'snow', severity: 1, wet: true },
  86: { day: 'heavySnowShowers', night: 'heavySnowShowers', kind: 'snow', severity: 2, wet: true },
  95: { day: 'thunderstorm', night: 'thunderstorm', kind: 'storm', severity: 3, wet: true },
  96: { day: 'thunderHail', night: 'thunderHail', kind: 'storm', severity: 3, wet: true },
  99: { day: 'severeThunderHail', night: 'severeThunderHail', kind: 'storm', severity: 3, wet: true },
};

const UNKNOWN: CodeInfo = { day: 'unsettled', night: 'unsettled', kind: 'cloudy', severity: 0, wet: false };

export function codeInfo(code: number): CodeInfo {
  return CODES[code] ?? UNKNOWN;
}

/** The dictionary key of a condition, for code that words it in another language. */
export function conditionKey(code: number, isDay = true): CondKey {
  const info = codeInfo(code);
  return isDay ? info.day : info.night;
}

/** The condition's name in the active language: "Partly cloudy". */
export function conditionLabel(code: number, isDay = true): string {
  return t().cond[conditionKey(code, isDay)];
}

export function conditionKind(code: number): ConditionKind {
  return codeInfo(code).kind;
}

export function isWet(code: number): boolean {
  return codeInfo(code).wet;
}

export function isStorm(code: number): boolean {
  return code >= 95;
}

export function isSnow(code: number): boolean {
  return codeInfo(code).kind === 'snow';
}

export function iconFor(code: number, isDay = true): IconKey {
  const kind = conditionKind(code);
  switch (kind) {
    case 'clear':
      return code === 1 ? (isDay ? 'sun-cloud' : 'moon-cloud') : isDay ? 'sun' : 'moon';
    case 'partly':
      return isDay ? 'sun-cloud' : 'moon-cloud';
    case 'cloudy':
      return 'cloud';
    default:
      return kind;
  }
}

/** Coarse grouping used to describe how the sky changes over the next hours. */
export type SkyGroup = 'dry-clear' | 'dry-cloudy' | 'fog' | 'wet' | 'snow' | 'storm';

export function skyGroup(code: number): SkyGroup {
  const kind = conditionKind(code);
  if (kind === 'storm') return 'storm';
  if (kind === 'snow') return 'snow';
  if (kind === 'fog') return 'fog';
  if (codeInfo(code).wet) return 'wet';
  if (kind === 'clear' || kind === 'partly') return 'dry-clear';
  return 'dry-cloudy';
}
