import { afterEach, describe, expect, it, vi } from 'vitest';
import { officialWarningSchema } from '../shared/station-contract.ts';
import { safeParse } from '../shared/schema.ts';
import { readSwic, swicWarnings } from './swic.ts';

const NOW = Date.UTC(2026, 11, 31, 12) / 1000;
const feature = (over: Record<string, unknown> = {}) => ({
  properties: { capurl: 'ru-roshydromet-en/2026/12/29/a.xml', event: 'wind', headline: '', description: 'Gusts up to 15 m/s.', areadesc: 'Moscow', s: 2, onset: '2026-12-31T13:00:00Z', expires: '2027-01-01T10:00:00Z', ...over },
});

afterEach(() => vi.unstubAllGlobals());

describe('warnings from the WMO centre', () => {
  it('carry issuer, headline, level, validity and area in the app’s shape', () => {
    const [warning] = readSwic([feature(), feature({ capurl: 'ru-roshydromet-en/2026/12/29/b.xml' })], NOW);
    expect(warning).toMatchObject({ source: 'WMO', event: 'Wind', headline: 'Gusts up to 15 m/s.', severity: 'Moderate', area: 'Moscow', language: 'en', expires: Date.UTC(2027, 0, 1, 10) / 1000 });
    expect(warning?.sender).toContain('Hydrometeorology');
    expect(safeParse(officialWarningSchema, warning).ok).toBe(true);
    expect(readSwic([feature(), feature({ capurl: 'ru-roshydromet-en/2026/12/29/b.xml' })], NOW)).toHaveLength(1);
  });

  it('are left out without an end, after it, from an unknown issuer, or where India and the US speak for themselves', () => {
    for (const over of [{ expires: null }, { expires: '2026-12-31T11:00:00Z' }, { capurl: 'xx-nobody-en/a.xml' }, { capurl: 'in-imd-en/a.xml' }, { capurl: 'us-noaa-nws-en/a.xml' }]) {
      expect(readSwic([feature(over)], NOW), JSON.stringify(over)).toEqual([]);
    }
  });

  it('are asked for by the point, latitude first, and a failure is told apart from no warnings', async () => {
    const asked = vi.fn(async (_url: string) => Response.json({ features: [feature()] }));
    vi.stubGlobal('fetch', asked);
    expect(await swicWarnings(55.7, 37.6, NOW)).toHaveLength(1);
    expect(new URL(asked.mock.calls[0]?.[0] as string).searchParams.get('cql_filter')).toContain('POINT(55.700 37.600)');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    expect(await swicWarnings(55.7, 37.6, NOW)).toBeNull();
  });
});
