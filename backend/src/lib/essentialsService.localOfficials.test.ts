import { vi, describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./geocodingService.js', () => ({
  geocodeAddress: vi.fn(),
  GeocodingError: class GeocodingError extends Error {},
}));

import { pool } from './db.js';
import { getLocalOfficialsByUserId } from './essentialsService.js';

/**
 * The member page's location lookup. connect.resolve_user_local_officials returns
 * (geo_id, district_type) pairs; since CA_0530 those include county and judicial districts drawn
 * on X layers (supervisors, county council districts, appellate districts), which address search
 * already showed. The service must keep the pairs it was given: a filter of its own on
 * district_type used to drop every COUNTY and JUDICIAL row the function returned.
 */
const query = pool.query as ReturnType<typeof vi.fn>;

function rpcReturns(pairs: Array<{ geo_id: string; district_type: string }>, rows: object[]) {
  query.mockImplementation((q: unknown) => {
    const sql = String(q);
    if (sql.includes('resolve_user_local_officials')) return Promise.resolve({ rows: pairs });
    if (sql.includes('FROM essentials.districts d')) return Promise.resolve({ rows });
    return Promise.resolve({ rows: [] });
  });
}

function districtQuery(): { sql: string; params: unknown[] } {
  const call = query.mock.calls.find((c) => String(c[0]).includes('FROM essentials.districts d'));
  return { sql: String(call?.[0]), params: call?.[1] as unknown[] };
}

beforeEach(() => query.mockReset());

describe('getLocalOfficialsByUserId', () => {
  it('asks for each district with the type the function returned it as', async () => {
    rpcReturns(
      [
        { geo_id: 'la-sup-1', district_type: 'COUNTY' },
        { geo_id: '06-appellate-district-2', district_type: 'JUDICIAL' },
        { geo_id: '0644000', district_type: 'LOCAL_EXEC' },
      ],
      []
    );

    await getLocalOfficialsByUserId('user-1');

    const { sql, params } = districtQuery();
    expect(sql).not.toMatch(/district_type IN \('LOCAL', 'LOCAL_EXEC'\)/);
    expect(params).toEqual([
      ['la-sup-1', '06-appellate-district-2', '0644000'],
      ['COUNTY', 'JUDICIAL', 'LOCAL_EXEC'],
    ]);
  });

  it('returns a county supervisor the function found', async () => {
    rpcReturns(
      [{ geo_id: 'la-sup-1', district_type: 'COUNTY' }],
      [
        {
          id: 'p-sup',
          office_id: 'o-sup',
          office_title: 'Supervisor',
          district_type: 'COUNTY',
          geo_id: 'la-sup-1',
        },
      ]
    );

    const out = await getLocalOfficialsByUserId('user-1');

    expect(out.map((p) => [p.office_title, p.district_type])).toEqual([['Supervisor', 'COUNTY']]);
  });

  it('makes no district query when the function finds nothing', async () => {
    rpcReturns([], []);
    expect(await getLocalOfficialsByUserId('user-1')).toEqual([]);
    expect(query).toHaveBeenCalledTimes(1);
  });
});

/**
 * 🔴 THE SQL WAS ALREADY RIGHT AND THE MAPPER THREW THE ANSWER AWAY.
 *
 * Both of these reads select DISTRICT_SELECT_FIELDS, which has carried
 * `o.description AS office_description` since CC_0299 — so the column was in the row the whole
 * time — and then assigned the literal '' over it on the way out. Nothing was null, nothing
 * errored, and a reader could not tell the difference between "no description" and "dropped".
 * Related: officeDescriptionQuery.ts, which is now the single source of the select.
 */
describe('office_description survives the mapper', () => {
  it('getLocalOfficialsByUserId returns the description the query asked for', async () => {
    rpcReturns(
      [{ geo_id: 'la-cd-4', district_type: 'LOCAL' }],
      [
        {
          id: null,
          office_id: 'o-cd4',
          office_title: 'Council District 4',
          district_type: 'LOCAL',
          geo_id: 'la-cd-4',
          office_description: 'This seat is vacant because Nithya Raman resigned.',
        },
      ]
    );

    const [rec] = await getLocalOfficialsByUserId('user-1');

    expect(rec.office_description).toBe('This seat is vacant because Nithya Raman resigned.');
  });

  it('the query it sends actually selects the column', async () => {
    rpcReturns([{ geo_id: 'la-cd-4', district_type: 'LOCAL' }], []);

    await getLocalOfficialsByUserId('user-1');

    expect(districtQuery().sql).toContain('o.description AS office_description');
  });

  it('CONTROL: an office with no description still reads as empty, not undefined', async () => {
    rpcReturns(
      [{ geo_id: 'la-cd-4', district_type: 'LOCAL' }],
      [{ id: 'p-1', office_id: 'o-1', office_description: null }]
    );

    const [rec] = await getLocalOfficialsByUserId('user-1');

    expect(rec.office_description).toBe('');
  });

  it('🔴 no mapper in essentialsService.ts hard-codes it to empty', () => {
    // getRepresentativesByJurisdiction is the other one, and it is not reachable from this file's
    // mocks without a whole jurisdiction fixture. Guard the text so deleting the fix is loud.
    const source = fs.readFileSync(path.resolve(__dirname, './essentialsService.ts'), 'utf-8');
    expect(source).not.toMatch(/office_description:\s*''/);
  });
});
