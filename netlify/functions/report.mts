import type { Config } from '@netlify/functions';
import { handleReportRequest } from '../lib/report.ts';

export default async (request: Request): Promise<Response> => handleReportRequest(request, { env: process.env });

export const config: Config = {
  path: '/api/report',
  method: ['GET', 'POST'],
  rateLimit: {
    windowLimit: 5,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
