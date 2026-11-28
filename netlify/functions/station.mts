import type { Config, Context } from '@netlify/functions';
import { handleStationRequest } from '../lib/station.ts';

export default async (request: Request, context: Context): Promise<Response> =>
  handleStationRequest(request, { env: process.env, waitUntil: (promise) => context.waitUntil(promise) });

export const config: Config = {
  path: '/api/station',
  method: ['GET'],
  rateLimit: {
    windowLimit: 60,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
