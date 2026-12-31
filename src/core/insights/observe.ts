import type { StationWeather } from '../../../shared/station-contract.ts';
import { codeInfo } from '../weather/codes.ts';
import { hourAt, hourIndexAt } from '../weather/derive.ts';
import type { Forecast } from '../weather/model.ts';

export interface Observation {
  stationId: string;
  stationName: string;
  distanceKm: number;
  observedAt: number;
  /** Measured minus modelled temperature at observation time (°C). */
  bias: number;
}

const MAX_AGE_S = 100 * 60;
const BLEND_HOURS = 6;
/** A station this much higher or lower (metres) has other weather: a valley airport says little about the hill town above it. */
const MAX_HEIGHT_GAP = 300;
/** Forecasts say how it is now for this long; after that the hour in question is read from the forecast itself. */
const CURRENT_VALID_S = 45 * 60;

/** Relative humidity (%) from temperature and dew point (Magnus formula). */
export function humidityFrom(temperature: number, dewPoint: number): number {
  const a = 17.625;
  const b = 243.04;
  const rh = 100 * (Math.exp((a * dewPoint) / (b + dewPoint)) / Math.exp((a * temperature) / (b + temperature)));
  return Math.max(1, Math.min(100, rh));
}

/** Apparent temperature (Australian BoM / Steadman), the formula behind most "feels like" values. */
export function apparentTemperature(temperature: number, humidity: number, windKmh: number): number {
  const vapour = (humidity / 100) * 6.105 * Math.exp((17.27 * temperature) / (237.7 + temperature));
  return temperature + 0.33 * vapour - 0.7 * (windKmh / 3.6) - 4;
}

const byForce = (group: string, light: number, moderate: number, heavy: number) => (group.startsWith('-') ? light : group.startsWith('+') ? heavy : moderate);

/** One METAR weather group ("-SHRA", "FZFG") as the closest WMO code; null when it says nothing about the weather over the station. */
function codeOfGroup(group: string): number | null {
  // In the vicinity, not here; and shallow or patchy fog, which leaves the sky and the view clear.
  if (/^[+-]?VC/.test(group) || /^(MI|BC|PR)FG/.test(group)) return null;
  if (group.includes('TS')) return /GR|GS/.test(group) ? 96 : 95;
  if (/FZ.*RA/.test(group)) return byForce(group, 66, 67, 67);
  if (/FZ.*DZ/.test(group)) return byForce(group, 56, 57, 57);
  if (/SH.*RA/.test(group)) return byForce(group, 80, 81, 82);
  if (group.includes('RA')) return byForce(group, 61, 63, 65);
  if (group.includes('DZ')) return byForce(group, 51, 53, 55);
  if (/^(BL|DR)SN/.test(group)) return null;
  if (/SH.*SN/.test(group)) return byForce(group, 85, 85, 86);
  if (group.includes('SN')) return byForce(group, 71, 73, 75);
  if (/SG|PL|IC/.test(group)) return 77;
  if (group === 'FZFG') return 48;
  return group === 'FG' ? 45 : null;
}

/** What a station's present-weather report means as a WMO code: its most serious group. */
export function codeFromMetar(conditions: string | undefined): number | null {
  let best: number | null = null;
  for (const group of (conditions ?? '').toUpperCase().split(/\s+/)) {
    const code = group ? codeOfGroup(group) : null;
    if (code !== null && (best === null || codeInfo(code).severity > codeInfo(best).severity)) best = code;
  }
  return best;
}

function modelValueAt(forecast: Forecast, series: number[], t: number): number | null {
  const { time } = forecast.hourly;
  for (let i = 0; i < time.length - 1; i++) {
    const t0 = time[i] ?? 0;
    const t1 = time[i + 1] ?? 0;
    if (t >= t0 && t <= t1) {
      const v0 = series[i] ?? 0;
      const v1 = series[i + 1] ?? 0;
      return v0 + ((t - t0) / (t1 - t0 || 1)) * (v1 - v0);
    }
  }
  return null;
}

/**
 * A forecast that was saved a while ago (offline, or the service is down) still
 * says what was "current" back then. Reads the present hour from it instead.
 */
export function atPresent(forecast: Forecast, now: number): Forecast {
  if (Math.abs(now - forecast.current.time) <= CURRENT_VALID_S) return forecast;
  const hour = hourAt(forecast, hourIndexAt(forecast, now));
  const between = (series: number[], fallback: number) => modelValueAt(forecast, series, now) ?? fallback;
  const { index: _index, precipProbability: _chance, ...rest } = hour;
  return { ...forecast, current: { ...rest, time: now, temperature: between(forecast.hourly.temperature, hour.temperature), feelsLike: between(forecast.hourly.feelsLike, hour.feelsLike) } };
}

/**
 * Anchors the forecast to reality: replaces "now" with the nearest official
 * station measurement and carries the model's error forward into the next
 * hours, fading it out over six hours (a standard nowcasting correction).
 */
export function applyObservation(forecast: Forecast, obs: StationWeather | null, now: number): { forecast: Forecast; observation: Observation | null } {
  if (!obs || now - obs.observedAt > MAX_AGE_S) return { forecast, observation: null };
  if (typeof obs.elevation === 'number' && Math.abs(obs.elevation - forecast.elevation) > MAX_HEIGHT_GAP) return { forecast, observation: null };

  const modelled = modelValueAt(forecast, forecast.hourly.temperature, obs.observedAt) ?? forecast.current.temperature;
  const bias = Math.max(-6, Math.min(6, obs.temperature - modelled));
  const c = forecast.current;
  const temperature = obs.temperature;
  const dewPoint = obs.dewPoint ?? Math.min(temperature, c.dewPoint + bias);
  const humidity = obs.dewPoint !== null ? humidityFrom(temperature, dewPoint) : c.humidity;
  const windSpeed = obs.windSpeed ?? c.windSpeed;
  const windGusts = Math.max(obs.windGusts ?? c.windGusts, windSpeed);
  // The forecast's own "feels like" counts the sunshine too; the measurement moves it by what changed.
  const feelsBias = apparentTemperature(temperature, humidity, windSpeed) - apparentTemperature(c.temperature, c.humidity, c.windSpeed);

  // Haze, mist or fog the model missed: carry the measured visibility forward the same way,
  // as a ratio (visibility varies by orders of magnitude). Reports of 9 km or more mean
  // "good visibility" (airports cap at 10 km), so they never pull the forecast down.
  const modelVisibility = modelValueAt(forecast, forecast.hourly.visibility, obs.observedAt);
  const visibilityRatio =
    obs.visibility !== null && obs.visibility < 9000 && modelVisibility !== null && modelVisibility > obs.visibility
      ? Math.max(0.02, obs.visibility / modelVisibility)
      : 1;

  const hourly = {
    ...forecast.hourly,
    temperature: [...forecast.hourly.temperature],
    feelsLike: [...forecast.hourly.feelsLike],
    visibility: [...forecast.hourly.visibility],
  };
  hourly.time.forEach((t, i) => {
    const ahead = (t - now) / 3600;
    if (ahead < -1 || ahead > BLEND_HOURS) return;
    const weight = Math.max(0, 1 - Math.max(0, ahead) / BLEND_HOURS);
    hourly.temperature[i] = (hourly.temperature[i] ?? 0) + bias * weight;
    hourly.feelsLike[i] = (hourly.feelsLike[i] ?? 0) + feelsBias * weight;
    if (visibilityRatio < 1) hourly.visibility[i] = Math.round((hourly.visibility[i] ?? 0) * visibilityRatio ** weight);
  });

  const corrected: Forecast = {
    ...forecast,
    current: {
      ...c,
      temperature,
      dewPoint,
      humidity,
      windSpeed,
      windGusts,
      windDirection: obs.windDirection ?? c.windDirection,
      visibility: obs.visibility ?? c.visibility,
      pressure: obs.pressure ?? c.pressure,
      weatherCode: codeFromMetar(obs.conditions) ?? c.weatherCode,
      feelsLike: c.feelsLike + feelsBias,
    },
    hourly,
  };

  // Keep today's range consistent with what was actually measured.
  // (A plain loop: phones with a browser from before 2022 have no findLastIndex.)
  let today = -1;
  corrected.daily.time.forEach((t, i) => {
    if (t <= now) today = i;
  });
  if (today >= 0) {
    const daily = { ...corrected.daily, tempMax: [...corrected.daily.tempMax], tempMin: [...corrected.daily.tempMin] };
    daily.tempMax[today] = Math.max(daily.tempMax[today] ?? temperature, temperature);
    daily.tempMin[today] = Math.min(daily.tempMin[today] ?? temperature, temperature);
    corrected.daily = daily;
  }

  return {
    forecast: corrected,
    observation: { stationId: obs.id, stationName: obs.name, distanceKm: obs.distanceKm, observedAt: obs.observedAt, bias },
  };
}
