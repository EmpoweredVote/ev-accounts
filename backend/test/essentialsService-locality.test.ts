import { describe, it, expect, vi, beforeEach } from 'vitest';

// Stub the env vars src/lib/env.ts requires at module-load time (it calls
// process.exit(1) on missing/invalid vars). Real values are never needed —
// pg is mocked below, so no actual connection is ever attempted.
process.env.SUPABASE_URL ??= 'https://example.supabase.co';
process.env.SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.DATABASE_URL ??= 'postgres://test:test@localhost:5432/test';
process.env.READRANK_TOKEN_SECRET ??= 'test-readrank-token-secret';
process.env.ADMIN_INGEST_TOKEN ??= 'test-admin-ingest-token';

// Mock pg before importing the service so the pool is intercepted (mirrors
// essentialsService-tribal-land.test.ts's pattern).
const mockQuery = vi.fn();
vi.mock('pg', () => {
  class MockPool {
    query = mockQuery;
    end = vi.fn();
    on = vi.fn();
    removeListener = vi.fn();
  }
  return { default: { Pool: MockPool }, Pool: MockPool };
});

describe('buildLocality (Phase 216, LOC-01/02)', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('AZ + place hit -> incorporated:true, place_name populated, county_name populated', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('AZ', [{ name: 'Tucson' }], { name: 'Pima County', geo_id: '04019' })).toEqual({
      incorporated: true,
      place_name: 'Tucson',
      county_name: 'Pima County',
      county_geoid: '04019',
    });
  });

  it('AZ + no place hit -> incorporated:false, place_name null, county_name populated', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('AZ', [], { name: 'Pima County', geo_id: '04019' })).toEqual({
      incorporated: false,
      place_name: null,
      county_name: 'Pima County',
      county_geoid: '04019',
    });
  });

  it('MO (not in gate, only 1 incidental place loaded) -> incorporated:null', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('MO', [], { name: 'X County', geo_id: '29189' })).toEqual({
      incorporated: null,
      place_name: null,
      county_name: 'X County',
      county_geoid: '29189',
    });
  });

  it('null state -> incorporated:null, county_name still populated', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality(null, [], { name: 'X County', geo_id: '29189' })).toEqual({
      incorporated: null,
      place_name: null,
      county_name: 'X County',
      county_geoid: '29189',
    });
  });

  it('lowercase state matches case-insensitively', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('az', [], { name: 'Pima County', geo_id: '04019' })).toEqual({
      incorporated: false,
      place_name: null,
      county_name: 'Pima County',
      county_geoid: '04019',
    });
  });

  it('AZ + no county row -> county_name null (never throws on a null countyRow)', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('AZ', [], null)).toEqual({
      incorporated: false,
      place_name: null,
      county_name: null,
      county_geoid: null,
    });
  });

  it('PLACE_LOADED_STATES contains exactly the 11 expected states and excludes MO', async () => {
    const { PLACE_LOADED_STATES } = await import('../src/lib/essentialsService');
    const expected = ['AZ', 'CA', 'IN', 'ME', 'MD', 'MA', 'NV', 'OR', 'TX', 'UT', 'VA'];
    expect([...PLACE_LOADED_STATES].sort()).toEqual([...expected].sort());
    expect(PLACE_LOADED_STATES.has('MO')).toBe(false);
  });

  it('never returns county_name:null when a non-null countyRow.name is supplied (MO + null-state cases)', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('MO', [], { name: 'X County', geo_id: '29189' }).county_name).toBe('X County');
    expect(buildLocality(null, [], { name: 'X County', geo_id: '29189' }).county_name).toBe('X County');
  });
});

describe('resolveOfficialsAtPoint locality wiring (static-source assertions, Phase 216 Task 2)', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(
    path.resolve(__dirname, '../src/lib/essentialsService.ts'),
    'utf-8',
  );

  // The two probe blocks, read out of the source once. A PostGIS call found anywhere in a
  // 2,800-line file cannot say WHICH query it sits in, and these assertions are about these two.
  const placeBlockMatch = src.match(/placeQueryText = `([\s\S]*?)`;/);
  const countyBlockMatch = src.match(/countyNameQueryText = `([\s\S]*?)`;/);

  // 🔴 THESE ASSERTIONS DEMANDED `public.ST_Covers`, AND THE SOURCE HAS NOT CARRIED A `public.`
  // PREFIX SINCE 2026-09-11. Commit 02a357891 (ev-cto decision 0006, Option B, steps 3-4) dropped
  // the prefix from every request-time PostGIS call so the extension can move from `public` to
  // `extensions` with no query-text change. Its message says "Test assertions updated to match",
  // and it did update src/lib/browseResolution.test.ts — but not this file, because `test:unit` is
  // `vitest run src scripts` and NEVER RUNS `backend/test/`. Two tests were red on master for
  // twelve weeks and nothing said so. (The CI step's own comment names the class: "⚠ A TEST
  // OUTSIDE CI IS NOT A TEST, AND IT LOOKS EXACTLY LIKE ONE.")
  //
  // 🔴 SO THEY NOW ASSERT THE OPPOSITE, AND THE HALF THAT MATTERS IS AN ABSENCE. Deleting
  // `public\.` from the patterns does not restore the guard on its own: a bare /ST_Covers/ matches
  // `public.ST_Covers` as well, so re-qualifying the call — the one thing decision 0006 forbids,
  // because it is what breaks on the move — would walk back through a green test. The qualified
  // form has to be asserted ABSENT, per block, as an expectation of its own.
  it('has a dedicated place probe filtered to mtfcc IN (G4110, G4120) using ST_Covers', () => {
    expect(placeBlockMatch).not.toBeNull();
    const placeBlock = placeBlockMatch![1];
    expect(placeBlock).toMatch(/mtfcc IN \('G4110', 'G4120'\)/);
    expect(placeBlock).toMatch(/ST_Covers\s*\(/);
  });

  it('has a dedicated county-name probe filtered to mtfcc = G4020', () => {
    expect(src).toMatch(/mtfcc = 'G4020'/);
  });

  it('both new probes use ST_MakePoint($1::float8, $2::float8) — same lng/lat order as tribalQueryText', () => {
    // Pitfall 4: assert the exact SRID/ST_Covers expression appears for each probe block.
    expect(placeBlockMatch).not.toBeNull();
    expect(countyBlockMatch).not.toBeNull();
    const placeBlock = placeBlockMatch![1];
    const countyBlock = countyBlockMatch![1];
    const expression = /ST_SetSRID\(ST_MakePoint\(\$1::float8, \$2::float8\), 4326\)/;
    expect(placeBlock).toMatch(expression);
    expect(countyBlock).toMatch(expression);
  });

  it('neither probe schema-qualifies its PostGIS calls (ev-cto 0006: they resolve via search_path)', () => {
    expect(placeBlockMatch).not.toBeNull();
    expect(countyBlockMatch).not.toBeNull();
    expect(placeBlockMatch![1]).not.toMatch(/public\.ST_/);
    expect(countyBlockMatch![1]).not.toMatch(/public\.ST_/);
  });

  it('the Promise.all array wires all 5 probes (district, statewide, tribal, place, countyName)', () => {
    expect(src).toMatch(
      /const \[districtResult, statewideResult, tribalResult, placeResult, countyNameResult\] = await Promise\.all\(/,
    );
  });

  it('locality is attached at both the early-return and normal-return objects', () => {
    const earlyReturnMatch = src.match(/return \{\s*politicians: \[\],[\s\S]*?\};/);
    expect(earlyReturnMatch).not.toBeNull();
    expect(earlyReturnMatch![0]).toMatch(/locality/);

    expect(src).toMatch(
      /return \{ politicians, jurisdiction, matchedAddress, tribal_land, county, jurisdictionGeoIds, locality \};/,
    );
  });
});

