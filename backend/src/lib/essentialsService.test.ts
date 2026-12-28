import { vi, describe, it, expect } from 'vitest';

// Mock DB and geocoding so module-level side effects don't crash the test runner.
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./geocodingService.js', () => ({ geocodeAddress: vi.fn(), GeocodingError: class GeocodingError extends Error {} }));

import { pool } from './db.js';
import {
  getPoliticiansFlatList,
  pickCountyFromDistrictRows,
  pickJurisdictionFromDistrictRows,
  countyFromProbeRow,
  getPoliticianById,
  buildLocality,
  resolveOfficialsAtPoint,
  displayPlaceName,
  PLACE_DISPLAY_NAMES,
} from './essentialsService.js';

describe('pickCountyFromDistrictRows', () => {
  it('returns geoid + name from the G4020 row', () => {
    const rows = [
      { mtfcc: 'G5220', district_type: 'STATE_LOWER', geo_id: '49021', district_label: 'House District 21' },
      { mtfcc: 'G4020', district_type: 'COUNTY', geo_id: '49035', district_label: 'Salt Lake County' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '49035', name: 'Salt Lake County' });
  });

  it('matches a COUNTY district_type even if mtfcc is non-standard', () => {
    const rows = [{ mtfcc: 'X0001', district_type: 'COUNTY', geo_id: '49035', district_label: 'Salt Lake County' }];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '49035', name: 'Salt Lake County' });
  });

  it('returns null when no county row is present', () => {
    const rows = [{ mtfcc: 'G5220', district_type: 'STATE_LOWER', geo_id: '49021', district_label: 'House District 21' }];
    expect(pickCountyFromDistrictRows(rows)).toBeNull();
  });

  it('returns null when the county row has no geo_id', () => {
    const rows = [{ mtfcc: 'G4020', district_type: 'COUNTY', geo_id: '', district_label: 'Salt Lake County' }];
    expect(pickCountyFromDistrictRows(rows)).toBeNull();
  });

  it('prefers the COUNTY row over a G4020 court row sharing the geoid', () => {
    const rows = [
      { mtfcc: 'G4020', district_type: 'JUDICIAL', geo_id: '49035', district_label: 'Third District Court' },
      { mtfcc: 'G4020', district_type: 'COUNTY', geo_id: '49035', district_label: 'Salt Lake County' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '49035', name: 'Salt Lake County' });
  });

  it('prefers the geofence name over district_label, which is a seat label ("At-Large") not the county name', () => {
    const rows = [
      { mtfcc: 'G4020', district_type: 'COUNTY', geo_id: '18105', district_label: 'At-Large', name: 'Monroe County' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '18105', name: 'Monroe County' });
  });

  it('falls back to district_label when the geofence name is absent', () => {
    const rows = [
      { mtfcc: 'G4020', district_type: 'COUNTY', geo_id: '49035', district_label: 'Salt Lake County' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '49035', name: 'Salt Lake County' });
  });

  // Sub-county seats (commissioner precincts, supervisor and council districts) are typed COUNTY too,
  // with geo_ids of their own, and the point query returns rows in politician-id order — so "the first
  // COUNTY row" is whichever seat's holder sorts first. Measured live 2026-09-23 via coordinate-lookup:
  // Ramsey MN reported county "ramsey-mn-commissioner-district-1", Miami-Dade
  // "miami-dade-fl-commissioner-district-11", Racine "55101-sup-d8". Only a county-wide row carries the
  // county's 5-digit FIPS as its geo_id (all 3,260 such COUNTY districts have a G4020 geofence; no
  // sub-county COUNTY district does).
  it('prefers the county-wide COUNTY row over a sub-county seat that sorts first', () => {
    const rows = [
      { mtfcc: 'X0055', district_type: 'COUNTY', geo_id: 'ramsey-mn-commissioner-district-1', name: 'Ramsey County Commissioner District 1' },
      { mtfcc: 'G4020', district_type: 'COUNTY', geo_id: '27123', name: 'Ramsey County' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '27123', name: 'Ramsey County' });
  });

  it('falls back to a G4020 court row when the only COUNTY rows are sub-county seats', () => {
    const rows = [
      { mtfcc: 'X0019', district_type: 'COUNTY', geo_id: 'pima-az-supervisor-district-1', name: 'Pima County Supervisor District 1' },
      { mtfcc: 'G4020', district_type: 'JUDICIAL', geo_id: '04019', district_label: 'Pima County Superior Court', name: 'Pima County' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toEqual({ geoid: '04019', name: 'Pima County' });
  });

  it('returns null rather than a sub-county seat when no county-wide row is present', () => {
    const rows = [
      { mtfcc: 'X0060', district_type: 'COUNTY', geo_id: 'richland-sc-council-district-5', name: 'Richland County Council District 5' },
    ];
    expect(pickCountyFromDistrictRows(rows)).toBeNull();
  });

  // X0001 is a synthetic mtfcc shared by both SLCo council districts and SLC ward boundaries
  // (distinguished only by district_type — see boundary-motif-resolution notes). A COUNTY row on an
  // X0001 council-district geofence is a seat, not the county: its geo_id is not a county FIPS and its
  // geofence name is a district label. (Until the county-wide rule above, this returned the council
  // district as the county; the test used to pin that as a characterization of known-wrong behavior.)
  it('does not report an X0001 council-district geofence as the county', () => {
    const rows = [
      {
        mtfcc: 'X0001',
        district_type: 'COUNTY',
        geo_id: 'X0001',
        district_label: 'Salt Lake County',
        name: 'Salt Lake County Council District 5',
      },
    ];
    expect(pickCountyFromDistrictRows(rows)).toBeNull();
  });
});

describe('pickJurisdictionFromDistrictRows', () => {
  it('extracts each jurisdiction field from its matching district_type row', () => {
    const rows = [
      { district_type: 'NATIONAL_LOWER', geo_id: '1809' },
      { district_type: 'STATE_UPPER', geo_id: '1840' },
      { district_type: 'STATE_LOWER', geo_id: '1862' },
      { district_type: 'COUNTY', geo_id: '18105' },
      { district_type: 'SCHOOL', geo_id: '1802220' },
    ];
    expect(pickJurisdictionFromDistrictRows(rows)).toEqual({
      congressional: '1809',
      state_senate: '1840',
      state_house: '1862',
      county: '18105',
      school_district: '1802220',
    });
  });

  it('returns null for each field with no matching row', () => {
    expect(pickJurisdictionFromDistrictRows([])).toEqual({
      congressional: null,
      state_senate: null,
      state_house: null,
      county: null,
      school_district: null,
    });
  });

  it('falls back to a JUDICIAL row for county when no COUNTY row is present', () => {
    const rows = [{ district_type: 'JUDICIAL', geo_id: '18105' }];
    expect(pickJurisdictionFromDistrictRows(rows).county).toBe('18105');
  });

  it('prefers a COUNTY row over a JUDICIAL row sharing the geoid', () => {
    const rows = [
      { district_type: 'JUDICIAL', geo_id: '18105' },
      { district_type: 'COUNTY', geo_id: '18105' },
    ];
    expect(pickJurisdictionFromDistrictRows(rows).county).toBe('18105');
  });

  it('skips a sub-county COUNTY seat that sorts first (same defect as pickCountyFromDistrictRows)', () => {
    const rows = [
      { district_type: 'COUNTY', geo_id: 'miami-dade-fl-commissioner-district-11' },
      { district_type: 'COUNTY', geo_id: '12086' },
    ];
    expect(pickJurisdictionFromDistrictRows(rows).county).toBe('12086');
  });

  it('county is null when only sub-county seats and a non-county court cover the point', () => {
    const rows = [
      { district_type: 'COUNTY', geo_id: 'travis-tx-commissioner-precinct-4' },
      { district_type: 'JUDICIAL', geo_id: '06-appellate-district-2' },
    ];
    expect(pickJurisdictionFromDistrictRows(rows).county).toBeNull();
  });
});

describe('getPoliticiansFlatList incumbents-only filter', () => {
  // is_incumbent defaulted to true until CA_0188, so the flag alone admitted 1,817 active rows
  // that hold no office. Only office_terms (through office_current_holder) can say who holds a seat.
  async function sqlFor(includeCandidates: boolean): Promise<string> {
    const query = vi.mocked(pool.query);
    query.mockReset();
    query.mockResolvedValue({ rows: [] } as never);
    await getPoliticiansFlatList(includeCandidates);
    return String(query.mock.calls[0][0]);
  }

  it('requires a current seat when candidates are excluded', async () => {
    const sql = await sqlFor(false);
    expect(sql).toContain('och.office_id IS NOT NULL');
    expect(sql).toContain("NOT ILIKE 'Candidate for%'");
    // The cached flag went stale on every seeded handover date; incumbency comes from the dates.
    expect(sql).not.toContain('p.is_incumbent = true');
  });

  it('does not require a seat when candidates are included', async () => {
    const sql = await sqlFor(true);
    expect(sql).not.toContain('och.office_id IS NOT NULL');
    expect(sql).not.toContain('p.is_incumbent = true');
  });
});

describe('getPoliticiansFlatList incoming holder', () => {
  // The transition display is DERIVED FROM DATES, never from a stored flag: "Outgoing" means
  // this office has a next term, and "Incoming on <date>" is that term's term_start. That is why
  // the labels expire on their own and January needs no cleanup pass over 2,159 seats.
  async function sqlFor(includeCandidates: boolean): Promise<string> {
    const query = vi.mocked(pool.query);
    query.mockReset();
    query.mockResolvedValue({ rows: [] } as never);
    await getPoliticiansFlatList(includeCandidates);
    return String(query.mock.calls[0][0]);
  }

  it('joins the next-term view and selects the incoming holder', async () => {
    const sql = await sqlFor(false);
    expect(sql).toContain('essentials.office_next_term');
    expect(sql).toContain('incoming_on');
    expect(sql).toContain('incoming_holder_id');
    expect(sql).toContain('incoming_holder_name');
  });

  it('joins it with LEFT JOIN, so an office with no successor still returns', async () => {
    const sql = await sqlFor(false);
    expect(sql).toMatch(/LEFT JOIN\s+essentials\.office_next_term/i);
  });

  it('does not let the new join narrow the incumbents-only match', async () => {
    // The is_vacant trap: a condition must constrain the MATCH, not a downstream join.
    const sql = await sqlFor(false);
    expect(sql).toContain('och.office_id IS NOT NULL');
    expect(sql).not.toContain('ont.office_id IS NOT NULL');
  });

  // CC_0458. This endpoint and the address paths must agree, which is the whole lesson of the
  // CC_0341 incident recorded above: the data was correct and one read path was not.
  it('selects the pending-winner columns too', async () => {
    const sql = await sqlFor(false);
    expect(sql).toContain('essentials.office_pending_winner');
    expect(sql).toContain('pending_election_date');
    expect(sql).toContain('pending_winners');
  });

  it('joins the pending-winner view with LEFT JOIN as well', async () => {
    expect(await sqlFor(false)).toMatch(/LEFT JOIN\s+essentials\.office_pending_winner/i);
  });

  // ⚠ DELIBERATELY ABSENT. This query is DISTINCT ON (p.id) — person-rooted — and a seat group
  // is a fact about a BODY. Carrying it on a row that was de-duplicated by person would attach
  // one of the person's offices' groups to all of them. Only the office-rooted address and
  // coordinate paths populate seat_group.
  it('does NOT join the seat-group view, because this read is person-rooted', async () => {
    // Pin the absence of the JOIN, not of the word: the query carries a comment explaining why
    // the view is deliberately absent, and that comment is part of the SQL text.
    expect(await sqlFor(false)).not.toMatch(/JOIN\s+essentials\.district_seat_group/i);
  });
});

describe('getPoliticianById arriving seat', () => {
  // 🔴 136 people in essentials.office_next_term hold no current seat. office_current_holder
  // resolves nothing for them, so their profile renders as though they are nobody — and that is
  // exactly the page a voter reaches by clicking the incoming name on an address result.
  async function sqlForDetail(): Promise<string> {
    const query = vi.mocked(pool.query);
    query.mockReset();
    query.mockResolvedValue({ rows: [] } as never);
    await getPoliticianById('00000000-0000-0000-0000-000000000000');
    return String(query.mock.calls[0][0]);
  }

  it('resolves the seat a person is arriving into', async () => {
    const sql = await sqlForDetail();
    expect(sql).toContain('essentials.office_next_term');
    expect(sql).toContain('AS arriving_office_title');
    expect(sql).toContain('AS arriving_on');
  });

  // 🔴 THIS JOIN DIRECTION FANS OUT AND THE OTHER ONE DOES NOT. office_next_term is one row per
  // OFFICE, so joining from offices is safe; joining FROM a politician returns one row per
  // future term that person holds, and people do hold two. Same trap that once returned two
  // Aaron Freemans.
  it('takes exactly one arriving seat per person', async () => {
    // ⚠ The outer query already ends in LIMIT 1, so a loose /arriving[\s\S]*LIMIT 1/ would pass
    // on a lateral that has no limit of its own and fans the row out before that point. Pin the
    // LATERAL's own ORDER BY + LIMIT 1, which is the thing that actually prevents it.
    expect(await sqlForDetail()).toMatch(
      /LEFT JOIN LATERAL \([\s\S]{0,900}?ORDER BY[\s\S]{0,200}?LIMIT 1\s*\)\s*arriving/
    );
  });

  it('formats the arriving date in SQL, never as a raw date column', async () => {
    // String(new Date('2027-01-03')).slice(0, 10) is "Sun Jan 03". See districtQueries.ts.
    expect(await sqlForDetail()).toMatch(/to_char\(\s*ont\.term_start,\s*'YYYY-MM-DD'\s*\)/);
  });
});

describe('getPoliticianById office_since', () => {
  const query = vi.mocked(pool.query);

  it('walks the terms of the same person in the same office, beside the current term', async () => {
    query.mockReset();
    query.mockResolvedValue({ rows: [] } as never);
    await getPoliticianById('00000000-0000-0000-0000-000000000000');
    const sql = String(query.mock.calls[0][0]);
    expect(sql).toMatch(/ot\.office_id = och\.office_id\s+AND ot\.politician_id = och\.politician_id/);
    expect(sql).toMatch(/to_char\(office_since\.term_start, 'YYYY-MM-DD'\), ''\) AS office_since,/);
    expect(sql).toMatch(/to_char\(och\.term_start, 'YYYY-MM-DD'\), ''\) AS term_start,/);
  });

  it('serves the field as an empty string when the first start is not known', async () => {
    query.mockReset();
    query.mockResolvedValue({ rows: [] } as never);
    query.mockResolvedValueOnce({ rows: [{ id: 'x', term_start: '2026-11-09', office_since: null }] } as never);
    const pol = await getPoliticianById('x');
    expect(pol).toMatchObject({ term_start: '2026-11-09', office_since: '', office_since_precision: '' });
  });
});

// ---------------------------------------------------------------------------
// The county geoid: reported by Civic Spaces 2026-11-18.
// `locality.county_name` named the county for the whole country while `county`
// was null for ~70% of US points, because `county` was read only out of the
// officials/district rows and the name came from a nationwide G4020 probe whose
// geo_id this code fetched and threw away.
// ---------------------------------------------------------------------------
describe('countyFromProbeRow', () => {
  it('returns the geoid and name from a G4020 probe row', () => {
    expect(countyFromProbeRow({ geo_id: '32031', name: 'Washoe County' }))
      .toEqual({ geoid: '32031', name: 'Washoe County' });
  });

  it('keeps the two halves of a city/county near-miss apart', () => {
    // A county name is unique within a state, so a NAME join works -- and these are
    // the pairs it is one normalisation away from merging.
    expect(countyFromProbeRow({ geo_id: '51760', name: 'Richmond city' })?.geoid).toBe('51760');
    expect(countyFromProbeRow({ geo_id: '51159', name: 'Richmond County' })?.geoid).toBe('51159');
  });

  it('refuses a geo_id that is not a 5-digit county FIPS', () => {
    // The standing (mtfcc, geo_id) hazard: a key that is not what the caller thinks
    // silently matches the wrong geography. Null is the answer this field already had.
    expect(countyFromProbeRow({ geo_id: 'ramsey-mn-commissioner-district-1', name: 'D1' })).toBeNull();
    expect(countyFromProbeRow({ geo_id: '0642468', name: 'Lomita' })).toBeNull();
  });

  it('returns null for an empty, missing or absent row', () => {
    expect(countyFromProbeRow({ geo_id: '', name: 'Nowhere' })).toBeNull();
    expect(countyFromProbeRow({ name: 'No key' })).toBeNull();
    expect(countyFromProbeRow(null)).toBeNull();
    expect(countyFromProbeRow(undefined)).toBeNull();
  });

  it('still answers when the row carries no name', () => {
    expect(countyFromProbeRow({ geo_id: '32031' })).toEqual({ geoid: '32031', name: '' });
  });
});

describe('buildLocality carries the geoid beside the name', () => {


  it('surfaces both outside a place-loaded state', () => {
    // CO is not in PLACE_LOADED_STATES, so `incorporated` is null (unknown) -- and the
    // county pair is computed anyway, which is the D-03 guarantee this rests on.
    // Denver is one of the points the Civic Spaces measurement found returning no geoid.
    const l = buildLocality('CO', [], { geo_id: '08031', name: 'Denver County' });
    expect(l).toEqual({
      incorporated: null, place_name: null, county_name: 'Denver County', county_geoid: '08031',
    });
  });

  it('surfaces both when a place covers the point', () => {
    const l = buildLocality('AZ', [{ name: 'Tucson city' }], { geo_id: '04019', name: 'Pima County' });
    expect(l).toEqual({
      incorporated: true, place_name: 'Tucson city', county_name: 'Pima County', county_geoid: '04019',
    });
  });

  it('surfaces both when no place covers the point in a place-loaded state', () => {
    const l = buildLocality('AZ', [], { geo_id: '04019', name: 'Pima County' });
    expect(l).toEqual({
      incorporated: false, place_name: null, county_name: 'Pima County', county_geoid: '04019',
    });
  });

  it('never populates one without the other', () => {
    for (const state of ['NV', 'AZ', null]) {
      for (const places of [[], [{ name: 'Somewhere' }]]) {
        const l = buildLocality(state, places, null);
        expect(l.county_name).toBeNull();
        expect(l.county_geoid).toBeNull();
      }
    }
  });
});

describe('resolveOfficialsAtPoint — county falls back to the nationwide probe (the WIRING)', () => {
  // Dispatch on the SQL rather than on call order: these five queries run in a
  // Promise.all, so an order-keyed mock would pin an implementation detail.
  const mockQueries = (opts: { districtRows?: unknown[]; countyProbe?: unknown[] }) => {
    (pool.query as ReturnType<typeof vi.fn>).mockReset();
    (pool.query as ReturnType<typeof vi.fn>).mockImplementation(async (text: string) => {
      if (/mtfcc = 'G4020'/.test(text)) return { rows: opts.countyProbe ?? [] };
      if (/mtfcc = 'X0004'/.test(text)) return { rows: [] };
      if (/G4110/.test(text)) return { rows: [] };
      if (/geofence_boundaries/.test(text) || /politicians/.test(text)) {
        return { rows: opts.districtRows ?? [] };
      }
      return { rows: [] };
    });
  };

  it('fills county from the G4020 probe when no county district row exists', async () => {
    // Reno: the note's own worked example. No county officials loaded, county known.
    mockQueries({ districtRows: [], countyProbe: [{ geo_id: '32031', name: 'Washoe County' }] });

    const result = await resolveOfficialsAtPoint({ lng: -119.8, lat: 39.5 }, 'NV', '');

    expect(result.county).toEqual({ geoid: '32031', name: 'Washoe County' });
    expect(result.locality.county_geoid).toBe('32031');
    expect(result.locality.county_name).toBe('Washoe County');
    // The officials-coverage report is deliberately NOT given the fallback: the two
    // fields now legitimately differ, and the difference is the information.
    expect(result.jurisdictionGeoIds.county).toBeNull();
  });

  it('is null only when no county covers the point at all', async () => {
    mockQueries({ districtRows: [], countyProbe: [] });

    const result = await resolveOfficialsAtPoint({ lng: 0, lat: 0 }, '', '');

    expect(result.county).toBeNull();
    expect(result.locality.county_geoid).toBeNull();
  });

  it('refuses a probe row whose geo_id is not a county FIPS, rather than keying on it', async () => {
    mockQueries({ districtRows: [], countyProbe: [{ geo_id: 'not-a-fips', name: 'Somewhere' }] });

    const result = await resolveOfficialsAtPoint({ lng: -119.8, lat: 39.5 }, 'NV', '');

    expect(result.county).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Voter-facing place display names (2026-12-02).
//
// ⚠ THIS BLOCK LIVES IN src/ ON PURPOSE. CI's backend job runs `npm run test:unit`,
//   which is `vitest run src scripts` — a test under backend/test/ is NEVER executed
//   by it. Measured 2026-12-02: all 10 tests in backend/test/essentialsService-locality
//   .test.ts were failing at master and nothing reported it.
// ---------------------------------------------------------------------------
describe('PLACE_DISPLAY_NAMES — what is left after the database holds TIGER NAME', () => {
  it('rewrites the reported defect: Indianapolis city (balance) -> Indianapolis', () => {
    expect(
      buildLocality('IN', [{ geo_id: '1836003', name: 'Indianapolis city (balance)' }], null)
        .place_name,
    ).toBe('Indianapolis');
  });

  it('leaves an ordinary place alone', () => {
    expect(displayPlaceName('1823278', 'Fishers')).toBe('Fishers');
    expect(displayPlaceName('0477000', 'Tucson')).toBe('Tucson');
  });

  it('keys on geo_id, never on the name', () => {
    expect(displayPlaceName('1899999', 'Indianapolis city (balance)')).toBe(
      'Indianapolis city (balance)',
    );
    expect(displayPlaceName(null, 'Indianapolis city (balance)')).toBe(
      'Indianapolis city (balance)',
    );
  });

  it('holds exactly the places TIGER NAME cannot fix', () => {
    // CC_0582 moved geofence_boundaries.name to TIGER's NAME field, so every place whose
    // NAME is already clean needs no entry here. What is left is the 9 rows TIGER marks
    // LSAD 00 — its own marker for a consolidated/balance place, where NAME === NAMELSAD —
    // minus Carson City, plus the four consolidated governments whose NAME is still a
    // compound nobody says out loud.
    const expected: Record<string, string> = {
      '1303440': 'Athens', // Athens-Clarke County unified government (balance)
      '1304204': 'Augusta', // Augusta-Richmond County consolidated government (balance)
      '1321017': 'Cusseta', // TIGER NAME "Cusseta-Chattahoochee County"
      '1332528': 'Georgetown', // TIGER NAME "Georgetown-Quitman County"
      '1349008': 'Macon', // Macon-Bibb County
      '1836003': 'Indianapolis', // Indianapolis city (balance)
      '2028412': 'Greeley County', // Greeley County unified government (balance)
      '2146027': 'Lexington', // TIGER NAME "Lexington-Fayette"
      '2148006': 'Louisville', // Louisville/Jefferson County metro government (balance)
      '4732742': 'Hartsville', // Hartsville/Trousdale County
      '4744382': 'Lynchburg', // TIGER NAME "Lynchburg, Moore County"
      '4752006': 'Nashville', // Nashville-Davidson metropolitan government (balance)
    };
    expect(Object.fromEntries([...PLACE_DISPLAY_NAMES].sort())).toEqual(expected);
  });

  it('does NOT touch Carson City, which is genuinely the city name', () => {
    // 3209700 is LSAD 00 like Indianapolis, but "Carson City" is what residents say and
    // what the state capital is called. A suffix-stripping regex would have made it
    // "Carson", and Nevada is a place-loaded state, so that would have been live.
    expect(PLACE_DISPLAY_NAMES.has('3209700')).toBe(false);
    expect(displayPlaceName('3209700', 'Carson City')).toBe('Carson City');
  });

  it('needs no entry for the five TIGER NAME already answers correctly', () => {
    // Juneau/Sitka/Wrangell were "… city and borough"; Echols and Webster were
    // "… consolidated/unified government". TIGER's own NAME field is now the stored
    // value and it is already the right answer, so an entry here would be a no-op.
    for (const [geoId, name] of [
      ['0236400', 'Juneau'],
      ['0270540', 'Sitka'],
      ['0286380', 'Wrangell'],
      ['1326156', 'Echols County'],
      ['1381128', 'Webster County'],
    ] as const) {
      expect(PLACE_DISPLAY_NAMES.has(geoId)).toBe(false);
      expect(displayPlaceName(geoId, name)).toBe(name);
    }
  });

  it('reads the two county-wide governments as their county, because no city exists to name', () => {
    // Greeley KS: Tribune dissolved into the unified government in 2009, Horace stayed out
    // — which is what that row's "(balance)" excludes. Echols GA and Webster GA are the
    // same shape and TIGER NAME already says so (above).
    expect(displayPlaceName('2028412', 'Greeley County unified government (balance)')).toBe(
      'Greeley County',
    );
  });
});
