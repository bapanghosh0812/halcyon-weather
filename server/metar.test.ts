import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMemoryStores } from './blobs.ts';
import { resetLookups } from './lookup.ts';
import { airportName, buildSnapshot, isYoung, parseMetarCsv, readMetarSnapshot, refreshMetarSnapshot, reportsInBox, resetMetarCache } from './metar.ts';
import { handleRainRequest } from './rain.ts';
import { metarReports } from './station.ts';

const NOW = Date.UTC(2026, 11, 31, 12, 30);
const iso = (minutesAgo: number) => new Date(NOW - minutesAgo * 60_000).toISOString();

/** A row in the columns of aviationweather.gov's file: raw text, then 43 more, the height last. */
const row = (id: string, lat: number, lon: number, minutesAgo: number, temp = '20', weather = '') => {
  const cells = [id, iso(minutesAgo), String(lat), String(lon), temp, '14', 'VRB', '2', '', '6+', '29.97', ...new Array<string>(9).fill(''), weather, 'BKN', ...new Array<string>(21).fill(''), '88'];
  return `"METAR ${id} 311230Z, with a comma",${cells.join(',')}`;
};
/** The first line of the real file, up to the columns that are read. */
const HEADER =
  'raw_text,station_id,observation_time,latitude,longitude,temp_c,dewpoint_c,wind_dir_degrees,wind_speed_kt,wind_gust_kt,visibility_statute_mi,altim_in_hg,sea_level_pressure_mb,corrected,auto,auto_station,maintenance_indicator_on,no_signal,lightning_sensor_off,freezing_rain_sensor_off,present_weather_sensor_off,wx_string,sky_cover';
const filler = Array.from({ length: 1000 }, (_, i) => row(`X${i}`, -60 + (i % 100), -170 + (i % 300), 5));
const csv = (...rows: string[]) => [HEADER, ...rows, ...filler].join('\n');

beforeEach(() => {
  resetMemoryStores();
  resetMetarCache();
  resetLookups();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('the worldwide airport file', () => {
  it('is read by its columns, whatever commas the raw text has', () => {
    const snapshot = buildSnapshot(csv(row('VEDG', 23.623, 87.243, 30, '20', 'HZ')), null, NOW);
    expect(reportsInBox(snapshot as NonNullable<typeof snapshot>, 23.2, 87, 23.9, 87.6)).toEqual([
      { icaoId: 'VEDG', name: 'Durgapur/Kazi Nazrul Arpt', lat: 23.623, lon: 87.243, obsTime: NOW / 1000 - 1800, temp: 20, dewp: 14, wdir: null, wspd: 2, wgst: null, visib: 6, altim: 1014.9, elev: 88, wxString: 'HZ' },
    ]);
    expect(airportName('ZZZZ')).toBe('ZZZZ');
    expect(parseMetarCsv('No errors\n5 results').ids.size).toBe(0);
    // Without the column names nothing is guessed.
    expect(parseMetarCsv(row('VEDG', 23.6, 87.2, 5)).ids.size).toBe(0);
  });

  it('is refused when it is cut short', () => {
    expect(buildSnapshot(row('VEDG', 23.6, 87.2, 5), null, NOW)).toBeNull();
  });

  it('keeps airports that closed, for 12 hours, and takes the newest report of the others', () => {
    const earlier = buildSnapshot(csv(row('CLSD', 23.6, 87.2, 200), row('GONE', 23.7, 87.2, 13 * 60), row('VEDG', 23.6, 87.3, 60, '23')), null, NOW) as NonNullable<ReturnType<typeof buildSnapshot>>;
    const next = buildSnapshot(csv(row('VEDG', 23.6, 87.3, 0, '20')), earlier, NOW) as typeof earlier;
    const found = reportsInBox(next, 23, 87, 24, 88);
    expect(found.map((r) => [r.icaoId, r.temp])).toEqual([['VEDG', 20], ['CLSD', 20]]);
  });

  it('is downloaded compressed, stored once and read by /api/station and /api/rain without asking again', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const packed = await new Response(new Blob([csv(row('VEDG', 23.623, 87.243, 20, '20', '-RA'))]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
    const fetched = vi.fn(async () => new Response(packed));
    vi.stubGlobal('fetch', fetched);
    expect(await refreshMetarSnapshot()).toBe(true);
    resetMetarCache();

    const reports = await metarReports(23.52, 87.31);
    expect(reports.live).toMatchObject({ id: 'VEDG', temperature: 20, windSpeed: 3.7, visibility: 9656 });
    const rain = await (await handleRainRequest(new Request('https://halcyon.example/api/rain?lat=23.5&lon=87.3'))).json();
    expect(rain).toMatchObject({ live: true, reports: [{ id: 'VEDG', kind: 'rain', intensity: 'light' }] });
    expect(fetched).toHaveBeenCalledTimes(1);

    vi.setSystemTime(NOW + 31 * 60_000);
    expect(await readMetarSnapshot()).toBeNull();
  });

  it('asks once more for an airport that closed before the table began, and not once the table is old enough', async () => {
    vi.useFakeTimers({ now: NOW });
    const packed = async () => new Response(await new Response(new Blob([csv(row('FARR', 50, 10, 5))]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
    const closed = [{ icaoId: 'VEDG', name: 'Durgapur/Kazi Nazrul Arpt', lat: 23.623, lon: 87.243, obsTime: NOW / 1000 - 3 * 3600, temp: 17 }];
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (String(url).includes('cache') ? packed() : (asked.push(String(url)), Response.json(closed)))));
    await refreshMetarSnapshot();
    const reports = await metarReports(23.52, 87.31);
    expect([reports.live, reports.latest?.id, reports.latest?.observedAt]).toEqual([null, 'VEDG', NOW / 1000 - 3 * 3600]);
    expect(asked).toHaveLength(1);
    const young = buildSnapshot(csv(), null, NOW) as NonNullable<ReturnType<typeof buildSnapshot>>;
    expect([isYoung(young, NOW), isYoung({ ...young, since: NOW - 13 * 3600_000 }, NOW)]).toEqual([true, false]);
    expect(buildSnapshot(csv(), young, NOW + 600_000)?.since).toBe(NOW);
  });
});
