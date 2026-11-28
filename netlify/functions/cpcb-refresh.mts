import type { Config } from '@netlify/functions';
import { cpcbStations, withBudget } from '../lib/cpcb.ts';

/**
 * Downloads the CPCB network every 15 minutes into shared storage, so the
 * station API, city pages and alerts read a warm copy instead of waiting on
 * data.gov.in themselves.
 */
export default async (): Promise<Response> => {
  const key = process.env.CPCB_API_KEY?.trim();
  if (!key) return new Response(null, { status: 204 });
  const stations = await withBudget(cpcbStations(key, { refresh: true }), 25_000);
  // eslint-disable-next-line no-console -- one summary line per run in the Netlify function log
  console.log(`[cpcb-refresh] ${stations ? `${stations.length} stations with a current AQI` : 'download failed or timed out'}`);
  return new Response(null, { status: 204 });
};

export const config: Config = {
  schedule: '*/15 * * * *',
};
