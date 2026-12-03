import type { StationWeather } from '../../../shared/station-contract.ts';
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

/** Translates the METAR present-weather group into the closest WMO code, when it matters. */
function codeFromMetar(conditions: string | undefined): number | null {
  if (!conditions) return null;
  if (/TS/.test(conditions)) return 95;
  if (/\+(SH)?RA/.test(conditions)) return 65;
  if (/(SH)?RA/.test(conditions)) return 63;
  if (/DZ/.test(conditions)) return 53;
  if (/SN/.test(conditions)) return 73;
  if (/FG/.test(conditions)) return 45;
  return null;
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
 * Anchors the forecast to reality: replaces "now" with the nearest official
 * station measurement and carries the model's error forward into the next
 * hours, fading it out over six hours (a standard nowcasting correction).
 */
export function applyObservation(forecast: Forecast, obs: StationWeather | null, now: number): { forecast: Forecast; observation: Observation | null } {
  if (!obs || now - obs.observedAt > MAX_AGE_S) return { forecast, observation: null };

  const modelled = modelValueAt(forecast, forecast.hourly.temperature, obs.observedAt) ?? forecast.current.temperature;
  const bias = Math.max(-6, Math.min(6, obs.temperature - modelled));
  const c = forecast.current;
  const temperature = obs.temperature;
  const dewPoint = obs.dewPoint ?? Math.min(temperature, c.dewPoint + bias);
  const humidity = obs.dewPoint !== null ? humidityFrom(temperature, dewPoint) : c.humidity;
  const windSpeed = obs.windSpeed ?? c.windSpeed;
  const windGusts = Math.max(obs.windGusts ?? c.windGusts, windSpeed);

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
    hourly.feelsLike[i] = (hourly.feelsLike[i] ?? 0) + bias * weight;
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
      feelsLike: apparentTemperature(temperature, humidity, windSpeed),
    },
    hourly,
  };

  // Keep today's range consistent with what was actually measured.
  const today = corrected.daily.time.findLastIndex((t) => t <= now);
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
