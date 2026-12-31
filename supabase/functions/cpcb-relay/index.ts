// Halcyon CPCB relay: a Supabase Edge Function invoked in Mumbai (ap-south-1).
//
// data.gov.in only accepts connections from Indian networks, so Halcyon's
// scheduled job (on Cloudflare, outside India) asks this function, running in India,
// to download the CPCB real-time network and hand back the rows.
//
// Setup (Supabase dashboard):
//   1. Edge Functions → Deploy a new function → Via Editor, name it "cpcb-relay",
//      replace the sample with this file and deploy.
//   2. Turn off "Verify JWT" for the function: requests are authenticated by the
//      x-halcyon-relay token below instead.
//   3. Edge Functions → Secrets → add CPCB_API_KEY (the data.gov.in key).
//   4. Put the function URL into the Cloudflare Worker as the secret CPCB_RELAY_URL.
//
// The token is SHA-256("halcyon-cpcb-relay:" + key): only a caller that knows
// the key can produce it, and the key itself never travels. Any other request
// gets a 404.

const RESOURCE = 'https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69';
const FIELDS = 'station,last_update,latitude,longitude,pollutant_id,avg_value';
const PAGE_SIZE = 1000;
const MAX_PAGES = 10;

async function relayToken(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`halcyon-cpcb-relay:${key}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

interface Page {
  total?: unknown;
  records?: unknown;
}

async function fetchPage(key: string, page: number): Promise<Page> {
  const url = `${RESOURCE}?api-key=${encodeURIComponent(key)}&format=json&fields=${FIELDS}&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`;
  const response = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`data.gov.in answered HTTP ${response.status}`);
  return (await response.json()) as Page;
}

const cell = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? value : null);

// ---- SACHET (NDMA's official CAP alerts), also hosted by NIC in India ----
// Body {"sachet": ["/cap_public_website/…", …]}: only these public alert paths
// are fetched, at most 80 per call, and polygon files are thinned to 240
// points per ring so the answer stays small.
const SACHET = 'https://sachet.ndma.gov.in';
const SACHET_PATH = /^\/cap_public_website\/(rss\/rss_india\.xml|FetchXMLFile\?identifier=\d{6,24}|FetchPolygonXMLFile\?identifier=\d{6,24})$/;

function thinPolygons(xml: string): string {
  return xml.replace(/<polygon>([\s\S]*?)<\/polygon>/g, (_whole, body: string) => {
    const pairs = body.trim().split(/\s+/);
    if (pairs.length <= 240) return `<polygon>${pairs.join(' ')}</polygon>`;
    const step = pairs.length / 240;
    const kept = Array.from({ length: 240 }, (_, i) => pairs[Math.floor(i * step)]);
    kept.push(pairs[0]);
    return `<polygon>${kept.join(' ')}</polygon>`;
  });
}

async function sachetTexts(paths: string[]): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  const queue = paths.filter((p) => SACHET_PATH.test(p)).slice(0, 80);
  const worker = async () => {
    for (let path = queue.shift(); path !== undefined; path = queue.shift()) {
      try {
        const response = await fetch(`${SACHET}${path}`, { headers: { accept: 'application/xml, text/xml, text/html' }, signal: AbortSignal.timeout(20_000) });
        const text = response.ok ? await response.text() : null;
        out[path] = text === null ? null : path.includes('Polygon') ? thinPolygons(text) : text.slice(0, 400_000);
      } catch {
        out[path] = null;
      }
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return out;
}

Deno.serve(async (request: Request) => {
  const key = (Deno.env.get('CPCB_API_KEY') ?? '').trim();
  if (request.method !== 'POST' || !key || request.headers.get('x-halcyon-relay') !== (await relayToken(key))) {
    return new Response('Not found', { status: 404 });
  }

  if ((request.headers.get('content-type') ?? '').includes('application/json')) {
    try {
      const body = (await request.json()) as { sachet?: unknown };
      if (Array.isArray(body.sachet)) {
        const paths = body.sachet.filter((p): p is string => typeof p === 'string');
        return Response.json({ ok: true, texts: await sachetTexts(paths) }, { headers: { 'cache-control': 'no-store' } });
      }
    } catch {
      return Response.json({ ok: false, problem: 'bad request' }, { status: 400, headers: { 'cache-control': 'no-store' } });
    }
  }

  const started = Date.now();
  try {
    const first = await fetchPage(key, 0);
    const recordsOf = (page: Page): unknown[] => {
      // Without one page a station can lose its worst pollutant and look cleaner than it is.
      if (!Array.isArray(page.records)) throw new Error('data.gov.in left out a page');
      return page.records;
    };
    const firstRecords = recordsOf(first);
    const total = Number(first.total) || firstRecords.length;
    const pages = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE));
    const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchPage(key, i + 1)));
    // Compact rows: [station, last_update, latitude, longitude, pollutant_id, avg_value].
    const rows = [firstRecords, ...rest.map(recordsOf)].flat().map((record) => {
      const r = (record ?? {}) as Record<string, unknown>;
      return [cell(r.station), cell(r.last_update), cell(r.latitude), cell(r.longitude), cell(r.pollutant_id), cell(r.avg_value)];
    });
    return Response.json({ ok: true, ms: Date.now() - started, rows }, { headers: { 'cache-control': 'no-store' } });
  } catch (error) {
    const problem = error instanceof Error ? error.message.slice(0, 200) : 'download failed';
    return Response.json({ ok: false, problem }, { status: 502, headers: { 'cache-control': 'no-store' } });
  }
});
