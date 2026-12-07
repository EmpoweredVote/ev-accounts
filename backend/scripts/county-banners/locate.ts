/**
 * Stage 2 -- PRECISION. Where was this photograph actually taken?
 *
 * 🔴🔴 GEOMETRY IS THE ONLY TRUSTWORTHY MEMBERSHIP KEY. Sweeping a category named for a
 * county returns photographs from other counties and other STATES: a Colorado river
 * photograph once topped seven Nebraska counties, and sweeping the Indiana Dunes
 * categories for Gary returned Porter County. The county's own TIGER polygon is the
 * arbiter and nothing else is.
 *
 * 🔴 FILES WITH NO COORDINATES ARE KEPT SEPARATELY AS `unlocated`, NOT DISCARDED.
 * Carried forward from geocheck-commons-candidates.py: absence of a coordinate is not
 * evidence the photograph is elsewhere, and some of the best candidates are older
 * uploads with no GPS. They simply cannot be cleared automatically -- the spec's
 * round-2 caption rule is what will clear them.
 *
 * Spec: docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md
 */
import { commonsApi } from './commonsClient.js';
import type { ApiFn } from './sweep.js';
import type { CandidateFile } from './types.js';

/** Minimal shape of a database query, so tests need no live connection. */
export type QueryFn = (sql: string, params?: unknown[]) => Promise<Array<Record<string, unknown>>>;

/**
 * A county the pipeline was asked about has no polygon to test against.
 *
 * 🔴 This is a THROW and not an empty result on purpose. A county with no polygon
 * matches nothing, and "matched nothing" is exactly what a county with no photographs
 * looks like. A detector that reports "nothing found" is untrusted until it can tell
 * those two apart.
 */
export class MissingPolygonError extends Error {
  constructor(public readonly stateFips: string, message: string, public readonly geoids: string[] = []) {
    super(message);
    this.name = 'MissingPolygonError';
  }
}

const COUNTY_SQL = `
  SELECT geo_id,
         name,
         geometry IS NULL AS geom_null,
         CASE WHEN geometry IS NULL THEN false ELSE ST_IsValid(geometry) END AS geom_valid,
         CASE WHEN geometry IS NULL THEN false
              ELSE ST_XMin(geometry) >= -180 AND ST_XMax(geometry) <= 180
               AND ST_YMin(geometry) >= -90  AND ST_YMax(geometry) <= 90
         END AS geom_in_bounds
    FROM essentials.geofence_boundaries
   WHERE mtfcc = 'G4020' AND state = $1
   ORDER BY geo_id`;

/**
 * How many points one containment query may carry.
 *
 * 🔴 THIS QUERY HAS NO INDEX TO HIDE BEHIND AND ITS COST IS LINEAR IN THE POINT COUNT.
 * The points are constructed in the query, so nothing can be pre-indexed: the planner
 * nested-loops every point against the state's county polygons and runs ST_Contains on
 * each. EXPLAIN ANALYZE on prod, 500 scattered CA points: 532 ms — call it ~1 ms a point
 * as a FLOOR, since real photo coordinates cluster inside polygons rather than out over
 * the ocean. Los Angeles sends 35,727 points, so unbatched it is a ~38 s query against
 * role timeouts that run 8 s (authenticated) to 30 s (ev_api).
 *
 * ⚠ THIS IS A LATENT RISK, NOT A BUG ANYONE HAS SEEN BITE. Batched at 1,000 it cannot
 * bite at all, which is why the batching is here. Do not read it as the explanation for
 * any zero-candidate county you are looking at — see below.
 *
 * 🔴 WHAT ACTUALLY EMPTIED THE BIG CALIFORNIA COUNTIES WAS COMMONS, NOT POSTGRES.
 * On 2026-12-05/06 Alameda, Los Angeles, Orange, San Diego and Santa Clara all wrote out
 * `candidates: []` with an untouched `rejected: {}`, and the size correlation made this
 * query look guilty. The run log named the real cause:
 *     ! 06073 San Diego County: Commons failed after 4 attempts (last status 429)
 * They are the counties that issue the MOST Commons requests — Los Angeles sweeps 42,045
 * files, which is 841 metadata calls at 50 titles each on top of 609 category calls — so
 * they are simply the ones most likely to trip Wikimedia's rate limit. The correlation
 * with size was real; the mechanism was not this one. Fix rate limiting in
 * `commonsClient.ts` (honour `Retry-After`, back off harder on 429), not here.
 */
const MAX_POINTS_PER_QUERY = 1000;

// (mtfcc, geo_id) is the key -- geo_id alone is NOT unique and collides across layers.
const CONTAINS_SQL = `
  SELECT g.geo_id, f.title
    FROM unnest($2::text[], $3::float8[], $4::float8[]) AS f(title, lat, lon)
    JOIN essentials.geofence_boundaries g
      ON g.mtfcc = 'G4020'
     AND g.state = $1
     AND ST_Contains(g.geometry, ST_SetSRID(ST_MakePoint(f.lon, f.lat), 4326))`;

export interface AttachOptions { api?: ApiFn }

/**
 * The MediaWiki API's cap on a `titles=` list is **50 titles**, and that is the number this
 * batching used. But the request is a GET, so the OTHER cap — the server's URL length, ~8 KB —
 * binds first whenever the titles are long, and nothing here was counting bytes.
 *
 * 🔴 MEASURED, NOT INFERRED (2026-12-01, against Commons itself, using real swept titles):
 *     50 LONGEST  titles -> URL 14,865 chars -> HTTP 414 URI Too Long
 *     50 shortest titles -> URL  1,234 chars -> HTTP 200
 * Indiana's titles average 70 characters but run to 244, so an ordinary batch of 50 is ~4 KB and
 * fine, while a batch that happens to collect long ones is ~15 KB and fails.
 *
 * 🔴 AND IT FAILED THE WHOLE COUNTY, DETERMINISTICALLY. A 414 is not retryable, but the client
 * retried it four times and then threw, so Allen County (128 files) and Posey County (307) died
 * at exactly the same file count on every single run — which reads like a hang, not a bug.
 * They were the two counties that never completed across four sweeps of Indiana.
 *
 * ⚠ This is national, not an Indiana quirk: any county whose photographs have long filenames hits
 * it, and the failure mode is a county silently missing from the state's candidates.
 */
const MAX_TITLES_PER_REQUEST = 50;
/** Encoded budget for the `titles=` value alone, well under the ~8 KB whole-URL cap. */
const MAX_TITLES_ENCODED_CHARS = 5000;

/** Split titles into batches that respect BOTH the API's 50-title cap and the URL length cap. */
export function batchTitles(files: CandidateFile[]): CandidateFile[][] {
  const out: CandidateFile[][] = [];
  let cur: CandidateFile[] = [];
  let encoded = 0;
  for (const f of files) {
    // +3 for the encoded '|' separator.
    const cost = encodeURIComponent(f.title).length + 3;
    const wouldOverflow = cur.length >= MAX_TITLES_PER_REQUEST || (cur.length > 0 && encoded + cost > MAX_TITLES_ENCODED_CHARS);
    if (wouldOverflow) { out.push(cur); cur = []; encoded = 0; }
    cur.push(f);
    encoded += cost;
  }
  if (cur.length) out.push(cur);
  return out;
}

/** Fill in lat/lon from Commons, batched to respect the title cap AND the URL length cap. */
export async function attachCoordinates(files: CandidateFile[], opts: AttachOptions = {}): Promise<CandidateFile[]> {
  const api = opts.api ?? commonsApi;
  const coords = new Map<string, { lat: number; lon: number }>();
  for (const batch of batchTitles(files)) {
    const d = (await api({ action: 'query', titles: batch.map((f) => f.title).join('|'), prop: 'coordinates', coprimary: 'all', colimit: 500 })) as
      { query?: { pages?: Array<{ title: string; coordinates?: Array<{ lat?: number; lon?: number }> }> } };
    for (const p of d.query?.pages ?? []) {
      const c = p.coordinates?.[0];
      if (typeof c?.lat === 'number' && typeof c?.lon === 'number') coords.set(p.title, { lat: c.lat, lon: c.lon });
    }
  }
  return files.map((f) => {
    const c = coords.get(f.title);
    return c ? { ...f, lat: c.lat, lon: c.lon } : f;
  });
}

/** Every county in the state, from our own boundary table. */
export async function listCounties(stateFips: string, query: QueryFn): Promise<Array<{ geoid: string; name: string }>> {
  const rows = await query(COUNTY_SQL, [stateFips]);
  if (rows.length === 0) {
    throw new MissingPolygonError(stateFips, `No G4020 county polygons for state '${stateFips}'. Refusing to report zero candidates for a state we cannot test against.`);
  }
  // 🔴 A COUNTY'S POLYGON CAN BE PRESENT AND USELESS, and then that county matches
  // nothing and arrives at the operator looking exactly like a county with no
  // photographs. NULL, invalid, and valid-but-in-the-wrong-CRS all do this: Holladay's
  // five wards were Web Mercator metres tagged SRID 4326 and passed every other
  // geometric check while matching no address at all.
  const unusable = rows.filter((r) => r.geom_null === true || r.geom_valid === false || r.geom_in_bounds === false);
  if (unusable.length > 0) {
    const named = unusable.map((r) => `${String(r.geo_id)} (${String(r.name)})`).join(', ');
    throw new MissingPolygonError(
      stateFips,
      `${unusable.length} county polygon(s) in state '${stateFips}' are NULL, invalid, or outside earth bounds: ${named}. Refusing to report zero candidates for a county we cannot test against.`,
      unusable.map((r) => String(r.geo_id)),
    );
  }
  return rows.map((r) => ({ geoid: String(r.geo_id), name: String(r.name) }));
}

/**
 * The county's own bounding box, for the coordinate lane.
 *
 * 🔴 RETURNED AS NULL ONLY WHEN THE COUNTY IS ABSENT, NEVER WHEN IT IS MERELY EMPTY. A county we
 * cannot box is a county the coordinate lane cannot search, and that must read as "not searched",
 * not as "searched and found nothing" — the same distinction `swept` exists to keep.
 */
const COUNTY_BBOX_SQL = `
  SELECT ST_YMax(geometry) AS north, ST_YMin(geometry) AS south,
         ST_XMin(geometry) AS west,  ST_XMax(geometry) AS east
    FROM essentials.geofence_boundaries
   WHERE mtfcc = 'G4020' AND state = $1 AND geo_id = $2 AND geometry IS NOT NULL`;

export interface CountyBox { north: number; south: number; west: number; east: number }

export async function countyBoundingBox(
  stateFips: string, geoid: string, query: QueryFn,
): Promise<CountyBox | null> {
  const rows = await query(COUNTY_BBOX_SQL, [stateFips, geoid]);
  const r = rows[0];
  if (!r) return null;
  const box = { north: Number(r.north), south: Number(r.south), west: Number(r.west), east: Number(r.east) };
  if (![box.north, box.south, box.west, box.east].every(Number.isFinite)) return null;
  return box;
}

export interface AssignResult {
  located: Map<string, CandidateFile[]>;
  unlocated: CandidateFile[];
  outside: CandidateFile[];
}

/** Sort files into the counties that contain them, those we cannot place, and those outside. */
export async function assignToCounties(files: CandidateFile[], stateFips: string, query: QueryFn): Promise<AssignResult> {
  // Establish the state HAS polygons before concluding anything from a non-match.
  await listCounties(stateFips, query);

  const located = new Map<string, CandidateFile[]>();
  const unlocated = files.filter((f) => f.lat === null || f.lon === null);
  const placeable = files.filter((f) => f.lat !== null && f.lon !== null);
  if (placeable.length === 0) return { located, unlocated, outside: [] };

  const byTitle = new Map(placeable.map((f) => [f.title, f]));
  const matched = new Set<string>();
  for (let i = 0; i < placeable.length; i += MAX_POINTS_PER_QUERY) {
    const chunk = placeable.slice(i, i + MAX_POINTS_PER_QUERY);
    const rows = await query(CONTAINS_SQL, [
      stateFips,
      chunk.map((f) => f.title),
      chunk.map((f) => f.lat as number),
      chunk.map((f) => f.lon as number),
    ]);
    for (const r of rows) {
      const title = String(r.title);
      const geoid = String(r.geo_id);
      const file = byTitle.get(title);
      if (!file) continue;
      matched.add(title);
      const list = located.get(geoid) ?? [];
      list.push(file);
      located.set(geoid, list);
    }
  }
  // A coordinate inside no county is a finding -- a bad geotag or a photo genuinely
  // elsewhere. It is counted and returned, never quietly dropped.
  const outside = placeable.filter((f) => !matched.has(f.title));
  return { located, unlocated, outside };
}

/**
 * The names of places inside a county, and whether we hold a place list for that state at all.
 *
 * 🔴 THE SECOND HALF OF THAT RETURN IS THE POINT. Measured on prod 2026-11-20: 52 states have
 * G4020 county polygons and only 32 have G4110 place polygons — Nebraska and Delaware, the two
 * states this programme has swept, have NONE. An empty list therefore means one of two
 * completely different things, and a caption rule that could not tell them apart would report
 * "no caption evidence" across 20 states and look like a finding rather than a gap.
 *
 * `placeListAvailable` is false only when the STATE has no place polygons. A county that
 * genuinely contains no incorporated place returns an empty list with the flag TRUE.
 */
const PLACES_SQL = `
  WITH c AS (
    SELECT geometry FROM essentials.geofence_boundaries
     WHERE mtfcc = 'G4020' AND state = $1 AND geo_id = $2
  ), p AS (
    SELECT name, geometry FROM essentials.geofence_boundaries
     WHERE mtfcc = 'G4110' AND state = $1
  )
  SELECT (SELECT count(*) FROM p) AS state_places,
         coalesce((
           SELECT array_agg(p.name ORDER BY p.name)
             FROM p, c
            WHERE ST_Contains(c.geometry, ST_Centroid(p.geometry))
         ), ARRAY[]::text[]) AS places`;

export async function listPlacesInCounty(
  stateFips: string, geoid: string, query: QueryFn,
): Promise<{ places: string[]; placeListAvailable: boolean }> {
  const rows = await query(PLACES_SQL, [stateFips, geoid]);
  const row = rows[0] ?? {};
  // 🔴 TIGER STORES THE LSAD SUFFIX IN THE NAME: 'Champaign city', 'Bondville village',
  // 'St. Joseph village'. A caption says "Urbana, Illinois", never "Urbana city, Illinois", so
  // matching the stored names verbatim would have made this list DEAD WEIGHT in all 32 states
  // that have one — present, queried, and never matching anything. Found by running this query
  // against prod rather than against the fake db in the tests above.
  const places = ((row.places as string[] | null) ?? [])
    .map((n) => n.replace(/\s+(city|town|village|borough|municipality|township|CDP)$/i, '').trim())
    .filter(Boolean);
  return {
    places: [...new Set(places)],
    placeListAvailable: Number(row.state_places ?? 0) > 0,
  };
}
