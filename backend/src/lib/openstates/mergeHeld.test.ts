import { describe, expect, it } from 'vitest';
import type { BillPlan, VotePlan } from './billHistory.js';
import { aliasNumber, keepLegiScan, mergeBillKey, planAddOnly, planAddOnlySponsors, planMerge, planSecondPass, rebaseOnPriorDeletes, sponsorControl, type LsBillRow, type LsVoteRow } from './mergeHeld.js';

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

  it('drops the two-digit year Colorado puts in an Open States bill number, and nothing else', () => {
    expect(mergeBillKey('CO', 'HB 25-1031')).toBe(mergeBillKey('CO', 'HB1031'));
    expect(mergeBillKey('CO', 'SB 25-003')).toBe(mergeBillKey('CO', 'SB3'));
    expect(mergeBillKey('CO', 'HJR 25-1001')).toBe(mergeBillKey('CO', 'HJR1001'));
    expect(aliasNumber('CO', 'HB1031')).toBe('HB1031');
    expect(aliasNumber('WA', 'HB 25-1031')).toBe('HB 25-1031');
  });

  it('reads a Florida Open States number as LegiScan does: chamber letter and number, no type, no special-session letter', () => {
    expect(mergeBillKey('FL', 'HJR 1F')).toBe(mergeBillKey('FL', 'H0001'));
    expect(mergeBillKey('FL', 'SJR 2F')).toBe(mergeBillKey('FL', 'S0002'));
    expect(mergeBillKey('FL', 'HR 8001C')).toBe(mergeBillKey('FL', 'H8001'));
    expect(mergeBillKey('FL', 'SM 6C')).toBe(mergeBillKey('FL', 'S0006'));
    expect(mergeBillKey('FL', 'HB 5001E')).toBe(mergeBillKey('FL', 'H5001'));
    expect(mergeBillKey('FL', 'SB 580')).toBe(mergeBillKey('FL', 'S0580'));
    expect(mergeBillKey('FL', 'HCR 3')).toBe(mergeBillKey('FL', 'H0003'));
    expect(mergeBillKey('FL', 'HB 1F')).not.toBe(mergeBillKey('FL', 'S0001'));
    expect(aliasNumber('FL', 'SPB 7070')).toBe('SPB 7070'); // a proposed bill: no LegiScan twin, left alone
    expect(aliasNumber('FL', 'H0001')).toBe('H1');
    expect(aliasNumber('GA', 'HJR 1F')).toBe('HJR 1F');
    // NC (task 4.x NC): one number series per chamber; LegiScan prints H1 / S12 for every kind (HB 1, HR 778, SJR 12).
    expect(mergeBillKey('NC', 'HB 1')).toBe(mergeBillKey('NC', 'H1'));
    expect(mergeBillKey('NC', 'HR 778')).toBe(mergeBillKey('NC', 'H778'));
    expect(mergeBillKey('NC', 'SJR 12')).toBe(mergeBillKey('NC', 'S12'));
    expect(mergeBillKey('NC', 'HB 1')).not.toBe(mergeBillKey('NC', 'S1'));
  });

  it('drops the EX Open States puts after a Georgia extraordinary-session number, and nothing else', () => {
    // GA 2018_ss and 2020_ss (disk-gaps run, W1): Open States `HR 1EX`, LegiScan `HR1`.
    expect(mergeBillKey('GA', 'HR 1EX')).toBe(mergeBillKey('GA', 'HR1'));
    expect(mergeBillKey('GA', 'HB 5EX')).toBe(mergeBillKey('GA', 'HB5'));
    expect(mergeBillKey('GA', 'SR 7EX')).toBe(mergeBillKey('GA', 'SR7'));
    expect(mergeBillKey('GA', 'HB 5EX')).not.toBe(mergeBillKey('GA', 'HR5'));
    expect(aliasNumber('GA', 'HB 1')).toBe('HB 1');
    expect(aliasNumber('GA', 'HB 1F')).toBe('HB 1F');
    expect(mergeBillKey('OH', 'HB 1EX')).not.toBe(mergeBillKey('OH', 'HB1'));
  });

  it('reads a Virginia LegiScan joint resolution (HJR/SJR) as Open States and LIS write it (HJ/SJ), and nothing else', () => {
    // VA (disk-gaps run, W8): LegiScan `HJR1`, Open States `HJ 1`; HR/SR are another series and stay apart.
    expect(mergeBillKey('VA', 'HJR1')).toBe(mergeBillKey('VA', 'HJ 1'));
    expect(mergeBillKey('VA', 'SJR 22')).toBe(mergeBillKey('VA', 'SJ 22'));
    expect(mergeBillKey('VA', 'HJR1')).not.toBe(mergeBillKey('VA', 'HR 1'));
    expect(mergeBillKey('VA', 'SJR1')).not.toBe(mergeBillKey('VA', 'HJ 1'));
    expect(aliasNumber('VA', 'HB 1')).toBe('HB 1');
    expect(aliasNumber('VA', 'HR 5')).toBe('HR 5');
    expect(mergeBillKey('GA', 'HJR1')).not.toBe(mergeBillKey('GA', 'HJ 1'));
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

/**
 * One roll call listed twice by one source (task 35 item 2, double-count check, 2026-12-07; rollCallCopies.ts).
 * LegiScan: Nevada AB 107, Assembly 2023-03-23, 41-0 = legiscan-1282810 and legiscan-1340013; NELIS lists one. The first
 * merge paired one copy with Open States and kept the other whole, so 27 members held the vote twice.
 * Open States: Ohio 135th, one roll call under three ocd-vote ids; the first merge wrote all three.
 */
describe('planMerge: a roll call one source lists twice', () => {
  const NV = { state: 'NV', ignoreChamber: true, osBills: [osBill('ocd-1', 'AB 107')], lsBills: [lsBill('b1', 'AB107')] };
  const q = { voteQuestion: 'Assembly Final Passage' };
  const twins = () => [lsVote('legiscan-1', 'b1', 'A', 'yea', q), lsVote('legiscan-1', 'b1', 'B', 'yea', q), lsVote('legiscan-1', 'b1', 'C', 'yea', q),
    lsVote('legiscan-2', 'b1', 'A', 'yea', q), lsVote('legiscan-2', 'b1', 'B', 'yea', q), lsVote('legiscan-2', 'b1', 'C', 'yea', q)];
  const osOne = [osVote('ocd-v1', 'ocd-1', 'AB 107', 'A', 'yea', { chamber: null }), osVote('ocd-v1', 'ocd-1', 'AB 107', 'B', 'yea', { chamber: null })];

  it('without a decision, lists the twin whose partner paired: it would double-count', () => {
    const plan = planMerge({ ...NV, osVotes: osOne, lsVotes: twins() });
    expect(plan.copyCandidates).toEqual([{ ids: ['legiscan-1', 'legiscan-2'], undecided: ['legiscan-1|legiscan-2'], doubleCounts: true }]);
    expect(plan.lsCopyDeletes).toEqual([]);
    expect(plan.counts.after).toBe(2 + 1 + 3); // Open States A, B; LegiScan C on the paired copy; the twin whole: the double count
  });

  it('deletes a listed LegiScan copy before pairing, so no twin is kept whole', () => {
    const ls = twins();
    const plan = planMerge({ ...NV, osVotes: osOne, lsVotes: ls, lsCopies: new Map([['legiscan-2', 'legiscan-1']]) });
    expect(plan.lsCopyDeletes.sort()).toEqual(ls.filter((r) => r.externalVoteId === 'legiscan-2').map((r) => r.id).sort());
    expect(plan.counts.pairedExact).toBe(1);
    expect(plan.counts.lsUnpairedRollCalls).toBe(0);
    expect(plan.counts.after).toBe(3); // A, B from Open States; C from LegiScan
    expect(plan.copyCandidates[0].undecided).toEqual([]);
  });

  it('positive control: two real roll calls that agree on every field and both pair stay two (Nevada AB 525, 1st and 2nd reprint)', () => {
    const plan = planMerge({
      ...NV, lsVotes: twins(),
      osVotes: [...osOne, osVote('ocd-v2', 'ocd-1', 'AB 107', 'A', 'yea', { chamber: null }), osVote('ocd-v2', 'ocd-1', 'AB 107', 'B', 'yea', { chamber: null })],
    });
    expect(plan.counts.pairedExact).toBe(2);
    expect(plan.copyCandidates).toEqual([{ ids: ['legiscan-1', 'legiscan-2'], undecided: ['legiscan-1|legiscan-2'], doubleCounts: false }]);
  });

  it('reads two copies as one when only the "RC #" of the question differs (Maine 131st LD 521: RC #89 and RC #90; the legislature lists #89)', () => {
    const ls = [lsVote('legiscan-1', 'b1', 'A', 'yea', { voteQuestion: 'Accept Report RC #89' }), lsVote('legiscan-2', 'b1', 'A', 'yea', { voteQuestion: 'Accept Report RC #90' })];
    const plan = planMerge({ ...NV, osVotes: osOne.slice(0, 1), lsVotes: ls, lsCopies: new Map([['legiscan-2', 'legiscan-1']]) });
    expect(plan.lsCopyDeletes).toEqual([ls[1].id]);
  });

  it('refuses a listed copy that is not the same roll call as the one it names', () => {
    const ls = twins();
    ls[5].position = 'nay';
    expect(() => planMerge({ ...NV, osVotes: osOne, lsVotes: ls, lsCopies: new Map([['legiscan-2', 'legiscan-1']]) })).toThrow(/not the same roll call/);
    expect(() => planMerge({ ...NV, osVotes: osOne, lsVotes: twins(), lsCopies: new Map([['legiscan-9', 'legiscan-1']]) })).toThrow(/does not hold/);
  });

  it('deletes the stored rows of a listed Open States copy, only when the kept roll call is written for the same member', () => {
    const stored = [{ id: 'os-row-1', politicianId: 'A', externalVoteId: 'ocd-v9' }, { id: 'os-row-2', politicianId: 'B', externalVoteId: 'ocd-v9' }, { id: 'os-row-3', politicianId: 'A', externalVoteId: 'ocd-v1' }];
    const plan = planMerge({ ...NV, osVotes: osOne, lsVotes: [], osStored: stored, osCopies: new Map([['ocd-v9', 'ocd-v1']]) });
    expect(plan.osCopyDeletes).toEqual(['os-row-1', 'os-row-2']);
    expect(() => planMerge({ ...NV, osVotes: osOne.slice(0, 1), lsVotes: [], osStored: stored, osCopies: new Map([['ocd-v9', 'ocd-v1']]) }))
      .toThrow(/no row of B on/);
  });

  it('lists a stored Open States row the plan neither writes nor deletes (it would stay beside the plan)', () => {
    const stored = [{ id: 'os-row-1', politicianId: 'A', externalVoteId: 'ocd-v1' }, { id: 'os-row-7', politicianId: 'A', externalVoteId: 'ocd-gone' }];
    const plan = planMerge({ ...NV, osVotes: osOne, lsVotes: [], osStored: stored });
    expect(plan.osStrays.map((r) => r.id)).toEqual(['os-row-7']);
  });

  it('a re-run counts copy rows an earlier run deleted as done', () => {
    const ls = twins();
    const plan = planMerge({ ...NV, osVotes: osOne, lsVotes: ls, lsCopies: new Map([['legiscan-2', 'legiscan-1']]) });
    const prior = new Set([ls[0].id, ls[1].id, ls[3].id]); // A, B replaced on legiscan-1; A of the copy
    const r = rebaseOnPriorDeletes(plan, prior);
    expect(r.lsCopyDeletes.sort()).toEqual([ls[4].id, ls[5].id].sort());
    expect(r.lsDeletes).toEqual([]);
    expect(r.counts.after).toBe(3);
  });
});

describe('planMerge: the full roll call of a "partial" decision pairs with LegiScan\'s incomplete listing', () => {
  // Ohio 135th HB 399, House, 2024-06-26: the journal lists one passage vote, 82-11. LegiScan and an early Open States
  // scrape both hold it as 82-10 (Fowler Arthur's vote missing). The file lists the Open States 82-10 as a partial of
  // the 82-11; LegiScan's 82-10 must then pair with the 82-11, or the full roll call is held back.
  const OH = { state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 399')], lsBills: [lsBill('b1', 'HB399')] };
  const full = [osVote('ocd-full', 'ocd-1', 'HB 399', 'A', 'yea', { yeaCount: 2, nayCount: 1 }), osVote('ocd-full', 'ocd-1', 'HB 399', 'B', 'yea', { yeaCount: 2, nayCount: 1 }),
    osVote('ocd-full', 'ocd-1', 'HB 399', 'C', 'nay', { yeaCount: 2, nayCount: 1 })];
  const lsPart = (bVote = 'yea') => [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 2, nayCount: 0 }), lsVote('legiscan-1', 'b1', 'B', bVote, { yeaCount: 2, nayCount: 0 })];

  it('without the decision the full roll call is held back beside LegiScan\'s (the dry-run refusal, OH 135 2026-12-07)', () => {
    const plan = planMerge({ ...OH, osVotes: full, lsVotes: lsPart() });
    expect(plan.heldBackOsRollCalls).toEqual(['ocd-full']);
    expect(plan.lsDeletes).toEqual([]);
  });

  it('with it, pairs them: LegiScan\'s rows are replaced by the full roll call\'s', () => {
    const ls = lsPart();
    const plan = planMerge({ ...OH, osVotes: full, lsVotes: ls, osPartialKept: new Set(['ocd-full']) });
    expect(plan.heldBackOsRollCalls).toEqual([]);
    expect(plan.lsDeletes.sort()).toEqual(ls.map((r) => r.id).sort());
    expect(plan.counts.pairedPartial).toBe(1);
    expect(plan.counts.after).toBe(3);
  });

  it('does not pair when a member LegiScan names voted differently on the full roll call', () => {
    const plan = planMerge({ ...OH, osVotes: full, lsVotes: lsPart('nay'), osPartialKept: new Set(['ocd-full']) });
    expect(plan.heldBackOsRollCalls).toEqual(['ocd-full']);
    expect(plan.counts.pairedPartial).toBe(0);
  });
});

describe('planAddOnly (people linked to LegiScan after the merge; ADR 0010 § 3a item 5, task 37)', () => {
  // A merged session: legiscan-1 (floor) paired with ocd-v1; legiscan-2 (committee) unpaired, kept whole.
  // A and B were linked at merge time; N is linked after it, so only N's Open States row is stored.
  const world = () => {
    const ls = [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 3 }), lsVote('legiscan-1', 'b1', 'B', 'yea', { yeaCount: 3 }),
      lsVote('legiscan-2', 'b1', 'A', 'yea', { voteQuestion: 'House Committee', voteDate: '2025-02-01', yeaCount: 9 })];
    const osVotes = [osVote('ocd-v1', 'ocd-1', 'HB 1', 'A', 'yea', { yeaCount: 3 }), osVote('ocd-v1', 'ocd-1', 'HB 1', 'N', 'yea', { yeaCount: 3 })];
    const merge = { state: 'OH', ignoreChamber: false, osBills: [osBill('ocd-1', 'HB 1')], lsBills: [lsBill('b1', 'HB 1')], osVotes, lsVotes: ls };
    const first = planMerge(merge);
    const priorDeleted = new Set(first.lsDeletes); // A on legiscan-1
    const osStoredKeys = new Set(first.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`));
    const add = (rc: string, pid: string, o: Partial<LsVoteRow> = {}) => lsVote(rc, 'b1', pid, 'yea', { id: `add:${rc}:${pid}`, ...o });
    return { merge, priorDeleted, osStoredKeys, add };
  };

  it('writes the rows the merge would have kept: a roll call Open States lacks, never one Open States holds for the member', () => {
    const { merge, priorDeleted, osStoredKeys, add } = world();
    const plan = planAddOnly({ ...merge, priorDeleted, osStoredKeys, addRows: [
      add('legiscan-1', 'N', { yeaCount: 3 }), // Open States holds N on the paired roll call: not written
      add('legiscan-2', 'N', { voteQuestion: 'House Committee', voteDate: '2025-02-01', yeaCount: 9 }), // committee: written
    ] });
    expect(plan.adds.map((r) => r.externalVoteId)).toEqual(['legiscan-2']);
    expect(plan.replacedByOs.map((r) => r.externalVoteId)).toEqual(['legiscan-1']);
    expect(plan.perPerson.get('N')).toEqual({ adds: 1, replacedByOs: 1, onPaired: 0, onCopy: 0 });
  });

  it('writes a member Open States leaves out of a paired roll call (the supplement)', () => {
    const { merge, priorDeleted, osStoredKeys, add } = world();
    const plan = planAddOnly({ ...merge, priorDeleted, osStoredKeys, addRows: [add('legiscan-1', 'M', { yeaCount: 3 })] });
    expect(plan.adds).toHaveLength(1);
    expect(plan.counts.addsOnPaired).toBe(1);
  });

  it('reproduces a linked member\'s kept rows when that member is taken out and added back (the control)', () => {
    const { merge, osStoredKeys } = world();
    const kept = merge.lsVotes.filter((r) => r.politicianId === 'A' && r.externalVoteId === 'legiscan-2');
    const aRows = merge.lsVotes.filter((r) => r.politicianId === 'A');
    const plan = planAddOnly({ ...merge, lsVotes: merge.lsVotes.filter((r) => r.politicianId !== 'A'), priorDeleted: new Set(), osStoredKeys,
      addRows: aRows.map((r) => ({ ...r, id: `add:${r.id}` })) });
    expect(plan.adds.map((r) => r.externalVoteId)).toEqual(kept.map((r) => r.externalVoteId));
  });

  // ME 131/132 (task 57, 2026-12-18): roll-call-copies.tsv lists legiscan-3 as a copy of legiscan-2. The merge deleted A's
  // row on the copy; a person linked after it brings a row on each from the dataset.
  const copyWorld = () => {
    const { merge, add } = world();
    const committee = { voteQuestion: 'House Committee', voteDate: '2025-02-01', yeaCount: 9 };
    const m = { ...merge, lsVotes: [...merge.lsVotes, lsVote('legiscan-3', 'b1', 'A', 'yea', committee)], lsCopies: new Map([['legiscan-3', 'legiscan-2']]) };
    const first = planMerge(m);
    expect(first.lsCopyDeletes).toHaveLength(1);
    const priorDeleted = new Set([...first.lsDeletes, ...first.lsCopyDeletes]);
    const osStoredKeys = new Set(first.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`));
    return { m, priorDeleted, osStoredKeys, add, committee };
  };

  it('does not write an added row on a listed copy: the same member\'s row on the roll call it copies stands for it', () => {
    const { m, priorDeleted, osStoredKeys, add, committee } = copyWorld();
    const plan = planAddOnly({ ...m, priorDeleted, osStoredKeys, addRows: [add('legiscan-2', 'N', committee), add('legiscan-3', 'N', committee)] });
    expect(plan.adds.map((r) => r.externalVoteId)).toEqual(['legiscan-2']);
    expect(plan.onCopy.map((r) => r.externalVoteId)).toEqual(['legiscan-3']);
    expect(plan.perPerson.get('N')).toEqual({ adds: 1, replacedByOs: 0, onPaired: 0, onCopy: 1 });
    expect(plan.counts.onCopy).toBe(1);
  });

  it('still refuses an added row on a listed copy when the member has no row on the roll call it copies', () => {
    // planMerge's copy check (same roll call: same voters) refuses before planAddOnly sees it.
    const { m, priorDeleted, osStoredKeys, add, committee } = copyWorld();
    expect(() => planAddOnly({ ...m, priorDeleted, osStoredKeys, addRows: [add('legiscan-3', 'N', committee)] })).toThrow(/legiscan-3 is not the same roll call as legiscan-2/);
  });

  it('refuses a person who already holds LegiScan rows in the session', () => {
    const { merge, priorDeleted, osStoredKeys, add } = world();
    expect(() => planAddOnly({ ...merge, priorDeleted, osStoredKeys, addRows: [add('legiscan-2', 'B')] })).toThrow(/already hold LegiScan rows/);
  });

  it('refuses a session whose merge is not complete, or whose stored Open States rows are not the merge\'s', () => {
    const { merge, priorDeleted, osStoredKeys, add } = world();
    const addRows = [add('legiscan-2', 'N', { voteQuestion: 'House Committee', voteDate: '2025-02-01', yeaCount: 9 })];
    expect(() => planAddOnly({ ...merge, priorDeleted: new Set(), osStoredKeys, addRows })).toThrow(/not complete/);
    expect(() => planAddOnly({ ...merge, priorDeleted, osStoredKeys: new Set([...osStoredKeys].filter((k) => !k.endsWith('|N'))), addRows })).toThrow(/stored Open States rows are not the merge's/);
  });

  it('refuses added rows that would change a decision on rows already held (an Open States roll call newly held back)', () => {
    const { merge, add } = world();
    // ocd-v3 (HB 1, 2025-03-10) has no LegiScan partner, so the merge wrote it whole. A roll call only the added rows hold,
    // a day earlier with other totals, would make the merge hold ocd-v3 back.
    const m2 = { ...merge, osVotes: [...merge.osVotes, osVote('ocd-v3', 'ocd-1', 'HB 1', 'A', 'nay', { voteDate: '2025-03-10', yeaCount: 0, nayCount: 1 })] };
    const first = planMerge(m2);
    const osStoredKeys = new Set(first.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`));
    expect(osStoredKeys.has('ocd-v3|A')).toBe(true);
    expect(() => planAddOnly({ ...m2, priorDeleted: new Set(first.lsDeletes), osStoredKeys,
      addRows: [add('legiscan-9', 'N', { voteDate: '2025-03-09', yeaCount: 5, nayCount: 4 })] })).toThrow(/change the merge's decisions/);
  });
});

describe('planAddOnlySponsors (LegiScan sponsorships for people linked after the merge; task 48)', () => {
  const bills = [
    lsBill('b1', 'HB1', { sponsorId: 'S', cosponsorIds: ['A'] }),
    lsBill('b2', 'HB2', { sponsorId: null, cosponsorIds: [] }),
    lsBill('b3', 'HB3', { sponsorId: 'M', cosponsorIds: [] }),
    lsBill('b4', 'HB4', { sponsorId: null, cosponsorIds: ['N'] }),
  ];
  it('writes a cosponsorship the bill lacks, holds one it has, and keeps the lead out of the cosponsor list', () => {
    const plan = planAddOnlySponsors({ lsBills: bills, cosponsors: [['b1', 'A'], ['b1', 'M'], ['b3', 'M'], ['b2', 'M'], ['b2', 'N']], sponsorFills: [['b2', 'M']] });
    expect(plan.cosponsorAdds).toEqual([['b1', 'M'], ['b2', 'N']]);
    expect(plan.heldCosponsor).toEqual([['b1', 'A']]);
    expect(plan.leadNotCosponsor).toEqual([['b3', 'M'], ['b2', 'M']]);
    expect(plan.sponsorFills).toEqual([['b2', 'M']]);
    expect(plan.perPerson.get('M')).toEqual({ cosponsors: 1, sponsors: 1, held: 0, lead: 2, refused: 0 });
  });
  it('refuses a fill whose person is already a cosponsor, a fill on a bill with a sponsor, and an unknown bill', () => {
    expect(planAddOnlySponsors({ lsBills: bills, cosponsors: [], sponsorFills: [['b4', 'N']] }).fillRefused).toEqual([['b4', 'N']]);
    expect(() => planAddOnlySponsors({ lsBills: bills, cosponsors: [], sponsorFills: [['b1', 'M']] })).toThrow(/never overwrites/);
    expect(() => planAddOnlySponsors({ lsBills: bills, cosponsors: [['bx', 'M']], sponsorFills: [] })).toThrow(/not a LegiScan bill/);
    expect(() => planAddOnlySponsors({ lsBills: bills, cosponsors: [['b2', 'M'], ['b2', 'M']], sponsorFills: [] })).toThrow(/offered twice/);
  });
});

describe('sponsorControl (task 48)', () => {
  const lsBills = [lsBill('b1', 'HB1', { sponsorId: 'C', cosponsorIds: [] }), lsBill('b2', 'HB2', { sponsorId: 'X', cosponsorIds: ['C'] }),
    lsBill('b3', 'HB3', { sponsorId: 'Y', cosponsorIds: ['C'] })];
  const osBills = [osBill('o3', 'HB 3', { cosponsorIds: ['C'] })];
  const billMatch = new Map([['o3', 'b3']]);
  it('reproduces held links from LegiScan plus what Open States added', () => {
    const r = sponsorControl({ pid: 'C', lsBills, osBills, billMatch, lsCosponsors: [['b2', 'C']], lsLeads: [['b1', 'C']] });
    expect(r).toEqual({ heldCo: 2, heldLead: 1, lacking: [], unexplained: [] });
  });
  it('fails on a link neither source names, and on one LegiScan names that is not held', () => {
    const r = sponsorControl({ pid: 'C', lsBills, osBills: [], billMatch, lsCosponsors: [['b2', 'C'], ['b1', 'C']], lsLeads: [] });
    expect(r.lacking).toEqual(['cosponsor b1']);
    expect(r.unexplained).toEqual(['cosponsor b3', 'sponsor b1']);
  });
});

describe('keepLegiScan (§ 3a with every stored LegiScan row kept; 4x TN item 3, Chris 2026-12-09)', () => {
  const base = () => ({ state: 'TN', ignoreChamber: true, osBills: [osBill('ocd-1', 'SB 1'), osBill('ocd-2', 'SB 2')], lsBills: [lsBill('b1', 'SB1')] });

  it('deletes no LegiScan row and writes only the members Open States adds to a paired roll call', () => {
    const inp = { ...base(),
      osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea', { yeaCount: 3 }), osVote('ocd-v1', 'ocd-1', 'SB 1', 'B', 'yea', { yeaCount: 3 }),
        osVote('ocd-v1', 'ocd-1', 'SB 1', 'C', 'yea', { yeaCount: 3 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 3 }), lsVote('legiscan-1', 'b1', 'B', 'yea', { yeaCount: 3 })] };
    const full = planMerge(inp);
    expect(full.lsDeletes).toHaveLength(2); // the usual merge would replace A and B
    const plan = keepLegiScan(full, inp.lsVotes, inp.osVotes);
    expect(plan.lsDeletes).toEqual([]);
    expect(plan.osWrites.map((w) => w.vote.politicianId)).toEqual(['C']);
    expect(plan.keep).toEqual({ heldOnPairedRollCall: 2, sameBillAndDay: 0, openStatesTwin: 0, legiScanUnderOtherBill: 0, billKindLegiScanLacks: 0 });
    expect(plan.counts).toMatchObject({ lsKept: 2, osWritten: 1, after: 3, lsKeptOnPaired: 2 });
  });

  it('keeps the LegiScan value on a disagreement and still lists it', () => {
    const inp = { ...base(),
      osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'nay', { yeaCount: 1, nayCount: 1 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 1, nayCount: 1 })] };
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes);
    expect(plan.disagreements).toEqual([expect.objectContaining({ politicianId: 'A', osVote: 'nay', lsVote: 'yea' })]);
    expect(plan.lsDeletes).toEqual([]);
    expect(plan.osWrites).toEqual([]);
  });

  it('writes a roll call Open States alone holds, but leaves out a member LegiScan holds on the same bill and day (the #2121 guard)', () => {
    const inp = { ...base(),
      osVotes: [
        osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea'), osVote('ocd-v1', 'ocd-1', 'SB 1', 'B', 'yea'), // pairs with legiscan-1
        // a second roll call that day on SB 1 (an amendment), 1-1: LegiScan has none
        osVote('ocd-v2', 'ocd-1', 'SB 1', 'A', 'nay', { yeaCount: 1, nayCount: 1, voteQuestion: 'Amendment 1' }),
        osVote('ocd-v2', 'ocd-1', 'SB 1', 'D', 'yea', { yeaCount: 1, nayCount: 1, voteQuestion: 'Amendment 1' }),
        // a bill LegiScan lacks: no LegiScan row can be on it
        osVote('ocd-v3', 'ocd-2', 'SB 2', 'A', 'yea', { yeaCount: 1 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea'), lsVote('legiscan-1', 'b1', 'B', 'yea')] };
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes);
    expect(plan.osWrites.map((w) => `${w.vote.externalVoteId} ${w.vote.politicianId}`).sort()).toEqual(['ocd-v2 D', 'ocd-v3 A']);
    expect(plan.keep).toEqual({ heldOnPairedRollCall: 2, sameBillAndDay: 1, openStatesTwin: 0, legiScanUnderOtherBill: 0, billKindLegiScanLacks: 0 });
    expect(plan.counts.after).toBe(4);
  });

  it('keeps holding back a loose candidate', () => {
    const inp = { ...base(),
      osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea', { yeaCount: 3 }), osVote('ocd-v1', 'ocd-1', 'SB 1', 'C', 'yea', { yeaCount: 3 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 2 })] };
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes);
    expect(plan.heldBackOsRollCalls).toEqual(['ocd-v1']);
    expect(plan.osWrites).toEqual([]);
  });

  it('leaves out an unpaired Open States roll call with an Open States twin (same bill, day, chamber, tally): TN "Passed" / "Passed (1)"', () => {
    const v = (rc: string, pid: string, q: string) => osVote(rc, 'ocd-1', 'SB 1', pid, 'yea', { yeaCount: 2, voteQuestion: q });
    const inp = { ...base(),
      // ocd-v1 pairs with legiscan-1; ocd-v1b is the dump's second listing of it, with a member LegiScan lacks (X)
      osVotes: [v('ocd-v1', 'A', 'Passed'), v('ocd-v1', 'X', 'Passed'), v('ocd-v1b', 'A', 'Passed (1)'), v('ocd-v1b', 'X', 'Passed (1)'),
        // two listings of a roll call LegiScan lacks on another day: both left out
        osVote('ocd-v2', 'ocd-1', 'SB 1', 'Y', 'yea', { voteDate: '2025-04-01', yeaCount: 1 }), osVote('ocd-v2b', 'ocd-1', 'SB 1', 'Y', 'yea', { voteDate: '2025-04-01', yeaCount: 1 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea'), lsVote('legiscan-1', 'b1', 'B', 'yea')] };
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes);
    // X is written once, on whichever listing paired; the other listing and both unpaired ones are left out
    expect(plan.osWrites.map((w) => w.vote.politicianId)).toEqual(['X']);
    expect(plan.pairs.map(([o]) => o)).toContain(plan.osWrites[0].vote.externalVoteId);
    expect(plan.keep).toMatchObject({ sameBillAndDay: 1, openStatesTwin: 3 });
  });

  it('leaves out an unpaired Open States roll call LegiScan holds under another bill (same day, tally and members: a companion bill)', () => {
    const inp = { ...base(), lsBills: [lsBill('b1', 'SB1'), lsBill('b9', 'HB9')],
      osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea'), osVote('ocd-v1', 'ocd-1', 'SB 1', 'X', 'yea'),
        // another roll call that day, same tally, but A votes otherwise on LegiScan's: not the same roll call, written
        osVote('ocd-v3', 'ocd-2', 'SB 2', 'A', 'nay', { yeaCount: 1, nayCount: 1 }), osVote('ocd-v3', 'ocd-2', 'SB 2', 'X', 'yea', { yeaCount: 1, nayCount: 1 })],
      lsVotes: [lsVote('legiscan-9', 'b9', 'A', 'yea'), lsVote('legiscan-9', 'b9', 'B', 'yea'),
        lsVote('legiscan-8', 'b9', 'A', 'yea', { yeaCount: 1, nayCount: 1 }), lsVote('legiscan-8', 'b9', 'B', 'nay', { yeaCount: 1, nayCount: 1 })] };
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes);
    expect(plan.osWrites.map((w) => `${w.vote.externalVoteId} ${w.vote.politicianId}`).sort()).toEqual(['ocd-v3 A', 'ocd-v3 X']);
    expect(plan.keep.legiScanUnderOtherBill).toBe(2);
  });

  it('refuses a plan that would delete a listed copy (a delete is outside this mode)', () => {
    const inp = { ...base(), lsCopies: new Map([['legiscan-2', 'legiscan-1']]),
      osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea', { yeaCount: 1 })],
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { yeaCount: 1 }), lsVote('legiscan-2', 'b1', 'A', 'yea', { yeaCount: 1 })] };
    expect(() => keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes)).toThrow(/copy/);
  });
});

describe('decided pairs (roll-call-pairs.tsv, read on the record): pair despite totals (9x MS 2026 second pass)', () => {
  // MS 2026: the vote sheet = LegiScan's 45-7; Open States counts 46-7 (a member split in two). Only the record decides the pair.
  const inp = (o: Partial<Parameters<typeof planMerge>[0]> = {}) => ({
    state: 'MS', ignoreChamber: false, osBills: [osBill('ocd-1', 'SB 2838')], lsBills: [lsBill('b1', 'SB2838')],
    osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 2838', 'A', 'yea', { yeaCount: 3 }), osVote('ocd-v1', 'ocd-1', 'SB 2838', 'B', 'yea', { yeaCount: 3 }),
      osVote('ocd-v1', 'ocd-1', 'SB 2838', 'N', 'yea', { yeaCount: 3 })],
    lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea'), lsVote('legiscan-1', 'b1', 'B', 'yea')],
    ...o,
  });

  it('without the file: totals differ, held back (control)', () => {
    const plan = planMerge(inp());
    expect(plan.heldBackOsRollCalls).toEqual(['ocd-v1']);
    expect(plan.osWrites).toEqual([]);
  });

  it('with the file: paired, not flagged, and every Open States vote written with the record\'s (LegiScan\'s) totals', () => {
    const plan = planMerge(inp({ decidedPairs: new Map([['ocd-v1', 'legiscan-1']]) }));
    expect(plan.pairs).toEqual([['ocd-v1', 'legiscan-1']]);
    expect(plan.flagged).toEqual([]);
    expect(plan.heldBackOsRollCalls).toEqual([]);
    expect(plan.counts.pairedDecided).toBe(1);
    expect(plan.osWrites.map((w) => [w.vote.politicianId, w.vote.yeaCount, w.vote.nayCount])).toEqual([['A', 2, 0], ['B', 2, 0], ['N', 2, 0]]);
  });

  it('keep-LegiScan on a decided pair writes only the member LegiScan lacks, with the record\'s totals', () => {
    const i = inp({ decidedPairs: new Map([['ocd-v1', 'legiscan-1']]) });
    const plan = keepLegiScan(planMerge(i), i.lsVotes, i.osVotes);
    expect(plan.osWrites.map((w) => [w.vote.politicianId, w.vote.yeaCount, w.vote.nayCount])).toEqual([['N', 2, 0]]);
    expect(plan.lsDeletes).toEqual([]);
  });

  it('refuses a listed pair on another bill, day or chamber, a roll call the session lacks, and a member the two record differently', () => {
    expect(() => planMerge(inp({ decidedPairs: new Map([['ocd-v1', 'legiscan-9']]) }))).toThrow(/legiscan-9/);
    expect(() => planMerge(inp({ decidedPairs: new Map([['ocd-v1', 'legiscan-1']]),
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { voteDate: '2025-03-02' })] }))).toThrow(/bill, day or chamber/);
    expect(() => planMerge(inp({ decidedPairs: new Map([['ocd-v1', 'legiscan-1']]),
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { voteQuestion: 'Senate Passed' })] }))).toThrow(/bill, day or chamber/);
    expect(() => planMerge(inp({ decidedPairs: new Map([['ocd-v1', 'legiscan-1']]),
      lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'nay'), lsVote('legiscan-1', 'b1', 'B', 'yea')] }))).toThrow(/differently/);
  });

  it('refuses a listed pair when either roll call already paired exactly with another', () => {
    const i = inp({
      osVotes: [...inp().osVotes, osVote('ocd-v2', 'ocd-1', 'SB 2838', 'A', 'yea'), osVote('ocd-v2', 'ocd-1', 'SB 2838', 'B', 'yea')],
      decidedPairs: new Map([['ocd-v1', 'legiscan-1']]) });
    expect(() => planMerge(i)).toThrow(/already paired/);
  });
});

describe('keepLegiScan: a bill kind LegiScan does not hold has no LegiScan companion (MS Senate nominations, SN)', () => {
  // A unanimous confirmation (SN 12) the same day as a unanimous bill vote LegiScan holds (SB 1): same tally, same members.
  const inp = {
    state: 'MS', ignoreChamber: false, osBills: [osBill('ocd-1', 'SB 1'), osBill('ocd-2', 'SN 12')], lsBills: [lsBill('b1', 'SB1')],
    osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea', { chamber: 'upper' }), osVote('ocd-v1', 'ocd-1', 'SB 1', 'B', 'yea', { chamber: 'upper' }),
      osVote('ocd-sn', 'ocd-2', 'SN 12', 'A', 'yea', { chamber: 'upper' }), osVote('ocd-sn', 'ocd-2', 'SN 12', 'B', 'yea', { chamber: 'upper' })],
    lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea', { voteQuestion: 'Senate Passed' })],
  };
  it('without the LegiScan bills: left out as a companion-bill vote (the old rule; control)', () => {
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes);
    expect(plan.osWrites.map((w) => `${w.vote.externalVoteId} ${w.vote.politicianId}`)).toEqual(['ocd-v1 B']);
    expect(plan.keep.legiScanUnderOtherBill).toBe(2);
  });
  it('with the LegiScan bills: written, since LegiScan holds no SN bill in the session', () => {
    const plan = keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes, inp.lsBills);
    expect(plan.osWrites.map((w) => `${w.vote.externalVoteId} ${w.vote.politicianId}`).sort()).toEqual(['ocd-sn A', 'ocd-sn B', 'ocd-v1 B']);
    expect(plan.keep).toMatchObject({ legiScanUnderOtherBill: 0, billKindLegiScanLacks: 2 });
  });
  it('a bill kind LegiScan holds keeps the companion rule', () => {
    const i = { ...inp, lsBills: [lsBill('b1', 'SB1'), lsBill('b9', 'SN9')] };
    const plan = keepLegiScan(planMerge(i), i.lsVotes, i.osVotes, i.lsBills);
    expect(plan.keep).toMatchObject({ legiScanUnderOtherBill: 2, billKindLegiScanLacks: 0 });
  });
});

describe('planSecondPass: a second keep-LegiScan pass writes only what the session does not hold', () => {
  const inp = {
    state: 'MS', ignoreChamber: false, osBills: [osBill('ocd-1', 'SB 1'), osBill('ocd-2', 'SN 12')], lsBills: [lsBill('b1', 'SB1')],
    osVotes: [osVote('ocd-v1', 'ocd-1', 'SB 1', 'A', 'yea'), osVote('ocd-v1', 'ocd-1', 'SB 1', 'N', 'yea'),
      osVote('ocd-sn', 'ocd-2', 'SN 12', 'A', 'yea', { yeaCount: 1, nayCount: 1 }), osVote('ocd-sn', 'ocd-2', 'SN 12', 'N', 'nay', { yeaCount: 1, nayCount: 1 })],
    lsVotes: [lsVote('legiscan-1', 'b1', 'A', 'yea')],
  };
  const kept = () => keepLegiScan(planMerge(inp), inp.lsVotes, inp.osVotes, inp.lsBills);
  const stored = (keys: string[], bills: Array<[string, string]> = [['ocd-2', 'bill-sn']]) => ({ osKeys: new Set(keys), osBills: new Map(bills) });

  it('leaves out every row the first pass stored and writes the rest on the stored bill rows', () => {
    const p = planSecondPass(kept(), stored(['ocd-v1|N']));
    expect(p.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`).sort()).toEqual(['ocd-sn|A', 'ocd-sn|N']);
    expect(p.newBills).toEqual([]);
    expect(p.heldBillIds.get('ocd-2')).toBe('bill-sn');
    expect(p.secondPass).toEqual({ storedOs: 1, alreadyStored: 1, toWrite: 2 });
    expect(p.counts.osWritten).toBe(2);
  });
  it('refuses a stored Open States row the plan does not write (the plan is not the first pass plus additions)', () => {
    expect(() => planSecondPass(kept(), stored(['ocd-v1|N', 'ocd-v1|Z']))).toThrow(/not in the plan/);
  });
  it('refuses a new bill the first pass did not store, and a stored Open States bill the plan lacks', () => {
    expect(() => planSecondPass(kept(), stored([], []))).toThrow(/bill/);
    expect(() => planSecondPass(kept(), stored([], [['ocd-2', 'bill-sn'], ['ocd-9', 'x']]))).toThrow(/bill/);
  });
  it('refuses sponsor fills or cosponsor links (a second pass writes votes only)', () => {
    const p = kept();
    expect(() => planSecondPass({ ...p, sponsorFills: [{ billId: 'b1', sponsorId: 'A' }] }, stored([]))).toThrow(/votes only/);
    expect(() => planSecondPass({ ...p, cosponsorAdds: [['b1', 'A']] }, stored([]))).toThrow(/votes only/);
  });
});
