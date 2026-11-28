import type { Config } from '@netlify/functions';
import { refreshCpcb } from '../lib/cpcb.ts';

/**
 * Downloads the CPCB network every 15 minutes into shared storage, so the
 * station API, city pages and alerts read a warm copy. data.gov.in only
 * accepts Indian networks, so the download goes through the Supabase relay
 * in Mumbai (CPCB_RELAY_URL).
 */
export default async (): Promise<Response> => {
  const key = process.env.CPCB_API_KEY?.trim();
  if (!key) {
    // eslint-disable-next-line no-console -- tells the site owner what to fix
    console.log('[cpcb-refresh] CPCB_API_KEY is not set for functions; official India AQI is off');
    return new Response(null, { status: 204 });
  }
  const status = await refreshCpcb(key, { relayUrl: process.env.CPCB_RELAY_URL });
  // eslint-disable-next-line no-console -- one summary line per run in the Netlify function log
  console.log(`[cpcb-refresh] ${status.ok ? `${status.count} stations via ${status.via}${status.region ? ` (${status.region})` : ''} in ${status.ms} ms` : `failed: ${status.problem}`}`);
  return new Response(null, { status: 204 });
};

export const config: Config = {
  schedule: '*/15 * * * *',
};
