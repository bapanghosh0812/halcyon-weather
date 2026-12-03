import { afterEach, describe, expect, it, vi } from 'vitest';
import { metarReports, nearestMetar, nearestWaqi } from '../../../netlify/lib/station.ts';
import type { AirQuality } from '../weather/model.ts';
import { bandPosition, indiaAqi, indiaSubIndex, resolveAqi, scaleForCountry, usIndexToConcentration } from './aqi.ts';
import { apparentTemperature, applyObservation, humidityFrom } from './observe.ts';
import { FIXTURE_NOW, makeForecast } from '@/test/fixtures.ts';

function airWith(pm25: number, pm10: number): AirQuality {
  const time = Array.from({ length: 48 }, (_, i) => FIXTURE_NOW - (36 - i) * 3600);
  const flat = (v: number) => time.map(() => v);
  return {
    fetchedAt: 0,
    usAqi: 154,
    europeanAqi: 55,
    pollutants: { pm2_5: pm25, pm10, ozone: 60, nitrogenDioxide: 10, sulphurDioxide: 8, carbonMonoxide: 400, dust: 1 },
    pollen: null,
    hourly: { time, usAqi: flat(154), pm2_5: flat(pm25), pm10: flat(pm10), no2: flat(10), so2: flat(8), o3: flat(60), co: flat(400) },
  };
}

describe('regional air-quality index', () => {
  it('picks the index people use locally', () => {
    expect(scaleForCountry('IN')).toBe('in');
    expect(scaleForCountry('DE')).toBe('eu');
    expect(scaleForCountry('US')).toBe('us');
    expect(scaleForCountry(undefined)).toBe('us');
  });

  it('computes India’s CPCB index from 24-hour means (Kolkata case: PM2.5 55 µg/m³ is Satisfactory)', () => {
    expect(indiaSubIndex('pm2_5', 55)).toBe(92);
    const result = indiaAqi(airWith(55, 60), FIXTURE_NOW);
    expect(result?.dominant).toBe('PM2.5');
    expect(result?.value).toBe(92);
    const reading = resolveAqi(airWith(55, 60), 'in', FIXTURE_NOW, null);
    expect(reading).toMatchObject({ label: 'Satisfactory', source: 'model', scaleName: 'India AQI (CPCB)' });
  });

  it('places a reading inside its band', () => {
    expect(bandPosition('in', 150)).toBeCloseTo(0.5);
    expect(bandPosition('in', 101)).toBeCloseTo(0.01);
    expect(bandPosition('us', 25)).toBeCloseTo(0.5);
    expect(bandPosition('in', 450)).toBeCloseTo(0.5);
    expect(bandPosition('eu', 400)).toBe(1);
  });

  it('prefers a nearby monitoring station and converts it to the local scale', () => {
    expect(usIndexToConcentration('pm25', 154)).toBeCloseTo(61.3, 1);
    expect(usIndexToConcentration('pm25', 164)).toBeCloseTo(80.7, 1);
    const station = { name: 'Rabindra Bharati University', distanceKm: 4, observedAt: FIXTURE_NOW - 600, usAqi: 154, dominant: 'pm25', pm25Index: 154, pm10Index: 60 };
    const reading = resolveAqi(airWith(20, 30), 'in', FIXTURE_NOW, station);
    expect(reading).toMatchObject({ source: 'station', label: 'Moderate', dominant: 'PM2.5' });
    expect(reading?.station?.name).toBe('Rabindra Bharati University');
  });
});

describe('station correction', () => {
  it('replaces "now" with the measurement and fades the error over six hours', () => {
    const forecast = makeForecast();
    const obs = { id: 'VECC', name: 'Kolkata/Bose Intl', distanceKm: 8, observedAt: FIXTURE_NOW - 900, temperature: 33, dewPoint: 18, windSpeed: 7, windDirection: 10, windGusts: null, visibility: 3500, pressure: 1017 };
    const { forecast: corrected, observation } = applyObservation(forecast, obs, FIXTURE_NOW);
    expect(corrected.current.temperature).toBe(33);
    expect(corrected.current.visibility).toBe(3500);
    expect(observation?.bias).toBeGreaterThan(0);
    const later = corrected.hourly.temperature[37 + 3]! - forecast.hourly.temperature[37 + 3]!;
    const beyond = corrected.hourly.temperature[37 + 8]! - forecast.hourly.temperature[37 + 8]!;
    expect(later).toBeGreaterThan(0);
    expect(later).toBeLessThan(observation!.bias);
    expect(beyond).toBe(0);
    // The 3.5 km haze measured now carries into the next hours, fading back to the model's 12 km.
    expect(corrected.hourly.visibility[37]).toBeLessThan(4500);
    expect(corrected.hourly.visibility[37 + 3]).toBeGreaterThan(4500);
    expect(corrected.hourly.visibility[37 + 3]).toBeLessThan(9000);
    expect(corrected.hourly.visibility[37 + 8]).toBe(12_000);
  });

  it('never lowers the forecast visibility for a capped "10 km or more" report', () => {
    const obs = { id: 'VECC', name: 'x', distanceKm: 8, observedAt: FIXTURE_NOW - 900, temperature: 30, dewPoint: null, windSpeed: null, windDirection: null, windGusts: null, visibility: 9999, pressure: null };
    const { forecast } = applyObservation(makeForecast(), obs, FIXTURE_NOW);
    expect(forecast.hourly.visibility[37]).toBe(12_000);
  });

  it('ignores stale measurements', () => {
    const obs = { id: 'VECC', name: 'x', distanceKm: 8, observedAt: FIXTURE_NOW - 4 * 3600, temperature: 40, dewPoint: null, windSpeed: null, windDirection: null, windGusts: null, visibility: null, pressure: null };
    expect(applyObservation(makeForecast(), obs, FIXTURE_NOW).observation).toBeNull();
  });

  it('derives humidity and feels-like physically', () => {
    expect(humidityFrom(26, 18)).toBeCloseTo(61, 0);
    expect(apparentTemperature(32, 70, 5)).toBeGreaterThan(32);
  });
});

describe('nearest airport station', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('chooses the closest recent report within 30 km', async () => {
    const now = 1_800_000_000;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify([
            { icaoId: 'FAR1', name: 'Far Field, XX', lat: 22.9, lon: 88.6, obsTime: now - 600, temp: 20 },
            { icaoId: 'VECC', name: 'Kolkata/Bose Intl, WB, IN', lat: 22.651, lon: 88.445, obsTime: now - 1200, temp: 26, dewp: 18, wspd: 4, wdir: 10, visib: 2.17, altim: 1017, wxString: 'HZ' },
            { icaoId: 'OLD1', name: 'Old', lat: 22.6, lon: 88.43, obsTime: now - 9000, temp: 30 },
          ]),
          { status: 200 },
        ),
      ),
    );
    const station = await nearestMetar(22.58, 88.42, now);
    expect(station).toMatchObject({ id: 'VECC', name: 'Kolkata/Bose Intl', temperature: 26, visibility: 3492, conditions: 'HZ' });
    expect(station?.distanceKm).toBeCloseTo(8.3, 0);
  });

  it('names the nearest station and its last report when it is closed for the night', async () => {
    const now = 1_800_000_000;
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json([
          { icaoId: 'VEDG', name: 'Durgapur/Kazi Nazrul Arpt, WB, IN', lat: 23.623, lon: 87.243, obsTime: now - 5 * 3600, temp: 21 },
          { icaoId: 'VEDG', name: 'Durgapur/Kazi Nazrul Arpt, WB, IN', lat: 23.623, lon: 87.243, obsTime: now - 6 * 3600, temp: 23 },
          { icaoId: 'FAR1', name: 'Far Field', lat: 24.2, lon: 87.9, obsTime: now - 600, temp: 20 },
        ]),
      ),
    );
    const reports = await metarReports(23.52, 87.31, now);
    expect(reports.live).toBeNull();
    expect(reports.latest).toMatchObject({ id: 'VEDG', name: 'Durgapur/Kazi Nazrul Arpt', observedAt: now - 5 * 3600 });
    expect(reports.latest?.distanceKm).toBeCloseTo(13.3, 0);
  });
});

describe('nearest air-quality monitor', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('skips a paused monitor for the closest one with a current reading', async () => {
    const now = 1_800_000_000;
    const iso = (t: number) => new Date(t * 1000).toISOString();
    const requested: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        requested.push(url);
        if (url.includes('/map/bounds')) {
          return Response.json({
            status: 'ok',
            data: [
              { lat: 22.63, lon: 88.36, uid: 1, aqi: '164', station: { time: iso(now - 9 * 3600) } },
              { lat: 22.55, lon: 88.35, uid: 2, aqi: '158', station: { time: iso(now - 1800) } },
              { lat: 22.5, lon: 88.3, uid: 3, aqi: '-', station: { time: iso(now - 600) } },
            ],
          });
        }
        return Response.json({
          status: 'ok',
          data: { aqi: 158, dominentpol: 'pm25', city: { name: 'Victoria, Kolkata', geo: [22.55, 88.35] }, iaqi: { pm25: { v: 158 }, pm10: { v: 90 } }, time: { iso: iso(now - 1800) } },
        });
      }),
    );
    const reading = await nearestWaqi(22.5726, 88.3639, 'test-token', now);
    expect(requested.some((u) => u.includes('/feed/@2/'))).toBe(true);
    expect(reading).toMatchObject({ name: 'Victoria, Kolkata', usAqi: 158, pm25Index: 158 });
  });
});

describe('official CPCB reading', () => {
  const official = { name: 'PCBL Residential Complex, Durgapur (WBPCB)', distanceKm: 2.4, observedAt: FIXTURE_NOW - 1800, aqi: 80, dominant: 'CO' };

  it('leads with the published 24-hour AQI and shows the latest hour beside it', () => {
    const station = { name: 'Bidhannagar Pump House', distanceKm: 2, observedAt: FIXTURE_NOW - 600, usAqi: 163, dominant: 'pm25', pm25Index: 163, pm10Index: null };
    const reading = resolveAqi(airWith(70, 90), 'in', FIXTURE_NOW, station, official);
    expect(reading).toMatchObject({ value: 80, label: 'Satisfactory', source: 'official', basis: '24h', dominant: 'CO' });
    expect(reading?.station?.name).toBe('PCBL Residential Complex, Durgapur (WBPCB)');
    expect(reading?.now).toMatchObject({ value: 162, label: 'Moderate', source: 'station' });
  });

  it('falls back to the model hour for “latest hour” without a measured station', () => {
    const reading = resolveAqi(airWith(70, 90), 'in', FIXTURE_NOW, null, official);
    expect(reading?.now).toMatchObject({ source: 'model', label: 'Moderate' });
  });

  it('labels a measured station alone as an hourly reading, and the model as a 24-hour estimate', () => {
    const station = { name: 'X', distanceKm: 3, observedAt: FIXTURE_NOW - 600, usAqi: 120, dominant: 'pm25', pm25Index: 120, pm10Index: null };
    expect(resolveAqi(airWith(20, 30), 'in', FIXTURE_NOW, station)).toMatchObject({ source: 'station', basis: 'hourly' });
    const model = resolveAqi(airWith(55, 60), 'in', FIXTURE_NOW, null);
    expect(model).toMatchObject({ source: 'model', basis: '24h' });
    expect(model?.now?.source).toBe('model');
  });

  it('ignores the official India reading on other scales', () => {
    expect(resolveAqi(airWith(20, 30), 'us', FIXTURE_NOW, null, official)).toMatchObject({ scale: 'us', source: 'model' });
  });
});
