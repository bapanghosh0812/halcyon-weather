import type { Config } from '@netlify/functions';
import { handleNotifyRequest } from '../lib/push.ts';

export default async (request: Request): Promise<Response> => handleNotifyRequest(request, { env: process.env });

export const config: Config = {
  path: '/api/notify',
  method: ['GET', 'POST', 'DELETE'],
  rateLimit: {
    windowLimit: 12,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
