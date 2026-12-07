import { describe, expect, it } from 'vitest';
import type { BillPlan, VotePlan } from './billHistory.js';
import { aliasNumber, mergeBillKey, planMerge, rebaseOnPriorDeletes, type LsBillRow, type LsVoteRow } from './mergeHeld.js';

const osBill = (id: string, number: string, extra: Partial<BillPlan> = {}): BillPlan => ({
  externalId: id, number, title: number, summary: null, rawStatus: null, statusLabel: 'x', introducedAt: null, passedAt: null,
  signedAt: null, url: null, sponsorId: null, cosponsorIds: [], subjects: [], ...extra,
} as BillPlan);
const lsBill = (id: string, number: string, extra: Partial<LsBillRow> = {}): LsBillRow => ({ id, externalId: `legiscan-${id}`, number, sponsorId: null, cosponsorIds: [], ...extra });
const osVote = (rc: string, bill: string, number: string, pid: string, position: string, o: Partial<VotePlan> = {}): VotePlan => ({
  politicianId: pid, billExternalId: bill, billNumber: number, chamber: 'lower', externalVoteId: rc, voteQuestion: 'Passage',
  position, voteDate: '2025-03-01', result: 'pass', yeaCount: 2, nayCount: 0, ...o,
} as VotePlan);
let n = 0;
const lsVote = (rc: string, billId: string, pid: string, position: string, o: Partial<LsVoteRow> = {}): LsVoteRow => ({
  id: `row-${++n}`, politicianId: pid, billId, externalVoteId: rc, position, voteDate: '2025-03-01', yeaCount: 2, nayCount: 0,
  voteQuestion: 'House Third Reading', rollCallId: null, confirmedFrom: null, workedOut: null, ...o,
});

describe('aliasNumber', () => {
  it('maps a Nevada carried-over bill to the LegiScan spelling, and nothing else', () => {
    expect(mergeBillKey('NV', 'AB 160-82')).toBe(mergeBillKey('NV', 'AB160A'));
    expect(aliasNumber('NV', 'AB 160')).toBe('AB 160');
    expect(aliasNumber('OH', 'AB 160-82')).toBe('AB 160-82');
  });
});

describe('planMerge', () => {
  it('replaces LegiScan rows Open States holds, keeps the rest, and writes Open States votes on the LegiScan bill row', () => {
    const plan = planMerge({
      state: 'OH', ignoreChamber: false,
      osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'yea'), osVote('ocd-v1', 'ocd-1', 'HB 1', 'B', 'yea')],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea'), lsVote('legiscan-1', 'b1', 'C', 'yea'),
        // a committee roll call Open States lacks: kept whole
        lsVote('legiscan-2', 'b1', 'A', 'yea', { voteQuestion: 'House Committee', voteDate: '2025-02-01', yeaCount: 9 })],
    });
    expect(plan.counts.pairedExact).toBe(1);
    expect(plan.lsDeletes).toHaveLength(1); // A on legiscan-1
    expect(plan.counts.lsKept).toBe(2); // C on legiscan-1 (Open States lacks C), and the committee row
    expect(plan.osWrites.map((w) => w.billRef)).toEqual([{ lsBillId: 'b1' }, { lsBillId: 'b1' }]);
    expect(plan.counts.after).toBe(4);
    expect(plan.newBills).toHaveLength(0);
  });

  it('lets Open States win a disagreement and lists the LegiScan value', () => {
    const plan = planMerge({
      state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'nay', { yeaCount: 1, nayCount: 1 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 1, nayCount: 1 })],
    });
    expect(plan.disagreements).toEqual([expect.objectContaining({ politicianId: 'A', osVote: 'nay', lsVote: 'yea' })]);
    expect(plan.lsDeletes).toHaveLength(1);
  });

  it('does not pair a loose candidate: holds back the Open States roll call and deletes nothing', () => {
    const plan = planMerge({
      state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'yea', { voteDate: '2025-03-02' })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea')],
    });
    expect(plan.counts.pairedExact).toBe(0);
    expect(plan.flagged).toEqual([expect.objectContaining({ kind: 'date_differs', os: 'ocd-v1', ls: 'legiscan-1' })]);
    expect(plan.heldBackOsRollCalls).toEqual(['ocd-v1']);
    expect(plan.lsDeletes).toHaveLength(0);
    expect(plan.osWrites).toHaveLength(0);
  });

  it('inserts an Open States bill LegiScan lacks and fills only a null sponsor and missing cosponsors', () => {
    const plan = planMerge({
      state: 'OH', ignoreChamber: false,
      osBills: [osBill('ocd-1', 'HB 1', { sponsorId: 'S', cosponsorIds: ['A', 'B'] }), osBill('ocd-2', 'HB 2', { sponsorId: 'S' }), osBill('ocd-3', 'HB 3')],
      lsBills: [lsBill('b1', 'HB 1', { cosponsorIds: ['A'] }), lsBill('b2', 'HB 2', { sponsorId: 'T' })],
      osVotes: [osVote('ocd-v3', 'ocd-3', 'HB 3', 'A', 'yea')], lsVotes: [],
    });
    expect(plan.newBills.map((b) => b.externalId)).toEqual(['ocd-3']);
    expect(plan.sponsorFills).toEqual([{ billId: 'b1', sponsorId: 'S' }]);
    expect(plan.sponsorDiffers).toEqual([{ billId: 'b2', ls: 'T', os: 'S' }]);
    expect(plan.cosponsorAdds).toEqual([['b1', 'B']]);
    expect(plan.osWrites[0].billRef).toEqual({ osExternalId: 'ocd-3' });
  });

  it('refuses a bill key that is not one to one', () => {
    expect(() => planMerge({
      state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1'), lsBill('b2', 'HB 01')],
      osVotes: [], lsVotes: [],
    })).toThrow(/not one to one/);
  });

  it('refuses LegiScan roll calls with no chamber unless told to pair without it', () => {
    const inp = {
      state: 'NV', osBills: [osBill('ocd-1', 'AB 1')], lsBills: [lsBill('b1', 'AB1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'AB 1', 'A', 'yea')],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { voteQuestion: 'Assembly Final Passage' })],
    };
    expect(() => planMerge({ ...inp, ignoreChamber: false })).toThrow(/no chamber/);
    expect(planMerge({ ...inp, ignoreChamber: true }).counts.pairedExact).toBe(1);
  });

  it('never deletes a row another feature marked', () => {
    expect(() => planMerge({
      state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'yea', { yeaCount: 1 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 1, rollCallId: 'rc' })],
    })).toThrow(/refusing to delete/);
  });
});

describe('rebaseOnPriorDeletes (a re-run planned against the original LegiScan rows)', () => {
  // A re-run must plan against what LegiScan held before the first merge (the rows still in the database plus the
  // first run's rollback file). Planned against the rows left over, an Open States roll call paired last time looks
  // unpaired, can be held back, and its rows would no longer match the plan (measured 2026-12-07: UT 2026, 130 roll calls).
  const base = () => {
    const ls = [lsVote('legiscan-1', 'b1', 'A', 'yea'), lsVote('legiscan-1', 'b1', 'B', 'yea'), lsVote('legiscan-1', 'b1', 'C', 'yea'),
      lsVote('legiscan-2', 'b1', 'A', 'yea', { voteDate: '2025-03-05' }), lsVote('legiscan-2', 'b1', 'B', 'yea', { voteDate: '2025-03-05' })];
    const plan = planMerge({
      state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'yea'), osVote('ocd-v1', 'ocd-1', 'HB 1', 'B', 'yea'),
        osVote('ocd-v2', 'ocd-1', 'HB 1', 'A', 'yea', { voteDate: '2025-03-05' }), osVote('ocd-v2', 'ocd-1', 'HB 1', 'B', 'yea', { voteDate: '2025-03-05' })],
      lsVotes: ls,
    });
    return { ls, plan };
  };
  it('deletes only rows still in the database, and counts what is left', () => {
    const { ls, plan } = base();
    expect(plan.lsDeletes).toHaveLength(4); // A, B on both roll calls; C stays
    const prior = new Set([ls[0].id, ls[1].id]); // the first run deleted A and B on legiscan-1
    const r = rebaseOnPriorDeletes(plan, prior);
    expect(r.lsDeletes.sort()).toEqual([ls[3].id, ls[4].id].sort());
    expect(r.counts.lsKept).toBe(1); // C
    expect(r.counts.after).toBe(1 + 4);
    expect(r.priorDeleted).toBe(2);
  });
  it('refuses when a row the first run deleted would now be kept (it would need restoring)', () => {
    const { ls, plan } = base();
    expect(() => rebaseOnPriorDeletes(plan, new Set([ls[2].id]))).toThrow(/restor/);
  });
  it('lists only disagreements on rows still in the database', () => {
    const { ls } = base();
    const plan = planMerge({
      state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'nay', { yeaCount: 1, nayCount: 1 }), osVote('ocd-v1', 'ocd-1', 'HB 1', 'B', 'yea', { yeaCount: 1, nayCount: 1 })],
      lsVotes: [lsVote('legiscan-9', 'b1', 'A', 'yea', { yeaCount: 1, nayCount: 1 }), lsVote('legiscan-9', 'b1', 'B', 'nay', { yeaCount: 1, nayCount: 1 })],
    });
    expect(plan.disagreements).toHaveLength(2);
    const r = rebaseOnPriorDeletes(plan, new Set([plan.disagreements[0].lsRowId]));
    expect(r.disagreements.map((d) => d.politicianId)).toEqual([plan.disagreements[1].politicianId]);
    expect(ls).toBeTruthy();
  });
});
