import { fetchCpcbStations, lastCpcbProblem, relayToken } from '../lib/cpcb-core.ts';

/**
 * Downloads the CPCB network from Netlify's edge network on behalf of the
 * scheduled cpcb-refresh job, for when data.gov.in does not answer the
 * functions' own network. Only that job can call it: the request must carry
 * a token derived from the CPCB key, otherwise the endpoint does not exist.
 */

declare const Netlify: { env: { get(name: string): string | undefined } };

const notFound = () => new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });

export default async function handler(request: Request): Promise<Response> {
  if (request.method !== 'POST') return notFound();
  const key = Netlify.env.get('CPCB_API_KEY')?.trim();
  const presented = request.headers.get('x-halcyon-relay');
  if (!key || !presented || presented !== (await relayToken(key))) return notFound();

  const started = Date.now();
  const stations = await fetchCpcbStations(key);
  const body = stations?.length ? { ok: true, ms: Date.now() - started, stations } : { ok: false, problem: lastCpcbProblem() ?? 'no stations' };
  return new Response(JSON.stringify(body), {
    status: stations?.length ? 200 : 502,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
}

export const config = {
  path: '/api/cpcb-relay',
  rateLimit: {
    windowLimit: 10,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
