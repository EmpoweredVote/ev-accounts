/**
 * addOnly.test.ts — the weekly job's add-only rule for a merged session (ADR 0010 § 3a item 5, bill-history task 49).
 * Each case pins one rule of addOnly.ts. The two controls the task names (a roll call Open States holds is refused; a
 * new LegiScan-only roll call is written) are the first two blocks.
 */
import { describe, expect, it } from 'vitest';
import { crossCheckWithMergePairing, planWeeklyAddOnly, type DatasetRollCall, type StoredRollCall } from './addOnly.js';

const ls = (id: number, over: Partial<DatasetRollCall> = {}): DatasetRollCall => ({
  id, billId: 10, billNumber: 'HB10', date: '2026-02-10', question: 'House Judiciary: Do pass', yea: 7, nay: 2, ...over,
});
const os = (id: string, over: Partial<StoredRollCall> = {}): StoredRollCall => ({
  externalVoteId: id, source: 'openstates', billNumber: 'HB 10', date: '2026-02-10', yea: 7, nay: 2, question: 'Do pass', ...over,
});
const heldLs = (id: number, over: Partial<StoredRollCall> = {}): StoredRollCall => ({
  externalVoteId: `legiscan-${id}`, source: 'legiscan', billNumber: 'HB10', date: '2026-02-10', yea: 7, nay: 2, question: 'House Judiciary: Do pass', ...over,
});
const bills = new Set(['legiscan-10', 'legiscan-11']);
const plan = (dataset: DatasetRollCall[], stored: StoredRollCall[], extra: Partial<Parameters<typeof planWeeklyAddOnly>[0]> = {}) =>
  planWeeklyAddOnly({ state: 'UT', dataset, stored, heldLegiscanBills: bills, ...extra });
const reasonOf = (r: ReturnType<typeof plan>, id: number) => { const d = r.decisions.find((x) => x.id === id)!; return d.write ? 'write' : d.reason; };

describe('control: a roll call Open States holds is refused', () => {
  it('same bill, date and totals as a stored Open States roll call: os_same_key, never written', () => {
    const r = plan([ls(1)], [os('ocd-vote/a')]);
    expect(reasonOf(r, 1)).toBe('os_same_key');
    expect(r.decisions[0].against).toBe('ocd-vote/a');
    expect(r.write.size).toBe(0);
  });
  it('the chamber is not compared (stored Open States rows carry none), so a Senate copy of a House key is refused too', () => {
    expect(reasonOf(plan([ls(1, { question: 'Senate Floor: Third reading' })], [os('ocd-vote/a')]), 1)).toBe('os_same_key');
  });
  it('a bill spelt the Open States way pairs through the state alias (NV AB 160-82 = AB160A)', () => {
    const r = planWeeklyAddOnly({ state: 'NV', dataset: [ls(1, { billNumber: 'AB160A' })], stored: [os('ocd-vote/a', { billNumber: 'AB 160-82' })], heldLegiscanBills: bills });
    expect(reasonOf(r, 1)).toBe('os_same_key');
  });
  it('any non-LegiScan source counts as holding it (a legislature loader row)', () => {
    expect(reasonOf(plan([ls(1)], [os('ut-leg-1', { source: 'ut-legislature' })]), 1)).toBe('os_same_key');
  });
  it('an Open States roll call of the same bill within 3 days with other totals, not taken: os_near (the merge would have held it back)', () => {
    const r = plan([ls(1)], [os('ocd-vote/a', { date: '2026-02-12', yea: 8, nay: 1 })]);
    expect(reasonOf(r, 1)).toBe('os_near');
  });
  it('same totals two days apart (the merge\'s date_differs pass) is refused', () => {
    expect(reasonOf(plan([ls(1)], [os('ocd-vote/a', { date: '2026-02-08' })]), 1)).toBe('os_near');
  });
});

describe('control: a new LegiScan-only roll call is written', () => {
  it('a committee roll call on a held bill that no other source holds anything near', () => {
    const r = plan([ls(1)], [os('ocd-vote/a', { billNumber: 'HB 11' })]);
    expect(reasonOf(r, 1)).toBe('write');
    expect([...r.write]).toEqual([1]);
  });
  it('an Open States roll call of the bill more than 3 days away does not stop it', () => {
    expect(reasonOf(plan([ls(1)], [os('ocd-vote/a', { date: '2026-02-14', yea: 30, nay: 40 })]), 1)).toBe('write');
  });
  it('an Open States roll call near it that the merge paired with ANOTHER LegiScan roll call does not stop it', () => {
    // L2 is the merge's pair of ocd-vote/a (its rows were deleted, so only the dataset still lists it); L1 is new.
    const r = plan([ls(1, { date: '2026-02-11', yea: 5, nay: 4 }), ls(2)], [os('ocd-vote/a')]);
    expect(reasonOf(r, 1)).toBe('write');
    expect(reasonOf(r, 2)).toBe('os_same_key');
  });
});

describe('the other refusals', () => {
  it('held: a roll call the session already holds a LegiScan row of is never re-written or extended', () => {
    expect(reasonOf(plan([ls(1)], [heldLs(1)]), 1)).toBe('held');
  });
  it('a near Open States roll call whose exact key two LegiScan roll calls share (a collision) is not "taken": refused', () => {
    const r = plan([ls(1, { date: '2026-02-11', yea: 5, nay: 4 }), ls(2), ls(3, { question: 'House Judiciary: Amend' })], [os('ocd-vote/a')]);
    expect(reasonOf(r, 1)).toBe('os_near');
  });
  it('ls_twin: another LegiScan roll call with the same bill, date, chamber, totals and question; a decided real pair is written', () => {
    const twins = [ls(1, { question: 'House Floor: Third reading RC# 12' }), ls(2, { question: 'House Floor: Third reading RC# 13' })];
    const r = plan(twins, []);
    expect([reasonOf(r, 1), reasonOf(r, 2)]).toEqual(['ls_twin', 'ls_twin']);
    const real = plan(twins, [], { lsReal: new Set(['legiscan-1|legiscan-2', 'legiscan-2|legiscan-1']) });
    expect([...real.write].sort()).toEqual([1, 2]);
  });
  it('a twin of a held LegiScan roll call (LegiScan re-added it under a new id) is refused', () => {
    expect(reasonOf(plan([ls(2)], [heldLs(1)]), 2)).toBe('ls_twin');
  });
  it('listed_copy: roll-call-copies.tsv lists it', () => {
    expect(reasonOf(plan([ls(1)], [], { lsCopies: new Set(['legiscan-1']) }), 1)).toBe('listed_copy');
  });
  it('bill_not_held: add-only never writes a bill, so a roll call on a bill the session has no LegiScan row for waits', () => {
    expect(reasonOf(plan([ls(1, { billId: 99 })], []), 1)).toBe('bill_not_held');
  });
  it('no_date: cannot be paired, so it is not written', () => {
    expect(reasonOf(plan([ls(1, { date: null })], []), 1)).toBe('no_date');
  });
  it('a roll call listed under two bills is decided once', () => {
    const r = plan([ls(1), ls(1, { billId: 11, billNumber: 'HB11' })], []);
    expect(r.decisions).toHaveLength(1);
    expect(r.counts.write).toBe(1);
  });
  it('counts every decision once', () => {
    const r = plan([ls(1), ls(2, { billNumber: 'HB11', billId: 11 }), ls(3, { billId: 99 })], [heldLs(1), os('ocd-vote/x', { billNumber: 'HB 11' })]);
    expect(r.counts).toEqual({ held: 1, no_date: 0, bill_not_held: 1, listed_copy: 0, wrong_bill: 0, os_same_key: 1, os_near: 0, ls_twin: 0, write: 0 });
  });
});

describe('the second check: the merge\'s own pairing', () => {
  it('throws when the rule would write a roll call the merge\'s pairing pairs with an Open States roll call', () => {
    const lsAll = new Map([['legiscan-1', { bill: 'HB10', date: '2026-02-10', yea: 7, nay: 2 }]]);
    expect(() => crossCheckWithMergePairing('UT', [os('ocd-vote/a')], lsAll, new Set([1]))).toThrow(/pairs with ocd-vote\/a \(exact\)/);
    expect(() => crossCheckWithMergePairing('UT', [os('ocd-vote/a', { date: '2026-02-12' })], lsAll, new Set([1]))).toThrow(/date_differs/);
    expect(() => crossCheckWithMergePairing('UT', [os('ocd-vote/a', { billNumber: 'HB 11' })], lsAll, new Set([1]))).not.toThrow();
  });
});
