import { vi, describe, it, expect, beforeEach } from 'vitest';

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
