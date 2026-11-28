import type { Config } from '@netlify/functions';
import { runAlerts } from '../lib/push.ts';

/** Checks every subscriber's sky and sends the alerts that are due. */
export default async (): Promise<Response> => {
  const summary = await runAlerts(process.env);
  // eslint-disable-next-line no-console -- one summary line per run in the Netlify function log
  console.log(`[alerts] ${summary.subscribers} subscribers, ${summary.sent} sent, ${summary.removed} removed`);
  return new Response(null, { status: 204 });
};

export const config: Config = {
  schedule: '*/15 * * * *',
};
