/**
 * Approximate visitor location for analytics, worked out on OUR server (ev-cto decision 0043).
 *
 * - The DB-IP City Lite file (CC BY 4.0, https://db-ip.com) is downloaded to this process and every lookup is
 *   local. No visitor data is sent to DB-IP or anyone else; DB-IP sees only our monthly download.
 * - Only country (ISO code), region (state) and city ever leave this module. Never latitude, longitude, or the
 *   IP address. The lite file has no postal codes.
 * - Nothing here stores or logs an IP address or a result.
 * - Never blocks startup: until the file loads (or if every download fails) every lookup returns nulls.
 *
 * Memory: the December 2026 file is 119 MB unpacked, held as one buffer (ev-accounts-api is Standard, 2 GB).
 */
import { gunzipSync } from 'node:zlib';
import { isIP } from 'node:net';
import { Reader } from 'maxmind';

export interface CoarseLocation {
  country: string | null;
  region: string | null;
  city: string | null;
}

interface DbipRecord {
  city?: { names?: { en?: string } };
  country?: { iso_code?: string };
  subdivisions?: Array<{ names?: { en?: string } }>;
}

interface GeoReader {
  get(ip: string): unknown;
}

const NONE: CoarseLocation = Object.freeze({ country: null, region: null, city: null });
/**
 * How often to check for a new monthly file. 🔴 Must stay below 2^31 - 1 ms (about 24.8 days): Node treats a
 * longer setInterval as 1 ms. A 30-day interval did exactly that in a boot test on 2026-12-04 and fired
 * hundreds of overlapping 59 MB downloads. A daily check that only downloads when the month changed.
 */
export const REFRESH_CHECK_MS = 24 * 60 * 60 * 1000;

let reader: GeoReader | null = null;
let loadedFor: string | null = null; // 'YYYY-MM' of the month the loaded file was fetched in
let inFlight: Promise<boolean> | null = null;
let refreshTimer: NodeJS.Timeout | null = null;

/**
 * US city names in DB-IP City Lite need tidying before they are counted (measured 2026-12-04 over the December
 * file, against the Census 2024 place and county-subdivision lists):
 *   - about 8,000 carry a neighbourhood in brackets, "Chicago (West Loop)": finer than a city, so it is dropped;
 *   - one city appears under several spellings, "Saint Paul" / "St Louis" / "Washington D.C.": Census style wins;
 *   - some are abbreviated, "Indpls", "Mt.", "Ft", "Hts", "Spgs", "N Lauderdale": expanded.
 * Outside the US only the bracketed neighbourhood is removed (the abbreviation rules are US conventions).
 */
const US_CITY_ALIASES: Record<string, string> = {
  indpls: 'Indianapolis',
  'washington d.c.': 'Washington',
  'washington dc': 'Washington',
  'district of columbia': 'Washington',
};
const US_WORDS: Array<[RegExp, string]> = [
  [/\b(?:Saint|St\.?)(?=\s)/g, 'St.'],
  [/\bMt\.?(?=\s)/g, 'Mount'],
  [/\bFt\.?(?=\s)/g, 'Fort'],
  [/^N(?=\s)/, 'North'],
  [/^S(?=\s)/, 'South'],
  [/^E(?=\s)/, 'East'],
  [/^W(?=\s)/, 'West'],
  [/\sHts\.?$/, ' Heights'],
  [/\sSpgs?\.?$/, ' Springs'],
  [/\sVlg\.?$/, ' Village'],
  [/\sPt\.?$/, ' Point'],
  [/\sTwp\.?$/, ' Township'],
  [/\sRch\.?$/, ' Ranch'],
  [/\sJct\.?$/, ' Junction'],
];

/** One spelling per city, never finer than a city. Null when nothing is left. */
export function tidyCity(raw: string | null | undefined, country: string | null | undefined): string | null {
  if (!raw) return null;
  let c = raw.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+/g, ' ').trim();
  if (!c) return null;
  if (country !== 'US') return c;
  const alias = US_CITY_ALIASES[c.toLowerCase()];
  if (alias) return alias;
  for (const [re, word] of US_WORDS) c = c.replace(re, word);
  return c;
}

/** The three coarse fields, from a DB-IP record. An explicit whitelist: nothing else can leak through. */
export function coarseLocation(record: unknown): CoarseLocation {
  if (!record || typeof record !== 'object') return { ...NONE };
  const r = record as DbipRecord;
  const country = r.country?.iso_code ?? null;
  return {
    country,
    region: r.subdivisions?.[0]?.names?.en ?? null,
    city: tidyCity(r.city?.names?.en, country),
  };
}

function isPrivate(ip: string): boolean {
  if (ip === '::1' || /^fe80:/i.test(ip) || /^f[cd][0-9a-f]{2}:/i.test(ip)) return true;
  const m = /^(\d+)\.(\d+)\./.exec(ip);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

/** Coarse location for an address; nulls when unknown, private, or the file is not loaded. */
export function lookupCoarseLocation(rawIp: string | undefined | null): CoarseLocation {
  if (!rawIp || !reader) return { ...NONE };
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(rawIp);
  const ip = mapped ? mapped[1]! : rawIp;
  if (!isIP(ip) || isPrivate(ip)) return { ...NONE };
  try {
    return coarseLocation(reader.get(ip));
  } catch {
    return { ...NONE };
  }
}

/** The DB-IP City Lite download for the month of `when` (UTC). */
export function dbipUrl(when: Date): string {
  const ym = `${when.getUTCFullYear()}-${String(when.getUTCMonth() + 1).padStart(2, '0')}`;
  return `https://download.db-ip.com/free/dbip-city-lite-${ym}.mmdb.gz`;
}

/**
 * Download this month's file (or last month's, early in a month before DB-IP publishes) and swap it in.
 * Returns true when a file loaded. On failure the previous reader, if any, stays in use.
 */
export function loadGeoDatabase(opts: { fetchImpl?: typeof fetch; now?: Date } = {}): Promise<boolean> {
  // One download at a time: a second caller shares the first one's result.
  if (!inFlight) inFlight = doLoad(opts).finally(() => { inFlight = null; });
  return inFlight;
}

async function doLoad(opts: { fetchImpl?: typeof fetch; now?: Date }): Promise<boolean> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? new Date();
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  for (const url of [dbipUrl(now), dbipUrl(lastMonth)]) {
    try {
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(120_000) });
      if (!res.ok) continue;
      const gz = Buffer.from(await res.arrayBuffer());
      const next = new Reader(gunzipSync(gz));
      reader = next;
      loadedFor = dbipUrl(now);
      console.info(`[geoIp] loaded ${url.split('/').pop()}`);
      return true;
    } catch (e) {
      console.warn(`[geoIp] could not load ${url.split('/').pop()}:`, (e as Error).message);
    }
  }
  return false;
}

/** Fire-and-forget: load now, then check daily and download only when the month has changed. Never throws. */
export function startGeoDatabase(): void {
  void loadGeoDatabase();
  if (!refreshTimer) {
    refreshTimer = setInterval(() => {
      if (loadedFor !== dbipUrl(new Date())) void loadGeoDatabase();
    }, REFRESH_CHECK_MS);
    refreshTimer.unref();
  }
}

/** Tests only: replace (or clear) the reader. */
export function resetGeoDatabaseForTests(next: GeoReader | null = null): void {
  reader = next;
  loadedFor = null;
}
