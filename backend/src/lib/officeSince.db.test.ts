/**
 * What OFFICE_SINCE_JOIN_SQL answers, run by a real Postgres. Read-only: the terms are VALUES rows
 * and no table is touched. Opt-in, like the other *.db.test.ts files:
 *
 *   INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/officeSince.db.test.ts
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { OFFICE_SINCE_JOIN_SQL, OFFICE_SINCE_SELECT_SQL } from './officeSince.js';

const DB_URL = process.env.INVITE_DB_TEST_URL;
const maybe = DB_URL ? describe : describe.skip;

type Term = [person: string, start: string | null, end: string | null, precision?: string];
/** Service rows of person 'a'; the defaults are this seat's chamber and state, checked at the source. */
type Service = [start: string | null, end: string | null, over?: { chamber?: string; state?: string; source?: string; precision?: string }];

maybe('office_since against a real Postgres', () => {
  let db: pg.Client;
  beforeAll(async () => {
    db = new pg.Client({ connectionString: DB_URL, ssl: { rejectUnauthorized: false } });
    await db.connect();
  });
  afterAll(async () => { await db.end(); });

  /** Seat 'o' has these terms; person 'a' holds it now, on a term that began on `current`. */
  async function since(terms: Term[], current: string | null, service: Service[] = [], seat = 'STATE_LOWER') {
    const join = OFFICE_SINCE_JOIN_SQL.replace(/essentials\.(office_terms|offices|districts|legislative_service)/g, '$1_v');
    expect(join).not.toContain('essentials.');
    const { rows } = await db.query(
      `WITH office_terms_v AS (
         SELECT 'o' AS office_id, x->>0 AS politician_id, (x->>1)::date AS term_start,
                (x->>2)::date AS term_end, COALESCE(x->>3, 'day') AS start_precision
           FROM jsonb_array_elements($1::jsonb) x),
       offices_v AS (SELECT 'o' AS id, 'd' AS district_id, 'State Representative' AS title),
       districts_v AS (SELECT 'd' AS id, 'mo' AS state, $4::text AS district_type),
       legislative_service_v AS (
         SELECT 'a' AS politician_id, (x->>0)::date AS service_start, (x->>1)::date AS service_end,
                COALESCE(x->2->>'precision', CASE WHEN x->>0 IS NULL THEN 'unknown' ELSE 'day' END) AS start_precision,
                COALESCE(x->2->>'chamber', 'lower') AS chamber, COALESCE(x->2->>'state', 'MO') AS state_usps,
                COALESCE(x->2->>'source', 'Open States | checked against https://house.mo.gov') AS source
           FROM jsonb_array_elements($3::jsonb) x),
       och AS (SELECT 'o' AS office_id, 'a' AS politician_id, $2::date AS term_start)
       SELECT ${OFFICE_SINCE_SELECT_SQL} FROM och ${join}`,
      [JSON.stringify(terms), current, JSON.stringify(service), seat],
    );
    expect(rows).toHaveLength(1);
    return [rows[0].office_since, rows[0].office_since_precision];
  }

  it.each<[string, Term[], string | null, string[]]>([
    ['one term', [['a', '2025-01-03', null]], '2025-01-03', ['2025-01-03', 'day']],
    ['re-elected twice, keeping the first row\'s precision',
      [['a', '2018-01-01', '2021-12-31', 'year'], ['a', '2022-01-10', '2026-01-09'], ['a', '2026-01-10', null]],
      '2026-01-10', ['2018-01-01', 'year']],
    ['served before on an unknown date', [['a', null, '2026-11-08'], ['a', '2026-11-09', null]], '2026-11-09', ['', '']],
    ['unknown start, then two dated terms',
      [['a', null, '2022-11-08'], ['a', '2022-11-09', '2026-11-08'], ['a', '2026-11-09', null]], '2026-11-09', ['', '']],
    ['left and came back', [['a', '2017-01-20', '2021-01-20'], ['a', '2025-01-20', null]], '2025-01-20', ['2025-01-20', 'day']],
    ['someone else held it before', [['b', '2020-01-01', '2024-12-31'], ['a', '2025-01-01', null]], '2025-01-01', ['2025-01-01', 'day']],
    ['a future term is ignored', [['a', '2025-01-03', '2027-01-02'], ['a', '2027-01-03', null]], '2025-01-03', ['2025-01-03', 'day']],
    ['current term has no date', [['a', null, null]], null, ['', '']],
    ['no term row at all', [], null, ['', '']],
  ])('%s', async (_name, terms, current, expected) => {
    expect(await since(terms, current)).toEqual(expected);
  });

  const now: Term[] = [['a', '2023-01-04', null]];
  it.each<[string, Term[], string | null, Service[], string[]]>([
    ['earlier service in another district of the same chamber', now, '2023-01-04',
      [['2017-01-01', '2023-01-03', { precision: 'year' }], ['2023-01-04', null]], ['2017-01-01', 'year']],
    ['no stored term date at all', [['a', null, null]], null, [['2019-01-09', null]], ['2019-01-09', 'day']],
    ['an undated earlier term, dated by service', [['a', null, '2024-12-31'], ['a', '2025-01-08', null]], '2025-01-08',
      [['2021-01-06', null]], ['2021-01-06', 'day']],
    ['the two sources a few days apart keep the term date', now, '2023-01-04', [['2023-01-01', null]], ['2023-01-04', 'day']],
    ['service later than the term is ignored', now, '2023-01-04', [['2025-01-08', null]], ['2023-01-04', 'day']],
    ['earlier service on an unknown date', now, '2023-01-04', [[null, '2023-01-03'], ['2023-01-04', null]], ['', '']],
    ['the stored date already reaches into the undated service', now, '2023-01-04',
      [[null, '2024-12-31'], ['2025-01-08', null]], ['2023-01-04', 'day']],
    ['an open service row with no start says nothing', now, '2023-01-04', [[null, null]], ['2023-01-04', 'day']],
    ['a break in service restarts the run', now, '2023-01-04', [['2009-01-07', '2016-12-31'], ['2023-01-04', null]], ['2023-01-04', 'day']],
    ['a break after undated service', now, '2023-01-04', [[null, '2016-12-31'], ['2023-01-04', null]], ['2023-01-04', 'day']],
    ['a break, no stored term date', [['a', null, null]], null, [['2009-01-07', '2016-12-31'], ['2021-01-06', null]], ['2021-01-06', 'day']],
    ['only old service, ended long before this term', now, '2023-01-04', [['2009-01-07', '2016-12-31']], ['2023-01-04', 'day']],
    ['overlapping rows: a short row inside a long one is not a break', now, '2023-01-04',
      [['2009-01-07', null], ['2011-01-05', '2012-01-01'], ['2021-01-06', null]], ['2009-01-07', 'day']],
    ['service in the other chamber', now, '2023-01-04', [['2015-01-07', null, { chamber: 'upper' }]], ['2023-01-04', 'day']],
    ['service in another state', now, '2023-01-04', [['2015-01-07', null, { state: 'KS' }]], ['2023-01-04', 'day']],
    ['a row never checked against the legislature', now, '2023-01-04', [['2015-01-07', null, { source: 'Open States' }]], ['2023-01-04', 'day']],
  ])('state legislator: %s', async (_name, terms, current, service, expected) => {
    expect(await since(terms, current, service)).toEqual(expected);
  });

  it('service never dates a seat that is not in a state legislature', async () => {
    expect(await since(now, '2023-01-04', [['2015-01-07', null]], 'COUNTY')).toEqual(['2023-01-04', 'day']);
  });
});
