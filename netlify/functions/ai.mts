import type { Config, Context } from '@netlify/functions';
import { handleAiRequest } from '../lib/gateway.ts';

export default async (request: Request, context: Context): Promise<Response> =>
  handleAiRequest(request, { env: process.env, clientIp: context.ip });

export const config: Config = {
  path: '/api/ai',
  method: ['GET', 'POST'],
  // Enforced at Netlify's edge before the function is even invoked.
  rateLimit: {
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
