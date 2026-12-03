import { describe, expect, it } from 'vitest';
import type { AirQuality } from '../weather/model.ts';
import { createClock } from '../weather/time.ts';
import { resolveAqi } from './aqi.ts';
import { forecastAqi } from './aqiForecast.ts';

// 2 Dec 2026, 00:00 in Kolkata.
const MIDNIGHT = Date.UTC(2026, 11, 1, 18, 30) / 1000;
const NOW = MIDNIGHT + 9 * 3600 + 600; // 9:10 AM
const clock = createClock('Asia/Kolkata', '12h');

/** 24 past hours and 96 forecast hours; US AQI follows `usAt`, PM2.5 follows `pmAt`. */
function air(usAt: (hour: number) => number, pmAt: (hour: number) => number = () => 40): AirQuality {
  const time = Array.from({ length: 120 }, (_, i) => MIDNIGHT - 15 * 3600 + i * 3600);
  const hourOf = (t: number) => Math.round((t - MIDNIGHT) / 3600);
  return {
    fetchedAt: 0,
    usAqi: usAt(9),
    europeanAqi: 40,
    pollutants: { pm2_5: pmAt(9), pm10: 60, ozone: 50, nitrogenDioxide: 10, sulphurDioxide: 5, carbonMonoxide: 300, dust: 0 },
    pollen: null,
    hourly: {
      time,
      usAqi: time.map((t) => usAt(hourOf(t))),
      europeanAqi: time.map(() => 40),
      pm2_5: time.map((t) => pmAt(hourOf(t))),
      pm10: time.map(() => 60),
      no2: time.map(() => 10),
      so2: time.map(() => 5),
      o3: time.map(() => 50),
      co: time.map(() => 300),
    },
  };
}

describe('air quality forecast', () => {
  it('runs hour by hour from now on the place’s scale', () => {
    const forecast = forecastAqi(air((h) => 60 + (h % 24 >= 18 ? 60 : 0)), 'us', NOW, null, clock);
    expect(forecast).not.toBeNull();
    expect(forecast!.points[0]!.time).toBe(MIDNIGHT + 9 * 3600);
    expect(forecast!.points.length).toBeGreaterThanOrEqual(80);
    expect(forecast!.points[0]).toMatchObject({ value: 60, label: 'Moderate' });
    expect(forecast!.adjusted).toBe(false);
  });

  it('finds the worst evening hours and the cleanest daytime window', () => {
    const forecast = forecastAqi(air((h) => (h % 24 >= 18 ? 160 : h % 24 >= 13 && h % 24 <= 15 ? 35 : 80)), 'us', NOW, null, clock)!;
    expect(forecast.peak?.value).toBe(160);
    expect(clock.hourOfDay(forecast.peak!.time)).toBe(18);
    expect(forecast.cleanest).toMatchObject({ value: 35 });
    expect(clock.hourOfDay(forecast.cleanest!.start)).toBe(13);
  });

  it('groups days with each day’s peak', () => {
    const forecast = forecastAqi(air((h) => 50 + Math.floor(h / 24) * 20), 'us', NOW, null, clock)!;
    expect(forecast.days.map((d) => d.key)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05']);
    expect(forecast.days[1]!.peak.value).toBe(70);
  });

  it('starts from the official reading when one exists, and eases the correction', () => {
    const model = air(() => 80, () => 40);
    const official = { name: 'Womens College', distanceKm: 3, observedAt: NOW - 1800, aqi: 150, dominant: 'PM2.5' };
    const reading = resolveAqi(model, 'in', NOW, null, official);
    const forecast = forecastAqi(model, 'in', NOW, reading, clock)!;
    expect(forecast.adjusted).toBe(true);
    expect(forecast.points[0]!.value).toBeGreaterThanOrEqual(145);
    const dayAhead = forecast.points.find((p) => p.time - NOW >= 24 * 3600)!;
    expect(dayAhead.value).toBeLessThan(forecast.points[0]!.value);
    expect(dayAhead.value).toBeGreaterThan(67);
  });

  it('needs data', () => {
    expect(forecastAqi(null, 'us', NOW, null, clock)).toBeNull();
  });
});
