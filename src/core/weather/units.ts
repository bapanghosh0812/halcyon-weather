import { leftToRight, num, t } from '../../i18n/active.ts';
export type TemperatureUnit = 'c' | 'f';
export type WindUnit = 'kmh' | 'mph' | 'ms' | 'kn';
export type PrecipUnit = 'mm' | 'in';
export type PressureUnit = 'hpa' | 'inhg' | 'mmhg';
export type DistanceUnit = 'km' | 'mi';
export type TimeFormat = '12h' | '24h';

export interface UnitPrefs {
  temperature: TemperatureUnit;
  wind: WindUnit;
  precipitation: PrecipUnit;
  pressure: PressureUnit;
  distance: DistanceUnit;
  timeFormat: TimeFormat;
}

export const UNIT_LABELS = {
  temperature: { c: '°C', f: '°F' },
  wind: { kmh: 'km/h', mph: 'mph', ms: 'm/s', kn: 'kn' },
  precipitation: { mm: 'mm', in: 'in' },
  pressure: { hpa: 'hPa', inhg: 'inHg', mmhg: 'mmHg' },
  distance: { km: 'km', mi: 'mi' },
} as const;

const IMPERIAL_REGIONS = new Set(['US', 'LR', 'MM', 'PR', 'GU', 'VI', 'AS', 'MP', 'BS', 'BZ', 'KY', 'PW', 'FM', 'MH']);

/** Sensible defaults from the browser locale, e.g. en-US → °F/mph, en-GB → °C/mph. */
export function defaultUnits(locale: string = typeof navigator !== 'undefined' ? navigator.language : 'en-GB'): UnitPrefs {
  const region = (locale.split('-')[1] ?? '').toUpperCase();
  const imperial = IMPERIAL_REGIONS.has(region);
  const british = region === 'GB';
  let hour12 = !['GB', 'DE', 'FR', 'ES', 'IT', 'NL', 'RU', 'JP', 'BR', 'SE', 'NO', 'DK', 'FI', 'PL'].includes(region);
  try {
    hour12 = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? hour12;
  } catch {
    /* keep heuristic */
  }
  return {
    temperature: imperial ? 'f' : 'c',
    wind: imperial || british ? 'mph' : 'kmh',
    precipitation: imperial ? 'in' : 'mm',
    pressure: imperial ? 'inhg' : 'hpa',
    distance: imperial || british ? 'mi' : 'km',
    timeFormat: hour12 ? '12h' : '24h',
  };
}

export const convert = {
  temperature: (celsius: number, unit: TemperatureUnit) => (unit === 'f' ? celsius * 1.8 + 32 : celsius),
  /** Differences (e.g. "3° warmer") scale without the +32 offset. */
  temperatureDelta: (celsius: number, unit: TemperatureUnit) => (unit === 'f' ? celsius * 1.8 : celsius),
  wind: (kmh: number, unit: WindUnit) => {
    switch (unit) {
      case 'mph':
        return kmh / 1.609344;
      case 'ms':
        return kmh / 3.6;
      case 'kn':
        return kmh / 1.852;
      default:
        return kmh;
    }
  },
  precipitation: (mm: number, unit: PrecipUnit) => (unit === 'in' ? mm / 25.4 : mm),
  pressure: (hpa: number, unit: PressureUnit) => {
    if (unit === 'inhg') return hpa * 0.0295299830714;
    if (unit === 'mmhg') return hpa * 0.750061683;
    return hpa;
  },
  /** Metres → km / mi. */
  distance: (metres: number, unit: DistanceUnit) => (unit === 'mi' ? metres / 1609.344 : metres / 1000),
};

export function round(value: number, decimals = 0): number {
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function fmtTemp(celsius: number, unit: TemperatureUnit): string {
  return leftToRight(`${round(convert.temperature(celsius, unit))}°`);
}

export function fmtTempDelta(celsius: number, unit: TemperatureUnit): string {
  return leftToRight(`${round(Math.abs(convert.temperatureDelta(celsius, unit)))}°`);
}

/** A unit's symbol in the active language ("km/h", or "км/ч" in Russian). */
export function unitLabel(unit: WindUnit | PrecipUnit | PressureUnit | DistanceUnit): string {
  return t().units[unit];
}

const amount = (value: number, decimals: number, unit: WindUnit | PrecipUnit | PressureUnit | DistanceUnit) => `${num(round(value, decimals), decimals)} ${unitLabel(unit)}`;

export function fmtWind(kmh: number, unit: WindUnit): string {
  // Negative: the source gave no figure.
  if (kmh < 0) return '—';
  return amount(convert.wind(kmh, unit), unit === 'ms' ? 1 : 0, unit);
}

export function fmtPrecip(mm: number, unit: PrecipUnit): string {
  if (mm <= 0) return amount(0, 0, unit);
  const value = convert.precipitation(mm, unit);
  const decimals = unit === 'in' ? 2 : value < 10 ? 1 : 0;
  return amount(value, decimals, unit);
}

export function fmtPressure(hpa: number, unit: PressureUnit): string {
  return amount(convert.pressure(hpa, unit), unit === 'inhg' ? 2 : 0, unit);
}

export function fmtDistance(metres: number, unit: DistanceUnit): string {
  if (metres < 0) return '—';
  const value = convert.distance(metres, unit);
  return amount(value, value < 10 ? 1 : 0, unit);
}
