/**
 * Visitor reach totals (ev-cto decision 0043, option B; table ops.visitor_reach_daily, CA_0465).
 *
 * Every EV site calls GET /api/geo once per page load, including visitors whose ad blocker stops PostHog. Each
 * answer adds one to an in-memory total for (UTC day, country, region, city); a timer writes the totals in one
 * batched upsert. Only those five values ever reach the database: no IP, no user agent, no visitor id.
 *
 * Bots and scripts are skipped by user agent (a filter, not a wall). A failed write keeps its counts for the next
 * flush; the in-memory map is capped so a long database outage cannot grow it without bound. Counts still in
 * memory when the process dies are lost; that is accepted.
 */
import type { CoarseLocation } from './geoIp.js';

interface Queryable {
  query(text: string, params?: unknown[]): Promise<unknown>;
}

export const FLUSH_MS = 5 * 60 * 1000;
export const MAX_PENDING_KEYS = 20_000;

const NOT_A_PERSON = /bot|crawl|spider|slurp|headless|lighthouse|preview|monitor|scrapy|curl|wget|python|node|go-http|axios|okhttp|java\//i;

let pending = new Map<string, number>();
let timer: NodeJS.Timeout | null = null;

/** Count one /api/geo answer. Never throws. */
export function recordReach(loc: CoarseLocation, userAgent: string | undefined, now: Date = new Date()): void {
  if (!userAgent || !userAgent.includes('Mozilla') || NOT_A_PERSON.test(userAgent)) return;
  const key = [now.toISOString().slice(0, 10), loc.country ?? '', loc.region ?? '', loc.city ?? ''].join('|');
  const had = pending.get(key);
  if (had === undefined && pending.size >= MAX_PENDING_KEYS) return;
  pending.set(key, (had ?? 0) + 1);
}

/** Write the pending totals in one upsert. On failure the counts go back into the map. Never throws. */
export async function flushReach(db: Queryable): Promise<void> {
  if (pending.size === 0) return;
  const batch = pending;
  pending = new Map();
  const days: string[] = [];
  const countries: string[] = [];
  const regions: string[] = [];
  const cities: string[] = [];
  const visits: number[] = [];
  for (const [key, n] of batch) {
    const [day, country, region, city] = key.split('|') as [string, string, string, string];
    days.push(day);
    countries.push(country);
    regions.push(region);
    cities.push(city);
    visits.push(n);
  }
  try {
    await db.query(
      `INSERT INTO ops.visitor_reach_daily (day, country, region, city, visits)
       SELECT * FROM unnest($1::date[], $2::text[], $3::text[], $4::text[], $5::int[])
       ON CONFLICT (day, country, region, city) DO UPDATE SET visits = ops.visitor_reach_daily.visits + EXCLUDED.visits`,
      [days, countries, regions, cities, visits],
    );
  } catch (e) {
    for (const [key, n] of batch) {
      const had = pending.get(key);
      if (had === undefined && pending.size >= MAX_PENDING_KEYS) continue;
      pending.set(key, (had ?? 0) + n);
    }
    console.warn('[reach] flush failed; keeping counts for the next try:', (e as Error).message);
  }
}

/** Start the flush timer (every 5 minutes). Idempotent. */
export function startReachCounter(db: Queryable): void {
  if (timer) return;
  timer = setInterval(() => void flushReach(db), FLUSH_MS);
  timer.unref();
}

/** Tests only. */
export function pendingReachForTests(): Record<string, number> {
  return Object.fromEntries(pending);
}

/** Tests only. */
export function resetReachForTests(): void {
  pending = new Map();
}
