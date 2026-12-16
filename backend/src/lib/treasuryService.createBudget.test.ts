import { describe, it, expect, vi, beforeEach } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('./db.js', () => ({ pool: { query } }));

import { createBudget, getBudgetById } from './treasuryService.js';

/**
 * `POST /api/treasury/budgets` must answer with the row it just wrote.
 *
 * ⚠⚠ WHY THIS EXISTS. `createBudget()` ran `INSERT … RETURNING` with a column
 * list naming NO provenance axis at all, then handed the result to the same
 * `mapBudget()` the read paths use. So a budget created through the admin
 * route came back with `fund_scope`, `basis`, `reporting_entity`,
 * `derivation`, `audit_grade`, `accounting_basis` and `transcription` all
 * `undefined` — and `period_label` with them — while the row actually written
 * carried every one of those columns' NOT NULL defaults.
 *
 * ⚠⚠ THE PAYLOAD AND THE DATABASE DISAGREED, and the payload was the one a
 * caller could see. `undefined` is not `unknown`: `unknown` is a value this
 * project uses to say NOBODY LOOKED, and it is a claim the row really makes.
 * A missing key says nothing at all, and a client reading `b.fund_scope` to
 * decide whether a figure may be compared across entities got silence.
 *
 * ⚠ What this does NOT assert: `data_source_info`. That citation is built
 * from a LEFT JOIN onto treasury.source_registry and treasury.data_sources,
 * and an INSERT … RETURNING cannot see a join. A created budget therefore has
 * no citation chip until it is read back — which is correct, since a chip
 * assembled from columns nobody joined would be a guess.
 */

const CITY = '11111111-1111-1111-1111-111111111111';
const BUDGET = '22222222-2222-2222-2222-222222222222';

/** Every budgets column mapBudget() reads, as the defaults an INSERT leaves. */
const inserted = {
  id: BUDGET,
  municipality_id: CITY,
  fiscal_year: '2026',
  dataset_type: 'budget',
  period_label: null,
  total_budget: '1000000',
  fund_scope: 'unknown',
  basis: 'unknown',
  reporting_entity: 'unknown',
  derivation: 'published',
  audit_grade: 'unknown',
  accounting_basis: 'unknown',
  transcription: 'unknown',
  data_source: 'A Publisher',
  source_url: null,
  source_date: null,
  hierarchy: null,
  generated_at: null,
  created_at: '2026-12-16T00:00:00.000Z',
  updated_at: '2026-12-16T00:00:00.000Z',
};

const ARGS = {
  cityId: CITY,
  fiscalYear: 2026,
  datasetType: 'budget',
  totalBudget: 1000000,
  dataSource: 'A Publisher',
};

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [inserted] });
});

/** The SQL text of the single call made. */
const sql = () => String(query.mock.calls[0][0]);

/**
 * The column names inside the RETURNING clause.
 *
 * ⚠ SQL comments are stripped FIRST. These queries carry `--` commentary that
 * discusses the clause by name, and a parser that reads the first occurrence
 * of the word would describe a sentence instead of the column list.
 */
const stripSqlComments = (text: string) => text.replace(/--[^\n]*/g, '');

const returning = (text: string) => {
  const m = /RETURNING\s+([\s\S]+?)`?$/.exec(stripSqlComments(text).trim());
  return new Set((m?.[1] ?? '').split(',').map((c) => c.trim()).filter(Boolean));
};

const AXES = [
  'fund_scope',
  'basis',
  'reporting_entity',
  'derivation',
  'audit_grade',
  'accounting_basis',
  'transcription',
] as const;

describe('createBudget returns the row it wrote', () => {
  it('RETURNs every provenance axis', async () => {
    await createBudget(ARGS);
    const cols = returning(sql());
    for (const axis of AXES) {
      expect(cols, `RETURNING must name ${axis}`).toContain(axis);
    }
  });

  it('RETURNs period_label, which the mapper also reads', async () => {
    await createBudget(ARGS);
    expect(returning(sql())).toContain('period_label');
  });

  it('maps every axis onto the created budget', async () => {
    // ⚠ Naming the column and dropping it in the mapper would pass the SQL
    // assertions above and still answer the caller with nothing.
    const budget = await createBudget(ARGS);
    for (const axis of AXES) {
      expect(budget[axis], `${axis} must reach the created-budget payload`).toBeDefined();
    }
    expect(budget.fund_scope).toBe('unknown');
    expect(budget.derivation).toBe('published');
    expect(budget.transcription).toBe('unknown');
    expect(budget.total_budget).toBe(1000000);
  });

  it('⛔ RETURNs every budgets column the READ path selects', async () => {
    // ⚠ The drift guard. Two hand-written column lists feed one mapper; this
    // ties them together so the next axis cannot land on the read path alone.
    // Anything the single-budget SELECT takes from `b.` must also be RETURNed,
    // because mapBudget() is the same function in both directions.
    query.mockResolvedValue({ rows: [inserted] });
    await getBudgetById(BUDGET);
    const read = new Set(
      (stripSqlComments(String(query.mock.calls[0][0])).match(/\bb\.[a-z_]+\b/g) ?? [])
        .map((t) => t.slice(2)),
    );
    // ⚠ The one legitimate exception: a join key the mapper never reads.
    read.delete('data_source_id');

    query.mockReset();
    query.mockResolvedValue({ rows: [inserted] });
    await createBudget(ARGS);
    const written = returning(sql());

    const missing = [...read].filter((c) => !written.has(c)).sort();
    expect(missing, `the INSERT's RETURNING is missing ${missing.join(', ')}`).toEqual([]);
  });
});
