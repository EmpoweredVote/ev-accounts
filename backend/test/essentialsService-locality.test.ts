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

  it('has a dedicated place probe filtered to mtfcc IN (G4110, G4120) using ST_Covers', () => {
    expect(src).toMatch(/mtfcc IN \('G4110', 'G4120'\)/);
    expect(src).toMatch(/public\.ST_Covers\s*\(/);
  });

  it('has a dedicated county-name probe filtered to mtfcc = G4020', () => {
    expect(src).toMatch(/mtfcc = 'G4020'/);
  });

  it('both new probes use ST_MakePoint($1::float8, $2::float8) — same lng/lat order as tribalQueryText', () => {
    // Pitfall 4: assert the exact SRID/ST_Covers expression appears for each probe block.
    const placeBlockMatch = src.match(/placeQueryText = `([\s\S]*?)`;/);
    const countyBlockMatch = src.match(/countyNameQueryText = `([\s\S]*?)`;/);
    expect(placeBlockMatch).not.toBeNull();
    expect(countyBlockMatch).not.toBeNull();
    const placeBlock = placeBlockMatch![1];
    const countyBlock = countyBlockMatch![1];
    const expression = /public\.ST_SetSRID\(public\.ST_MakePoint\(\$1::float8, \$2::float8\), 4326\)/;
    expect(placeBlock).toMatch(expression);
    expect(countyBlock).toMatch(expression);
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

/**
 * Voter-facing place display names (2026-12-02).
 *
 * `geofence_boundaries.name` is the Census Bureau's own TIGER name. For a
 * consolidated city-county it is an administrative term of art — "Indianapolis
 * city (balance)" means the consolidated government MINUS the separately
 * incorporated towns inside it (Speedway, Lawrence, Beech Grove, Southport).
 * Exact, and not what a resident calls where they live.
 *
 * 🔴 THE MAP IS KEYED ON geo_id, NEVER ON A NAME PATTERN. A regex that strips
 * "(balance)" / "unified government" / "city and borough" is a predicate over the
 * SHAPE of a string and will eventually mangle a place legitimately named that way.
 * Fifteen rows is a lookup table, and a lookup table cannot have a false positive.
 */
describe('place display names — TIGER administrative names never reach a voter', () => {
  it('rewrites the reported defect: Indianapolis city (balance) -> Indianapolis', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(
      buildLocality(
        'IN',
        [{ geo_id: '1836003', name: 'Indianapolis city (balance)' }],
        { name: 'Marion County', geo_id: '18097' },
      ).place_name,
    ).toBe('Indianapolis');
  });

  it('passes an ordinary place through untouched', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(
      buildLocality('IN', [{ geo_id: '1823278', name: 'Fishers' }], null).place_name,
    ).toBe('Fishers');
    expect(
      buildLocality('AZ', [{ geo_id: '0477000', name: 'Tucson city' }], null).place_name,
    ).toBe('Tucson city');
  });

  it('keys on geo_id, not on the name: the same TIGER string under another geo_id is NOT rewritten', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(
      buildLocality('IN', [{ geo_id: '1899999', name: 'Indianapolis city (balance)' }], null)
        .place_name,
    ).toBe('Indianapolis city (balance)');
  });

  it('falls back to the raw name when the row carries no geo_id', async () => {
    const { buildLocality } = await import('../src/lib/essentialsService');
    expect(buildLocality('IN', [{ name: 'Indianapolis city (balance)' }], null).place_name).toBe(
      'Indianapolis city (balance)',
    );
  });

  it('covers every G4110 row whose TIGER name carries an administrative term', async () => {
    const { PLACE_DISPLAY_NAMES } = await import('../src/lib/essentialsService');
    // Measured against production 2026-12-02: the complete set of 13,604 G4110
    // rows whose name matches
    //   (balance|government|urban county|city and borough|metropolitan|consolidated|unified)
    // is these 15. Only Indianapolis is inside PLACE_LOADED_STATES today; the other
    // 14 are latent and become voter-visible the day AK/GA/KS/KY/TN load places.
    const expected: Record<string, string> = {
      '0236400': 'Juneau', // Juneau city and borough
      '0270540': 'Sitka', // Sitka city and borough
      '0286380': 'Wrangell', // Wrangell city and borough
      '1303440': 'Athens', // Athens-Clarke County unified government (balance)
      '1304204': 'Augusta', // Augusta-Richmond County consolidated government (balance)
      '1321017': 'Cusseta', // Cusseta-Chattahoochee County unified government
      '1326156': 'Echols County', // Echols County consolidated government — no city exists
      '1332528': 'Georgetown', // Georgetown-Quitman County unified government
      '1381128': 'Webster County', // Webster County unified government — Preston and Weston dissolved into it
      '1836003': 'Indianapolis', // Indianapolis city (balance)
      '2028412': 'Greeley County', // Greeley County unified government (balance) — Tribune dissolved into it
      '2146027': 'Lexington', // Lexington-Fayette urban county
      '2148006': 'Louisville', // Louisville/Jefferson County metro government (balance)
      '4744382': 'Lynchburg', // Lynchburg, Moore County metropolitan government
      '4752006': 'Nashville', // Nashville-Davidson metropolitan government (balance)
    };
    expect(Object.fromEntries([...PLACE_DISPLAY_NAMES].sort())).toEqual(expected);
  });

  it('reads the three county-wide governments as their county, because no city exists to name', async () => {
    const { displayPlaceName } = await import('../src/lib/essentialsService');
    // Asserted through displayPlaceName rather than buildLocality because GA and KS
    // are not in PLACE_LOADED_STATES, so buildLocality correctly returns a null
    // place_name there today. These three are latent until those states load places.
    //
    // Echols GA: Statenville is the unincorporated county seat and never was a city.
    // Webster GA: Preston and Weston gave up their charters in 2009.
    // Greeley KS: Tribune dissolved into the unified government in 2009; Horace stayed
    // out, which is what that row’s "(balance)" excludes.
    // In all three the government's own name IS the county's, so place_name will equal
    // county_name. That is correct, and it is a reading, not a transform.
    expect(displayPlaceName('1326156', 'Echols County consolidated government')).toBe(
      'Echols County',
    );
    expect(displayPlaceName('1381128', 'Webster County unified government')).toBe(
      'Webster County',
    );
    expect(displayPlaceName('2028412', 'Greeley County unified government (balance)')).toBe(
      'Greeley County',
    );
  });
});
