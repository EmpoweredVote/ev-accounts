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

maybe('office_since against a real Postgres', () => {
  let db: pg.Client;
  beforeAll(async () => {
    db = new pg.Client({ connectionString: DB_URL, ssl: { rejectUnauthorized: false } });
    await db.connect();
  });
  afterAll(async () => { await db.end(); });

  /** Seat 'o' has these terms; person 'a' holds it now, on a term that began on `current`. */
  async function since(terms: Term[], current: string | null) {
    const join = OFFICE_SINCE_JOIN_SQL.replace('essentials.office_terms', 'terms');
    expect(join).toContain('FROM terms ot');
    const { rows } = await db.query(
      `WITH terms AS (
         SELECT 'o' AS office_id, x->>0 AS politician_id, (x->>1)::date AS term_start,
                (x->>2)::date AS term_end, COALESCE(x->>3, 'day') AS start_precision
           FROM jsonb_array_elements($1::jsonb) x),
       och AS (SELECT 'o' AS office_id, 'a' AS politician_id, $2::date AS term_start)
       SELECT ${OFFICE_SINCE_SELECT_SQL} FROM och ${join}`,
      [JSON.stringify(terms), current],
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
});
