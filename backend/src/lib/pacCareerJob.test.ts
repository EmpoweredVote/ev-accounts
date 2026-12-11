import { describe, expect, it, vi } from 'vitest';

vi.mock('./db.js', () => ({ pool: {} }));

const { computeAllCareers } = await import('./pacCareerJob.js');

// Three people, one committee each, with a corporate PAC gift to the first two. Enough for computeCareer to give
// different verdicts, so a gift read into the wrong batch (or not read) changes the output.
const ids = [
  { politician_id: 'p1', id: 'H1', status: 'confirmed', fetched: true },
  { politician_id: 'p2', id: 'H2', status: 'confirmed', fetched: true },
  { politician_id: 'p3', id: 'H3', status: 'confirmed', fetched: true },
];
const totals = ['H1', 'H2', 'H3'].map((id) => ({ id, cycle: '2024', receipts: '1000', pac: id === 'H3' ? '0' : '500', refunds: '0', through: '2024-12-31' }));
const committees = [
  { id: 'H1', cycle: 2024, committee_id: 'C001' },
  { id: 'H2', cycle: 2024, committee_id: 'C002' },
  { id: 'H3', cycle: 2024, committee_id: 'C003' },
];
const reports = ['C001', 'C002', 'C003'].map((c) => ({
  committee_id: c, report_key: 'Y2024', cycle: 2024, source: 'api', i11: c === 'C003' ? '0' : '500', i20: '0',
}));
const gifts = [
  { committee_id: 'C001', report_key: 'Y2024', giver_key: 'C900', giver_id: 'C900', giver_name: 'ACME CORP PAC', received: '500', refunded: '0' },
  { committee_id: 'C002', report_key: 'Y2024', giver_key: 'C900', giver_id: 'C900', giver_name: 'ACME CORP PAC', received: '500', refunded: '0' },
];
const kinds = [{ committee_id: 'C900', cycle: 2024, cmte_tp: 'Q', cmte_dsgn: 'B', org_tp: 'C' }];

function fakeDb() {
  const giftCalls: string[][] = [];
  const query = vi.fn(async (sql: string, params?: unknown[]) => {
    const only = (rows: { committee_id: string }[]) => rows.filter((r) => (params![0] as string[]).includes(r.committee_id));
    if (sql.includes('fec_candidate_ids WHERE')) return sql.includes('fec_candidate_totals') ? { rows: totals } : { rows: ids };
    if (sql.includes('fec_candidate_committees')) return { rows: committees };
    if (sql.includes('fec_committee_kinds')) return { rows: kinds };
    if (sql.includes('fec_pac_reports')) return { rows: only(reports) };
    if (sql.includes('fec_pac_gifts')) { giftCalls.push([...(params![0] as string[])].sort()); return { rows: only(gifts) }; }
    throw new Error(`unexpected SQL: ${sql}`);
  });
  return { db: { query } as never, giftCalls };
}

describe('computeAllCareers batching', () => {
  it('reads gifts per batch, only for that batch’s committees', async () => {
    const { db, giftCalls } = fakeDb();
    await computeAllCareers(db, 2);
    expect(giftCalls).toEqual([['C001', 'C002'], ['C003']]);
  });

  it('gives the same verdicts whatever the batch size', async () => {
    const one = await computeAllCareers(fakeDb().db, 1);
    const all = await computeAllCareers(fakeDb().db, 100);
    expect(one).toEqual(all);
    expect(one).toHaveLength(3);
    // The fixture must make gifts matter, or the equality above proves nothing.
    expect(one.find((r) => r.politicianId === 'p1')!.kept.corporate).toBeGreaterThan(0);
    expect(one.find((r) => r.politicianId === 'p3')!.kept.corporate).toBe(0);
  });
});
