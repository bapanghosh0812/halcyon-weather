import type { Config } from '@netlify/functions';
import { handleRainRequest } from '../lib/rain.ts';

export default async (request: Request): Promise<Response> => handleRainRequest(request);

export const config: Config = {
  path: '/api/rain',
  method: ['GET'],
  rateLimit: {
    windowLimit: 60,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
