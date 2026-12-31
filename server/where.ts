import type { WhereResponse } from '../shared/where-contract.ts';
import { json } from './errors.ts';

/** What Cloudflare knows about the connection of a request (request.cf). */
export interface ConnectionPlace {
  city?: unknown;
  region?: unknown;
  country?: unknown;
  latitude?: unknown;
  longitude?: unknown;
}

const text = (value: unknown, max: number): string | undefined => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined);

/** The visitor's approximate city, about as exact as a postcode area; null when the connection does not tell (VPNs, some mobile networks). */
export function handleWhere(cf: ConnectionPlace | undefined): Response {
  const name = text(cf?.city, 80);
  const latitude = Number(cf?.latitude ?? Number.NaN);
  const longitude = Number(cf?.longitude ?? Number.NaN);
  const region = text(cf?.region, 80);
  const country = text(cf?.country, 2);
  const known = name !== undefined && Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180;
  const body: WhereResponse = {
    place: known ? { name, ...(region && region !== name ? { region } : {}), ...(country && /^[A-Z]{2}$/.test(country) ? { countryCode: country } : {}), latitude: Math.round(latitude * 100) / 100, longitude: Math.round(longitude * 100) / 100 } : null,
  };
  // Different for every visitor, so nobody may keep it.
  return json(200, body, { 'cache-control': 'no-store' });
}
