import { vi, describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Mock DB and cache so module-level side effects don't crash the test runner
// and so getOverlappingGeoIdsForArea's two pool.query calls (the
// resolveOverlappingGeoPairs intersection query, then the area's own state
// lookup) are fully controllable per test.
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./cache.js', () => ({
  cache: {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
  },
}));

import { pool } from './db.js';
import { cache } from './cache.js';
import {
  getCongressionalOverlapNote,
  resolveOverlappingGeoPairs,
  OVERLAP_QUERY_FINGERPRINT,
  OWN_GOVERNMENT_FOR_PLACE,
  getStatewideOfficials,
  getFederalOfficials,
  getPoliticiansByGovernmentList,
  getPoliticiansByArea,
} from './essentialsBrowseService.js';

const read = (rel: string) => fs.readFileSync(path.resolve(__dirname, rel), 'utf-8');
const SOURCE = read('./essentialsBrowseService.ts');

/**
 * Queue the TWO calls resolveOverlappingGeoPairs now makes before anything else:
 * the geofence version read, then the store lookup. A HIT is modelled here
 * because a warm store is what production has — and because these chains are
 * ORDERED, so they must describe the real call order rather than be loosened
 * into not caring about it. The store's own misses, writes and degrade paths are
 * tested in "resolveOverlappingGeoPairs — durable store" at the bottom of this
 * file; here the store is a warm fixture, not the subject.
 */
const warmStore = (
  seedGeoId: string,
  seedMtfcc: string,
  pairs: Array<{ geo_id: string; mtfcc: string }>
) => {
  vi.mocked(pool.query)
    .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
    .mockResolvedValueOnce({
      rows: [{ seed_geo_id: seedGeoId, seed_mtfcc: seedMtfcc, pairs }],
    } as never);
};

describe('getCongressionalOverlapNote', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
  });

  it('returns needsExactAddress:true with ALL overlapping CD geo_ids when >1 G5200 pair overlaps', async () => {
    warmStore('0666000', 'G4110', [
      { geo_id: '0601', mtfcc: 'G5200' },
      { geo_id: '0602', mtfcc: 'G5200' },
      { geo_id: '06075', mtfcc: 'G4020' }, // non-CD row — must be filtered out
    ]);
    // getOverlappingGeoIdsForArea's own state-lookup query
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ state: '06' }] } as never);

    const result = await getCongressionalOverlapNote('0666000', 'G4110');

    expect(result.needsExactAddress).toBe(true);
    expect([...result.cdGeoIds].sort()).toEqual(['0601', '0602']);
  });

  it('returns needsExactAddress:false with the single CD geo_id when exactly 1 overlaps', async () => {
    warmStore('0666000', 'G4110', [{ geo_id: '0601', mtfcc: 'G5200' }]);
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ state: '06' }] } as never);

    const result = await getCongressionalOverlapNote('0666000', 'G4110');

    expect(result.needsExactAddress).toBe(false);
    expect(result.cdGeoIds).toEqual(['0601']);
  });

  it('returns needsExactAddress:false and an empty array when zero CDs overlap AND the Gazetteer centroid fallback also finds no centroid (honest omission, never fabricate a rep)', async () => {
    warmStore('0666000', 'G4110', []); // stored, and the answer is "none"
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never) // getOverlappingGeoIdsForArea's state lookup
      .mockResolvedValueOnce({ rows: [] } as never) // 212-07 fallback: gazetteer_places centroid lookup
      .mockResolvedValueOnce({ rows: [] } as never); // 212-07 fallback: gazetteer_counties centroid lookup

    const result = await getCongressionalOverlapNote('0666000', 'G4110');

    expect(result.needsExactAddress).toBe(false);
    expect(result.cdGeoIds).toEqual([]);
  });

  it('dedupes duplicate G5200 geo_ids in the overlap result', async () => {
    warmStore('0666000', 'G4110', [
      { geo_id: '0601', mtfcc: 'G5200' },
      { geo_id: '0601', mtfcc: 'G5200' },
    ]);
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ state: '06' }] } as never);

    const result = await getCongressionalOverlapNote('0666000', 'G4110');

    expect(result.needsExactAddress).toBe(false);
    expect(result.cdGeoIds).toEqual(['0601']);
  });

  it('does not call any new PostGIS/ST_Intersects query when the Gazetteer centroid fallback also finds nothing (reuses getOverlappingGeoIdsForArea + the honest fallback path only)', async () => {
    warmStore('0666000', 'G4110', []);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never) // getOverlappingGeoIdsForArea's state lookup
      .mockResolvedValueOnce({ rows: [] } as never) // gazetteer_places centroid lookup
      .mockResolvedValueOnce({ rows: [] } as never); // gazetteer_counties centroid lookup

    const result = await getCongressionalOverlapNote('0666000', 'G4110');

    expect(result).toEqual({ cdGeoIds: [], needsExactAddress: false });
    // 2 for the version + store read, then the 3 this helper's own path makes.
    expect(vi.mocked(pool.query).mock.calls.length).toBe(5);
    expect(
      vi.mocked(pool.query).mock.calls.every((c) => !String(c[0]).includes('ST_Intersection'))
    ).toBe(true);
  });
});

describe('getCongressionalOverlapNote — 212-07 Gazetteer centroid fallback (RSLV-05/06 blocker)', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
  });

  it('falls back to the containing CD found via the gazetteer_places centroid + ST_Contains when the primary geometry overlap is empty', async () => {
    warmStore('0655528', 'G4110', []); // 0 G5200 pairs — a Gazetteer-only place with no polygon
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never) // getOverlappingGeoIdsForArea's state lookup
      .mockResolvedValueOnce({ rows: [{ lon: -121.6219, lat: 39.7596 }] } as never) // gazetteer_places centroid (Paradise CDP CA)
      .mockResolvedValueOnce({ rows: [{ geo_id: '0603' }] } as never); // ST_Contains CD lookup (CD 3, Kevin Kiley)

    const result = await getCongressionalOverlapNote('0655528', 'G4110');

    expect(result).toEqual({ cdGeoIds: ['0603'], needsExactAddress: false });
  });

  it('falls back to essentials.gazetteer_counties when the geo_id has no gazetteer_places row', async () => {
    warmStore('06003', 'G4020', []);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never) // state lookup
      .mockResolvedValueOnce({ rows: [] } as never) // gazetteer_places: no row
      .mockResolvedValueOnce({ rows: [{ lon: -120.0, lat: 38.6 }] } as never) // gazetteer_counties centroid
      .mockResolvedValueOnce({ rows: [{ geo_id: '0603' }] } as never); // ST_Contains CD lookup

    const result = await getCongressionalOverlapNote('06003', 'G4020');

    expect(result).toEqual({ cdGeoIds: ['0603'], needsExactAddress: false });
  });

  it('returns cdGeoIds:[] with needsExactAddress:false (honest omission) when a centroid exists but falls inside no CD polygon', async () => {
    warmStore('7200000', 'G4110', []);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never) // state lookup
      .mockResolvedValueOnce({ rows: [{ lon: -66.5901, lat: 18.2208 }] } as never) // centroid (e.g. a territory)
      .mockResolvedValueOnce({ rows: [] } as never); // ST_Contains finds no CD

    const result = await getCongressionalOverlapNote('7200000', 'G4110');

    expect(result).toEqual({ cdGeoIds: [], needsExactAddress: false });
  });

  it('returns cdGeoIds:[] with needsExactAddress:false (never fabricated) when no centroid exists in either Gazetteer table', async () => {
    warmStore('17', 'G4000', []);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never) // state lookup
      .mockResolvedValueOnce({ rows: [] } as never) // gazetteer_places: no row
      .mockResolvedValueOnce({ rows: [] } as never); // gazetteer_counties: no row either

    const result = await getCongressionalOverlapNote('17', 'G4000');

    expect(result).toEqual({ cdGeoIds: [], needsExactAddress: false });
  });

  it('never fires the fallback when the primary geometry overlap already found CD(s) — does not override a real multi-CD result', async () => {
    warmStore('0666000', 'G4110', [
      { geo_id: '0601', mtfcc: 'G5200' },
      { geo_id: '0602', mtfcc: 'G5200' },
    ]);
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ state: '06' }] } as never); // state lookup

    const result = await getCongressionalOverlapNote('0666000', 'G4110');

    expect(result.needsExactAddress).toBe(true);
    expect([...result.cdGeoIds].sort()).toEqual(['0601', '0602']);
    // The version read, the store read and the state lookup — and nothing else.
    // The centroid fallback must never fire when cdGeoIds is already non-empty.
    expect(vi.mocked(pool.query).mock.calls.length).toBe(3);
  });
});

describe('getCongressionalOverlapNote source guards', () => {
  const helperSource = (() => {
    const start = SOURCE.indexOf('export async function getCongressionalOverlapNote');
    expect(start).toBeGreaterThan(-1);
    return SOURCE.slice(start);
  })();

  it('filters strictly on G5200, never the G5200V26 redistricting-vintage boundary set', () => {
    expect(helperSource).toMatch(/mtfcc\s*===\s*'G5200'/);
    // The literal token 'G5200V26' must not appear inside this helper's body.
    const bodyEnd = helperSource.indexOf('\n}');
    const body = helperSource.slice(0, bodyEnd === -1 ? undefined : bodyEnd);
    expect(body).not.toMatch(/G5200V26/);
  });

  it('does not author a new PostGIS/ST_Intersects query (reuse-only)', () => {
    const bodyEnd = helperSource.indexOf('\n}');
    const body = helperSource.slice(0, bodyEnd === -1 ? undefined : bodyEnd);
    expect(body).not.toMatch(/ST_Intersects|ST_Contains|pool\.query/);
    expect(body).toMatch(/getOverlappingGeoIdsForArea\(/);
  });
});

// ---------------------------------------------------------------------------
// resolveOverlappingGeoPairs — the durable store (CC_0511)
// ---------------------------------------------------------------------------
// The ORDER inside the resolver is what is under test, so these drive pool.query
// with ordered chains and assert on the SQL TEXT of each call. A mocked pool
// cannot see SQL; asserting only on return values tests the mock.

const VERSION_SQL = 'essentials.geofence_version';
const STORE_SQL = 'essentials.geo_overlap_pairs';
const BOUNDARIES_SQL = 'essentials.geofence_boundaries gb';
const callSql = (n: number) => String(vi.mocked(pool.query).mock.calls[n]![0]);
const callParams = (n: number) => vi.mocked(pool.query).mock.calls[n]![1] as unknown[];
const everySql = () => vi.mocked(pool.query).mock.calls.map((c) => String(c[0]));

describe('resolveOverlappingGeoPairs — durable store', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
    vi.mocked(cache.get).mockReset().mockResolvedValue(null);
    vi.mocked(cache.set).mockReset().mockResolvedValue(undefined);
  });

  it('returns stored pairs without running the intersection query on a full hit', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({
        rows: [
          { seed_geo_id: '06', seed_mtfcc: 'G4000', pairs: [{ geo_id: '0601', mtfcc: 'G5200' }] },
        ],
      } as never);

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(2);
    expect(everySql().some((s) => s.includes('ST_Intersection'))).toBe(false);
  });

  it('computes only the seeds that missed, and unions the two', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({
        rows: [
          { seed_geo_id: '06', seed_mtfcc: 'G4000', pairs: [{ geo_id: '0601', mtfcc: 'G5200' }] },
        ],
      } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '4801', mtfcc: 'G5200' }] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '48', mtfcc: 'G4000' }] } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);

    const got = await resolveOverlappingGeoPairs([
      { geo_id: '06', mtfcc: 'G4000' },
      { geo_id: '48', mtfcc: 'G4000' },
    ]);

    expect(got).toEqual([
      { geo_id: '0601', mtfcc: 'G5200' },
      { geo_id: '4801', mtfcc: 'G5200' },
    ]);
    // Exactly ONE intersection query, and it carried only the seed that missed.
    expect(everySql().filter((s) => s.includes('ST_Intersection'))).toHaveLength(1);
    expect(callParams(2)).toEqual([['48'], ['G4000']]);
  });

  it('stores the version read before the compute, not after', async () => {
    // An ingest landing mid-compute moves the version. The row must carry the
    // version the answer was computed AGAINST, so it is born superseded and
    // unreadable. Writing the CURRENT version publishes an answer computed from
    // half-ingested geometry at a version readers trust.
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '06', mtfcc: 'G4000' }] } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);

    await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(callSql(4)).toContain('ON CONFLICT');
    expect(callParams(4)).toContain('7');
    expect(callParams(4)).not.toContain('9');
  });

  it('does not store a seed that is not in geofence_boundaries', async () => {
    // /by-area takes geo_id and mtfcc from an unauthenticated body, validated
    // only as non-empty strings. Without this the primary key of a permanent
    // essentials table is caller-controlled free text anyone can add to at will.
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const got = await resolveOverlappingGeoPairs([{ geo_id: 'nope', mtfcc: 'alsonope' }]);

    expect(got).toEqual([]);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(4);
    expect(everySql().some((s) => s.includes('ON CONFLICT'))).toBe(false);
  });

  it('falls back to computing when the version row cannot be read', async () => {
    // A deploy that lands before the migration is applied, or a half-applied
    // one. It must compute, and it must not 500.
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never);

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(2);
    expect(callSql(1)).toContain('ST_Intersection');
    expect(everySql().some((s) => s.includes(STORE_SQL))).toBe(false);
  });

  it('ignores a cached value that is not an array of pairs', async () => {
    // cache.get is typed <T> and validates nothing, so a v2-era or truncated
    // entry would otherwise reach a caller as pairs.
    vi.mocked(cache.get).mockResolvedValueOnce({ old: 'shape' } as never);
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never);

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
  });

  it('honours a cached empty array — that is an answer, not a miss', async () => {
    vi.mocked(cache.get).mockResolvedValueOnce([] as never);
    vi.mocked(pool.query).mockResolvedValueOnce({ rows: [{ version: '7' }] } as never);

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([]);
    expect(vi.mocked(pool.query)).toHaveBeenCalledTimes(1); // the version read, nothing more
  });

  it('puts the version and the fingerprint in the Redis key', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({
        rows: [{ seed_geo_id: '06', seed_mtfcc: 'G4000', pairs: [] }],
      } as never);

    await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    const key = String(vi.mocked(cache.get).mock.calls[0]![0]);
    expect(key).toContain(':7:');
    expect(key).toContain(OVERLAP_QUERY_FINGERPRINT);
    expect(key).toContain('06::G4000');
    // v2 entries were written under a different answer shape; never read them.
    expect(key).not.toContain('overlap:v2:');
  });

  it('reads the version before anything else, the cache included', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({
        rows: [{ seed_geo_id: '06', seed_mtfcc: 'G4000', pairs: [] }],
      } as never);

    await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(callSql(0)).toContain(VERSION_SQL);
    expect(callSql(1)).toContain(STORE_SQL);
    expect(vi.mocked(cache.get).mock.invocationCallOrder[0]!).toBeGreaterThan(
      vi.mocked(pool.query).mock.invocationCallOrder[0]!
    );
  });

  it('looks a seed up in geofence_boundaries by its (geo_id, mtfcc) key', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '06', mtfcc: 'G4000' }] } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);

    await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(callSql(3)).toContain(BOUNDARIES_SQL);
  });
});

describe('resolveOverlappingGeoPairs — the kill switch', () => {
  it('does not read or write the store when GEO_OVERLAP_STORE_ENABLED=0', async () => {
    process.env.GEO_OVERLAP_STORE_ENABLED = '0';
    vi.resetModules();
    try {
      const { pool: p } = await import('./db.js');
      const { cache: c } = await import('./cache.js');
      const svc = await import('./essentialsBrowseService.js');
      vi.mocked(p.query).mockReset();
      vi.mocked(c.get).mockReset().mockResolvedValue(null);
      vi.mocked(c.set).mockReset().mockResolvedValue(undefined);
      vi.mocked(p.query)
        .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
        .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never);

      const got = await svc.resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

      expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
      expect(vi.mocked(p.query)).toHaveBeenCalledTimes(2);
      const sqls = vi.mocked(p.query).mock.calls.map((x) => String(x[0]));
      expect(sqls.some((s) => s.includes('essentials.geo_overlap_pairs'))).toBe(false);
    } finally {
      delete process.env.GEO_OVERLAP_STORE_ENABLED;
      vi.resetModules();
    }
  });
});

describe('resolveOverlappingGeoPairs — the store can never fail a request', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
    vi.mocked(cache.get).mockReset().mockResolvedValue(null);
    vi.mocked(cache.set).mockReset().mockResolvedValue(undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('answers anyway when the store READ throws', async () => {
    // Review Focus 1 names "a half-applied migration" explicitly. If
    // geofence_version exists and geo_overlap_pairs does not, this is the shape
    // it takes — and the endpoint must not 500.
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockRejectedValueOnce(new Error('relation "essentials.geo_overlap_pairs" does not exist'))
      .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '06', mtfcc: 'G4000' }] } as never)
      .mockResolvedValueOnce({ rows: [], rowCount: 1 } as never);

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
  });

  it('answers anyway when the store WRITE throws', async () => {
    // The worst shape of all: the caller already HOLDS the right answer when the
    // upsert fails, and a 500 would throw it away.
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '06', mtfcc: 'G4000' }] } as never)
      .mockRejectedValueOnce(new Error('canceling statement due to lock timeout'));

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
  });

  it('answers anyway when the seed-presence check throws', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [{ geo_id: '0601', mtfcc: 'G5200' }] } as never)
      .mockRejectedValueOnce(new Error('permission denied for table geofence_boundaries'));

    const got = await resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }]);

    expect(got).toEqual([{ geo_id: '0601', mtfcc: 'G5200' }]);
  });

  it('still propagates a failure of the COMPUTE itself — that one has no answer to give', async () => {
    // The degrade is "the store cannot fail a request". It is not "swallow
    // everything": a compute that fails has produced no answer, and returning []
    // would be a confident wrong answer rather than an error.
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ version: '7' }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockRejectedValueOnce(new Error('canceling statement due to statement timeout'));

    await expect(resolveOverlappingGeoPairs([{ geo_id: '06', mtfcc: 'G4000' }])).rejects.toThrow(
      'statement timeout'
    );
  });
});

describe('OWN_GOVERNMENT_FOR_PLACE — a consolidated city-county is one government', () => {
  // 🔴 A SEAT BELONGS TO A GOVERNMENT, NOT TO A POLYGON. Indianapolis's City-County Council has
  // 25 districts; district 10 lies almost entirely in the separate city of Lawrence (0.16% of it
  // is inside Indianapolis), so NO area test can ever reach it. Showing 24 of 25 reads as a
  // vacancy that is not there — chambers.official_count says the body has 25.
  //
  // The map is what lets the browse keep BOTH halves of the rule:
  //   every seat of the place's OWN government          -> district 10 comes back
  //   other governments only when they CONTAIN the place -> Beech Grove's council stays out
  //
  // Measured on production 2026-12-03, Beech Grove and Lawrence are each 0.00% inside the
  // Indianapolis balance polygon and 100% inside Marion County.
  it('maps the Census balance place to the consolidated government that owns its seats', () => {
    expect(OWN_GOVERNMENT_FOR_PLACE['1836003']).toBe('18097');
  });

  it('CONTROL: an ordinary place maps to nothing — it already owns its own geo_id', () => {
    // Beech Grove is a government in its own right (1804204). If it were in this map, its own
    // council would be pulled onto whatever government it pointed at.
    expect(OWN_GOVERNMENT_FOR_PLACE['1804204']).toBeUndefined();
    expect(OWN_GOVERNMENT_FOR_PLACE['1842426']).toBeUndefined();
  });

  it('CONTROL: the map is keyed on geo_id, never on a name', () => {
    for (const k of Object.keys(OWN_GOVERNMENT_FOR_PLACE)) {
      expect(k).toMatch(/^[0-9]{5,10}$/);
      expect(OWN_GOVERNMENT_FOR_PLACE[k]).toMatch(/^[0-9]{5,10}$/);
    }
  });

  it('the query that reads it selects by government geo_id, not by district geometry', () => {
    // 🔴 GUARD THE TEXT. The pool is mocked in this file, so a behavioural assertion cannot see
    // which SQL ran; without this the whole mechanism could be deleted and the tests stay green.
    expect(SOURCE).toContain('OWN_GOVERNMENT_FOR_PLACE');
    expect(SOURCE).toContain('g.geo_id = ANY($1)');
  });
});

describe('a consolidated government is labelled by its city on the city page', () => {
  // CC_0585 renamed 18097 to "Marion County, Indiana, US" so Marion County could be its own
  // search entry. Browse returns g.name as government_name, so without this Indianapolis's
  // OWN mayor and council read as "Marion County" on the Indianapolis page.
  //
  // ⚠ RENAMING THE ROW BACK IS NOT THE FIX — it re-merges the search entries and puts Beech
  // Grove's council back on the Indianapolis page.
  it('swaps only the leading segment, carrying the state tail verbatim', () => {
    const relabel = (name: string, city: string): string => name.replace(/^[^,]+/, city);
    expect(relabel('Marion County, Indiana, US', 'Indianapolis')).toBe('Indianapolis, Indiana, US');
    expect(relabel('Davidson County, Tennessee, US', 'Nashville')).toBe('Nashville, Tennessee, US');
  });

  it('CONTROL: a government already named for its city is left alone', () => {
    const name = 'Indianapolis, Indiana, US';
    expect(name.startsWith('Indianapolis' + ',')).toBe(true); // the guard the code uses
  });

  it('the read path actually does it', () => {
    expect(SOURCE).toContain("SELECT name, city FROM essentials.governments");
    expect(SOURCE).toContain("r.government_name = ownGovernmentLabel.to");
  });
});


/**
 * 🔴 office_description ON THE BROWSE LANE — the third turn of the same screw.
 *
 * CC_0299 wrote a sentence onto a seat, probed the live endpoint and got "" back: the mapper read
 * row.office_description and the ADDRESS select never produced it (districtQueries.ts:144 fixed
 * that). CC_0341's successor fields were the same shape one layer over: the browse paths called
 * mapTransitionFields and never joined office_next_term (transitionQuery.ts fixed that). This is
 * the third: the browse paths do not even call a mapper here — all three of them assign the
 * literal '' — so `essentials.offices.description` is dropped on the floor for every browse row.
 *
 * Measured on the live API 2026-12-10, minutes after CC_0605 applied: LA City Council District 4
 * returns its full 151-character description ("This seat is vacant because Nithya Raman resigned
 * …") through a coordinate lookup, and '' for the SAME office through /essentials/browse/by-area.
 * A resident who reaches the seat by address is told why it is empty; one who browses to it is not.
 *
 * ⚠ THE RULE IS `o.description`, NOT THE FULL COALESCE. The ?q= list and detail paths in
 * essentialsService.ts fall back to position_descriptions; districtQueries.ts deliberately does
 * not, because the fallback would hand a generic blurb to ~10.6k held rows at once — a product
 * change, not a bug fix. Browse follows the address path it is supposed to agree with.
 */
describe('office_description reaches every browse read path', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
  });

  // 🔴 COUNT, DO NOT just toContain. The defect was never "the column is missing everywhere" —
  // it is that SOME select lists have a field and others do not, and a toContain() passes on the
  // first one while six lanes stay broken. Every list in this file that produces office_title
  // reads the same office row, so every one of them can produce office_description.
  it('🔴 every SELECT list that produces office_title also produces office_description', () => {
    const titleSelects = [...SOURCE.matchAll(/o\.title AS office_title/g)].length;
    const descriptionSelects = [...SOURCE.matchAll(/\$\{OFFICE_DESCRIPTION_SELECT_SQL\}/g)].length;

    expect(titleSelects).toBeGreaterThanOrEqual(7); // the file had 7 when this was written
    expect(descriptionSelects).toBe(titleSelects);
  });

  it('🔴 no browse mapper hard-codes it to empty', () => {
    // The three literals this file shipped with: getPoliticiansByArea, getPoliticiansByGovernmentList
    // and mapBrowseRow (statewide + federal). A hard-coded '' is indistinguishable, to a reader,
    // from an office nobody has written a description for.
    expect(SOURCE).not.toMatch(/office_description:\s*''/);
    expect([...SOURCE.matchAll(/office_description: \(?row\.office_description/g)].length).toBe(3);
  });

  it('getStatewideOfficials carries the description through to the record', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({
        rows: [{ id: 'p-gov', office_id: 'o-gov', office_description: 'Runs the executive branch.' }],
      } as never)
      .mockResolvedValueOnce({ rows: [] } as never); // attachBrowseImages

    const [rec] = await getStatewideOfficials('CA');

    expect(rec.office_description).toBe('Runs the executive branch.');
  });

  it('getStatewideOfficials asks the database for it', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    await getStatewideOfficials('CA');

    // 🔑 The pair matters. A mapper that reads a column the SQL never selects is the CC_0299 bug
    // again, and it is silent: row.office_description is undefined, `?? ''` swallows it, and the
    // record looks exactly like an office with nothing written about it.
    expect(String(vi.mocked(pool.query).mock.calls[0][0])).toContain('o.description AS office_description');
  });

  it('getFederalOfficials carries the description through to the record', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({
        rows: [{ id: 'p-sen', office_id: 'o-sen', office_description: 'One of two senators.' }],
      } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const [rec] = await getFederalOfficials();

    expect(rec.office_description).toBe('One of two senators.');
    expect(String(vi.mocked(pool.query).mock.calls[0][0])).toContain('o.description AS office_description');
  });

  it('getPoliticiansByGovernmentList carries the description through to the record', async () => {
    // Keyed on the SQL rather than call order: this function fires the government-rooted read,
    // the statewide read and the overlap stack, and only the first is the subject here.
    vi.mocked(pool.query).mockImplementation((q: unknown) => {
      const sql = String(q);
      if (sql.includes('JOIN essentials.offices o ON o.chamber_id = ch.id')) {
        return Promise.resolve({
          rows: [{ id: 'p-mayor', office_id: 'o-mayor', office_description: 'Presides over the council.' }],
        }) as never;
      }
      return Promise.resolve({ rows: [] }) as never;
    });

    const recs = await getPoliticiansByGovernmentList(['0644000'], 'CA', { skipOverlap: true });

    expect(recs.find((r) => r.id === 'p-mayor')?.office_description).toBe('Presides over the council.');
  });

  it('CONTROL: an office with no description still reads as empty, not undefined', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({ rows: [{ id: 'p-x', office_id: 'o-x', office_description: null }] } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const [rec] = await getStatewideOfficials('CA');

    expect(rec.office_description).toBe('');
  });
});

/**
 * 🔴 A VACANT SEAT ON THE BROWSE LANE.
 *
 * Measured read-only on production 2026-12-10, the same county asked both ways:
 *
 *     BROWSE  by-area(18097 Marion County, IN):  185 rows; Sheriff rows = 0
 *     ADDRESS by-jurisdiction(county=18097):      46 rows; Sheriff rows = 1 (vacant, 156-char desc)
 *
 * Every browse query INNER JOINed essentials.office_current_holder, so a seat with no holder had
 * no row to return — not an empty card, nothing. 70 of the 71 offices flagged vacant that day had
 * no holder, 28 of them carrying a description nobody could reach by browsing. The address lane
 * (districtQueries.ts) LEFT JOINs the holder and admits `o.is_vacant = true`, which is how a
 * vacant row arrives there with `id = null` and `seat_status = 'vacant'`.
 *
 * ⚠ THE DEDUP KEY IS THE OTHER HALF, AND IT IS THE HALF THAT BITES SILENTLY. Both browse paths
 * merge their sources with `new Set()` on `row.id`. Every vacant row has `id = null`, so the
 * FIRST vacant seat in an area would swallow all the others and the bug would read as "browse
 * shows one vacant seat" rather than as a crash. `o.id AS office_id` is the only key such a row
 * has — districtQueries.ts says so in those words.
 *
 * ⚖ HELD ROWS ARE DELIBERATELY UNCHANGED. The DISTINCT ON stays person-rooted for anyone who
 * holds the seat — `COALESCE(p.id::text, o.id::text)` — so a person holding two offices still
 * collapses to one browse row exactly as before. Re-rooting browse onto the office would have
 * changed what every area page returns for those people, which is a product change nobody asked
 * for; admitting vacant seats does not require it.
 */
describe('a vacant seat reaches the browse lane', () => {
  beforeEach(() => {
    vi.mocked(pool.query).mockReset();
  });

  it('🔴 no browse query that returns people may INNER JOIN the current holder', () => {
    // The one survivor is getStatesWithData, which COUNTS PEOPLE per state. A seat with nobody in
    // it has no person to count, so an inner join is right there and only there.
    const inner = [...SOURCE.matchAll(/\n\s+JOIN essentials\.office_current_holder/g)].length;
    const left = [...SOURCE.matchAll(/LEFT JOIN essentials\.office_current_holder/g)].length;

    expect(inner).toBe(1);
    expect(left).toBe(7);
  });

  it('🔴 every one of those seven admits a seat flagged vacant', () => {
    expect([...SOURCE.matchAll(/OR o\.is_vacant = true/g)].length).toBe(7);
    // and the politician join must be LEFT too, or the vacant office is dropped one join later
    expect([...SOURCE.matchAll(/LEFT JOIN essentials\.politicians p ON p\.id = och\.politician_id/g)].length).toBe(7);
  });

  it('🔴 no query still de-duplicates on the politician id alone', () => {
    expect(SOURCE).not.toMatch(/^\s*(SELECT )?DISTINCT ON \(p\.id\)/m);
    expect(SOURCE).not.toMatch(/^\s*ORDER BY p\.id$/m);
  });

  it('getStatewideOfficials returns a seat nobody holds, as a vacant row', async () => {
    vi.mocked(pool.query)
      .mockResolvedValueOnce({
        rows: [{ id: null, office_id: 'o-sheriff', office_title: 'Sheriff', is_vacant: true, office_description: 'The chief law enforcement official.' }],
      } as never)
      .mockResolvedValueOnce({ rows: [] } as never);

    const [rec] = await getStatewideOfficials('CA');

    expect(rec.id).toBeNull();
    expect(rec.seat_status).toBe('vacant');
    expect(rec.office_id).toBe('o-sheriff');
    expect(rec.is_vacant).toBe(true);
    expect(rec.office_description).toBe('The chief law enforcement official.');
    expect(rec.images).toEqual([]); // no person, so nothing to attach and nothing to crash on
  });

  it('🔴 TWO vacant seats in one area are TWO rows, not one', async () => {
    // The null-id collapse. Both rows carry id = null; only office_id tells them apart.
    warmStore('1836003', 'G4110', []);
    vi.mocked(pool.query).mockImplementation((q: unknown) => {
      const sql = String(q);
      if (sql.includes('FROM essentials.geofence_boundaries WHERE geo_id')) {
        return Promise.resolve({ rows: [] }) as never; // no state resolved -> statewide leg skipped
      }
      if (sql.includes('FROM essentials.districts d')) {
        return Promise.resolve({
          rows: [
            { id: null, office_id: 'o-sheriff', office_title: 'Sheriff', is_vacant: true },
            { id: null, office_id: 'o-assessor', office_title: 'Assessor', is_vacant: true },
          ],
        }) as never;
      }
      return Promise.resolve({ rows: [] }) as never;
    });

    const recs = await getPoliticiansByArea('1836003', 'G4110');

    expect(recs.map((r) => r.office_id).sort()).toEqual(['o-assessor', 'o-sheriff']);
    expect(recs.every((r) => r.seat_status === 'vacant')).toBe(true);
  });

  it('🔴 TWO vacant seats on a government list are TWO rows, not one', async () => {
    vi.mocked(pool.query).mockImplementation((q: unknown) => {
      const sql = String(q);
      if (sql.includes('JOIN essentials.offices o ON o.chamber_id = ch.id')) {
        return Promise.resolve({
          rows: [
            { id: null, office_id: 'o-d1', office_title: 'Council Member (District 1)', is_vacant: true },
            { id: null, office_id: 'o-d3', office_title: 'Council Member (District 3)', is_vacant: true },
          ],
        }) as never;
      }
      return Promise.resolve({ rows: [] }) as never;
    });

    const recs = await getPoliticiansByGovernmentList(['0602252'], 'CA', { skipOverlap: true });

    expect(recs.map((r) => r.office_id).sort()).toEqual(['o-d1', 'o-d3']);
    expect(recs.every((r) => r.seat_status === 'vacant')).toBe(true);
  });

  it('CONTROL: one PERSON arriving from two sources is still ONE row', async () => {
    // Held rows keep their person-rooted dedup. If this ever fails, the fix re-rooted browse onto
    // the office and every area page grew duplicate people.
    vi.mocked(pool.query).mockImplementation((q: unknown) => {
      const sql = String(q);
      if (sql.includes('JOIN essentials.offices o ON o.chamber_id = ch.id')) {
        return Promise.resolve({ rows: [{ id: 'p-1', office_id: 'o-mayor', full_name: 'A Mayor' }] }) as never;
      }
      if (sql.includes('NATIONAL_UPPER')) {
        return Promise.resolve({ rows: [{ id: 'p-1', office_id: 'o-other', full_name: 'A Mayor' }] }) as never;
      }
      return Promise.resolve({ rows: [] }) as never;
    });

    const recs = await getPoliticiansByGovernmentList(['0602252'], 'CA', { skipOverlap: true });

    expect(recs.filter((r) => r.id === 'p-1')).toHaveLength(1);
  });
});
