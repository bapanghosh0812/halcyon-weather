/**
 * GET /api/forecast?lat&lon: MET Norway's forecast, passed through untouched
 * (the browser converts it) and shared through the edge cache. Their terms ask
 * for an identifying User-Agent, caching until Expires and If-Modified-Since.
 */
import { METNO_AGENT, metnoUrl } from '../src/core/weather/metno.ts';

const MIN_FRESH_S = 1800;
/** How long a stale copy may still answer while a new one is fetched. */
const KEEP_S = 6 * 3600;
const FRESH_UNTIL = 'x-fresh-until';

export interface ForecastDeps {
  cache?: Cache | null;
  waitUntil?: (promise: Promise<unknown>) => void;
  now?: number;
}

const problem = (status: number, code: string, message: string) => Response.json({ error: { code, message } }, { status, headers: { 'cache-control': 'no-store' } });

/** Asks MET, and stores the answer; with a stored copy, asks only whether it changed. Null when MET cannot be had. */
async function refresh(url: string, held: Response | undefined, { cache, waitUntil, now = Date.now() }: ForecastDeps): Promise<Response | null> {
  const headers: Record<string, string> = { accept: 'application/json', 'user-agent': METNO_AGENT };
  const since = held?.headers.get('last-modified');
  if (since) headers['if-modified-since'] = since;
  let upstream: Response;
  try {
    upstream = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  } catch {
    return null;
  }
  const unchanged = upstream.status === 304 && held !== undefined;
  if (!unchanged && !upstream.ok) return null;
  const expires = Date.parse(upstream.headers.get('expires') ?? '');
  const fresh = Math.max(now + MIN_FRESH_S * 1000, Number.isFinite(expires) ? expires : 0);
  const answer = new Response(unchanged ? held.body : upstream.body, {
    headers: {
      'content-type': 'application/json',
      'cache-control': `public, max-age=${KEEP_S}`,
      'last-modified': (unchanged ? since : upstream.headers.get('last-modified')) ?? '',
      [FRESH_UNTIL]: String(fresh),
    },
  });
  if (cache) {
    const stored = cache.put(url, answer.clone());
    if (waitUntil) waitUntil(stored);
    else await stored;
  }
  return answer;
}

export async function handleForecastRequest(request: Request, deps: ForecastDeps = {}): Promise<Response> {
  if (request.method !== 'GET') return problem(405, 'method_not_allowed', 'Use GET.');
  const query = new URL(request.url).searchParams;
  const lat = Number(query.get('lat') || Number.NaN);
  const lon = Number(query.get('lon') || Number.NaN);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return problem(400, 'bad_request', 'Provide valid lat and lon.');

  const url = metnoUrl(lat, lon);
  const now = deps.now ?? Date.now();
  const held = await deps.cache?.match(url);
  const freshUntil = Number(held?.headers.get(FRESH_UNTIL)) || 0;
  let answer: Response | null | undefined = held;
  if (!held) answer = await refresh(url, undefined, deps);
  else if (now >= freshUntil) {
    // Stale: answer at once and renew behind it.
    const renewal = refresh(url, held.clone(), deps);
    if (deps.waitUntil) deps.waitUntil(renewal);
    else answer = (await renewal) ?? held;
  }
  if (!answer) return problem(502, 'upstream_error', 'The forecast is unavailable right now.');

  const left = Math.round(((Number(answer.headers.get(FRESH_UNTIL)) || now) - now) / 1000);
  return new Response(answer.body, {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${Math.max(60, left)}, stale-while-revalidate=3600` },
  });
}
