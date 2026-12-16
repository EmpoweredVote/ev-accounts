import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
// Static import — evaluated before the assignments below, so it sees the real
// DATABASE_URL rather than the placeholder this file installs for itself.
import { hasLiveDb } from '../helpers/liveDb.js';

// Set up test environment before any imports that read process.env.
// Real values win where supplied, so `DATABASE_URL=... npm test` hits a live DB.
process.env['NODE_ENV'] = 'test';
process.env['SUPABASE_URL'] = process.env['SUPABASE_URL'] || 'https://test.supabase.co';
process.env['SUPABASE_ANON_KEY'] = process.env['SUPABASE_ANON_KEY'] || 'test-anon-key';
process.env['SUPABASE_SERVICE_ROLE_KEY'] =
  process.env['SUPABASE_SERVICE_ROLE_KEY'] || 'test-service-role-key';
process.env['DATABASE_URL'] =
  process.env['DATABASE_URL'] || 'postgresql://postgres:password@localhost:5432/postgres';
process.env['ADMIN_INGEST_TOKEN'] = process.env['ADMIN_INGEST_TOKEN'] || 'test-ingest-token';

let app: Express;

/** column -> the values its CHECK constraint allows, read from the database. */
let LEGAL: Record<string, readonly string[]> = {};

beforeAll(async () => {
  const mod = await import('../../backend/src/index.js');
  app = mod.app;
  if (hasLiveDb) LEGAL = await readCheckConstraints();
});

// ---------------------------------------------------------------------------
// Contract test for the BUDGET routes.
//
// ⚠ These were uncovered until 2026-08-31. `/cities` had a contract test, but the
// budget payload -- the one carrying the figure a reader actually looks at, and
// the axis labels printed beside it -- did not. mapBudget() and three SELECT
// lists could drop a column with nothing failing.
//
// Purpose: lock the SEVEN provenance axes onto the budget payload. Each says
// something different about the same number, and a reader shown the number
// without them is being told less than Treasury Tracker knows.
// ---------------------------------------------------------------------------

/**
 * The axes this payload must carry, and the ONE source of what each may say.
 *
 * ⚠⚠⚠ THESE VALUES ARE READ FROM THE DATABASE'S OWN CHECK CONSTRAINTS, not
 * copied into this file. The copy that used to live here drifted twice over,
 * and drifted in the direction that cries wolf:
 *
 *   - `fund_scope` gained `governmental_operating` and the copy never did
 *   - `audit_grade` gained `not_applicable` and the copy never did
 *   - `accounting_basis` was added in October and never listed here at all
 *   - `transcription` was added in December, same story
 *
 * Both of the first two are LIVE IN PRODUCTION today (probed 2026-12-16). So
 * this gate was one unlucky sample away from reporting a legal, correct value
 * as "outside the CHECK constraint" and sending somebody hunting a bug that
 * does not exist. A test that lies in that direction is worse than no test:
 * the next person learns to disbelieve it.
 *
 * Reading the constraint also means the NEXT axis is covered the day its
 * migration lands, with nothing to remember.
 */
const AXES = [
  'fund_scope',
  'basis',
  'reporting_entity',
  'derivation',
  // ⚠⚠ NOT a ranked ladder: `audited_ocboa` carries the SAME
  // independent-opinion assurance as `audited_gaap`, on a measurement basis
  // that is not GAAP. Assurance and comparability are different questions.
  'audit_grade',
  // ⚠⚠ Orthogonal to audit_grade — Duvall, WA is AUDITED and NOT GAAP, stated
  // in one report. Neither axis can carry both halves.
  'accounting_basis',
  // ⚠⚠ How the digits got off the page. Also not a ladder: `scan_our_ocr` is
  // not a worse figure, it is a figure whose transcription WE are accountable
  // for rather than the publisher.
  'transcription',
] as const;

/**
 * Pull `col IN (…)` out of each CHECK constraint on treasury.budgets.
 *
 * ⚠ Uses the APP's pool, the one the routes under test read through. A second
 * connection would need its own SSL guesswork, and could in principle reach a
 * different database than the payload being asserted about.
 */
async function readCheckConstraints(): Promise<Record<string, readonly string[]>> {
  const { pool } = await import('../../backend/src/lib/db.js');
  const { rows } = await pool.query<{ conname: string; def: string }>(
    `SELECT conname, pg_get_constraintdef(oid) AS def
       FROM pg_constraint
      WHERE conrelid = 'treasury.budgets'::regclass AND contype = 'c'`
  );
  const out: Record<string, readonly string[]> = {};
  for (const axis of AXES) {
    const row = rows.find((r) => r.conname === `budgets_${axis}_check`);
    if (!row) continue;
    const values = [...row.def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1] as string);
    if (values.length > 0) out[axis] = values;
  }
  return out;
}

type Ds = Record<string, unknown>;

/**
 * ⛔⛔⛔ THE NARROWING IS LOAD-BEARING. `GET /api/treasury/cities` with no
 * parameters answers **422 FULL_LIST_TOO_LARGE** — the unfiltered list stopped
 * being served, and this helper swallowed the status and returned `[]`.
 *
 * What that cost, measured 2026-12-16: every caller below returned null, so
 * two tests failed claiming *"the API is not surfacing audit_grade"* — which
 * is FALSE, the API surfaces it fine — and the axis sweep hit its
 * `if (!cityId) return;` and **passed having measured nothing at all**. One
 * lie and one vacuum, from one unchecked status code.
 *
 * ⚠ So: narrow, and FAIL on any non-200 rather than reporting emptiness as
 * fact. Nebraska counties are the narrowing because they are the one corpus
 * where every axis takes a MEASURED value — audited_ocboa, cash and
 * modified_cash, born_digital and both scan values — which is exactly what a
 * contract test needs and what an alphabetically-first city rarely has.
 */
const NARROWING = 'entity_type=county&state=NE';

async function cities(): Promise<Array<Record<string, unknown>>> {
  const res = await request(app).get(`/api/treasury/cities?${NARROWING}`);
  expect(res.status, `GET /api/treasury/cities?${NARROWING} answered ${res.status}`).toBe(200);
  const body = res.body as Array<Record<string, unknown>>;
  expect(body.length, 'the narrowed city list came back empty').toBeGreaterThan(0);
  return body;
}

/** A city that has budget rows at all — for the broad "every axis is present" sweep. */
async function firstCityWithBudgets(): Promise<string | null> {
  for (const c of await cities()) {
    if (((c['available_datasets'] as unknown[]) ?? []).length > 0) return c['id'] as string;
  }
  return null;
}

/**
 * ⚠⚠ A city holding at least one row graded something OTHER than `unknown`.
 *
 * The first draft of this file used firstCityWithBudgets() throughout and landed
 * on Abingdon, whose four rows are all `unknown` — so the "graded rows need a
 * source" assertion below skipped every row and the test passed having measured
 * NOTHING. `unknown` is 68% of the table, so picking the alphabetically-first
 * city is very likely to pick a blind one.
 *
 * Any gate that can measure nothing must fail, not pass. Callers assert on the
 * `checked` count for that reason.
 */
async function firstCityWithGradedBudgets(): Promise<string | null> {
  for (const c of await cities()) {
    const ds = ((c['available_datasets'] as Ds[]) ?? []);
    if (ds.some((d) => d['audit_grade'] !== undefined && d['audit_grade'] !== 'unknown')) {
      return c['id'] as string;
    }
  }
  return null;
}

describe.skipIf(!hasLiveDb)('GET /api/treasury/cities/:cityId/budgets — contract', () => {
  it('every budget row carries all seven provenance axes with legal values', async () => {
    const cityId = await firstCityWithBudgets();
    // ⚠ Was `if (!cityId) return;`. A silent return is how this gate spent
    // its time passing while asserting nothing. Any gate that can measure
    // nothing must FAIL.
    expect(cityId, 'no city in the narrowed list has budgets — nothing was measured').not.toBeNull();

    const res = await request(app).get(`/api/treasury/cities/${cityId}/budgets`);
    expect(res.status).toBe(200);
    const budgets = res.body as Array<Record<string, unknown>>;
    expect(Array.isArray(budgets)).toBe(true);
    expect(budgets.length).toBeGreaterThan(0);

    // ⛔⛔ BOTH QUERIES, not one. `getBudgetsByCityId()` is two separately
    // written SELECT lists — one for `?fiscal_year=`, one without — and until
    // now NO test passed the parameter, so the year-filtered list was read by
    // nothing. Measured 2026-12-16: deleting `b.accounting_basis` from it left
    // this whole file green.
    const year = Number(budgets[0]?.['fiscal_year']);
    expect(Number.isInteger(year), 'the first row must name a fiscal year').toBe(true);
    const filtered = await request(app).get(
      `/api/treasury/cities/${cityId}/budgets?fiscal_year=${year}`
    );
    expect(filtered.status).toBe(200);
    const filteredRows = filtered.body as Array<Record<string, unknown>>;
    expect(filteredRows.length, `FY${year} returned no rows through the filtered query`)
      .toBeGreaterThan(0);

    for (const b of [...budgets, ...filteredRows]) {
      for (const axis of AXES) {
        const legal = LEGAL[axis];
        // ⚠ A missing constraint is a FAILURE, never a skip. If an axis were
        // quietly dropped from this list -- or its constraint renamed -- the
        // loop would otherwise assert nothing about it and stay green, which
        // is the exact shape of the hole this file keeps falling into.
        expect(legal, `no CHECK constraint was read for ${axis}`).toBeDefined();
        expect(b, `every budget row must carry ${axis}`).toHaveProperty(axis);
        expect(
          legal as readonly string[],
          `${axis} "${String(b[axis])}" is outside the CHECK constraint on treasury.budgets`
        ).toContain(b[axis]);
      }
    }
  });

  // ⚠ The whole point of the axis. A budget row that reports a grade but names no
  // document is an unsupported public claim about a government's books -- which is
  // why treasury.budgets carries `budgets_graded_rows_need_a_source_url`. This
  // asserts the API cannot serve one, since the constraint is invisible to callers.
  it('never serves a graded row without an attributable source', async () => {
    const cityId = await firstCityWithGradedBudgets();
    expect(cityId, 'no city exposes a graded row — the API is not surfacing audit_grade').not.toBeNull();

    const res = await request(app).get(`/api/treasury/cities/${cityId}/budgets`);
    expect(res.status).toBe(200);

    let checked = 0;
    for (const b of res.body as Array<Record<string, unknown>>) {
      if (b['audit_grade'] === 'unknown') continue;
      checked += 1;
      const info = b['data_source_info'] as Record<string, unknown> | null;
      expect(
        (info && typeof info['url'] === 'string' && info['url'] !== '') || Boolean(b['data_source']),
        `a row graded "${String(b['audit_grade'])}" must be attributable to a source`
      ).toBe(true);
    }
    // ⚠ Without this the test passes vacuously on an all-`unknown` city. It did.
    expect(checked, 'this gate measured no graded rows, so it proved nothing').toBeGreaterThan(0);
  });
});

describe.skipIf(!hasLiveDb)('GET /api/treasury/budgets/:id — contract', () => {
  it('carries a REAL grade, not just the column default', async () => {
    const cityId = await firstCityWithGradedBudgets();
    expect(cityId, 'no city exposes a graded row — the API is not surfacing audit_grade').not.toBeNull();

    const list = await request(app).get(`/api/treasury/cities/${cityId}/budgets`);
    expect(list.status).toBe(200);
    // ⚠ Deliberately a GRADED row, not `[0]`. audit_grade is NOT NULL DEFAULT
    // 'unknown', so a payload showing 'unknown' is consistent with the column
    // having been dropped from the SELECT list entirely — the default and the
    // failure mode are indistinguishable. Only a non-default value proves the
    // read. (Treasury Tracker has been bitten by a lying NOT NULL DEFAULT before:
    // fiscal_year_start_month DEFAULT 1 misreported ~18,700 rows.)
    const first = (list.body as Array<Record<string, unknown>>)
      .find((b) => b['audit_grade'] !== 'unknown');
    expect(first, 'expected at least one graded row on this city').toBeDefined();
    if (!first) return;

    // ⚠ getBudgetById() has its OWN SELECT list. It is the route the icicle detail
    // view reads, so a column dropped only here would surface as a figure whose
    // provenance silently vanishes on drill-down.
    const res = await request(app).get(`/api/treasury/budgets/${String(first['id'])}`);
    expect(res.status).toBe(200);
    const budget = res.body as Record<string, unknown>;
    expect(budget, 'the single-budget payload must carry audit_grade').toHaveProperty('audit_grade');
    expect(
      LEGAL['audit_grade'] as readonly string[],
      `audit_grade "${String(budget['audit_grade'])}" is outside the CHECK constraint`
    ).toContain(budget['audit_grade']);
    expect(budget['audit_grade'], 'the graded value must survive the drill-down read')
      .toBe(first['audit_grade']);
    expect(budget['audit_grade'], 'a defaulted `unknown` here would hide a dropped column')
      .not.toBe('unknown');
  });

  /**
   * ⛔⛔ THE SAME PROOF FOR THE TWO AXES THAT HAD NONE.
   *
   * `accounting_basis` and `transcription` are both NOT NULL DEFAULT
   * 'unknown', so a payload reading `unknown` is EXACTLY what a dropped column
   * looks like. Presence and legality — which the sweep above checks — are
   * satisfied by a column that was never selected at all. Only a MEASURED
   * value proves the read happened.
   *
   * Both axes reached production and sat unserved for want of one line in a
   * SELECT list: `accounting_basis` in October, `transcription` in December.
   * This is the gate that would have caught either on the day it shipped.
   */
  it('serves MEASURED accounting_basis and transcription, not just the defaults', async () => {
    const measured: Record<string, { id: string; value: string }> = {};

    outer: for (const c of await cities()) {
      const res = await request(app).get(`/api/treasury/cities/${String(c['id'])}/budgets`);
      expect(res.status).toBe(200);
      for (const b of res.body as Array<Record<string, unknown>>) {
        for (const axis of ['accounting_basis', 'transcription'] as const) {
          const v = b[axis];
          if (typeof v === 'string' && v !== 'unknown' && !measured[axis]) {
            measured[axis] = { id: String(b['id']), value: v };
          }
        }
        if (measured['accounting_basis'] && measured['transcription']) break outer;
      }
    }

    for (const axis of ['accounting_basis', 'transcription'] as const) {
      const found = measured[axis];
      // ⚠ Not finding one means every row read `unknown`, which is the
      // signature of a dropped column — the thing this test exists to catch.
      expect(found, `no row served a measured ${axis}; every value was the default`).toBeDefined();
      if (!found) continue;

      // ⚠ The drill-down has its OWN SELECT list, and that is where a column
      // goes missing on one path and not the other.
      const one = await request(app).get(`/api/treasury/budgets/${found.id}`);
      expect(one.status).toBe(200);
      expect(
        (one.body as Record<string, unknown>)[axis],
        `${axis} must survive the single-budget read`
      ).toBe(found.value);
    }
  });
});
