/** An Open-Meteo request that has no second source: not sent while the limit is used up, and the limit noted when met. */
import { t } from '../../i18n/active.ts';
import { getJson, RequestFailure } from '../lib/http.ts';
import { noteFailure, openMeteoRests } from './fallback.ts';

export async function openMeteoJson(url: string, options: { signal?: AbortSignal; timeoutMs?: number }): Promise<unknown> {
  if (openMeteoRests()) throw new RequestFailure('http', t().errors.busy, 429);
  try {
    return await getJson(url, options);
  } catch (error) {
    noteFailure(error);
    throw error;
  }
}
