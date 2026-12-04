import { afterEach, describe, expect, it, vi } from 'vitest';
import { fillSeries, reverseGeocode, roundCoord, searchPlaces } from './api.ts';
import { conditionLabel, iconFor, skyGroup } from './codes.ts';
import { dayIndexAt, hourIndexAt, hoursOfDay } from './derive.ts';
import { convert, defaultUnits, fmtPrecip, fmtPressure, fmtTemp, fmtWind } from './units.ts';
import { FIXTURE_NOW, makeForecast } from '@/test/fixtures.ts';

describe('units', () => {
  it('converts temperature, wind, rain and pressure accurately', () => {
    expect(convert.temperature(100, 'f')).toBe(212);
    expect(convert.temperatureDelta(10, 'f')).toBe(18);
    expect(convert.wind(36, 'ms')).toBeCloseTo(10);
    expect(convert.wind(1.852, 'kn')).toBeCloseTo(1);
    expect(convert.precipitation(25.4, 'in')).toBeCloseTo(1);
    expect(convert.pressure(1013.25, 'inhg')).toBeCloseTo(29.92, 2);
  });

  it('formats readings for display', () => {
    expect(fmtTemp(-0.4, 'c')).toBe('0°');
    expect(fmtWind(10, 'ms')).toBe('2.8 m/s');
    expect(fmtPrecip(0, 'mm')).toBe('0 mm');
    expect(fmtPrecip(3.25, 'mm')).toBe('3.3 mm');
    expect(fmtPressure(1013.25, 'hpa')).toBe('1013 hPa');
  });

  it('picks regional defaults from the locale', () => {
    expect(defaultUnits('en-US').temperature).toBe('f');
    expect(defaultUnits('en-IN').temperature).toBe('c');
    expect(defaultUnits('en-GB').wind).toBe('mph');
  });
});

describe('weather codes', () => {
  it('labels and groups conditions', () => {
    expect(conditionLabel(0, true)).toBe('Sunny');
    expect(conditionLabel(0, false)).toBe('Clear');
    expect(iconFor(2, false)).toBe('moon-cloud');
    expect(iconFor(95)).toBe('storm');
    expect(skyGroup(63)).toBe('wet');
    expect(skyGroup(3)).toBe('dry-cloudy');
  });
});

describe('series helpers', () => {
  it('fills null gaps from neighbours', () => {
    expect(fillSeries([null, 2, null, 4, null], 5)).toEqual([2, 2, 2, 4, 4]);
    expect(fillSeries([null, null], 2, 7)).toEqual([7, 7]);
  });

  it('rounds coordinates to ~100 m before they leave the device', () => {
    expect(roundCoord(22.572645)).toBe(22.573);
  });

  it('locates the current hour and day', () => {
    const forecast = makeForecast();
    expect(hourIndexAt(forecast, FIXTURE_NOW)).toBe(37);
    expect(dayIndexAt(forecast, FIXTURE_NOW)).toBe(1);
    expect(hoursOfDay(forecast, 1)).toHaveLength(24);
  });
});

describe('place search', () => {
  afterEach(() => vi.unstubAllGlobals());

  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });

  it('finds Indian PIN codes through OpenStreetMap and lists the home country first', async () => {
    const fetchMock = vi.fn(async () =>
      json([
        { place_id: 1, lat: '23.0', lon: '120.2', name: '700001', addresstype: 'postcode', address: { postcode: '700001', city: 'Tainan', country: 'Taiwan', country_code: 'tw' } },
        { place_id: 2, lat: '22.5658', lon: '88.3495', name: '700001', addresstype: 'postcode', address: { postcode: '700001', city: 'Kolkata', state: 'West Bengal', country: 'India', country_code: 'in' } },
      ]),
    );
    vi.stubGlobal('fetch', fetchMock);
    const places = await searchPlaces('700001', undefined, 'IN');
    expect(String((fetchMock.mock.calls as unknown as [string][])[0]?.[0])).toContain('nominatim.openstreetmap.org');
    expect(places[0]).toMatchObject({ name: 'Kolkata 700001', region: 'West Bengal', countryCode: 'IN', latitude: 22.5658 });
    expect(places[1]?.countryCode).toBe('TW');
  });

  it('falls back to OpenStreetMap when the name geocoder has no match', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ generationtime_ms: 0.1 }))
      .mockResolvedValueOnce(json([{ place_id: 3, lat: '22.58', lon: '88.42', name: 'Bidhannagar', addresstype: 'city', address: { city: 'Bidhannagar', state: 'West Bengal', country: 'India', country_code: 'in' } }]));
    vi.stubGlobal('fetch', fetchMock);
    const places = await searchPlaces('Bidhannagar');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('geocoding-api.open-meteo.com');
    expect(places[0]).toMatchObject({ id: 'osm:3', name: 'Bidhannagar', region: 'West Bengal' });
  });

  it('names the current location by its neighbourhood, with the town and state as context', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      String(url).includes('bigdatacloud')
        ? json({ locality: 'Bidhannagar', city: 'Kolkata', principalSubdivision: 'West Bengal', countryName: 'India', countryCode: 'in' })
        : json({ address: { suburb: 'Sector V', neighbourhood: 'GP Block', city: 'Bidhannagar' } }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const place = await reverseGeocode(22.5731, 88.4342);
    expect(place).toMatchObject({ id: 'gps', name: 'Sector V', region: 'Bidhannagar, Kolkata, West Bengal', country: 'India', countryCode: 'IN' });
    // Both services get the rounded spot, never the exact one.
    for (const [url] of fetchMock.mock.calls as unknown as [string][]) expect(url).not.toContain('22.5731');
  });

  it('keeps the town name when the neighbourhood lookup fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (String(url).includes('bigdatacloud') ? json({ locality: 'Mumbai', city: 'Mumbai', principalSubdivision: 'Maharashtra' }) : new Response('busy', { status: 503 }))),
    );
    expect(await reverseGeocode(19.12, 72.847)).toMatchObject({ name: 'Mumbai', region: 'Maharashtra' });
  });

  it('still names the spot when only the neighbourhood lookup answers', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (String(url).includes('bigdatacloud') ? new Response('down', { status: 500 }) : json({ address: { suburb: 'Andheri West' } }))),
    );
    expect(await reverseGeocode(19.121, 72.848)).toMatchObject({ name: 'Andheri West' });
  });

  it('rejects malformed coordinates from the geocoder', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json([{ place_id: 4, lat: 'not-a-number', lon: '88', name: 'Nowhere' }])));
    expect(await searchPlaces('123456')).toEqual([]);
  });
});
