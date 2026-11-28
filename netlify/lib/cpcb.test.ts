import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchCpcbStations, nearestCpcb, parseIst, stationLabel, stationsFromRecords } from './cpcb.ts';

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

  it('reports failure when the service is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('busy', { status: 503 })));
    expect(await fetchCpcbStations('key')).toBeNull();
  });
});
