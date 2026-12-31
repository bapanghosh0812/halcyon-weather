import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetMemoryStores } from './blobs.ts';
import { buildSachetIndex, directSachet, refreshSachetForVisitor, resetSachetCache, cleanCapText, sachetWorthStoring, feedIdentifiers, inRing, nwsWarnings, parseCap, parsePolygons, thinRing, warningsAt, type SachetFetch } from './warnings.ts';

const NOW = Date.parse('2026-12-04T12:00:00+05:30');

const cap = (id: string, { msgType = 'Alert', expires = '2026-12-05T09:00:00+05:30', references = '', event = 'Dense Fog', language = 'en-IN' } = {}) => `
<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
<cap:identifier>IN-${id}_1</cap:identifier>
<cap:sender>Punjab-SDMA</cap:sender>
<cap:status>Actual</cap:status>
<cap:msgType>${msgType}</cap:msgType>
<cap:references>${references}</cap:references>
<cap:info>
<cap:language>${language}</cap:language>
<cap:event>${event}</cap:event>
<cap:severity>Moderate</cap:severity>
<cap:onset>2026-12-04T12:46:24+05:30</cap:onset>
<cap:expires>${expires}</cap:expires>
<cap:headline>Dense Fog is likely over Ludhiana &amp; Patiala in next 24 hours.</cap:headline>
<cap:instruction>Please follow SDMA guidelines.</cap:instruction>
</cap:info>
</cap:alert>`;

// A square around Ludhiana.
const polygon = '<alert><polygon>30.8,75.7 30.8,76.0 31.0,76.0 31.0,75.7 30.8,75.7</polygon></alert>';

const feed = (...ids: string[]) => ids.map((id) => `<a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=${id}">x</a>`).join('');

function fakeSachet(files: Record<string, string | null>): SachetFetch & { calls: string[][] } {
  const calls: string[][] = [];
  const fn = (async (paths: string[]) => {
    calls.push(paths);
    return Object.fromEntries(paths.map((p) => [p, files[p] ?? null]));
  }) as SachetFetch & { calls: string[][] };
  fn.calls = calls;
  return fn;
}

describe('official warnings', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads alert numbers from the public feed, once each', () => {
    expect(feedIdentifiers(feed('1796367964862036', '1796371072304007', '1796367964862036'))).toEqual(['1796367964862036', '1796371072304007']);
  });

  it('reads a CAP alert and cleans its text', () => {
    const parsed = parseCap(cap('111111'));
    expect(parsed?.alert).toMatchObject({ id: 'IN-111111_1', sender: 'Punjab-SDMA', event: 'Dense Fog', severity: 'Moderate', language: 'en-IN', instruction: 'Please follow SDMA guidelines.' });
    expect(parsed?.alert.headline).toBe('Dense Fog is likely over Ludhiana & Patiala in next 24 hours.');
    expect(parsed?.alert.expires).toBe(Date.parse('2026-12-05T09:00:00+05:30') / 1000);
  });

  it('refuses exercises, tests and alerts without the essentials', () => {
    expect(parseCap(cap('1').replace('Actual', 'Exercise'))).toBeNull();
    expect(parseCap('<cap:alert><cap:identifier>x</cap:identifier></cap:alert>')).toBeNull();
  });

  it('strips markup, scripts and control characters from alert text', () => {
    expect(cleanCapText('<b>Heavy</b> rain<script>alert(1)</script>\u0007 &lt;now&gt; ‮', 100)).toBe('Heavy rain alert(1) <now>');
    expect(cleanCapText('x'.repeat(50), 10)).toHaveLength(10);
  });

  it('thins long polygons and finds points inside them', () => {
    const rings = parsePolygons(polygon);
    expect(rings).toHaveLength(1);
    expect(inRing(30.9, 75.85, rings[0]!)).toBe(true);
    expect(inRing(22.57, 88.36, rings[0]!)).toBe(false);
    const long = Array.from({ length: 1000 }, (_, i) => [Math.sin(i / 159) * 2 + 20, Math.cos(i / 159) * 2 + 80]).flat();
    expect(thinRing(long).length).toBeLessThanOrEqual(242 * 2);
  });

  it('builds an index and answers only for the area an alert covers', async () => {
    const sachet = fakeSachet({
      '/cap_public_website/rss/rss_india.xml': feed('111111'),
      '/cap_public_website/FetchXMLFile?identifier=111111': cap('111111'),
      '/cap_public_website/FetchPolygonXMLFile?identifier=111111': polygon,
    });
    const index = await buildSachetIndex(null, sachet, 'direct', NOW);
    expect(index.problem).toBeNull();
    expect(warningsAt(index, 30.9, 75.85, NOW / 1000)).toEqual([expect.objectContaining({ source: 'NDMA', event: 'Dense Fog', sender: 'Punjab-SDMA' })]);
    expect(warningsAt(index, 22.57, 88.36, NOW / 1000)).toEqual([]);
    // After it expires it is gone.
    expect(warningsAt(index, 30.9, 75.85, Date.parse('2026-12-05T10:00:00+05:30') / 1000)).toEqual([]);
  });

  it('downloads only new alerts on the next run, and retires replaced ones', async () => {
    const files = {
      '/cap_public_website/rss/rss_india.xml': feed('111111'),
      '/cap_public_website/FetchXMLFile?identifier=111111': cap('111111'),
      '/cap_public_website/FetchPolygonXMLFile?identifier=111111': polygon,
    };
    const first = await buildSachetIndex(null, fakeSachet(files), 'direct', NOW);
    const update = fakeSachet({
      ...files,
      '/cap_public_website/rss/rss_india.xml': feed('222222', '111111'),
      '/cap_public_website/FetchXMLFile?identifier=222222': cap('222222', { msgType: 'Update', references: 'Punjab-SDMA,IN-111111_1,2026-12-04T12:00:00+05:30', event: 'Very Dense Fog' }),
      '/cap_public_website/FetchPolygonXMLFile?identifier=222222': polygon,
    });
    const second = await buildSachetIndex(first, update, 'direct', NOW + 600_000);
    expect(update.calls.flat()).not.toContain('/cap_public_website/FetchXMLFile?identifier=111111');
    expect(warningsAt(second, 30.9, 75.85, NOW / 1000).map((w) => w.event)).toEqual(['Very Dense Fog']);
  });

  it('reports a problem, not an empty list, when listed alerts cannot be downloaded', async () => {
    const blocked = await buildSachetIndex(null, fakeSachet({ '/cap_public_website/rss/rss_india.xml': feed('111111', '222222') }), 'direct', NOW);
    expect(blocked.problem).toBe('2 alerts could not be downloaded');
    expect(blocked.seen).toEqual([]);
  });

  it('stores an index again only when it changed or the stored copy is getting old', async () => {
    const files = {
      '/cap_public_website/rss/rss_india.xml': feed('111111'),
      '/cap_public_website/FetchXMLFile?identifier=111111': cap('111111'),
      '/cap_public_website/FetchPolygonXMLFile?identifier=111111': polygon,
    };
    const first = await buildSachetIndex(null, fakeSachet(files), 'relay', NOW);
    expect(sachetWorthStoring(null, first, NOW)).toBe(true);
    const tenMinutes = await buildSachetIndex(first, fakeSachet(files), 'relay', NOW + 600_000);
    expect(sachetWorthStoring(first, tenMinutes, NOW + 600_000)).toBe(false);
    const twentyMinutes = await buildSachetIndex(first, fakeSachet(files), 'relay', NOW + 1_200_000);
    expect(sachetWorthStoring(first, twentyMinutes, NOW + 1_200_000)).toBe(true);
    const newAlert = await buildSachetIndex(
      first,
      fakeSachet({ ...files, '/cap_public_website/rss/rss_india.xml': feed('222222', '111111'), '/cap_public_website/FetchXMLFile?identifier=222222': cap('222222'), '/cap_public_website/FetchPolygonXMLFile?identifier=222222': polygon }),
      'relay',
      NOW + 600_000,
    );
    expect(sachetWorthStoring(first, newAlert, NOW + 600_000)).toBe(true);
    // A feed that stays down keeps the old time, so the same problem is stored once, not every run.
    const down = await buildSachetIndex(first, fakeSachet({}), 'relay', NOW + 600_000);
    expect(sachetWorthStoring(first, down, NOW + 600_000)).toBe(true);
    const stillDown = await buildSachetIndex(down, fakeSachet({}), 'relay', NOW + 3_600_000);
    expect(sachetWorthStoring(down, stillDown, NOW + 3_600_000)).toBe(false);
  });

  it('keeps the last index when the feed cannot be reached', async () => {
    const first = await buildSachetIndex(
      null,
      fakeSachet({
        '/cap_public_website/rss/rss_india.xml': feed('111111'),
        '/cap_public_website/FetchXMLFile?identifier=111111': cap('111111'),
        '/cap_public_website/FetchPolygonXMLFile?identifier=111111': polygon,
      }),
      'direct',
      NOW,
    );
    const down = await buildSachetIndex(first, fakeSachet({}), 'direct', NOW + 600_000);
    expect(down.problem).toBe('feed unreachable');
    expect(warningsAt(down, 30.9, 75.85, NOW / 1000)).toHaveLength(1);
  });

  it('reads US National Weather Service alerts for a point', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          features: [
            { properties: { id: 'urn:oid:1', event: 'Winter Storm Warning', headline: 'Winter Storm Warning issued <b>today</b>', severity: 'Severe', ends: '2099-01-01T00:00:00Z', senderName: 'NWS Boston MA' } },
            { properties: { id: 'urn:oid:2', event: 'Old', headline: 'expired', severity: 'Minor', ends: '2000-01-01T00:00:00Z' } },
          ],
        }),
      ),
    );
    const warnings = await nwsWarnings(42.36, -71.06);
    expect(warnings).toEqual([expect.objectContaining({ source: 'NWS', event: 'Winter Storm Warning', headline: 'Winter Storm Warning issued today', severity: 'Severe', sender: 'NWS Boston MA' })]);
  });

  it('tells a failing NWS apart from no warnings', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
    expect(await nwsWarnings(42.36, -71.06)).toBeNull();
    // A point outside the United States is an answer, not a failure.
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })));
    expect(await nwsWarnings(43.65, -79.38)).toEqual([]);
  });

  it('keeps a warning until the update that replaces it is complete', async () => {
    const files = {
      '/cap_public_website/rss/rss_india.xml': feed('111111'),
      '/cap_public_website/FetchXMLFile?identifier=111111': cap('111111'),
      '/cap_public_website/FetchPolygonXMLFile?identifier=111111': polygon,
    };
    const first = await buildSachetIndex(null, fakeSachet(files), 'direct', NOW);
    const withUpdate = {
      ...files,
      '/cap_public_website/rss/rss_india.xml': feed('222222', '111111'),
      '/cap_public_website/FetchXMLFile?identifier=222222': cap('222222', { msgType: 'Update', references: 'Punjab-SDMA,IN-111111_1,2026-12-04T12:00:00+05:30', event: 'Very Dense Fog' }),
    };
    const shapeMissing = await buildSachetIndex(first, fakeSachet(withUpdate), 'direct', NOW + 600_000);
    expect(shapeMissing.alerts.map((a) => a.event)).toEqual(['Dense Fog']);
    const complete = await buildSachetIndex(shapeMissing, fakeSachet({ ...withUpdate, '/cap_public_website/FetchPolygonXMLFile?identifier=222222': polygon }), 'direct', NOW + 1_200_000);
    expect(complete.alerts.map((a) => a.event)).toEqual(['Very Dense Fog']);
    // A cancellation has no shape and works at once.
    const cancelled = await buildSachetIndex(
      first,
      fakeSachet({ ...files, '/cap_public_website/rss/rss_india.xml': feed('333333', '111111'), '/cap_public_website/FetchXMLFile?identifier=333333': cap('333333', { msgType: 'Cancel', references: 'Punjab-SDMA,IN-111111_1,x' }) }),
      'direct',
      NOW + 600_000,
    );
    expect(cancelled.alerts).toEqual([]);
  });

  it('gets through a day with many new warnings within 50 requests per run', async () => {
    const ids = Array.from({ length: 60 }, (_, i) => String(1_700_000 + i));
    let used = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (++used > 50) throw new Error('Too many subrequests.');
        const id = url.split('=')[1] ?? '';
        return new Response(url.includes('rss') ? feed(...ids) : url.includes('Polygon') ? polygon : cap(id));
      }),
    );
    let index = null;
    const stored: number[] = [];
    for (let run = 0; run < 3; run++) {
      used = 0;
      index = await buildSachetIndex(index, directSachet, 'direct', NOW);
      stored.push(index.alerts.length);
    }
    expect(stored).toEqual([20, 40, 60]);
  });

  it('starts a refresh for visitors through the relay, and at most every five minutes', async () => {
    resetMemoryStores();
    resetSachetCache();
    const asked: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (asked.push(url), Response.json({ texts: { '/cap_public_website/rss/rss_india.xml': feed() } }))));
    const relay = { relayUrl: 'https://relay.example/x', relayKey: 'key' };
    await refreshSachetForVisitor(relay, NOW);
    expect(asked[0]).toBe('https://relay.example/x');
    expect(refreshSachetForVisitor(relay, NOW + 4 * 60_000)).toBeNull();
    expect(refreshSachetForVisitor(relay, NOW + 6 * 60_000)).not.toBeNull();
    resetSachetCache();
    resetMemoryStores();
  });
});
