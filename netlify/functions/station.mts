import type { Config } from '@netlify/functions';
import { handleStationRequest } from '../lib/station.ts';

export default async (request: Request): Promise<Response> => handleStationRequest(request, { env: process.env });

export const config: Config = {
  path: '/api/station',
  method: ['GET'],
  rateLimit: {
    windowLimit: 60,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
