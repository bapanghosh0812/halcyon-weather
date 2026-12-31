import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stationResponseSchema, type StationResponse } from '../shared/station-contract.ts';
import { connectCloudflareStores, jsonStore, resetMemoryStores } from './blobs.ts';
import { resetCpcbCache } from './cpcb.ts';
import { fakeKv } from './fakes.ts';
import { resetLookups } from './lookup.ts';
import { resetMetarCache } from './metar.ts';
import { handleStationRequest } from './station.ts';
import { resetSachetCache } from './warnings.ts';

const ask = (query: string, env: Record<string, string> = {}) => handleStationRequest(new Request(`https://halcyon.example/api/station?${query}`), { env });
const edge = (response: Response) => response.headers.get('cdn-cache-control');
const FULL = 'public, s-maxage=600, stale-while-revalidate=600';
const SHORT = 'public, s-maxage=60';

/** Answers by the part of the address; anything else is an empty list. */
const upstream = (answers: Record<string, () => Response | Promise<Response>>) =>
  vi.stubGlobal('fetch', vi.fn(async (url: string) => Object.entries(answers).find(([part]) => url.includes(part))?.[1]() ?? Response.json([])));

beforeEach(() => {
  resetMemoryStores();
  resetCpcbCache();
  resetSachetCache();
  resetLookups();
  resetMetarCache();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  resetMemoryStores();
});

describe('/api/station', () => {
  it('asks for coordinates instead of answering for the middle of the ocean', async () => {
    upstream({});
    for (const query of ['', 'lat=22.5', 'lat=&lon=', 'lat=north&lon=1', 'lat=91&lon=0']) expect((await ask(query)).status, query).toBe(400);
    expect((await ask('lat=0&lon=0')).status).toBe(200);
  });

  it('keeps an answer only briefly when a warning or air service did not answer', async () => {
    const down = () => new Response('down', { status: 503 });
    upstream({ 'api.weather.gov': down });
    const oklahoma = await ask('lat=35.46&lon=-97.51');
    expect(edge(oklahoma)).toBe(SHORT);
    expect(((await oklahoma.json()) as StationResponse).warnings).toEqual([]);
    upstream({ 'api.weather.gov': () => Response.json({ features: [] }) });
    expect(edge(await ask('lat=35.46&lon=-97.51'))).toBe(FULL);

    upstream({ 'api.waqi.info': down });
    expect(edge(await ask('lat=48.85&lon=2.35', { WAQI_TOKEN: 't' }))).toBe(SHORT);
    upstream({ 'api.waqi.info': () => Response.json({ status: 'ok', data: [] }) });
    expect(edge(await ask('lat=48.85&lon=2.35', { WAQI_TOKEN: 't' }))).toBe(FULL);
  });

  it('keeps an answer for India only briefly when the warnings could not be read', async () => {
    upstream({});
    connectCloudflareStores({
      ...fakeKv(),
      get: async () => {
        throw new Error('KV get() limit exceeded for the day.');
      },
    });
    expect(edge(await ask('lat=22.57&lon=88.36'))).toBe(SHORT);
  });

  it('answers within three seconds without a silent air service, and says it is incomplete', async () => {
    vi.useFakeTimers();
    upstream({ 'api.waqi.info': () => new Promise<Response>(() => undefined) });
    let done: Response | null = null;
    void ask('lat=48.85&lon=2.35', { WAQI_TOKEN: 't' }).then((response) => (done = response));
    await vi.advanceTimersByTimeAsync(2700);
    expect(done).not.toBeNull();
    const response = done as unknown as Response;
    expect(edge(response)).toBeNull();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(((await response.json()) as StationResponse).incomplete).toBe(true);
  });

  it('takes the closer of two monitors asked at the same time', async () => {
    const at = new Date().toISOString();
    const feed = (name: string, lat: number, aqi: unknown) => () => Response.json({ status: 'ok', data: { aqi, city: { geo: [lat, 2.35], name }, time: { iso: at } } });
    const near = (uid: number, lat: number) => ({ uid, lat, lon: 2.35, aqi: '50', station: { time: at } });
    const bounds = () => Response.json({ status: 'ok', data: [near(2, 48.9), near(1, 48.86)] });
    upstream({ 'map/bounds': bounds, 'feed/@1/': feed('Closer', 48.86, 40), 'feed/@2/': feed('Farther', 48.9, 90) });
    expect(((await (await ask('lat=48.85&lon=2.35', { WAQI_TOKEN: 't' })).json()) as StationResponse).air?.name).toBe('Closer');
    resetLookups();
    upstream({ 'map/bounds': bounds, 'feed/@1/': feed('Closer', 48.86, '-'), 'feed/@2/': feed('Farther', 48.9, 90) });
    expect(((await (await ask('lat=48.85&lon=2.35', { WAQI_TOKEN: 't' })).json()) as StationResponse).air?.name).toBe('Farther');
  });

  it('sends how high the weather station lies', async () => {
    const report = (elev: unknown) => () => Response.json([{ icaoId: 'VEBN', name: 'Shillong Arpt, ML, IN', lat: 25.7, lon: 91.98, elev, obsTime: Date.now() / 1000 - 600, temp: 14 }]);
    upstream({ 'aviationweather.gov': report(887) });
    const body = (await (await ask('lat=25.57&lon=91.88')).json()) as StationResponse;
    expect(body.weather).toMatchObject({ id: 'VEBN', elevation: 887 });
    expect(stationResponseSchema(body).weather?.elevation).toBe(887);
    for (const unusable of [undefined, null, 'high', 99_999]) {
      upstream({ 'aviationweather.gov': report(unusable) });
      resetLookups();
      expect(((await (await ask('lat=25.57&lon=91.88')).json()) as StationResponse).weather).not.toHaveProperty('elevation');
    }
  });

  it('lists the official monitors around a place, worst first, only when asked', async () => {
    upstream({});
    const updatedAt = Math.floor(Date.now() / 1000) - 600;
    const stations = Array.from({ length: 30 }, (_, i) => ({ name: `Monitor ${i}`, latitude: 28.6 + i / 1000, longitude: 77.2, updatedAt, aqi: 100 + i, dominant: 'PM2.5' }));
    await jsonStore('halcyon-cache').set('cpcb-stations', { fetchedAt: Date.now(), stations });
    const env = { CPCB_API_KEY: 'key' };
    const listed = stationResponseSchema(await (await ask('lat=28.6&lon=77.2&monitors=1', env)).json());
    expect(listed.monitors).toHaveLength(12);
    expect(listed.monitors?.[0]).toMatchObject({ name: 'Monitor 29', aqi: 129, dominant: 'PM2.5' });
    expect(await (await ask('lat=28.6&lon=77.2', env)).json()).not.toHaveProperty('monitors');
    expect(stationResponseSchema(await (await ask('lat=48.85&lon=2.35&monitors=1', env)).json()).monitors).toEqual([]);
  });
});
