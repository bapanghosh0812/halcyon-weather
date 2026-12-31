import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetMemoryStores } from './blobs.ts';
import { recordsFromRows } from './cpcb-core.ts';
import { cpcbDueForRetry, cpcbNeedsRefresh, describeCpcb, fetchCpcbStations, isPartial, lastCpcbProblem, nearbyCpcb, nearestCpcb, parseIst, readCpcb, refreshCpcb, relayToken, resetCpcbCache, snapshotWorthStoring, stationLabel, stationsFromRecords, statusWorthStoring } from './cpcb.ts';
import { resetLookups } from './lookup.ts';
import { resetMetarCache } from './metar.ts';
import { handleStationRequest } from './station.ts';

// Shape of the data.gov.in "Real time Air Quality Index" records (values are sub-indices).
const row = (station: string, pollutant: string, avg: string, lat = '23.508764', lon = '87.35444', when = '28-11-2026 18:00:00') => ({
  country: 'India',
  state: 'West Bengal',
  city: 'Durgapur',
  station,
  last_update: when,
  latitude: lat,
  longitude: lon,
  pollutant_id: pollutant,
  min_value: '1',
  max_value: '200',
  avg_value: avg,
});

const PCBL = 'PCBL Residential Complex, Durgapur - WBPCB';

describe('CPCB real-time network', () => {
  it('reads India Standard Time', () => {
    expect(parseIst('28-11-2026 18:00:00')).toBe(Date.UTC(2026, 10, 28, 12, 30) / 1000);
    expect(parseIst('2026-11-28T18:00')).toBeNull();
  });

  it('formats station names for people', () => {
    expect(stationLabel('Womens College_City Center, Durgapur - WBPCB')).toBe('Womens College, City Center, Durgapur (WBPCB)');
  });

  it('applies the CPCB rule: highest sub-index, three pollutants including PM', () => {
    const stations = stationsFromRecords([
      row(PCBL, 'PM2.5', '62'),
      row(PCBL, 'PM10', '67'),
      row(PCBL, 'CO', '80'),
      row(PCBL, 'NO2', '70'),
      row(PCBL, 'OZONE', 'NA'),
      // Too few pollutants: no AQI.
      row('Sparse Station - XX', 'PM2.5', '150', '23.6', '87.4'),
      row('Sparse Station - XX', 'NO2', '20', '23.6', '87.4'),
      // No particulate reading: no AQI.
      row('Gas Only - XX', 'NO2', '20', '23.6', '87.4'),
      row('Gas Only - XX', 'SO2', '20', '23.6', '87.4'),
      row('Gas Only - XX', 'CO', '20', '23.6', '87.4'),
    ]);
    expect(stations).toHaveLength(1);
    expect(stations[0]).toMatchObject({ name: 'PCBL Residential Complex, Durgapur (WBPCB)', aqi: 80, dominant: 'CO' });
  });

  it('picks the closest fresh monitor within 25 km', () => {
    const now = (parseIst('28-11-2026 19:00:00') as number) + 0;
    const stations = stationsFromRecords([
      ...['PM2.5', 'PM10', 'NO2'].map((p) => row(PCBL, p, '60')),
      ...['PM2.5', 'PM10', 'NO2'].map((p) => row('Stale Nearby - XX', p, '300', '23.53', '87.36', '27-11-2026 09:00:00')),
      ...['PM2.5', 'PM10', 'NO2'].map((p) => row('Far Away - XX', p, '90', '24.5', '88.4')),
    ]);
    const nearest = nearestCpcb(23.53, 87.36, stations, now);
    expect(nearest).toMatchObject({ name: 'PCBL Residential Complex, Durgapur (WBPCB)', aqi: 60 });
    expect(nearest?.distanceKm).toBeCloseTo(2.4, 0);
    expect(nearestCpcb(28.6, 77.2, stations, now)).toBeNull();
  });

  it('compares monitors by their exact distance, not the rounded one shown', () => {
    const at = 1_800_000_000;
    const monitor = (name: string, latitude: number) => ({ name, latitude, longitude: 77.2, updatedAt: at - 600, aqi: 100, dominant: 'PM10' });
    // 2.04 and 1.96 km away: both read "2 km".
    const nearest = nearestCpcb(28.6, 77.2, [monitor('Farther', 28.61835), monitor('Closer', 28.61763)], at);
    expect(nearest).toMatchObject({ name: 'Closer', distanceKm: 2 });
  });
});

describe('network download', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks only for the columns it uses and fetches every page', async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        urls.push(url);
        const offset = Number(new URL(url).searchParams.get('offset'));
        const records = offset === 0 ? ['PM2.5', 'PM10', 'NO2'].map((p) => row(PCBL, p, '60')) : offset === 2000 ? ['PM2.5', 'PM10', 'CO'].map((p) => row('Last Page - XX', p, '120', '28.6', '77.2')) : [];
        return Response.json({ total: 2500, records });
      }),
    );
    const stations = await fetchCpcbStations('key');
    expect(urls).toHaveLength(3);
    expect(new URL(urls[0] as string).searchParams.get('fields')).toBe('station,last_update,latitude,longitude,pollutant_id,avg_value');
    expect(stations?.map((s) => s.aqi).sort()).toEqual([120, 60]);
  });

  it('fails as a whole when a page is missing, because a station could look cleaner than it is', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const offset = Number(new URL(url).searchParams.get('offset'));
        if (offset === 1000) return Response.json({ total: 2500 });
        return Response.json({ total: 2500, records: ['PM2.5', 'PM10', 'NO2'].map((p) => row(PCBL, p, '60')) });
      }),
    );
    expect(await fetchCpcbStations('key')).toBeNull();
    expect(lastCpcbProblem()).toBe('data.gov.in left out a page');
  });

  it('reports failure when the service is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })));
    expect(await fetchCpcbStations('key')).toBeNull();
    expect(lastCpcbProblem()).toBe('data.gov.in answered HTTP 503');
  });

  it('explains a rejected key without revealing it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'Key not authorised' }, { status: 403 })));
    expect(await fetchCpcbStations('secret-key-value')).toBeNull();
    expect(lastCpcbProblem()).toBe('data.gov.in answered HTTP 403 (Key not authorised): check CPCB_API_KEY');
    expect(lastCpcbProblem()).not.toContain('secret-key-value');
  });
});

describe('shared snapshot and the Mumbai relay', () => {
  const RELAY = 'https://project.supabase.co/functions/v1/cpcb-relay';
  const fresh = (hoursAgo = 0) => {
    const d = new Date(Date.now() - hoursAgo * 3600_000 + 19_800_000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getUTCDate())}-${pad(d.getUTCMonth() + 1)}-${d.getUTCFullYear()} ${pad(d.getUTCHours())}:00:00`;
  };
  const kolkataRows = () => ['PM2.5', 'PM10', 'NO2'].map((p) => row('Victoria, Kolkata - WBPCB', p, '110', '22.5448', '88.3426', fresh()));
  const asRelayRows = (records: ReturnType<typeof row>[]) => records.map((r) => [r.station, r.last_update, r.latitude, r.longitude, r.pollutant_id, r.avg_value]);

  beforeEach(() => {
    resetMemoryStores();
    resetCpcbCache();
    resetLookups();
    resetMetarCache();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('derives a stable relay token from the key without revealing it', async () => {
    const a = await relayToken('key-one');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await relayToken('key-one')).toBe(a);
    expect(await relayToken('key-two')).not.toBe(a);
    expect(a).not.toContain('key-one');
  });

  it('downloads through the relay in Mumbai and stores the snapshot', async () => {
    const seen: { url: string; headers: Headers; method: string }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        seen.push({ url, headers: new Headers(init?.headers), method: init?.method ?? 'GET' });
        return Response.json({ ok: true, ms: 800, rows: asRelayRows(kolkataRows()) }, { headers: { 'x-sb-edge-region': 'ap-south-1' } });
      }),
    );
    const status = await refreshCpcb('key', { relayUrl: RELAY });
    expect(status).toMatchObject({ ok: true, via: 'mumbai', region: 'ap-south-1', count: 1 });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe('POST');
    expect(seen[0]?.headers.get('x-region')).toBe('ap-south-1');
    expect(seen[0]?.headers.get('x-halcyon-relay')).toBe(await relayToken('key'));
    expect(seen[0]?.url).not.toContain('key');

    resetCpcbCache();
    const state = await readCpcb();
    expect(state.snapshot?.stations[0]?.name).toBe('Victoria, Kolkata (WBPCB)');
    expect(describeCpcb(true, state)).toBe('ok: 1 stations, 0 min old, via mumbai (ap-south-1)');
  });

  it('explains a misconfigured relay and a missing one', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Not found', { status: 404 })));
    const status = await refreshCpcb('key', { relayUrl: RELAY });
    expect(status.ok).toBe(false);
    expect(status.problem).toContain('mumbai relay HTTP 404 (check the relay URL');
    resetCpcbCache();
    expect(describeCpcb(true, await readCpcb())).toMatch(/^failing: mumbai relay HTTP 404/);

    vi.stubGlobal('fetch', vi.fn(async () => new Response('refused', { status: 403 })));
    resetCpcbCache();
    const direct = await refreshCpcb('key');
    expect(direct.problem).toContain('set CPCB_RELAY_URL');
    expect(describeCpcb(false, null)).toBe('off: CPCB_API_KEY is not set');
  });

  it('keeps the full network when a download is caught half empty', async () => {
    const network = (count: number) =>
      Array.from({ length: count }, (_, i) => ['PM2.5', 'PM10', 'NO2'].map((p) => row(`Station ${i}, City - PCB`, p, '110', String(20 + i / 100), '78', fresh()))).flat();
    let count = 540;
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true, rows: asRelayRows(network(count)) })));
    expect(await refreshCpcb('key', { relayUrl: RELAY })).toMatchObject({ ok: true, count: 540 });
    count = 17;
    resetCpcbCache();
    expect(await refreshCpcb('key', { relayUrl: RELAY })).toMatchObject({ ok: false, problem: 'only 17 of 540 stations; kept the previous copy' });
    expect((await readCpcb()).snapshot?.stations).toHaveLength(540);
    resetCpcbCache();
    expect((await readCpcb()).snapshot?.stations).toHaveLength(540);
    // A network that really shrank a little is accepted, and so is any download once the copy is too old to use.
    count = 400;
    expect(await refreshCpcb('key', { relayUrl: RELAY })).toMatchObject({ ok: true, count: 400 });
    expect(isPartial({ fetchedAt: 0, stations: stationsFromRecords(network(10)) }, 1, 4 * 3600_000)).toBe(false);
    expect(isPartial(null, 1, 0)).toBe(false);
  });

  it('writes the snapshot and status only when they changed or the stored copy is getting old', () => {
    const now = Date.now();
    const stations = stationsFromRecords(kolkataRows());
    const stored = { fetchedAt: now - 15 * 60_000, stations };
    expect(snapshotWorthStoring(null, { fetchedAt: now, stations })).toBe(true);
    expect(snapshotWorthStoring(stored, { fetchedAt: now, stations })).toBe(false);
    expect(snapshotWorthStoring({ ...stored, fetchedAt: now - 30 * 60_000 }, { fetchedAt: now, stations })).toBe(true);
    expect(snapshotWorthStoring(stored, { fetchedAt: now, stations: [] })).toBe(true);
    const ok = { at: now - 60 * 60_000, ok: true, via: 'mumbai' as const, region: 'ap-south-1', count: 1, ms: 900 };
    expect(statusWorthStoring(null, { ...ok, at: now })).toBe(true);
    expect(statusWorthStoring(ok, { ...ok, at: now, count: 2, ms: 700 })).toBe(false);
    expect(statusWorthStoring({ at: now - 60_000, ok: false, problem: 'down' }, { ...ok, at: now })).toBe(true);
    expect(statusWorthStoring(ok, { ...ok, at: now, region: 'ap-south-2' })).toBe(true);
  });

  it('asks for a background refresh only when the snapshot is old and nothing was tried lately', () => {
    const now = Date.now();
    expect(cpcbNeedsRefresh(null, now)).toBe(true);
    expect(cpcbNeedsRefresh({ snapshot: { fetchedAt: now - 60_000, stations: [] }, status: null }, now)).toBe(false);
    expect(cpcbNeedsRefresh({ snapshot: { fetchedAt: now - 30 * 60_000, stations: [] }, status: { at: now - 60_000, ok: false } }, now)).toBe(false);
    expect(cpcbNeedsRefresh({ snapshot: { fetchedAt: now - 30 * 60_000, stations: [] }, status: { at: now - 10 * 60_000, ok: true } }, now)).toBe(false);
    expect(cpcbNeedsRefresh({ snapshot: { fetchedAt: now - 45 * 60_000, stations: [] }, status: { at: now - 10 * 60_000, ok: true } }, now)).toBe(true);
  });

  it('serves the official reading from the snapshot and refreshes a stale one in the background', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.startsWith(RELAY)) return Response.json({ ok: true, rows: asRelayRows(kolkataRows()) });
        return Response.json([]);
      }),
    );
    const background: Promise<unknown>[] = [];
    const env = { CPCB_API_KEY: 'key', CPCB_RELAY_URL: RELAY };
    const first = await handleStationRequest(new Request('https://halcyon.example/api/station?lat=22.57&lon=88.36'), { env, waitUntil: (p) => background.push(p) });
    expect(first.headers.get('x-halcyon-cpcb')).toBe('waiting for the first refresh');
    // Without the official reading the answer is incomplete, so the CDN keeps it only for a minute.
    expect(first.headers.get('cdn-cache-control')).toBe('public, s-maxage=60');
    // Background jobs for a spot in India: the CPCB snapshot, the official-warnings index and the airport reports.
    expect(background).toHaveLength(3);
    await Promise.all(background);

    resetCpcbCache();
    const response = await handleStationRequest(new Request('https://halcyon.example/api/station?lat=22.57&lon=88.36'), { env, waitUntil: (p) => background.push(p) });
    const body = (await response.json()) as { official: { name: string; aqi: number } | null };
    expect(body.official).toMatchObject({ name: 'Victoria, Kolkata (WBPCB)', aqi: 110 });
    expect(response.headers.get('x-halcyon-cpcb')).toMatch(/^ok: 1 stations/);
    expect(response.headers.get('cdn-cache-control')).toBe('public, s-maxage=600, stale-while-revalidate=600');
    // Both are fresh now, so nothing new starts.
    expect(background).toHaveLength(3);

    const off = await handleStationRequest(new Request('https://halcyon.example/api/station?lat=22.57&lon=88.36'), { env: {} });
    expect(off.headers.get('x-halcyon-cpcb')).toBe('off: CPCB_API_KEY is not set');
    expect(off.headers.get('cdn-cache-control')).toBe('public, s-maxage=600, stale-while-revalidate=600');
  });

  it('keeps an answer only briefly when the airport weather service was unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })));
    const response = await handleStationRequest(new Request('https://halcyon.example/api/station?lat=23.52&lon=87.31'), { env: {} });
    const body = (await response.json()) as { weather: unknown; nearestWeather: unknown };
    expect(body.weather).toBeNull();
    expect(body.nearestWeather).toBeNull();
    expect(response.headers.get('cdn-cache-control')).toBe('public, s-maxage=60');
    expect(response.headers.get('cache-control')).toBe('public, max-age=60');
  });

  it('rebuilds records from the compact rows the relay returns', () => {
    const records = recordsFromRows([['A - X', '28-11-2026 18:00:00', '22.5', '88.3', 'PM2.5', '60'], ['short'], 'junk']);
    expect(records).toEqual([{ station: 'A - X', last_update: '28-11-2026 18:00:00', latitude: '22.5', longitude: '88.3', pollutant_id: 'PM2.5', avg_value: '60' }]);
    expect(recordsFromRows('not rows')).toEqual([]);
  });

  it('lists the fresh monitors near a place, worst air first', () => {
    const now = 1_800_000_000;
    const stations = [
      { name: 'Near clean', latitude: 28.62, longitude: 77.21, updatedAt: now - 600, aqi: 120, dominant: 'PM10' },
      { name: 'Near bad', latitude: 28.65, longitude: 77.3, updatedAt: now - 600, aqi: 380, dominant: 'PM2.5' },
      { name: 'Stale', latitude: 28.61, longitude: 77.2, updatedAt: now - 5 * 3600, aqi: 450, dominant: 'PM2.5' },
      { name: 'Far', latitude: 27.18, longitude: 78.0, updatedAt: now - 600, aqi: 300, dominant: 'PM2.5' },
    ];
    const found = nearbyCpcb(28.61, 77.2, stations, { now });
    expect(found.map((s) => s.name)).toEqual(['Near bad', 'Near clean']);
    expect(nearbyCpcb(28.61, 77.2, null)).toEqual([]);
  });
});

describe('the 5-minute retry', () => {
  const now = Date.UTC(2026, 11, 31, 12, 45);
  const state = (stampMinutesAgo: number, ok = true) => ({
    snapshot: { fetchedAt: now, stations: [{ name: 'x', latitude: 0, longitude: 0, updatedAt: now / 1000 - stampMinutesAgo * 60, aqi: 1, dominant: 'PM10' }] },
    status: { at: now, ok },
  });

  it('runs after a failed or half-filled download, and when the hour should have been replaced', () => {
    expect(cpcbDueForRetry(state(75), now)).toBe(false);
    expect(cpcbDueForRetry(state(105), now)).toBe(true);
    expect(cpcbDueForRetry(state(30, false), now)).toBe(true);
    expect(cpcbDueForRetry({ snapshot: null, status: null }, now)).toBe(true);
  });
});
