import { AIRPORT_NAMES } from './airports-data.ts';
import { jsonStore } from './blobs.ts';

/**
 * Every airport weather report in the world, from one file.
 *
 * aviationweather.gov publishes the newest report of each station as a
 * compressed table (about 270 KB). The warnings job downloads it every 10
 * minutes and stores one compact copy, so a visitor's request reads it
 * instead of asking the service, which can take many seconds.
 *
 * A job gets little CPU time, so the table is only scanned, never turned into
 * objects: each kept line goes under its degree of latitude, and a request
 * parses only the few degrees around its place.
 */

const FILE_URL = 'https://aviationweather.gov/data/cache/metars.cache.csv.gz';
const STORE = 'halcyon-cache';
const KEY = 'metar-world';
/** An older copy is not used: the service is then asked directly. */
export const SNAPSHOT_USABLE_MS = 30 * 60_000;
const MEMORY_MS = 4 * 60_000;
/** The file holds about the last hour. Airports that closed since are kept this long, to say when they last reported. */
const KEEP_MS = 12 * 3600_000;
/** Fewer stations than this means a broken download. */
const MIN_STATIONS = 1000;

export interface MetarSnapshot {
  at: number;
  /** Since when the table has been kept without a gap: airports that closed before then are not in it. */
  since?: number;
  /**
   * Lines "id,time,lat,lon,temp,dew,dir,knots,gust,miles,inHg;weather;metres" by whole degree of latitude:
   * the file's own text, so nothing is converted until a place asks.
   */
  rows: Record<string, string>;
}

/** Scans the table: finds where the kept parts of each line begin and end, and copies them as they are. */
export function parseMetarCsv(csv: string): { rows: Record<string, string>; ids: Set<string> } {
  const lists: Record<string, string[]> = {};
  const ids = new Set<string>();
  // The columns are found by the names in the file's first line, so a new column never shifts the values.
  const names = /^raw_text,.*$/m.exec(csv.slice(0, 2000))?.[0].split(',').slice(1) ?? [];
  const latitudeAt = names.indexOf('latitude');
  const pressureAt = names.indexOf('altim_in_hg');
  const weatherAt = names.indexOf('wx_string');
  if (names[0] !== 'station_id' || latitudeAt < 0 || pressureAt < latitudeAt || weatherAt < pressureAt) return { rows: {}, ids };
  for (let start = 0, end; start < csv.length; start = end + 1) {
    end = csv.indexOf('\n', start);
    if (end < 0) end = csv.length;
    // Report lines begin with the raw text in quotes; everything else is header.
    if (csv.charCodeAt(start) !== 34) continue;
    const first = csv.indexOf('",', start + 1) + 2;
    if (first < 2 || first >= end) continue;
    let comma = first - 1;
    let id = '';
    let latitude = NaN;
    let pressureEnd = 0;
    let weather = '';
    for (let column = 0; column <= weatherAt; column++) {
      const next = csv.indexOf(',', comma + 1);
      if (next < 0 || next > end) break;
      if (column === 0) id = csv.slice(first, next);
      else if (column === latitudeAt) latitude = parseFloat(csv.slice(comma + 1, next));
      else if (column === pressureAt) pressureEnd = next;
      else if (column === weatherAt) weather = csv.slice(comma + 1, next);
      comma = next;
    }
    if (!id || !pressureEnd || !Number.isFinite(latitude)) continue;
    const height = csv.slice(csv.lastIndexOf(',', end - 1) + 1, end).trim();
    (lists[Math.floor(latitude)] ??= []).push(`${csv.slice(first, pressureEnd)};${weather};${height}`);
    ids.add(id);
  }
  const rows: Record<string, string> = {};
  for (const degree in lists) rows[degree] = (lists[degree] as string[]).join('\n');
  return { rows, ids };
}

/** The new table, plus stations of the previous copy that are no longer in it but reported in the last 12 hours. */
export function buildSnapshot(csv: string, previous: MetarSnapshot | null, nowMs = Date.now()): MetarSnapshot | null {
  const { rows, ids } = parseMetarCsv(csv);
  if (ids.size < MIN_STATIONS) return null;
  // Times in one format compare as text.
  const oldest = new Date(nowMs - KEEP_MS).toISOString();
  for (const degree in previous?.rows) {
    let kept = '';
    for (const line of (previous.rows[degree] as string).split('\n')) {
      const comma = line.indexOf(',');
      if (!ids.has(line.slice(0, comma)) && line.slice(comma + 1, comma + 25) >= oldest) kept += `\n${line}`;
    }
    if (kept) rows[degree] = rows[degree] ? `${rows[degree]}${kept}` : kept.slice(1);
  }
  return { at: nowMs, since: previous?.since ?? nowMs, rows };
}

/** Whether the table is too young to know the airports that closed for the night. */
export const isYoung = (snapshot: MetarSnapshot, nowMs: number): boolean => nowMs - (snapshot.since ?? nowMs) < KEEP_MS;

/** The station's name, or its code when it is not in the list. */
export function airportName(id: string): string {
  const at = AIRPORT_NAMES.indexOf(`\n${id}=`);
  if (at < 0) return id;
  const from = at + id.length + 2;
  return AIRPORT_NAMES.slice(from, AIRPORT_NAMES.indexOf('\n', from));
}

const value = (text: string | undefined): number | null => {
  const n = text ? parseFloat(text) : NaN;
  return Number.isFinite(n) ? n : null;
};

/**
 * The stored reports inside a box, in the shape aviationweather.gov's own
 * interface answers with, so one reader serves both.
 */
export function reportsInBox(snapshot: MetarSnapshot, south: number, west: number, north: number, east: number): Record<string, unknown>[] {
  const found: Record<string, unknown>[] = [];
  for (let degree = Math.floor(south); degree <= Math.floor(north); degree++) {
    for (const line of snapshot.rows[degree]?.split('\n') ?? []) {
      const [columns = '', weather, elevation] = line.split(';');
      const [id = '', time = '', lat, lon, temp, dew, dir, wind, gust, miles, inches] = columns.split(',');
      const latitude = Number(lat);
      const longitude = Number(lon);
      if (latitude < south || latitude > north || longitude < west || longitude > east) continue;
      const altimeter = value(inches);
      found.push({
        icaoId: id,
        name: airportName(id),
        lat: latitude,
        lon: longitude,
        obsTime: Date.parse(time) / 1000,
        temp: value(temp),
        dewp: value(dew),
        wdir: value(dir),
        wspd: value(wind),
        wgst: value(gust),
        visib: value(miles),
        altim: altimeter === null ? null : Math.round(altimeter * 338.639) / 10,
        elev: value(elevation),
        wxString: weather ?? '',
      });
    }
  }
  return found;
}

/* ---------------- Storage and refresh ---------------- */

let memory: { snapshot: MetarSnapshot | null; readAt: number } | null = null;
let refreshing: Promise<boolean> | null = null;
let visitorRefreshAt = 0;

/** Test hook. */
export function resetMetarCache(): void {
  memory = null;
  refreshing = null;
  visitorRefreshAt = 0;
}

async function stored(): Promise<MetarSnapshot | null> {
  if (memory && Date.now() - memory.readAt < MEMORY_MS) return memory.snapshot;
  const snapshot = await jsonStore(STORE)
    .get<MetarSnapshot>(KEY)
    .catch(() => null);
  memory = { snapshot, readAt: Date.now() };
  return snapshot;
}

/** The world's reports, or null when there is no copy young enough to use. */
export async function readMetarSnapshot(nowMs = Date.now()): Promise<MetarSnapshot | null> {
  const snapshot = await stored();
  return snapshot?.rows && nowMs - snapshot.at < SNAPSHOT_USABLE_MS ? snapshot : null;
}

/** The file arrives compressed; some networks unpack it on the way. */
async function unpack(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}

/** Downloads and stores the world's reports: one KV write. False when the download failed. */
export function refreshMetarSnapshot(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const response = await fetch(FILE_URL, { headers: { 'user-agent': 'Halcyon-Weather/1.0' }, signal: AbortSignal.timeout(20_000) });
      if (!response.ok) return false;
      const snapshot = buildSnapshot(await unpack(await response.arrayBuffer()), await stored());
      if (!snapshot) return false;
      memory = { snapshot, readAt: Date.now() };
      await jsonStore(STORE).set(KEY, snapshot);
      return true;
    } catch {
      return false;
    }
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** A refresh started by a visitor because the job's copy is missing or old; null when one was started lately. */
export function refreshMetarForVisitor(nowMs = Date.now()): Promise<boolean> | null {
  if (nowMs - visitorRefreshAt < 5 * 60_000) return null;
  visitorRefreshAt = nowMs;
  return refreshMetarSnapshot();
}
