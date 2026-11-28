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

interface CodeInfo {
  day: string;
  night: string;
  kind: ConditionKind;
  /** 0 calm · 1 notable · 2 disruptive · 3 dangerous */
  severity: 0 | 1 | 2 | 3;
  wet: boolean;
}

const CODES: Record<number, CodeInfo> = {
  0: { day: 'Sunny', night: 'Clear', kind: 'clear', severity: 0, wet: false },
  1: { day: 'Mostly sunny', night: 'Mostly clear', kind: 'clear', severity: 0, wet: false },
  2: { day: 'Partly cloudy', night: 'Partly cloudy', kind: 'partly', severity: 0, wet: false },
  3: { day: 'Overcast', night: 'Overcast', kind: 'cloudy', severity: 0, wet: false },
  45: { day: 'Fog', night: 'Fog', kind: 'fog', severity: 1, wet: false },
  48: { day: 'Freezing fog', night: 'Freezing fog', kind: 'fog', severity: 2, wet: false },
  51: { day: 'Light drizzle', night: 'Light drizzle', kind: 'drizzle', severity: 0, wet: true },
  53: { day: 'Drizzle', night: 'Drizzle', kind: 'drizzle', severity: 1, wet: true },
  55: { day: 'Heavy drizzle', night: 'Heavy drizzle', kind: 'drizzle', severity: 1, wet: true },
  56: { day: 'Freezing drizzle', night: 'Freezing drizzle', kind: 'sleet', severity: 2, wet: true },
  57: { day: 'Heavy freezing drizzle', night: 'Heavy freezing drizzle', kind: 'sleet', severity: 2, wet: true },
  61: { day: 'Light rain', night: 'Light rain', kind: 'rain', severity: 1, wet: true },
  63: { day: 'Rain', night: 'Rain', kind: 'rain', severity: 1, wet: true },
  65: { day: 'Heavy rain', night: 'Heavy rain', kind: 'heavy-rain', severity: 2, wet: true },
  66: { day: 'Freezing rain', night: 'Freezing rain', kind: 'sleet', severity: 2, wet: true },
  67: { day: 'Heavy freezing rain', night: 'Heavy freezing rain', kind: 'sleet', severity: 3, wet: true },
  71: { day: 'Light snow', night: 'Light snow', kind: 'snow', severity: 1, wet: true },
  73: { day: 'Snow', night: 'Snow', kind: 'snow', severity: 2, wet: true },
  75: { day: 'Heavy snow', night: 'Heavy snow', kind: 'snow', severity: 3, wet: true },
  77: { day: 'Snow grains', night: 'Snow grains', kind: 'snow', severity: 1, wet: true },
  80: { day: 'Light showers', night: 'Light showers', kind: 'rain', severity: 1, wet: true },
  81: { day: 'Showers', night: 'Showers', kind: 'rain', severity: 1, wet: true },
  82: { day: 'Violent showers', night: 'Violent showers', kind: 'heavy-rain', severity: 3, wet: true },
  85: { day: 'Snow showers', night: 'Snow showers', kind: 'snow', severity: 1, wet: true },
  86: { day: 'Heavy snow showers', night: 'Heavy snow showers', kind: 'snow', severity: 2, wet: true },
  95: { day: 'Thunderstorm', night: 'Thunderstorm', kind: 'storm', severity: 3, wet: true },
  96: { day: 'Thunderstorm with hail', night: 'Thunderstorm with hail', kind: 'storm', severity: 3, wet: true },
  99: { day: 'Severe thunderstorm with hail', night: 'Severe thunderstorm with hail', kind: 'storm', severity: 3, wet: true },
};

const UNKNOWN: CodeInfo = { day: 'Unsettled', night: 'Unsettled', kind: 'cloudy', severity: 0, wet: false };

export function codeInfo(code: number): CodeInfo {
  return CODES[code] ?? UNKNOWN;
}

export function conditionLabel(code: number, isDay = true): string {
  const info = codeInfo(code);
  return isDay ? info.day : info.night;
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
