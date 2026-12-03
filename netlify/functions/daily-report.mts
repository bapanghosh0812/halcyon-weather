import type { Config } from '@netlify/functions';
import { runDailyReport } from '../lib/dailyReport.ts';

/** Every morning at 9:00 India time: yesterday's anonymous numbers, by email to the owner. */
export default async (): Promise<Response> => {
  const { summary, emailed } = await runDailyReport({ env: process.env });
  // eslint-disable-next-line no-console -- one summary line per run in the Netlify function log
  console.log(`[daily-report] ${summary.day}: ${summary.visitors} visitors, ${summary.crashEvents} crashes, emailed ${emailed}`);
  return new Response(null, { status: 204 });
};

export const config: Config = {
  schedule: '30 3 * * *',
};
