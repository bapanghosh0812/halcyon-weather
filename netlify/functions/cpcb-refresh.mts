import type { Config } from '@netlify/functions';
import { refreshCpcb } from '../lib/cpcb.ts';

/**
 * Downloads the CPCB network every 15 minutes into shared storage, so the
 * station API, city pages and alerts read a warm copy instead of waiting on
 * data.gov.in themselves. Falls back to the edge relay when the functions'
 * own network cannot reach data.gov.in.
 */
export default async (): Promise<Response> => {
  const key = process.env.CPCB_API_KEY?.trim();
  if (!key) {
    // eslint-disable-next-line no-console -- tells the site owner what to fix
    console.log('[cpcb-refresh] CPCB_API_KEY is not set for functions; official India AQI is off');
    return new Response(null, { status: 204 });
  }
  const site = (process.env.URL || process.env.SITE_URL || 'https://halcyon-weather.netlify.app').replace(/\/$/, '');
  const status = await refreshCpcb(key, { relayUrl: `${site}/api/cpcb-relay` });
  // eslint-disable-next-line no-console -- one summary line per run in the Netlify function log
  console.log(`[cpcb-refresh] ${status.ok ? `${status.count} stations via ${status.via} in ${status.ms} ms` : `failed: ${status.problem}`}`);
  return new Response(null, { status: 204 });
};

export const config: Config = {
  schedule: '*/15 * * * *',
};
