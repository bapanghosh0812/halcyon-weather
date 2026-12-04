import type { Config } from '@netlify/functions';
import { describeSachet, refreshSachet } from '../lib/warnings.ts';

/**
 * Keeps the index of official Indian warnings (NDMA SACHET: IMD and state
 * disaster authorities) fresh every 10 minutes, so each station request only
 * tests a point against it. Falls back to the Mumbai relay when SACHET refuses
 * Netlify's servers.
 */
export default async (): Promise<Response> => {
  const index = await refreshSachet({ relayUrl: process.env.CPCB_RELAY_URL, relayKey: process.env.CPCB_API_KEY?.trim() });
  // eslint-disable-next-line no-console -- one summary line per run in the Netlify function log
  console.log(`[warnings-refresh] ${describeSachet(index)}`);
  return new Response(null, { status: 204 });
};

export const config: Config = {
  schedule: '*/10 * * * *',
};
