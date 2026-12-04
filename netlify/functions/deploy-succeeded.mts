import { SITE_URL } from '../../shared/site.ts';
import { releaseUrls, submitIndexNow } from '../lib/indexnow.ts';

/**
 * Runs by itself after every successful deploy (Netlify's deploy-succeeded
 * event). On production releases it announces the main pages through IndexNow;
 * previews and branch deploys are skipped.
 */
export default async (request: Request): Promise<Response> => {
  let context = '';
  try {
    const body = (await request.json()) as { payload?: { context?: unknown } };
    context = typeof body.payload?.context === 'string' ? body.payload.context : '';
  } catch {
    /* no payload: treated as not production */
  }
  if (context !== 'production') return new Response(null, { status: 204 });
  const site = process.env.SITE_URL || SITE_URL;
  const result = await submitIndexNow(site, releaseUrls(site));
  // eslint-disable-next-line no-console -- one summary line in the Netlify function log
  console.log(`[indexnow] sent ${result.sent}, failed ${result.failed}, answers ${result.statuses.join(',')}`);
  return new Response(null, { status: 204 });
};
