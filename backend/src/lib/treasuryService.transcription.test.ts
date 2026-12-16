import { describe, it, expect, vi, beforeEach } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('./db.js', () => ({ pool: { query } }));

import { getBudgetsByCityId, getBudgetById } from './treasuryService.js';

/**
 * `transcription` on the budget row — how the digits got off the page.
 *
 * ⚠⚠ WHY THIS EXISTS. This is the SECOND time an axis shipped whole in
 * Treasury Tracker — a NOT NULL column with a CHECK constraint, a classifier,
 * a stamper, 6,338 measured rows — and stopped dead at this service, which
 * selects budget columns ONE BY ONE. `accounting_basis` was the first (see
 * treasuryService.accountingBasis.test.ts); Duvall, WA said `cash` in the
 * database and said nothing at all on the page. A reader-facing banner in the
 * frontend covers the Nebraska scans today, but anything reading the API got
 * no answer, and "no answer" is indistinguishable from "born digital".
 *
 * ⚠⚠ THE FAILURE DIRECTION IS A FALSE `born_digital`. A figure OCR'd by us
 * off an image of a page is not the same claim as a figure lifted from a
 * publisher's own text layer, and neither is the same as a missing value.
 * `unknown` means NOBODY LOOKED — it is the honest answer for a corpus whose
 * census never scored scan-ness, never a synonym for "fine".
 *
 * ⚠ The five values are NOT a quality ladder and a consumer must not render
 * them as one. `scan_our_ocr` is not a worse figure; it is a figure whose
 * transcription we are accountable for rather than the publisher.
 *
 * ⚠⚠ Lives under `src/` deliberately: CI runs `npm run test:unit`
 * (`vitest run src scripts`), so a contract asserted in `tests/integration/`
 * is asserted NOWHERE.
 */

const CITY = '11111111-1111-1111-1111-111111111111';
const BUDGET = '22222222-2222-2222-2222-222222222222';

/** Every value the CHECK constraint on treasury.budgets allows. */
const LEGAL_VALUES = [
  'born_digital',
  'scan_publisher_text',
  'scan_our_ocr',
  'scan_text_unknown',
  'unknown',
] as const;

/** A row as pg returns it — numerics and bigints as strings. */
const row = (transcription: string) => ({
  id: BUDGET,
  municipality_id: CITY,
  fiscal_year: '2019',
  dataset_type: 'budget',
  period_label: null,
  total_budget: '18442119',
  fund_scope: 'all_funds',
  basis: 'actual',
  reporting_entity: 'primary_government',
  derivation: 'published',
  audit_grade: 'audited_ocboa',
  accounting_basis: 'modified_cash',
  transcription,
  data_source: 'Nebraska Auditor of Public Accounts — County Audit Report',
  source_url: 'https://auditors.nebraska.gov/APA_Reports/x.pdf',
  source_date: '2020-06-30',
  ds_display_name: null,
  ds_url: null,
  ds_base_url: null,
  ds_last_synced_at: null,
  hierarchy: null,
  generated_at: null,
  created_at: '2026-12-15T00:00:00.000Z',
  updated_at: '2026-12-15T00:00:00.000Z',
});

beforeEach(() => {
  query.mockReset();
  query.mockResolvedValue({ rows: [] });
});

/** The SQL text of the single call made. */
const sql = () => String(query.mock.calls[0][0]);

describe('transcription reaches the API payload', () => {
  it('is SELECTed when a fiscal year is given', async () => {
    await getBudgetsByCityId(CITY, 2019);
    expect(sql()).toMatch(/\bb\.transcription\b/);
  });

  it('is SELECTed when no fiscal year is given', async () => {
    // ⚠ A second, separately-written query. The two have drifted apart before —
    // asserting only one would leave the other able to drop the column.
    await getBudgetsByCityId(CITY);
    expect(sql()).toMatch(/\bb\.transcription\b/);
  });

  it('is SELECTed by the single-budget lookup', async () => {
    await getBudgetById(BUDGET);
    expect(sql()).toMatch(/\bb\.transcription\b/);
  });

  it('is mapped onto the returned budget, not dropped by the mapper', async () => {
    // ⚠ Selecting the column and forgetting it in mapBudget would pass every
    // SQL assertion above and still return nothing to the reader. That is
    // exactly how far `accounting_basis` got on its first attempt.
    query.mockResolvedValue({ rows: [row('scan_our_ocr')] });
    const [budget] = await getBudgetsByCityId(CITY, 2019);
    expect(budget.transcription).toBe('scan_our_ocr');
  });

  it('is mapped by the single-budget lookup too', async () => {
    query.mockResolvedValue({ rows: [row('scan_publisher_text')] });
    const budget = await getBudgetById(BUDGET);
    expect(budget?.transcription).toBe('scan_publisher_text');
  });

  it('carries every legal value through verbatim', async () => {
    // ⚠ Verbatim matters: a consumer switches on these strings. Any
    // normalisation here — casing, a synonym, a default substituted for a
    // measured value — makes the API disagree with the database.
    for (const v of LEGAL_VALUES) {
      query.mockReset();
      query.mockResolvedValue({ rows: [row(v)] });
      const [budget] = await getBudgetsByCityId(CITY, 2019);
      expect(budget.transcription, v).toBe(v);
    }
  });

  it('⛔ never invents born_digital for a row that does not carry the column', async () => {
    // The whole point of the axis. A row whose transcription is absent must
    // arrive absent — NOT as the value that means "the publisher's file
    // carried real text". Silence and a measurement are different claims.
    const { transcription, ...withoutColumn } = row('born_digital');
    void transcription;
    query.mockResolvedValue({ rows: [withoutColumn] });
    const [budget] = await getBudgetsByCityId(CITY, 2019);
    expect(budget.transcription).toBeUndefined();
  });

  it('does not disturb the five axes already carried', async () => {
    query.mockResolvedValue({ rows: [row('scan_our_ocr')] });
    const [budget] = await getBudgetsByCityId(CITY, 2019);
    expect(budget.fund_scope).toBe('all_funds');
    expect(budget.basis).toBe('actual');
    expect(budget.reporting_entity).toBe('primary_government');
    expect(budget.derivation).toBe('published');
    expect(budget.audit_grade).toBe('audited_ocboa');
    expect(budget.accounting_basis).toBe('modified_cash');
    expect(budget.total_budget).toBe(18442119);
  });
});

describe('the three budget queries stay in sync', () => {
  /**
   * ⚠ A drift guard, not a feature test. Three separately-written SELECT lists
   * read the same table; an axis added to one and forgotten in the others is
   * the defect class this whole file exists for, and it is invisible to a test
   * that asserts one column at a time. Comparing the SETS catches the NEXT
   * axis as well as this one.
   */
  const columnsOf = (text: string) =>
    new Set((text.match(/\bb\.[a-z_]+\b/g) ?? []).map((t) => t.slice(2)));

  it('select the same columns of treasury.budgets as each other', async () => {
    await getBudgetsByCityId(CITY, 2019);
    const withYear = columnsOf(sql());
    query.mockReset();
    query.mockResolvedValue({ rows: [] });

    await getBudgetsByCityId(CITY);
    const withoutYear = columnsOf(sql());
    query.mockReset();
    query.mockResolvedValue({ rows: [] });

    await getBudgetById(BUDGET);
    const single = columnsOf(sql());

    expect([...withoutYear].sort()).toEqual([...withYear].sort());
    expect([...single].sort()).toEqual([...withYear].sort());
    expect(withYear.has('transcription')).toBe(true);
  });
});
