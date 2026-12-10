/**
 * essentialsBrowseService — browse-by-location endpoints.
 *
 * Provides cascading location selection (State → County → City/Township)
 * and area-based politician lookup via PostGIS geofence intersection.
 *
 * This replaces the need for geocoding area queries (cities, ZIPs, counties)
 * which the Census Geocoder cannot handle.
 */

import { NOT_FULL_BODY_SQL } from './committeeFilters.js';
import { pool } from './db.js';
import { cache } from './cache.js';
import type { PoliticianFlatRecord, FinanceSummary } from './essentialsService.js';
import { mapTransitionFields } from './transitionDisplay.js';
import {
  MTFCC_DISTRICT_TYPE_GUARD,
  UNRESOLVABLE_PAIR_MTFCC_SQL_LIST,
  type GeoPair,
} from './geoIdGuard.js';
import {
  fingerprintOf,
  seedKey,
  readGeofenceVersion,
  readStoredPairs,
  writeStoredPairs,
  filterSeedsPresent,
  OVERLAP_STORE_ENABLED,
  type Queryable,
} from './geoOverlapStore.js';
import { PHOTO_RESTRICTION_SELECT_SQL, type PhotoRestriction } from './photoRestriction.js';
import { IS_INCUMBENT_SELECT_SQL } from './incumbency.js';
import { SEAT_TRANSITION_SELECT_SQL, SEAT_TRANSITION_JOINS_SQL } from './transitionQuery.js';
import { OFFICE_DESCRIPTION_SELECT_SQL } from './officeDescriptionQuery.js';

// Overlap resolution is pure geometry — it only changes when geofence boundaries
// are (re)loaded, which happens during seeding, not at request time. Caching the
// result keyed by the seed set makes repeat browses of the same area near-instant.
//
// 🔴 SINCE CC_0511 THIS TTL IS A MEMORY BOUND AND NOTHING MORE. It used to be
// the correctness mechanism: one hour was how long a stale overlap could be
// served after a seed, so the number was a guess at how late an answer was
// allowed to be. Correctness has moved into the KEY — `overlap:v3:` carries the
// geofence version and the resolver's fingerprint, so a changed boundary or a
// changed constant makes every older entry unreachable the instant it happens,
// at any TTL. The value stays at 3600 only to stop Redis filling with seed sets
// nobody browses twice.
//
// ⚠ Do not re-derive the old reasoning from the old number. Shortening this no
// longer makes anything fresher, and lengthening it no longer risks staleness.
const OVERLAP_CACHE_TTL_SECONDS = 3600;

// Minimum interior-overlap fraction for a Branch-3 district (county / school /
// legislative) to count as overlapping a browsed area. TIGER polygon boundaries
// are imprecise, so neighboring districts often clip a browsed city by a fraction
// of a percent — real edge slivers that read as broken data (e.g. West Covina
// intersected 7 school districts; 3 are ~20-51% of the city, 4 were <1.2% slivers).
// Measured against the SMALLER of the two polygons so it works whether the seed is
// a small city (district covers X% of the city) or a large county (small district
// sits Y% inside the county). 3% cleanly separates real splits (always >>10% here)
// from boundary-imprecision slivers. Only affects AREA browse, not address lookups
// (those are point-in-polygon via ST_Covers, unaffected).
const MIN_OVERLAP_FRACTION = 0.03;

// FIPS → state abbreviation mapping
// Exported for locationSearchService.ts (212-04) — the resolver needs to map a
// geofence_boundaries.state FIPS code to a USPS abbrev when a matched
// governments row has no state of its own.
export const FIPS_TO_ABBREV: Record<string, string> = {
  '01': 'AL', '02': 'AK', '04': 'AZ', '05': 'AR', '06': 'CA',
  '08': 'CO', '09': 'CT', '10': 'DE', '11': 'DC', '12': 'FL',
  '13': 'GA', '15': 'HI', '16': 'ID', '17': 'IL', '18': 'IN',
  '19': 'IA', '20': 'KS', '21': 'KY', '22': 'LA', '23': 'ME',
  '24': 'MD', '25': 'MA', '26': 'MI', '27': 'MN', '28': 'MS',
  '29': 'MO', '30': 'MT', '31': 'NE', '32': 'NV', '33': 'NH',
  '34': 'NJ', '35': 'NM', '36': 'NY', '37': 'NC', '38': 'ND',
  '39': 'OH', '40': 'OK', '41': 'OR', '42': 'PA', '44': 'RI',
  '45': 'SC', '46': 'SD', '47': 'TN', '48': 'TX', '49': 'UT',
  '50': 'VT', '51': 'VA', '53': 'WA', '54': 'WV', '55': 'WI',
  '56': 'WY',
};

const ABBREV_TO_FIPS: Record<string, string> = {};
for (const [fips, abbrev] of Object.entries(FIPS_TO_ABBREV)) {
  ABBREV_TO_FIPS[abbrev] = fips;
}

export interface BrowseState {
  abbreviation: string;
  fips: string;
  politician_count: number;
}

export interface BrowseArea {
  geo_id: string;
  name: string;
  mtfcc: string;
  area_type: string; // "county", "city", "township"
}

/**
 * Get states that have politician data.
 */
export async function getStatesWithData(): Promise<BrowseState[]> {
  const { rows } = await pool.query(`
    SELECT DISTINCT o.representing_state AS state, COUNT(DISTINCT p.id) AS cnt
    FROM essentials.offices o
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
    WHERE p.is_active = true
    AND o.representing_state IS NOT NULL
    AND o.representing_state != ''
    AND o.representing_state NOT IN ('US')
    GROUP BY o.representing_state
    ORDER BY o.representing_state
  `);

  return rows.map((r) => ({
    abbreviation: r.state as string,
    fips: ABBREV_TO_FIPS[r.state as string] ?? '',
    politician_count: Number(r.cnt),
  }));
}

/**
 * Get browsable areas (counties, cities, townships) for a state.
 * Returns areas from geofence_boundaries grouped by type.
 */
export async function getAreasForState(stateAbbrev: string): Promise<BrowseArea[]> {
  const fips = ABBREV_TO_FIPS[stateAbbrev.toUpperCase()];
  if (!fips) return [];

  const { rows } = await pool.query(`
    SELECT DISTINCT gb.geo_id, gb.name, gb.mtfcc
    FROM essentials.geofence_boundaries gb
    WHERE gb.state = $1
    AND gb.mtfcc IN ('G4020', 'G4110', 'G4120', 'G4040', 'X0001', 'X0002', 'X0003')
    ORDER BY gb.mtfcc, gb.name
  `, [fips]);

  return rows.map((r) => {
    const mtfcc = r.mtfcc as string;
    let area_type = 'other';
    if (mtfcc === 'G4020') area_type = 'county';
    else if (mtfcc === 'G4110' || mtfcc === 'G4120') area_type = 'city';
    else if (mtfcc === 'G4040') area_type = 'township';
    else if (mtfcc === 'X0001') area_type = 'council_district';
    else if (mtfcc === 'X0002') area_type = 'school_subdistrict';
    else if (mtfcc === 'X0003') area_type = 'sboe';

    return {
      geo_id: r.geo_id as string,
      name: r.name as string,
      mtfcc,
      area_type,
    };
  });
}

// Geofence MTFCCs that are valid "seed" areas for overlap resolution: counties,
// places/cities, townships, and explicit local divisions. Legislative geofences
// (G52xx) are never seeds — they are RESULTS of resolution, not browse areas.
const AREA_SEED_MTFCCS = ['G4020', 'G4040', 'G4110', 'G4120', 'X0001'];

/**
 * A Census "balance" place whose seats belong to a CONSOLIDATED city-county government.
 *
 * 🔴 A SEAT BELONGS TO A GOVERNMENT, NOT TO A POLYGON. Indianapolis's City-County Council has 25
 * districts, and district 10 lies almost entirely inside the separate city of Lawrence — 0.16% of
 * it is within the Indianapolis balance polygon, so NO area test can reach it. Browsing the city
 * returned 24 of 25, and a body short of its chambers.official_count reads as a vacancy that is
 * not there.
 *
 * Mapping the place to the government that owns its seats keeps BOTH halves of the rule:
 *   - every seat of the place's OWN government        -> district 10 comes back
 *   - another government only when it CONTAINS the place -> Beech Grove's council stays out
 *
 * ⚠ KEYED ON geo_id, NEVER ON A NAME. The place's name is Census text we rewrite for display;
 * the geo_id is the only stable key.
 *
 * ⚠ ONLY PLACES WE ACTUALLY HOLD ARE LISTED. Louisville (21111), Athens-Clarke (13059),
 * Augusta-Richmond (13245) and Greeley County (20071) are consolidated too, and none of their
 * governments is seeded — measured 2026-12-03. Add the entry when the government arrives, or the
 * map points at nothing and the extra query is wasted work.
 *
 * ⚠ Columbus, Georgia needs no entry: its government already sits on the place geo_id 1319000,
 * so geometry alone reaches every seat.
 */
export const OWN_GOVERNMENT_FOR_PLACE: Readonly<Record<string, string>> = {
  '1836003': '18097', // Indianapolis city (balance)       -> Consolidated City of Indianapolis and Marion County
  '4752006': '47037', // Nashville-Davidson (balance)       -> Metropolitan Government of Nashville and Davidson County
};



// Split what used to be a single OR of three spatial predicates into a UNION
// ALL of three branches, each with an explicit bounding-box pre-filter
// (`&&`). Postgres cannot drive a GIST index through an OR of mixed-direction
// spatial predicates, so the old query did a full sequential scan of every
// geofence polygon (~4s for a single area). With one predicate structure per
// branch and a `&&` pre-filter, the planner uses the GIST index on
// geofence_boundaries.geometry to reduce each branch to an index-driven
// nested-loop join. Result semantics are identical — `&&` is a necessary
// condition for every branch's exact predicate, and the outer DISTINCT
// reproduces the original SELECT DISTINCT over the OR.
export const OVERLAP_QUERY_SQL = `
    SELECT DISTINCT t.geo_id, t.mtfcc
    FROM (
      -- Branch 1: sub-districts whose representative point falls WITHIN the area
      SELECT gb2.geo_id, gb2.mtfcc
      FROM unnest($1::text[], $2::text[]) AS seed(geo_id, mtfcc)
      JOIN essentials.geofence_boundaries gb1
        ON gb1.geo_id = seed.geo_id AND gb1.mtfcc = seed.mtfcc
      JOIN essentials.geofence_boundaries gb2
        ON NOT (gb2.geo_id = gb1.geo_id AND gb2.mtfcc = gb1.mtfcc)
       AND gb1.geometry && gb2.geometry
      -- 🔴 THE ONLY TYPE FILTER BRANCH 1 HAS, AND IT WAS THE WHOLE BUG. Branches
      -- 2 and 3 narrow by MTFCC before touching geometry; this one did not, so it
      -- detoasted and point-tested EVERY polygon whose bbox met the seed — ~5,000
      -- for a state — and then handed downstream thousands of pairs the district
      -- guard can never match. Reported from Civic Spaces as a 7,199 ms app-boot
      -- call; measured at 2,595 ms (CA) and 3,433 ms (TX) cold for this branch
      -- alone, against branch 3's 2,930 / 1,001. See UNRESOLVABLE_PAIR_MTFCCS in
      -- geoIdGuard.ts for the measurements, the correctness gate and the three
      -- attempts its positive control needed.
      WHERE gb2.mtfcc NOT IN (${UNRESOLVABLE_PAIR_MTFCC_SQL_LIST})
        AND ST_Contains(gb1.geometry, ST_PointOnSurface(gb2.geometry))

      UNION ALL

      -- Branch 2: larger non-city districts that CONTAIN the area's center point
      SELECT gb2.geo_id, gb2.mtfcc
      FROM unnest($1::text[], $2::text[]) AS seed(geo_id, mtfcc)
      JOIN essentials.geofence_boundaries gb1
        ON gb1.geo_id = seed.geo_id AND gb1.mtfcc = seed.mtfcc
      JOIN essentials.geofence_boundaries gb2
        ON NOT (gb2.geo_id = gb1.geo_id AND gb2.mtfcc = gb1.mtfcc)
       AND gb2.geometry && gb1.geometry
      -- ⚠ Branch 2 costs 10 ms, so this adds no speed — it is here so the
      -- FUNCTION'S CONTRACT is "no pair that cannot resolve", rather than branch
      -- 1 being clean while branch 2 quietly reintroduces a dead G4000 or ZCTA.
      WHERE gb2.mtfcc NOT IN ('G4110', 'G4120')
        AND gb2.mtfcc NOT IN (${UNRESOLVABLE_PAIR_MTFCC_SQL_LIST})
        AND ST_Contains(gb2.geometry, ST_PointOnSurface(gb1.geometry))

      UNION ALL

      -- Branch 3: county / school / legislative districts that genuinely overlap
      -- the area (interiors intersect). NOT ST_Touches excludes neighbors that
      -- merely share a boundary edge (zero-area touch), which would otherwise
      -- surface adjacent counties / districts for border areas. A real split —
      -- e.g. a city divided across two senate districts, or straddling two
      -- school districts — has overlapping interiors and is kept (verified:
      -- Alpine stays in both SD-19 ~62% and SD-21 ~38%).
      SELECT gb2.geo_id, gb2.mtfcc
      FROM unnest($1::text[], $2::text[]) AS seed(geo_id, mtfcc)
      JOIN essentials.geofence_boundaries gb1
        ON gb1.geo_id = seed.geo_id AND gb1.mtfcc = seed.mtfcc
      JOIN essentials.geofence_boundaries gb2
        ON NOT (gb2.geo_id = gb1.geo_id AND gb2.mtfcc = gb1.mtfcc)
       AND gb1.geometry && gb2.geometry
      -- 🔴 CUSTOM X LAYERS BELONG HERE TOO, AND THEIR ABSENCE WAS A REAL DEFECT. Local council
      -- and commission districts live on ~97 X layers (~2,000 polygons). Listed only in branch 1,
      -- an X district is matched by whether its REPRESENTATIVE POINT falls inside the seed — so a
      -- district can be most of the way inside an area and still be dropped, because one point
      -- landed outside. Measured 2026-12-03 on Indianapolis: 4 of 25 City-County Council
      -- districts missing, one 87.9% inside the city; districts 2 and 4 have IDENTICAL overlap
      -- and differed only on that point. By area, 24 of 25 resolve — district 10 is excluded
      -- correctly, being 0.16% inside and effectively the city of Lawrence.
      --
      -- ⚠ THE SLIVER GUARD IS WHAT MAKES THIS SAFE, and it is what keeps an enclave's own council
      -- out of its neighbour: Beech Grove's 11 council districts (X0091) are 0% inside
      -- Indianapolis and match only the COUNTY seed, which is correct in both directions.
      --
      -- ⚠ The unresolvable list still applies — X0004 is on it.
      WHERE (gb2.mtfcc IN ('G5200', 'G5210', 'G5220', 'G4020', 'G5400', 'G5410', 'G5420')
             OR (gb2.mtfcc LIKE 'X%' AND gb2.mtfcc NOT IN (${UNRESOLVABLE_PAIR_MTFCC_SQL_LIST})))
        AND ST_Intersects(gb1.geometry, gb2.geometry)
        AND NOT ST_Touches(gb1.geometry, gb2.geometry)
        -- Drop boundary-imprecision slivers: require a real interior overlap of at
        -- least MIN_OVERLAP_FRACTION of the smaller polygon (see const above).
        AND ST_Area(ST_Intersection(gb1.geometry, gb2.geometry))
            >= ${MIN_OVERLAP_FRACTION} * LEAST(ST_Area(gb1.geometry), ST_Area(gb2.geometry))
    ) t
  `;

/**
 * The identity of this resolver's answer, as stored rows and cache keys see it.
 *
 * 🔴 It is a hash of OVERLAP_QUERY_SQL itself, so every TypeScript constant that
 * changes the answer is covered the moment it is interpolated into that string:
 * UNRESOLVABLE_PAIR_MTFCC_SQL_LIST (branches 1 and 2), branch 2's
 * ('G4110','G4120') exclusion, branch 3's seven-MTFCC list and
 * MIN_OVERLAP_FRACTION. Change any of them and every stored row and cache entry
 * computed under the old rule becomes unreadable rather than wrong.
 */
export const OVERLAP_QUERY_FINGERPRINT = fingerprintOf(OVERLAP_QUERY_SQL);

/**
 * The raw overlap computation: run OVERLAP_QUERY_SQL for these seeds and return
 * the pairs. No cache, no store, no version — just the geometry.
 *
 * 🔴 EXPORTED SO THERE IS EXACTLY ONE COMPUTE IN THE CODEBASE. The warming job
 * needs to compute a seed WITHOUT the read path's own store write (it batches
 * its writes, and its dry run must not write at all). If it re-implemented this
 * query instead, the store and the live answer would be two mechanisms kept in
 * sync by hand — the thing the design exists to avoid.
 */
export async function computeOverlapPairs(
  seeds: GeoPair[],
  db: Queryable = pool
): Promise<GeoPair[]> {
  if (seeds.length === 0) return [];
  const { rows } = await db.query(OVERLAP_QUERY_SQL, [
    seeds.map((s) => s.geo_id),
    seeds.map((s) => s.mtfcc),
  ]);
  return rows.map((r) => ({ geo_id: r.geo_id as string, mtfcc: r.mtfcc as string }));
}

/**
 * Resolve every geofence boundary that overlaps a set of seed area geofences,
 * using the bidirectional PostGIS logic that mirrors the address path's
 * ST_Covers stack — but for an AREA (all overlapping districts) rather than a
 * single point:
 *   1. Sub-districts whose representative point falls WITHIN a seed
 *   2. Larger non-city districts that CONTAIN a seed's center point
 *   3. County / school / legislative districts whose interiors GENUINELY overlap
 *      a seed (ST_Intersects but NOT a zero-area boundary touch)
 *
 * Branch 3 is the key to completeness: county (G4020) and school (G54xx) used to
 * be captured by center-containment only (branches 1–2), so an area straddling
 * two counties or two school districts missed the ones not centered on it. They
 * are now matched by real interior overlap, exactly like legislative districts.
 *
 * Returns the matched (geo_id, mtfcc) pairs (seeds excluded — callers prepend
 * their own seeds). Each pair carries the MTFCC of the geofence it came from so
 * downstream district matching can apply MTFCC_DISTRICT_TYPE_GUARD and avoid the
 * 5-digit GEOID collision (e.g. State House 35 vs Salt Lake County, both 49035).
 */
export async function resolveOverlappingGeoPairs(seeds: GeoPair[]): Promise<GeoPair[]> {
  if (seeds.length === 0) return [];

  // 1. THE VERSION IS READ FIRST, AND THE ORDER IS LOAD-BEARING. Everything
  //    below is tagged with this value: the Redis key, the store lookup, and the
  //    row that gets written. Reading it later would let an ingest land between
  //    the compute and the write.
  const version = await readGeofenceVersion();

  // 2. Redis, in front of everything, keyed on BOTH halves of the answer's
  //    identity. The v2 keys are deliberately abandoned: when the version or the
  //    fingerprint moves the answer genuinely is different, which is the
  //    opposite of step 1's case, where the result was provably identical and
  //    bumping would have thrown warm entries away for nothing.
  const cacheKey = `overlap:v3:${version ?? 'none'}:${OVERLAP_QUERY_FINGERPRINT}:${seeds
    .map(seedKey)
    .sort()
    .join(',')}`;
  // 🔴 cache.get is typed <T> and validates NOTHING. A v2-era entry, a truncated
  //    value or anything else of the wrong shape must read as a miss rather than
  //    reach a caller as pairs. An empty ARRAY is a real answer and is honoured.
  const cached = await cache.get<unknown>(cacheKey);
  if (isGeoPairArray(cached)) return cached;

  // 3. No version, or the store switched off: compute and return, exactly as
  //    this function did before CC_0511. A deploy that lands ahead of the
  //    migration degrades in latency, never in correctness, and never 500s.
  if (version === null || !OVERLAP_STORE_ENABLED) {
    const computed = await computeOverlapPairs(seeds);
    await cache.set(cacheKey, computed, OVERLAP_CACHE_TTL_SECONDS);
    return computed;
  }

  // 4. What is already stored at this exact version and this exact fingerprint.
  //
  // 🔴 THE STORE IS AN OPTIMISATION, AND NOTHING IN IT MAY FAIL A REQUEST. The
  //    version read degrades by design; these three must too, or a half-applied
  //    migration — geofence_version present, geo_overlap_pairs absent — 500s
  //    /by-area, which is the precise case the design says must not.
  const stored = await readStoredPairs(seeds, version, OVERLAP_QUERY_FINGERPRINT).catch((err) => {
    warnStoreDegraded('read', err);
    return new Map<string, GeoPair[]>();
  });

  // 5. ONE COMPUTE PER MISSING SEED, so each stored row holds that seed's OWN
  //    pairs. The design's measurement is that single-seed results compose by
  //    union — it is NOT that a multi-seed result can be split apart afterwards.
  const missing = seeds.filter((s) => !stored.has(seedKey(s)));
  const computedBySeed = new Map<string, GeoPair[]>();
  for (const s of missing) {
    computedBySeed.set(seedKey(s), await computeOverlapPairs([s]));
  }

  // 6. Store only seeds that really exist, and store them at the version read in
  //    STEP 1 — never a freshly read one. If an ingest landed mid-compute the
  //    version has already moved, so this row is born superseded, which is
  //    unreadable: the safe direction. Writing the CURRENT version would publish
  //    an answer computed against half-ingested geometry at a version readers
  //    trust, which is the anti-goal of the whole design.
  //
  // ⚠ The write is the worst place of all to throw: the caller is ALREADY
  //   holding the right answer by the time it runs, and a 500 here would throw
  //   that answer away to report a failure of the cache behind it.
  if (missing.length > 0) {
    try {
      const present = await filterSeedsPresent(missing);
      const entries = present.map((s) => ({ seed: s, pairs: computedBySeed.get(seedKey(s)) ?? [] }));
      if (entries.length > 0) {
        await writeStoredPairs(entries, version, OVERLAP_QUERY_FINGERPRINT);
      }
    } catch (err) {
      warnStoreDegraded('write', err);
    }
  }

  // 7. The deduplicated union of what was stored and what was just computed.
  const union = new Map<string, GeoPair>();
  for (const pairs of stored.values()) for (const p of pairs) union.set(seedKey(p), p);
  for (const pairs of computedBySeed.values()) for (const p of pairs) union.set(seedKey(p), p);
  const result = [...union.values()];

  await cache.set(cacheKey, result, OVERLAP_CACHE_TTL_SECONDS);
  return result;
}

/**
 * Say so once per process when the store stops working, and then be quiet.
 *
 * The degrade itself is correct — the answer is still computed and still right.
 * What is not correct is doing it silently: a store that has quietly stopped
 * working looks exactly like a store that was never helping, and the only
 * symptom is that every browse is slow again.
 */
const warnedStore = { read: false, write: false };
function warnStoreDegraded(which: 'read' | 'write', err: unknown): void {
  if (warnedStore[which]) return;
  warnedStore[which] = true;
  console.warn(
    `[overlap] the durable store's ${which} failed — answering from a fresh compute instead. ` +
      `Correctness is unaffected; latency is not. This warns once per process:`,
    err instanceof Error ? err.message : err
  );
}

/**
 * Is this value really an array of (geo_id, mtfcc) pairs?
 *
 * The cache is an untyped store behind a typed accessor: `cache.get<GeoPair[]>`
 * asserts a shape it never checks. An entry written under an older answer shape,
 * or a value truncated in transit, would otherwise be handed to callers as pairs
 * and reach the browse page as districts. An EMPTY array passes, because "this
 * area overlaps nothing" is a real answer.
 */
function isGeoPairArray(v: unknown): v is GeoPair[] {
  return (
    Array.isArray(v) &&
    v.every(
      (x) =>
        typeof x === 'object' &&
        x !== null &&
        typeof (x as GeoPair).geo_id === 'string' &&
        typeof (x as GeoPair).mtfcc === 'string'
    )
  );
}

/**
 * Compute all overlapping district geo_ids for a given area boundary, plus the
 * area's resolved state abbreviation. Shared by getPoliticiansByArea and the
 * elections-by-area lookup.
 *
 * The returned `geoIds` array always includes the input `geoId` itself first.
 */
export async function getOverlappingGeoIdsForArea(
  geoId: string,
  mtfcc: string
): Promise<{ geoIds: string[]; geoPairs: GeoPair[]; stateAbbrev: string | null }> {
  const matches = await resolveOverlappingGeoPairs([{ geo_id: geoId, mtfcc }]);
  const geoIds = [geoId, ...matches.map((m) => m.geo_id)];
  const geoPairs: GeoPair[] = [{ geo_id: geoId, mtfcc }, ...matches];

  const { rows: areaRows } = await pool.query(
    `SELECT state FROM essentials.geofence_boundaries WHERE geo_id = $1 AND mtfcc = $2 LIMIT 1`,
    [geoId, mtfcc]
  );

  const stateFips = areaRows.length > 0 ? (areaRows[0].state as string) : null;
  const stateAbbrev = stateFips ? FIPS_TO_ABBREV[stateFips] ?? null : null;

  return { geoIds, geoPairs, stateAbbrev };
}

/** RSLV-06 ambiguity-note shape returned by getCongressionalOverlapNote. */
export interface CongressionalOverlapNote {
  cdGeoIds: string[];
  needsExactAddress: boolean;
}

/**
 * Surfaces the RSLV-06 "we need an exact address" ambiguity signal for a
 * resolved place-name candidate. Reuses getOverlappingGeoIdsForArea as-is — no
 * new PostGIS/ST_Intersects query is written here (the overlap geometry is
 * already GIST-index-driven; see project_geofence_overlap_perf).
 *
 * Filters geoPairs strictly to mtfcc === 'G5200' (current-officeholder
 * congressional-district vintage). 'G5200V26' (the 2026-redistricting-vintage
 * boundary set) is intentionally excluded — that vintage is reserved for the
 * separate elections opt-in join in electionService.ts, never for "who
 * represents you now" (see geoIdGuard.ts's own G5200V26 exclusion comment).
 *
 * - 0 overlapping CDs: honest omission (cdGeoIds: [], needsExactAddress:
 *   false) — never fabricate a representative.
 * - 1 overlapping CD: the area sits entirely inside a single district;
 *   needsExactAddress is false and cdGeoIds carries that district's geo_id so
 *   the /resolve route (Plan 05) can fetch its actual US House representative.
 * - >1 overlapping CDs: the area straddles multiple districts — an exact
 *   address is required to pick one. needsExactAddress is true and cdGeoIds
 *   lists every overlapping district (no auto-pick, per RSLV-07's wrong-state/
 *   silent-collapse guard).
 */
/**
 * 212-07 gap-closure fallback (RSLV-05/06/SC4 blocker) — point-in-polygon
 * lookup used ONLY when the geometry-based overlap above finds zero G5200
 * districts. The ~32k essentials.gazetteer_places rows (and
 * essentials.gazetteer_counties) ingested by migration 1378/D-08 carry NO
 * polygon — only a centroid (intptlat/intptlong) — so
 * getOverlappingGeoIdsForArea's spatial join against
 * essentials.geofence_boundaries legitimately finds nothing for those
 * geo_ids. That is indistinguishable from a genuine zero-overlap area
 * (which never happens for a real US location), so instead of trusting an
 * empty result at face value, look up the place's own Gazetteer centroid and
 * find the congressional district whose polygon contains that point.
 *
 * Looks in gazetteer_places first, then gazetteer_counties (a geo_id is
 * unique to one or the other, never both). Returns null — an honest
 * "cannot determine," never fabricated — when no centroid exists for geoId
 * (not a Gazetteer row at all, e.g. a curated place/county or a state) or
 * the centroid falls inside no CD polygon (e.g. a territory with no voting
 * House seat).
 *
 * The ST_Contains predicate is written directly against
 * essentials.geofence_boundaries.geometry (not wrapped in any function) so
 * the planner can drive it through the existing GIST index — see
 * project_geofence_overlap_perf.
 */
async function findContainingCdFromGazetteerCentroid(geoId: string): Promise<string | null> {
  const { rows: placeRows } = await pool.query<{ lon: number | null; lat: number | null }>(
    `SELECT intptlong AS lon, intptlat AS lat FROM essentials.gazetteer_places WHERE geo_id = $1`,
    [geoId]
  );

  let centroid = placeRows[0];
  if (!centroid) {
    const { rows: countyRows } = await pool.query<{ lon: number | null; lat: number | null }>(
      `SELECT intptlong AS lon, intptlat AS lat FROM essentials.gazetteer_counties WHERE geo_id = $1`,
      [geoId]
    );
    centroid = countyRows[0];
  }

  if (!centroid || centroid.lon == null || centroid.lat == null) return null;

  const { rows: cdRows } = await pool.query<{ geo_id: string }>(
    `SELECT geo_id FROM essentials.geofence_boundaries
      WHERE mtfcc = 'G5200'
        AND ST_Contains(geometry, ST_SetSRID(ST_Point($1::float8, $2::float8), 4326))
      LIMIT 1`,
    [centroid.lon, centroid.lat]
  );

  return cdRows.length > 0 ? cdRows[0].geo_id : null;
}

export async function getCongressionalOverlapNote(
  geoId: string,
  mtfcc: string
): Promise<CongressionalOverlapNote> {
  const { geoPairs } = await getOverlappingGeoIdsForArea(geoId, mtfcc);
  const cdGeoIds = Array.from(
    new Set(geoPairs.filter((p) => p.mtfcc === 'G5200').map((p) => p.geo_id))
  );

  if (cdGeoIds.length === 0) {
    // 212-07: only fires when the primary geometry overlap is empty — never
    // overrides a real (possibly multi-CD) geometry result above.
    const fallbackCd = await findContainingCdFromGazetteerCentroid(geoId);
    if (fallbackCd) {
      return { cdGeoIds: [fallbackCd], needsExactAddress: false };
    }
    return { cdGeoIds: [], needsExactAddress: false };
  }

  return { cdGeoIds, needsExactAddress: cdGeoIds.length > 1 };
}

/**
 * Resolve the full overlapping district stack (city + county + every overlapping
 * school / legislative / state-board district) for a list of government geo_ids,
 * mirroring the area browse. Looks up the area-type geofences for those
 * government geo_ids (plus an optional county geofence), then resolves overlaps
 * via resolveOverlappingGeoPairs.
 *
 * Governments whose boundaries aren't loaded contribute no geofence seeds and so
 * resolve to no district pairs — callers still surface their officials via the
 * direct government → chamber → office path.
 */
export async function getOverlappingGeoIdsForGovernments(
  governmentGeoIds: string[],
  countyGeoId?: string
): Promise<{ geoPairs: GeoPair[]; stateAbbrev: string | null }> {
  if (governmentGeoIds.length === 0) return { geoPairs: [], stateAbbrev: null };

  const lookupGeoIds = countyGeoId ? [...governmentGeoIds, countyGeoId] : governmentGeoIds;
  const { rows: seedRows } = await pool.query(
    `SELECT DISTINCT geo_id, mtfcc, state
       FROM essentials.geofence_boundaries
      WHERE geo_id = ANY($1) AND mtfcc = ANY($2)`,
    [lookupGeoIds, AREA_SEED_MTFCCS]
  );

  const seeds: GeoPair[] = seedRows.map((r) => ({ geo_id: r.geo_id as string, mtfcc: r.mtfcc as string }));
  // Ensure the explicit county seed is present even if its G4020 geofence wasn't
  // returned above (e.g. countyGeoId not among governmentGeoIds).
  if (countyGeoId && !seeds.some((s) => s.geo_id === countyGeoId && s.mtfcc === 'G4020')) {
    seeds.push({ geo_id: countyGeoId, mtfcc: 'G4020' });
  }

  const matches = await resolveOverlappingGeoPairs(seeds);

  // Dedup the union of seeds + matches by (geo_id, mtfcc).
  const seen = new Set<string>();
  const geoPairs = [...seeds, ...matches].filter((p) => {
    const k = `${p.geo_id}::${p.mtfcc}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  const stateFips = (seedRows.find((r) => r.state)?.state as string | undefined) ?? null;
  const stateAbbrev = stateFips ? FIPS_TO_ABBREV[stateFips] ?? null : null;

  return { geoPairs, stateAbbrev };
}

/**
 * 🔴 THE KEY A ROW IS DE-DUPLICATED ON, AND WHY IT CANNOT BE `row.id` ALONE.
 *
 * Both browse paths merge several sources and drop repeats with a Set. A VACANT SEAT HAS NO
 * POLITICIAN, so every vacant row carries `id = null` and the first one would swallow all the
 * others — an area with four empty seats would show one. `o.id AS office_id` is the only key such
 * a row has; districtQueries.ts says so in those words, and getRepresentativesByJurisdiction on
 * the address lane has keyed vacant rows this way since the day vacant rows existed.
 *
 * ⚖ A HELD row still keys on the PERSON, which is what keeps browse's long-standing behaviour:
 * somebody holding two offices in one area stays one row, as they were before vacant seats were
 * admitted. The `office:` prefix keeps the two namespaces apart even though both are uuids.
 */
function rowDedupKey(row: Record<string, unknown>): string {
  const id = row.id as string | null;
  return id ?? `office:${(row.office_id as string | null) ?? ''}`;
}

/**
 * Find all politicians whose districts overlap with a given area boundary.
 * Uses the same bidirectional PostGIS intersection logic as the Go backend.
 *
 * 1. Sub-districts whose center falls WITHIN the area
 * 2. Larger districts that CONTAIN the area's center (excluding city boundaries)
 * 3. Legislative districts that INTERSECT the area
 *
 * Then supplements with statewide officials (senators, governor).
 */
export async function getPoliticiansByArea(
  geoId: string,
  mtfcc: string
): Promise<PoliticianFlatRecord[]> {
  // Step 1: Compute all overlapping district geo_ids + resolved state via shared helper
  const { geoPairs, stateAbbrev } = await getOverlappingGeoIdsForArea(geoId, mtfcc);

  // Step 1b: a consolidated city-county owns seats whose districts fall OUTSIDE its balance
  // polygon. Append that government's own district pairs so the query below reaches them, rather
  // than widening the geometry — widening would pull in the enclave cities this seed exists to
  // exclude. Runs only for the two places in OWN_GOVERNMENT_FOR_PLACE; every other browse is
  // untouched, including its cost.
  let ownGovernmentLabel: { from: string; to: string } | null = null;
  const ownGovernment = OWN_GOVERNMENT_FOR_PLACE[geoId];
  if (ownGovernment) {
    const { rows: ownRows } = await pool.query<{ geo_id: string; mtfcc: string }>(
      `SELECT DISTINCT d.geo_id, d.mtfcc
         FROM essentials.districts d
         JOIN essentials.offices o ON o.district_id = d.id
         JOIN essentials.chambers c ON c.id = o.chamber_id
         JOIN essentials.governments g ON g.id = c.government_id
        WHERE g.geo_id = ANY($1)
          AND COALESCE(d.geo_id, '') <> ''`,
      [[ownGovernment]]
    );
    // 🔴 AND IT IS LABELLED BY ITS CITY, NOT BY THE COUNTY IT ALSO IS. The browse read returns
    // g.name as government_name, and CC_0585 renamed 18097 to "Marion County, Indiana, US" so
    // that Marion County could be its own search entry. Without this, Indianapolis's OWN mayor
    // and council appear on the Indianapolis page under "Marion County" — the same government,
    // labelled as the half the reader did not ask for.
    //
    // ⚠ RENAMING THE ROW BACK IS NOT THE FIX: it would re-merge the two search entries and put
    // Beech Grove's and Lawrence's councils back on the Indianapolis page.
    //
    // Only the leading segment is swapped, so ", Indiana, US" is carried over verbatim rather
    // than reconstructed from a state name this function does not hold.
    const { rows: govRows } = await pool.query<{ name: string; city: string | null }>(
      'SELECT name, city FROM essentials.governments WHERE geo_id = $1 LIMIT 1',
      [ownGovernment]
    );
    const gov = govRows[0];
    if (gov && gov.city && gov.name && !gov.name.startsWith(gov.city + ',')) {
      ownGovernmentLabel = { from: gov.name, to: gov.name.replace(/^[^,]+/, gov.city) };
    }

    const already = new Set(geoPairs.map((p) => `${p.geo_id}|${p.mtfcc}`));
    for (const r of ownRows) {
      const k = `${r.geo_id}|${r.mtfcc}`;
      if (!already.has(k)) { already.add(k); geoPairs.push({ geo_id: r.geo_id, mtfcc: r.mtfcc }); }
    }
  }

  if (geoPairs.length === 0) return [];
  const pairGeoIds = geoPairs.map((p) => p.geo_id);
  const pairMtfccs = geoPairs.map((p) => p.mtfcc);

  // Step 2: Find politicians in matched districts
  const politicianQuery = `
    SELECT DISTINCT ON (COALESCE(p.id::text, o.id::text))
           p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
           p.preferred_name, p.name_suffix, p.party, COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url, p.web_form_url,
           ${PHOTO_RESTRICTION_SELECT_SQL},
           p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
           p.finance_summary,
           -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
           -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
           -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
           -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
           -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
           COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
           COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
           COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
           COALESCE(p.appointment_date::text, '') AS appointment_date,
           o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
           o.title AS office_title, o.representing_state, o.representing_city,
           o.voting_powers, o.representation_note,
           o.is_appointed_position, o.is_vacant, o.vacant_since,
           p.is_appointed, o.faces_retention_vote,
           d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
           ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
           ch.election_frequency,
           ch.policy_engagement_level,
           g.name AS government_name,
           g.type AS government_type,
           COALESCE(gvb.display_name, '') AS government_body_name,
           COALESCE(gvb.website_url, '') AS government_body_url,
           COALESCE(ch.website_url, '') AS chamber_url
    FROM essentials.districts d
    JOIN unnest($1::text[], $2::text[]) AS gp(geo_id, mtfcc)
      ON gp.geo_id = d.geo_id AND ${MTFCC_DISTRICT_TYPE_GUARD}
    JOIN essentials.offices o ON o.district_id = d.id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id
    LEFT JOIN essentials.government_bodies gvb
      ON gvb.state = d.state
      AND gvb.geo_id = d.geo_id
      AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
    WHERE (p.is_active = true OR o.is_vacant = true)
      -- Candidate placeholder offices (mig 196) sit on real statewide districts, which
      -- overlap every area — without this exclusion they leak here even though Step 3
      -- filters them (the 0fc58bb6 fix missed this query; Talarico/Paxton via Allen, TX).
      AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
    ORDER BY COALESCE(p.id::text, o.id::text)
  `;

  const { rows: polRows } = await pool.query(politicianQuery, [pairGeoIds, pairMtfccs]);
  if (ownGovernmentLabel) {
    for (const r of polRows) {
      if (r.government_name === ownGovernmentLabel.from) r.government_name = ownGovernmentLabel.to;
    }
  }

  // Step 3: Use stateAbbrev (resolved by getOverlappingGeoIdsForArea) to add statewide officials
  let statewideRows: typeof polRows = [];
  if (stateAbbrev) {
    const statewideQuery = `
      SELECT DISTINCT ON (COALESCE(p.id::text, o.id::text))
             p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
             p.preferred_name, p.name_suffix, p.party, COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url, p.web_form_url,
             ${PHOTO_RESTRICTION_SELECT_SQL},
             p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
             p.finance_summary,
           -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
           -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
           -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
           -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
           -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
           COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
           COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
           COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
           COALESCE(p.appointment_date::text, '') AS appointment_date,
             o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
             o.title AS office_title, o.representing_state, o.representing_city,
             o.voting_powers, o.representation_note,
             o.is_appointed_position, o.is_vacant, o.vacant_since,
             p.is_appointed, o.faces_retention_vote,
             d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
             ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
             ch.election_frequency,
             ch.policy_engagement_level,
             g.name AS government_name,
             g.type AS government_type,
             COALESCE(gvb.display_name, '') AS government_body_name,
             COALESCE(gvb.website_url, '') AS government_body_url,
             COALESCE(ch.website_url, '') AS chamber_url
      FROM essentials.districts d
      JOIN essentials.offices o ON o.district_id = d.id
      LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
      LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
      LEFT JOIN essentials.governments g ON g.id = ch.government_id
      LEFT JOIN essentials.government_bodies gvb
        ON gvb.state = d.state
        AND gvb.geo_id = d.geo_id
        AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
      WHERE d.district_type IN ('NATIONAL_UPPER', 'STATE_EXEC', 'NATIONAL_EXEC')
      AND (d.state = $1 OR d.district_type = 'NATIONAL_EXEC')
      AND (p.is_active = true OR o.is_vacant = true)
      -- Candidate placeholder offices (mig 196 pattern, e.g. "Candidate for U.S. Senate — Texas")
      -- exist for compass/stance reachability only; their holders can be incumbents of OTHER
      -- offices (Talarico TX House, Paxton AG), so holding a seat alone cannot exclude them.
      AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
      ORDER BY COALESCE(p.id::text, o.id::text)
    `;
    const result = await pool.query(statewideQuery, [stateAbbrev]);
    statewideRows = result.rows;
  }

  // Combine and deduplicate
  const allRows = [...polRows, ...statewideRows];
  const seen = new Set<string>();
  const uniqueRows = allRows.filter((r) => {
    const key = rowDedupKey(r);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const politicians: PoliticianFlatRecord[] = uniqueRows.map((row) => ({
    id: (row.id as string | null) ?? null,
    office_id: (row.office_id as string | null) ?? '',
    seat_status: row.id ? 'held' : 'vacant',
    // 2026-12-08: the three incoming_* fields are sourced HERE TOO, and the note that used to sit
    // here was wrong on its own terms. It reasoned that a browse row only exists when somebody
    // sits in the seat -- true when it was written, and these queries did INNER JOIN office_current_holder until
    // 2026-12-10 -- and concluded
    // that office_next_term therefore belonged to the office-rooted address paths alone. But a
    // successor is a fact about an OCCUPIED seat: all 2,006 office_next_term rows sit on a seat
    // with a current holder (measured 2026-12-08), so the inner join excluded none of them. The
    // result was that Bass -> Raman showed on an address search and vanished on browse.
    // 🔴 seat_group IS DELIBERATELY NULL ON EVERY PERSON-ROOTED READ. A seat group is a fact
    // about a BODY and this query still keys a HELD row on p.id; a group belonging to one of a person's
    // offices would be reported for all of them. The browse pages therefore show the per-person
    // result only, never the group-to-group arrow.
    ...mapTransitionFields(row),

    external_id: row.external_id != null ? Number(row.external_id) : null,
    first_name: row.first_name ?? '',
    middle_initial: row.middle_initial ?? '',
    last_name: row.last_name ?? '',
    preferred_name: row.preferred_name ?? '',
    name_suffix: row.name_suffix ?? '',
    full_name: row.full_name ?? '',
    party: row.party ?? '',
    photo_origin_url: row.photo_origin_url ?? '',
    photo_restriction: (row.photo_restriction as PhotoRestriction | null) ?? null,
    web_form_url: row.web_form_url ?? '',
    urls: row.urls ?? null,
    email_addresses: row.email_addresses ?? null,
    office_title: row.office_title ?? '',
    representing_state: row.representing_state ?? '',
    representing_city: row.representing_city ?? '',
    district_type: row.district_type ?? '',
    district_label: row.district_label ?? '',
    district_id: row.district_id ?? '',
    geo_id: row.geo_id ?? '',
    mtfcc: row.mtfcc ?? '',
    chamber_name: row.chamber_name ?? '',
    chamber_name_formal: row.chamber_name_formal ?? '',
    government_name: row.government_name ?? '',
    government_body_name: row.government_body_name ?? '',
    government_body_url: row.government_body_url ?? '',
    chamber_url: row.chamber_url ?? '',
    government_type: row.government_type ?? '',
    is_elected: !row.is_appointed_position,
    voting_powers: (row.voting_powers as 'full' | 'committee_only' | 'non_voting') ?? 'full',
    representation_note: (row.representation_note as string | null) ?? null,
    is_appointed: row.is_appointed ?? false,
    faces_retention_vote: row.faces_retention_vote ?? false,
    election_frequency: row.election_frequency ?? '',
    policy_engagement_level: (row.policy_engagement_level as 'full' | 'record_only' | 'none') ?? 'full',
    committees: [],
    bio_text: row.bio_text ?? null,
    slug: row.slug ?? null,
    is_incumbent: row.is_incumbent ?? false,
    term_start: row.term_start ?? '',
    term_end: row.term_end ?? '',
    term_date_precision: row.term_date_precision ?? '',
    appointment_date: row.appointment_date ?? '',
    office_description: row.office_description ?? '',
    is_vacant: row.is_vacant ?? false,
    vacant_since: row.vacant_since ?? null,
    next_primary_date: row.next_primary_date ?? '',
    next_general_date: row.next_general_date ?? '',
    images: [],
    finance_summary: (row.finance_summary as FinanceSummary | null) ?? null,
  }));

  // Batch-fetch images and committees
  if (politicians.length > 0) {
    // ⚠ A vacant row has no politician id. Filtering is not cosmetic: `= ANY($1)` with a NULL
    // in the array matches nothing but still ships the null to Postgres, and both maps below are
    // keyed on a politician id that such a row does not have.
    const ids = politicians.map((p) => p.id).filter((id): id is string => id != null);
    const [{ rows: imgRows }, { rows: commRows }] = await Promise.all([
      pool.query(
        `SELECT id, politician_id, url, type, COALESCE(photo_license, '') AS photo_license, focal_point
         FROM essentials.politician_images WHERE politician_id = ANY($1)`,
        [ids]
      ),
      pool.query(
        `SELECT m.politician_id,
                COALESCE(c.name, '') AS name,
                COALESCE(m.role, 'Member') AS position
         FROM essentials.legislative_committee_memberships m
         JOIN essentials.legislative_committees c ON c.id = m.committee_id AND ${NOT_FULL_BODY_SQL}
         WHERE m.politician_id = ANY($1)
         ORDER BY m.is_current DESC, c.name ASC`,
        [ids]
      ),
    ]);
    const imageMap = new Map<string, Array<{ id: string; url: string; type: string; photo_license: string; focal_point: string | null }>>();
    for (const r of imgRows) {
      const pid = r.politician_id as string;
      if (!imageMap.has(pid)) imageMap.set(pid, []);
      imageMap.get(pid)!.push({
        id: r.id as string,
        url: r.url ?? '',
        type: r.type ?? '',
        photo_license: r.photo_license ?? '',
        focal_point: (r.focal_point as string) ?? null,
      });
    }
    const committeeMap = new Map<string, Array<{ name: string; position: string; urls: string[] }>>();
    for (const r of commRows) {
      const pid = r.politician_id as string;
      if (!committeeMap.has(pid)) committeeMap.set(pid, []);
      committeeMap.get(pid)!.push({
        name: r.name ?? '',
        position: r.position ?? 'Member',
        urls: [],
      });
    }
    for (const p of politicians) {
      p.images = p.id ? imageMap.get(p.id) ?? [] : [];
      (p as { committees: Array<{ name: string; position: string; urls: string[] }> }).committees = p.id ? committeeMap.get(p.id) ?? [] : [];
    }
  }

  return politicians;
}

// District-politician SELECT shared by the geofence-resolved lookups. Identical
// to getPoliticiansByArea's Step 2 projection so both produce the same shape.
const DISTRICT_POLITICIAN_SELECT = `
  DISTINCT ON (COALESCE(p.id::text, o.id::text))
  p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
  p.preferred_name, p.name_suffix, p.party,
  COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url, p.web_form_url,
  ${PHOTO_RESTRICTION_SELECT_SQL},
  p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
  p.finance_summary,
  -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
  -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
  -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
  -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
  -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
  COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
  COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
  COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
  COALESCE(p.appointment_date::text, '') AS appointment_date,
  o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
  o.title AS office_title, o.representing_state, o.representing_city,
  o.voting_powers, o.representation_note,
  o.is_appointed_position, o.is_vacant, o.vacant_since,
  p.is_appointed, o.faces_retention_vote,
  d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
  ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
  ch.election_frequency, ch.policy_engagement_level,
  g.name AS government_name, g.type AS government_type,
  COALESCE(gvb.display_name, '') AS government_body_name,
  COALESCE(gvb.website_url, '') AS government_body_url,
  COALESCE(ch.website_url, '') AS chamber_url`;

/**
 * Fetch active politicians for a set of resolved (geo_id, mtfcc) district pairs,
 * applying MTFCC_DISTRICT_TYPE_GUARD so the 5-digit GEOID collision and
 * unpopulated districts.mtfcc are both handled. Shared by the geofence-resolved
 * portion of the government-list browse.
 */
async function fetchDistrictPoliticianRows(geoPairs: GeoPair[]): Promise<Record<string, unknown>[]> {
  if (geoPairs.length === 0) return [];
  const { rows } = await pool.query<Record<string, unknown>>(
    `
      SELECT ${DISTRICT_POLITICIAN_SELECT}
      FROM essentials.districts d
      JOIN unnest($1::text[], $2::text[]) AS gp(geo_id, mtfcc)
        ON gp.geo_id = d.geo_id AND ${MTFCC_DISTRICT_TYPE_GUARD}
      JOIN essentials.offices o ON o.district_id = d.id
      LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
      LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
      LEFT JOIN essentials.governments g ON g.id = ch.government_id
      LEFT JOIN essentials.government_bodies gvb
        ON gvb.state = d.state
        AND gvb.geo_id = d.geo_id
        AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
      WHERE (p.is_active = true OR o.is_vacant = true)
        AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
      ORDER BY COALESCE(p.id::text, o.id::text)
    `,
    [geoPairs.map((p) => p.geo_id), geoPairs.map((p) => p.mtfcc)]
  );
  return rows;
}

/**
 * Find all politicians for a specific list of government geo_ids.
 *
 * Combines three sources, deduped by politician id:
 *   1. Officials linked directly through governments → chambers → offices (city /
 *      township at-large offices, incl. those with no district/geofence record).
 *   2. Statewide + federal officials for the resolved state.
 *   3. The full overlapping district stack (county, school, state board, state
 *      house/senate, US House) resolved from the government geofences — the same
 *      stack the area browse returns.
 */
export async function getPoliticiansByGovernmentList(
  governmentGeoIds: string[],
  stateAbbrev?: string,
  options: { countyGeoId?: string; skipOverlap?: boolean } = {}
): Promise<PoliticianFlatRecord[]> {
  if (governmentGeoIds.length === 0) return [];
  const { countyGeoId, skipOverlap } = options;

  const { rows } = await pool.query<Record<string, unknown>>(`
    SELECT p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
           p.preferred_name, p.name_suffix, p.party,
           COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url,
           ${PHOTO_RESTRICTION_SELECT_SQL},
           p.web_form_url, p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
           p.finance_summary,
           -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
           -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
           -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
           -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
           -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
           COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
           COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
           COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
           COALESCE(p.appointment_date::text, '') AS appointment_date,
           o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
           o.title AS office_title, o.representing_state, o.representing_city,
           o.voting_powers, o.representation_note,
           o.is_appointed_position, o.is_vacant, o.vacant_since,
           p.is_appointed, o.faces_retention_vote,
           -- district_type is a fact about the DISTRICT; governments.type is only a fallback for a
           -- district-less office. The merge below keeps THIS query's row over the overlap query's
           -- row for the same person, so a type derived from g.type silently overwrote a correct
           -- d.district_type (LASC judges JUDICIAL -> COUNTY, King County council -> COUNTY, state
           -- legislators -> '' which the frontend files as Local). Measured 2026-09-23.
           CASE
             WHEN COALESCE(d.district_type, '') <> '' THEN d.district_type
             WHEN g.type IN ('LOCAL', 'City', 'Town', 'Township', 'Village')
                  AND LOWER(o.title) ~ '(mayor|city manager|city administrator|city secretary|village president|town chairperson)'
               THEN 'LOCAL_EXEC'
             WHEN g.type IN ('LOCAL', 'City', 'Town', 'Township', 'Village') THEN 'LOCAL'
             WHEN g.type = 'County' THEN 'COUNTY'
             WHEN g.type = 'School District' THEN 'SCHOOL'
             ELSE ''
           END AS district_type,
           COALESCE(d.label, '') AS district_label,
           COALESCE(d.district_id, '') AS district_id,
           COALESCE(d.geo_id, g.geo_id) AS geo_id, COALESCE(d.mtfcc, '') AS mtfcc,
           ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
           ch.election_frequency, ch.policy_engagement_level,
           g.name AS government_name, g.type AS government_type,
           COALESCE(ch.website_url, '') AS chamber_url,
           CASE WHEN d.district_type = 'SCHOOL' THEN COALESCE(ch.name_formal, ch.name, '') ELSE '' END AS government_body_name,
           '' AS government_body_url
    FROM essentials.governments g
    JOIN essentials.chambers ch ON ch.government_id = g.id
    JOIN essentials.offices o ON o.chamber_id = ch.id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
    LEFT JOIN essentials.districts d ON d.id = o.district_id
    WHERE g.geo_id = ANY($1)
      AND (p.is_active = true OR o.is_vacant = true)
      AND p.is_vacant = false
      AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
    ORDER BY COALESCE(p.id::text, o.id::text)
  `, [governmentGeoIds]);

  // Supplemental query: add state-wide and federal officials (same as by-area Step 3)
  let statewideRows: typeof rows = [];
  if (stateAbbrev) {
    const { rows: swRows } = await pool.query<Record<string, unknown>>(`
      SELECT DISTINCT ON (COALESCE(p.id::text, o.id::text))
             p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
             p.preferred_name, p.name_suffix, p.party,
             COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url,
             ${PHOTO_RESTRICTION_SELECT_SQL},
             p.web_form_url, p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
             p.finance_summary,
             -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
             -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
             -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
             -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
             -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
             COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
             COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
             COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
             COALESCE(p.appointment_date::text, '') AS appointment_date,
             o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
             o.title AS office_title, o.representing_state, o.representing_city,
             o.voting_powers, o.representation_note,
             o.is_appointed_position, o.is_vacant, o.vacant_since,
             p.is_appointed, o.faces_retention_vote,
             d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
             ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
             ch.election_frequency, ch.policy_engagement_level,
             g.name AS government_name, g.type AS government_type,
             COALESCE(gvb.display_name, '') AS government_body_name,
             COALESCE(gvb.website_url, '') AS government_body_url,
             COALESCE(ch.website_url, '') AS chamber_url
      FROM essentials.districts d
      JOIN essentials.offices o ON o.district_id = d.id
      LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
      LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
      LEFT JOIN essentials.governments g ON g.id = ch.government_id
      LEFT JOIN essentials.government_bodies gvb
        ON gvb.state = d.state
        AND gvb.geo_id = d.geo_id
        AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
      WHERE d.district_type IN ('NATIONAL_UPPER', 'STATE_EXEC', 'NATIONAL_EXEC', 'NATIONAL_JUDICIAL')
        AND (d.state = $1 OR d.district_type IN ('NATIONAL_EXEC', 'NATIONAL_JUDICIAL'))
        AND (p.is_active = true OR o.is_vacant = true)
      -- Candidate placeholder offices (mig 196 pattern, e.g. "Candidate for U.S. Senate — Texas")
      -- exist for compass/stance reachability only; their holders can be incumbents of OTHER
      -- offices (Talarico TX House, Paxton AG), so holding a seat alone cannot exclude them.
      AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
      ORDER BY COALESCE(p.id::text, o.id::text)
    `, [stateAbbrev]);
    statewideRows = swRows;
  }

  // District officials resolved from the government geofences: county, school,
  // state board, state house/senate, and US House reps whose district boundary
  // overlaps the city/place (or the optional county) geofence. Mirrors the
  // address/area path's full overlapping stack via resolveOverlappingGeoPairs +
  // the MTFCC guard. Subsumes the previous county-only and city-geofence
  // congressional/legislative supplements, and additionally surfaces the county
  // + school + state-board officials those omitted (the reported bug).
  // skipOverlap: for a county browse we want only the county government's own
  // officials (board + sheriff/DA/assessor) plus statewide — NOT every district
  // that overlaps the (county-sized) geofence, which would pull in all the cities,
  // school boards, etc. inside it (hundreds of officials).
  let districtRows: typeof rows = [];
  if (!skipOverlap) {
    const { geoPairs: districtPairs } = await getOverlappingGeoIdsForGovernments(governmentGeoIds, countyGeoId);
    districtRows = await fetchDistrictPoliticianRows(districtPairs);
  }

  // Merge and deduplicate: by politician where there is one, by office where the seat is empty.
  const seen = new Set<string>();
  const allRows = [...rows, ...statewideRows, ...districtRows].filter((r) => {
    const key = rowDedupKey(r);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const politicians: PoliticianFlatRecord[] = allRows.map((row) => ({
    id: (row.id as string | null) ?? null,
    office_id: (row.office_id as string | null) ?? '',
    seat_status: row.id ? 'held' : 'vacant',
    // 2026-12-08: the three incoming_* fields are sourced HERE TOO, and the note that used to sit
    // here was wrong on its own terms. It reasoned that a browse row only exists when somebody
    // sits in the seat -- true when it was written, and these queries did INNER JOIN office_current_holder until
    // 2026-12-10 -- and concluded
    // that office_next_term therefore belonged to the office-rooted address paths alone. But a
    // successor is a fact about an OCCUPIED seat: all 2,006 office_next_term rows sit on a seat
    // with a current holder (measured 2026-12-08), so the inner join excluded none of them. The
    // result was that Bass -> Raman showed on an address search and vanished on browse.
    // 🔴 seat_group IS DELIBERATELY NULL ON EVERY PERSON-ROOTED READ. A seat group is a fact
    // about a BODY and this query still keys a HELD row on p.id; a group belonging to one of a person's
    // offices would be reported for all of them. The browse pages therefore show the per-person
    // result only, never the group-to-group arrow.
    ...mapTransitionFields(row),

    external_id: row.external_id != null ? Number(row.external_id) : null,
    first_name: row.first_name as string ?? '',
    middle_initial: row.middle_initial as string ?? '',
    last_name: row.last_name as string ?? '',
    preferred_name: row.preferred_name as string ?? '',
    name_suffix: row.name_suffix as string ?? '',
    full_name: row.full_name as string ?? '',
    party: row.party as string ?? '',
    photo_origin_url: row.photo_origin_url as string ?? '',
    photo_restriction: (row.photo_restriction as PhotoRestriction | null) ?? null,
    web_form_url: row.web_form_url as string ?? '',
    urls: row.urls as string[] ?? null,
    email_addresses: row.email_addresses as string[] ?? null,
    office_title: row.office_title as string ?? '',
    representing_state: row.representing_state as string ?? '',
    representing_city: row.representing_city as string ?? '',
    district_type: row.district_type as string ?? '',
    district_label: row.district_label as string ?? '',
    district_id: row.district_id as string ?? '',
    geo_id: row.geo_id as string ?? '',
    mtfcc: row.mtfcc as string ?? '',
    chamber_name: row.chamber_name as string ?? '',
    chamber_name_formal: row.chamber_name_formal as string ?? '',
    government_name: row.government_name as string ?? '',
    government_body_name: row.government_body_name as string ?? '',
    government_body_url: row.government_body_url as string ?? '',
    chamber_url: row.chamber_url as string ?? '',
    government_type: row.government_type as string ?? '',
    is_elected: !(row.is_appointed_position as boolean),
    voting_powers: (row.voting_powers as 'full' | 'committee_only' | 'non_voting') ?? 'full',
    representation_note: (row.representation_note as string | null) ?? null,
    is_appointed: row.is_appointed as boolean ?? false,
    faces_retention_vote: row.faces_retention_vote as boolean ?? false,
    election_frequency: row.election_frequency as string ?? '',
    policy_engagement_level: (row.policy_engagement_level as 'full' | 'record_only' | 'none') ?? 'full',
    committees: [],
    bio_text: row.bio_text as string ?? null,
    slug: row.slug as string ?? null,
    is_incumbent: row.is_incumbent as boolean ?? false,
    term_start: row.term_start as string ?? '',
    term_end: row.term_end as string ?? '',
    term_date_precision: row.term_date_precision as string ?? '',
    appointment_date: row.appointment_date as string ?? '',
    office_description: row.office_description as string ?? '',
    next_primary_date: '',
    next_general_date: '',
    images: [],
    is_vacant: row.is_vacant as boolean ?? false,
    vacant_since: (row.vacant_since as string | null) ?? null,
    finance_summary: (row.finance_summary as FinanceSummary | null) ?? null,
  }));

  // Attach images
  if (politicians.length > 0) {
    const ids = politicians.map((p) => p.id);
    const { rows: imgRows } = await pool.query(
      `SELECT id, politician_id, url, type, COALESCE(photo_license, '') AS photo_license, focal_point FROM essentials.politician_images WHERE politician_id = ANY($1)`,
      [ids]
    );
    const imageMap = new Map<string, Array<{ id: string; url: string; type: string; photo_license: string; focal_point: string | null }>>();
    for (const r of imgRows) {
      const pid = r.politician_id as string;
      if (!imageMap.has(pid)) imageMap.set(pid, []);
      imageMap.get(pid)!.push({ id: r.id as string, url: r.url, type: r.type, photo_license: r.photo_license, focal_point: (r.focal_point as string) ?? null });
    }
    for (const p of politicians) p.images = p.id ? imageMap.get(p.id) ?? [] : [];
  }

  return politicians;
}

// ---------------------------------------------------------------------------
// getStatewideOfficials — "browse a state" entry point.
//
// Returns officials that aren't tied to a specific city/district: state
// executives (Governor, Lt. Gov, AG, Secretary of State, Treasurer, …), the
// state's US Senators, and federal executive/judicial officials. Same statewide
// supplement the by-government-list / by-area paths layer on top of local
// officials, surfaced on its own. State legislature and US House are excluded
// (district-based — they need an address/area).
// ---------------------------------------------------------------------------

function mapBrowseRow(row: Record<string, unknown>): PoliticianFlatRecord {
  return {
    id: (row.id as string | null) ?? null,
    office_id: (row.office_id as string | null) ?? '',
    seat_status: row.id ? 'held' : 'vacant',
    // 2026-12-08: the three incoming_* fields are sourced HERE TOO, and the note that used to sit
    // here was wrong on its own terms. It reasoned that a browse row only exists when somebody
    // sits in the seat -- true when it was written, and these queries did INNER JOIN office_current_holder until
    // 2026-12-10 -- and concluded
    // that office_next_term therefore belonged to the office-rooted address paths alone. But a
    // successor is a fact about an OCCUPIED seat: all 2,006 office_next_term rows sit on a seat
    // with a current holder (measured 2026-12-08), so the inner join excluded none of them. The
    // result was that Bass -> Raman showed on an address search and vanished on browse.
    // 🔴 seat_group IS DELIBERATELY NULL ON EVERY PERSON-ROOTED READ. A seat group is a fact
    // about a BODY and this query still keys a HELD row on p.id; a group belonging to one of a person's
    // offices would be reported for all of them. The browse pages therefore show the per-person
    // result only, never the group-to-group arrow.
    ...mapTransitionFields(row),

    external_id: row.external_id != null ? Number(row.external_id) : null,
    first_name: (row.first_name as string) ?? '',
    middle_initial: (row.middle_initial as string) ?? '',
    last_name: (row.last_name as string) ?? '',
    preferred_name: (row.preferred_name as string) ?? '',
    name_suffix: (row.name_suffix as string) ?? '',
    full_name: (row.full_name as string) ?? '',
    party: (row.party as string) ?? '',
    photo_origin_url: (row.photo_origin_url as string) ?? '',
    photo_restriction: (row.photo_restriction as PhotoRestriction | null) ?? null,
    web_form_url: (row.web_form_url as string) ?? '',
    urls: (row.urls as string[]) ?? null,
    email_addresses: (row.email_addresses as string[]) ?? null,
    office_title: (row.office_title as string) ?? '',
    representing_state: (row.representing_state as string) ?? '',
    representing_city: (row.representing_city as string) ?? '',
    district_type: (row.district_type as string) ?? '',
    district_label: (row.district_label as string) ?? '',
    district_id: (row.district_id as string) ?? '',
    geo_id: (row.geo_id as string) ?? '',
    mtfcc: (row.mtfcc as string) ?? '',
    chamber_name: (row.chamber_name as string) ?? '',
    chamber_name_formal: (row.chamber_name_formal as string) ?? '',
    government_name: (row.government_name as string) ?? '',
    government_body_name: (row.government_body_name as string) ?? '',
    government_body_url: (row.government_body_url as string) ?? '',
    chamber_url: (row.chamber_url as string) ?? '',
    government_type: (row.government_type as string) ?? '',
    is_elected: !(row.is_appointed_position as boolean),
    voting_powers: (row.voting_powers as 'full' | 'committee_only' | 'non_voting') ?? 'full',
    representation_note: (row.representation_note as string | null) ?? null,
    is_appointed: (row.is_appointed as boolean) ?? false,
    faces_retention_vote: (row.faces_retention_vote as boolean) ?? false,
    election_frequency: (row.election_frequency as string) ?? '',
    policy_engagement_level: (row.policy_engagement_level as 'full' | 'record_only' | 'none') ?? 'full',
    committees: [],
    bio_text: (row.bio_text as string) ?? null,
    slug: (row.slug as string) ?? null,
    is_incumbent: (row.is_incumbent as boolean) ?? false,
    term_start: (row.term_start as string) ?? '',
    term_end: (row.term_end as string) ?? '',
    term_date_precision: (row.term_date_precision as string) ?? '',
    appointment_date: (row.appointment_date as string) ?? '',
    office_description: (row.office_description as string) ?? '',
    next_primary_date: '',
    next_general_date: '',
    images: [],
    is_vacant: (row.is_vacant as boolean) ?? false,
    vacant_since: (row.vacant_since as string | null) ?? null,
    finance_summary: (row.finance_summary as FinanceSummary | null) ?? null,
  };
}

async function attachBrowseImages(politicians: PoliticianFlatRecord[]): Promise<void> {
  if (politicians.length === 0) return;
  const ids = politicians.map((p) => p.id).filter((id): id is string => id != null);
  if (ids.length === 0) return;
  const { rows: imgRows } = await pool.query(
    `SELECT id, politician_id, url, type, COALESCE(photo_license, '') AS photo_license, focal_point FROM essentials.politician_images WHERE politician_id = ANY($1)`,
    [ids]
  );
  const imageMap = new Map<string, Array<{ id: string; url: string; type: string; photo_license: string; focal_point: string | null }>>();
  for (const r of imgRows) {
    const pid = r.politician_id as string;
    if (!imageMap.has(pid)) imageMap.set(pid, []);
    imageMap.get(pid)!.push({ id: r.id as string, url: r.url as string, type: r.type as string, photo_license: r.photo_license as string, focal_point: (r.focal_point as string) ?? null });
  }
  for (const p of politicians) p.images = p.id ? imageMap.get(p.id) ?? [] : [];
}

export async function getStatewideOfficials(stateAbbrev: string): Promise<PoliticianFlatRecord[]> {
  const abbrev = (stateAbbrev || '').trim().toUpperCase();
  if (!abbrev || !ABBREV_TO_FIPS[abbrev]) return [];

  const { rows } = await pool.query<Record<string, unknown>>(`
    SELECT DISTINCT ON (COALESCE(p.id::text, o.id::text))
           p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
           p.preferred_name, p.name_suffix, p.party,
           COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url,
           ${PHOTO_RESTRICTION_SELECT_SQL},
           p.web_form_url, p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
           p.finance_summary,
           -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
           -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
           -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
           -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
           -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
           COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
           COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
           COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
           COALESCE(p.appointment_date::text, '') AS appointment_date,
           o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
           o.title AS office_title, o.representing_state, o.representing_city,
           o.voting_powers, o.representation_note,
           o.is_appointed_position, o.is_vacant, o.vacant_since,
           p.is_appointed, o.faces_retention_vote,
           d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
           ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
           ch.election_frequency, ch.policy_engagement_level,
           g.name AS government_name, g.type AS government_type,
           COALESCE(gvb.display_name, '') AS government_body_name,
           COALESCE(gvb.website_url, '') AS government_body_url,
           COALESCE(ch.website_url, '') AS chamber_url
    FROM essentials.districts d
    JOIN essentials.offices o ON o.district_id = d.id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id
    LEFT JOIN essentials.government_bodies gvb
      ON gvb.state = d.state
      AND gvb.geo_id = d.geo_id
      AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
    WHERE (
        d.district_type IN ('NATIONAL_UPPER', 'STATE_EXEC', 'NATIONAL_EXEC', 'NATIONAL_JUDICIAL')
        -- DC's citywide seats — see the matching clause in resolveOfficialsAtPoint
        -- (src/lib/essentialsService.ts), which this must stay in step with. Keyed on the at-large
        -- geo_ids rather than district_type because DC's 8 ward seats are CITY_COUNCIL too, and
        -- admitting the type would put all eight wards in the statewide bucket.
        -- This function backs BOTH the D-05 state-scoped fallback in getRepresentativesByCoordinate
        -- and the browse-by-state officials route, so DC's browse view needs it as well.
        OR (lower(d.state) = 'dc' AND d.geo_id IN ('dc-council-at-large', 'dc-sboe-at-large'))
      )
      AND (d.state = $1 OR d.district_type IN ('NATIONAL_EXEC', 'NATIONAL_JUDICIAL'))
      AND (p.is_active = true OR o.is_vacant = true)
      -- Candidate placeholder offices (mig 196 pattern, e.g. "Candidate for U.S. Senate — Texas")
      -- exist for compass/stance reachability only; their holders can be incumbents of OTHER
      -- offices (Talarico TX House, Paxton AG), so holding a seat alone cannot exclude them.
      AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
    ORDER BY COALESCE(p.id::text, o.id::text)
  `, [abbrev]);

  const politicians = rows.map(mapBrowseRow);
  await attachBrowseImages(politicians);
  return politicians;
}

// ---------------------------------------------------------------------------
// getFederalOfficials — "browse the United States" entry point.
//
// Returns ALL federal-tier officials nationally, independent of any state:
// U.S. Senate (NATIONAL_UPPER), U.S. House (NATIONAL_LOWER), the federal
// executive incl. President/VP/Cabinet/independent agencies (NATIONAL_EXEC),
// and the federal judiciary (NATIONAL_JUDICIAL). Unlike getStatewideOfficials
// there is no state filter and US House IS included (the national browse wants
// every representative, not just one state's). Mirrors the same SELECT/joins so
// the frontend classifier groups the results identically.
// ---------------------------------------------------------------------------

export async function getFederalOfficials(): Promise<PoliticianFlatRecord[]> {
  const { rows } = await pool.query<Record<string, unknown>>(`
    SELECT DISTINCT ON (COALESCE(p.id::text, o.id::text))
           p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
           p.preferred_name, p.name_suffix, p.party,
           COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url,
           ${PHOTO_RESTRICTION_SELECT_SQL},
           p.web_form_url, p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
           p.finance_summary,
           -- 🔴 Term dates come from the TENURE (office_current_holder -> office_terms), never from
           -- p.valid_from / p.valid_to / p.term_date_precision — the deprecated per-person snapshot
           -- this used to read, which left 4,033 current dated tenures showing no date to a voter.
           -- to_char is load-bearing: a raw 'date' becomes a JS Date and stringifies to "Thu Jan 14".
           -- Full rationale and the measurements are on DISTRICT_SELECT_FIELDS in districtQueries.ts.
           COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
           COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
           COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
           COALESCE(p.appointment_date::text, '') AS appointment_date,
           o.id AS office_id,
    -- ⚠ Person-rooted read, so the per-person fields only: NO district_seat_group here. A
    -- seat group is a fact about a BODY and this query still keys a HELD row on p.id, so a group
    -- attached to one of a person's offices would be reported for all of them.
${SEAT_TRANSITION_SELECT_SQL},
${OFFICE_DESCRIPTION_SELECT_SQL},
           o.title AS office_title, o.representing_state, o.representing_city,
           o.voting_powers, o.representation_note,
           o.is_appointed_position, o.is_vacant, o.vacant_since,
           p.is_appointed, o.faces_retention_vote,
           d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
           ch.name AS chamber_name, ch.name_formal AS chamber_name_formal,
           ch.election_frequency, ch.policy_engagement_level,
           g.name AS government_name, g.type AS government_type,
           COALESCE(gvb.display_name, '') AS government_body_name,
           COALESCE(gvb.website_url, '') AS government_body_url,
           COALESCE(ch.website_url, '') AS chamber_url
    FROM essentials.districts d
    JOIN essentials.offices o ON o.district_id = d.id
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
${SEAT_TRANSITION_JOINS_SQL}
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id
    LEFT JOIN essentials.government_bodies gvb
      ON gvb.state = d.state
      AND gvb.geo_id = d.geo_id
      AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
    WHERE d.district_type IN ('NATIONAL_EXEC', 'NATIONAL_JUDICIAL', 'NATIONAL_UPPER', 'NATIONAL_LOWER')
      AND (p.is_active = true OR o.is_vacant = true)
      -- Candidate placeholder offices (mig 196 pattern, e.g. "Candidate for U.S. Senate — Texas")
      -- exist for compass/stance reachability only; their holders can be incumbents of OTHER
      -- offices (Talarico TX House, Paxton AG), so holding a seat alone cannot exclude them.
      AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'
    ORDER BY COALESCE(p.id::text, o.id::text)
  `);

  const politicians = rows.map(mapBrowseRow);
  await attachBrowseImages(politicians);
  return politicians;
}
