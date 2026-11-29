import type { Config } from '@netlify/functions';
import { SITE_URL } from '../../shared/site.ts';
import { handleCityRequest } from '../lib/cityPage.ts';

export default async (request: Request): Promise<Response> =>
  handleCityRequest(request, process.env.SITE_URL || SITE_URL, { waqi: process.env.WAQI_TOKEN, cpcb: process.env.CPCB_API_KEY });

export const config: Config = {
  path: ['/weather', '/weather/*'],
  method: ['GET'],
  // Generous enough for search-engine crawlers, which spread requests across many addresses.
  rateLimit: {
    windowLimit: 120,
    windowSize: 60,
    aggregateBy: ['ip', 'domain'],
  },
};
