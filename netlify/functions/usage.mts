import type { Config, Context } from '@netlify/functions';
import { handleCrash, handlePulse } from '../lib/usage.ts';

/**
 * Anonymous usage counts (/api/pulse) and crash reports (/api/crash).
 * The IP address and country are only used inside the one-way daily hash and
 * the country tally; neither is stored as such.
 */
export default async (request: Request, context: Context): Promise<Response> => {
  const deps = { env: process.env, ip: context.ip, country: context.geo?.country?.code };
  return new URL(request.url).pathname === '/api/crash' ? handleCrash(request, deps) : handlePulse(request, deps);
};

export const config: Config = {
  path: ['/api/pulse', '/api/crash'],
  method: ['POST'],
  rateLimit: {
    windowLimit: 30,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
