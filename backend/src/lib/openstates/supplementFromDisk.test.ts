import { describe, expect, it } from 'vitest';
import type { BillPlan, VotePlan } from './billHistory.js';
import { legiscanCarryKey } from '../legiscan/carryOver.js';
import { planWeeklyAddOnly } from '../legiscan/addOnly.js';
import { datasetYearsFit, planSupplement, supplementRows, writeSupplement, type StoredBill, type StoredVote, type SupplementInput } from './supplementFromDisk.js';

// LegiScan side: the disk plan (diskHistory.ts planDiskSession) — bills `legiscan-<id>`, votes `legiscan-<rc>`.
const lsBill = (id: string, number: string, extra: Partial<BillPlan> = {}): BillPlan => ({
  externalId: `legiscan-${id}`, number, title: number, summary: null, rawStatus: '1', statusLabel: 'x', introducedAt: null, passedAt: null,
  signedAt: null, url: null, sponsorId: null, cosponsorIds: [], subjects: [], ...extra,
});
const lsVote = (rc: string, billId: string, number: string, pid: string, position: string, o: Partial<VotePlan> = {}): VotePlan => ({
  politicianId: pid, billExternalId: `legiscan-${billId}`, billNumber: number, chamber: 'lower', externalVoteId: `legiscan-${rc}`,
  voteQuestion: 'House: Third Reading', position, voteDate: '2017-03-01', result: 'passed', yeaCount: 2, nayCount: 0, ...o,
});
// Stored side: the session's rows, read by session_id. Open States rows are fixed.
const sBill = (id: string, number: string, extra: Partial<StoredBill> = {}): StoredBill => ({
  id, externalId: `ocd-bill/${id}`, number, source: 'openstates', sponsorId: null, cosponsorIds: [], ...extra,
});
let n = 0;
const sVote = (rc: string, billId: string, pid: string, position: string, o: Partial<StoredVote> = {}): StoredVote => ({
  id: `row-${++n}`, politicianId: pid, billId, externalVoteId: rc, position, voteDate: '2017-03-01', yeaCount: 2, nayCount: 0,
  voteQuestion: 'House: Passage', source: 'openstates', ...o,
});
const base = (o: Partial<SupplementInput>): SupplementInput => ({
  state: 'GA', ignoreChamber: false, storedBills: [], storedVotes: [], lsBills: [], lsVotes: [], ...o,
});
const keys = (p: ReturnType<typeof planSupplement>) => p.voteAdds.map((v) => `${v.vote.externalVoteId}|${v.vote.politicianId}`).sort();

describe('planSupplement: bills', () => {
  it('pairs a LegiScan bill with the stored bill of its cross-source key and writes its votes on that row', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea')],
    }));
    expect(p.newBills).toEqual([]);
    expect(p.voteAdds).toHaveLength(1);
    expect(p.voteAdds[0].billRef).toEqual({ storedBillId: 'b1' });
  });

  it('inserts a LegiScan bill with no stored twin, and points its votes at it', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1'), lsBill('10', 'HR5')],
      lsVotes: [lsVote('100', '10', 'HR5', 'A', 'yea')],
    }));
    expect(p.newBills.map((b) => b.externalId)).toEqual(['legiscan-10']);
    expect(p.voteAdds[0].billRef).toEqual({ newBill: 'legiscan-10' });
  });

  it('FL: a LegiScan Senate bill with no stored twin that stands for a stored SPB of its number is refused, not inserted', () => {
    // FL 2019: LegiScan files the Senate committee's proposed bill SPB 7104 as S7104 (never filed as SB 7104); Open States
    // holds it as SPB 7104. Inserting S7104 would be a second row of the same measure.
    const p = planSupplement(base({
      state: 'FL', storedBills: [sBill('b1', 'SPB 7104'), sBill('b2', 'SB 7078'), sBill('b3', 'SPB 7078')],
      lsBills: [lsBill('9', 'S7104'), lsBill('10', 'S7078'), lsBill('11', 'S0500')],
    }));
    expect(p.newBills.map((b) => b.externalId)).toEqual(['legiscan-11']);
    expect(p.refusedBills).toEqual([{ externalId: 'legiscan-9', number: 'S7104', reason: 'spb_shadow', stored: 'SPB 7104' }]);
    expect(p.matchedBills).toBe(1);
  });

  it('FL: refuses the session when a bill standing for a stored SPB has a roll call (never guess where its votes go)', () => {
    expect(() => planSupplement(base({
      state: 'FL', storedBills: [sBill('b1', 'SPB 7104')], lsBills: [lsBill('9', 'S7104')],
      lsVotes: [lsVote('100', '9', 'S7104', 'A', 'yea', { voteQuestion: 'Senate: Committee' })],
    }))).toThrow(/SPB 7104/);
  });

  it('a LegiScan bill with no stored twin and no history, titled as a paired bill of the same number, is refused (type_shadow)', () => {
    // PA 2019-2020: LegiScan holds HR 2332 (no history, no status date) with the title and sponsors of HB 2332, which the
    // House referred on 2020-03-05; the House has no HR 2332 of that title. Inserting it would be a second row of HB 2332.
    const t = 'In sales and use tax, further providing for definitions';
    const p = planSupplement(base({
      state: 'PA', storedBills: [sBill('b1', 'HB 2332')],
      lsBills: [lsBill('9', 'HB2332', { title: t, introducedAt: '2020-03-05' }), lsBill('10', 'HR2332', { title: t }),
        lsBill('11', 'HB2752', { title: 'In fireworks', introducedAt: '2018-11-27' }), lsBill('12', 'HR7', { title: 'Other' })],
    }));
    expect(p.refusedBills).toEqual([{ externalId: 'legiscan-10', number: 'HR2332', reason: 'type_shadow', stored: 'HB 2332' }]);
    expect(p.newBills.map((b) => b.externalId)).toEqual(['legiscan-11', 'legiscan-12']);
    expect(p.matchedBills).toBe(1);
  });

  it('a LegiScan-only bill with the summary and introduction date of exactly one paired bill of its type is refused (summary_shadow)', () => {
    // SC 2019-2020: LegiScan holds S1579 (introduced and adopted 2020-02-05) with the summary of S 1079, "Suits and Sneakers
    // Day", adopted that day; scstatehouse.gov holds no S 1579 in session 123. Inserting it would be a second row of S 1079.
    const d = 'A Senate Resolution To Recognize Wednesday, February 5, 2020 As "suits And Sneakers Day"';
    const p = planSupplement(base({
      state: 'SC', storedBills: [sBill('b1', 'S 1079'), sBill('b2', 'H 4975')],
      lsBills: [lsBill('9', 'S1079', { title: 'Suits and Sneakers Day', summary: d, introducedAt: '2020-02-05' }),
        lsBill('10', 'S1579', { title: d, summary: d, introducedAt: '2020-02-05' }),
        lsBill('11', 'H4975', { title: 'Suits and Sneakers Day', summary: d.replace('Senate', 'House'), introducedAt: '2020-02-05' }),
        lsBill('12', 'H5000', { title: 'x', summary: d, introducedAt: '2020-02-05' }),
        lsBill('13', 'S1580', { title: 'y', summary: d, introducedAt: '2020-02-06' }),
        lsBill('14', 'S724', { title: 'Airboats', summary: 'Amend Section 50-21-860', introducedAt: '2019-03-28' })],
    }));
    expect(p.refusedBills).toEqual([{ externalId: 'legiscan-10', number: 'S1579', reason: 'summary_shadow', stored: 'S 1079' }]);
    expect(p.newBills.map((b) => b.externalId).sort()).toEqual(['legiscan-12', 'legiscan-13', 'legiscan-14']);
  });

  it('TN: a bill of an extraordinary session\'s number series is refused with its roll calls (special_series), before any shadow rule', () => {
    // TN 112: LegiScan's General Assembly dataset (1777) also holds the extraordinary sessions' bills, numbered from 7001, 8001
    // and 9001. HJR 7005 (112S1, adopted 2021-01-21) has HJR 54's summary and introduction date, and is a real resolution
    // (capitol.tn.gov): summary_shadow must never see it, and none of these may be written under the regular session.
    const sum = 'Tennessee Farm Bureau Federation, 100th anniversary';
    const p = planSupplement(base({
      state: 'TN', ignoreChamber: true, specials: { seriesFrom: 7000, windows: [] }, storedBills: [sBill('b1', 'HJR 54')],
      lsBills: [lsBill('9', 'HJR0054', { summary: sum, introducedAt: '2021-01-21' }), lsBill('10', 'HJR7005', { summary: sum, introducedAt: '2021-01-21' }),
        lsBill('11', 'SB8001'), lsBill('12', 'HB9050'), lsBill('13', 'HB2932')],
      lsVotes: [lsVote('100', '10', 'HJR7005', 'A', 'yea', { voteDate: '2021-01-25' }), lsVote('100', '10', 'HJR7005', 'B', 'yea', { voteDate: '2021-01-25' }),
        lsVote('101', '13', 'HB2932', 'A', 'yea', { voteDate: '2022-03-01' })],
    }));
    expect(p.refusedBills).toEqual([
      { externalId: 'legiscan-10', number: 'HJR7005', reason: 'special_series', stored: 'number 7000 or above: an extraordinary session\'s' },
      { externalId: 'legiscan-11', number: 'SB8001', reason: 'special_series', stored: 'number 7000 or above: an extraordinary session\'s' },
      { externalId: 'legiscan-12', number: 'HB9050', reason: 'special_series', stored: 'number 7000 or above: an extraordinary session\'s' },
    ]);
    expect(p.newBills.map((b) => b.externalId)).toEqual(['legiscan-13']);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'special_series' });
    expect(keys(p)).toEqual(['legiscan-101|A']);
    expect(p.counts.refusedVotes).toBe(2);
    expect(p.counts.byDecision.special_series).toBe(1);
    // Without the input (another state, or the rule off) the session is refused as before: HJR7005 is a summary_shadow with a roll call.
    expect(() => planSupplement(base({ state: 'TN', ignoreChamber: true, storedBills: [sBill('b1', 'HJR 54')],
      lsBills: [lsBill('9', 'HJR0054', { summary: sum, introducedAt: '2021-01-21' }), lsBill('10', 'HJR7005', { summary: sum, introducedAt: '2021-01-21' })],
      lsVotes: [lsVote('100', '10', 'HJR7005', 'A', 'yea', { voteDate: '2021-01-25' })] }))).toThrow(/HJR7005 stands for the stored HJR 54/);
    const off = planSupplement(base({ state: 'TN', ignoreChamber: true, specials: { seriesFrom: 7000, windows: [] }, disable: new Set(['special_series']),
      lsBills: [lsBill('11', 'SB8001')], lsVotes: [lsVote('102', '11', 'SB8001', 'A', 'yea')] }));
    expect(off.newBills.map((b) => b.externalId)).toEqual(['legiscan-11']);
    expect(keys(off)).toEqual(['legiscan-102|A']);
  });

  it('TN: a roll call on a regular-numbered bill dated inside a held special session\'s dates is refused (special_window)', () => {
    // TN 111: LegiScan files 15 roll calls of 2020-08-12 (the Second Extraordinary Session, 2020-08-11..12) under SB 1, SB 2
    // and SB 5. Open States' 111 leaves its copies out by date and 111S2 holds them: written here they would count twice.
    const w = { seriesFrom: 7000, windows: [{ session: '111S2', start: '2020-08-11', end: '2020-08-12' }] };
    const inp = base({
      state: 'TN', ignoreChamber: true, specials: w, storedBills: [sBill('b1', 'SB 5')],
      lsBills: [lsBill('9', 'SB0005')],
      lsVotes: [lsVote('100', '9', 'SB0005', 'A', 'yea', { voteDate: '2020-08-12' }), lsVote('101', '9', 'SB0005', 'A', 'yea', { voteDate: '2020-08-10' }),
        lsVote('102', '9', 'SB0005', 'B', 'nay', { voteDate: '2020-08-11' }), lsVote('103', '9', 'SB0005', 'A', 'yea', { voteDate: '2020-08-13' })],
    });
    const p = planSupplement(inp);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'special_window', against: '111S2' });
    expect(p.rollCalls.get('legiscan-102')).toEqual({ decision: 'special_window', against: '111S2' });
    expect(keys(p)).toEqual(['legiscan-101|A', 'legiscan-103|A']);
    expect(p.counts.byDecision.special_window).toBe(2);
    const off = planSupplement({ ...inp, disable: new Set(['special_window']) });
    expect(keys(off)).toEqual(['legiscan-100|A', 'legiscan-101|A', 'legiscan-102|B', 'legiscan-103|A']);
  });

  it('TN (TERM_DATED_STATES): a roll call dated before the session\'s first year or after its last day is refused (outside_term)', () => {
    // TN 111: LegiScan files HB 1490's 2018-02-12 roll call (the 110th's) and SB 280's of 2015-03-31 (the 109th's) under the
    // 111th's bills of those numbers, as the Open States dump does (billHistory.ts termVerdict leaves its copies out).
    const inp = base({
      state: 'TN', ignoreChamber: true, term: { start: '2019-01-08', end: '2020-06-19' }, storedBills: [sBill('b1', 'HB 1490')],
      lsBills: [lsBill('9', 'HB1490')],
      lsVotes: [lsVote('100', '9', 'HB1490', 'A', 'yea', { voteDate: '2018-02-12' }), lsVote('101', '9', 'HB1490', 'A', 'yea', { voteDate: '2019-01-02' }),
        lsVote('102', '9', 'HB1490', 'A', 'yea', { voteDate: '2020-06-19' }), lsVote('103', '9', 'HB1490', 'A', 'yea', { voteDate: '2020-06-20' })],
    });
    const p = planSupplement(inp);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'outside_term' });
    expect(p.rollCalls.get('legiscan-103')).toEqual({ decision: 'outside_term' });
    // The year, not the day, opens the term (termVerdict): 2019-01-02 is the 111th's prefiling year.
    expect(keys(p)).toEqual(['legiscan-101|A', 'legiscan-102|A']);
    expect(p.counts.byDecision.outside_term).toBe(2);
    expect(keys(planSupplement({ ...inp, disable: new Set(['outside_term']) }))).toHaveLength(4);
    expect(keys(planSupplement({ ...inp, term: undefined }))).toHaveLength(4);
  });

  it('pairedOnly: a roll call no stored roll call pairs is refused (unpaired), members missing on a paired one are still written', () => {
    // TN 111/112: 8 of the 16 roll calls the supplement would write whole are not votes on the bill LegiScan files them under
    // (capitol.tn.gov bill histories: consent-calendar votes on resolutions objected off the calendar, House votes on the
    // substituted Senate companion). A pair with Open States (same bill, day, totals, members agreeing) vouches for the bill.
    const inp = base({
      storedBills: [sBill('b1', 'HB 1'), sBill('b2', 'HB 2')],
      storedVotes: [sVote('os-1', 'b1', 'A', 'yea')],
      lsBills: [lsBill('9', 'HB1'), lsBill('10', 'HB2')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('100', '9', 'HB1', 'B', 'yea'), lsVote('101', '10', 'HB2', 'A', 'yea', { yeaCount: 1 })],
      pairedOnly: true,
    });
    const p = planSupplement(inp);
    expect(p.rollCalls.get('legiscan-101')).toEqual({ decision: 'unpaired' });
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('supplement');
    expect(keys(p)).toEqual(['legiscan-100|B']);
    expect(p.counts.byDecision.unpaired).toBe(1);
    expect(keys(planSupplement({ ...inp, pairedOnly: false }))).toEqual(['legiscan-100|B', 'legiscan-101|A']);
  });

  it('a LegiScan-only bill introduced before the session\'s first year is refused with its roll calls (prior_session)', () => {
    // VA 2017: LegiScan's 2017 dataset carries 242 bills of the 2016 session (introduced 2015-2016, every roll call 2016);
    // Virginia numbers the biennium's bills in one series, so they pair nothing. They are the 2016 session's, not 2017's.
    const p = planSupplement(base({
      state: 'VA', firstYear: 2017, storedBills: [sBill('b1', 'HB 1500')],
      // HB 1500 was prefiled 2016-11-21 (the session's own prefiling); HB 2602, prefiled after it, is this session's too.
      lsBills: [lsBill('9', 'HB1500', { introducedAt: '2016-11-21' }), lsBill('10', 'HB102', { introducedAt: '2015-12-14' }),
        lsBill('11', 'HB2600', { introducedAt: '2017-02-01' }), lsBill('12', 'HB2601'), lsBill('13', 'HB2602', { introducedAt: '2016-12-05' })],
      lsVotes: [lsVote('100', '10', 'HB102', 'A', 'yea', { voteDate: '2016-02-01' }), lsVote('100', '10', 'HB102', 'B', 'nay', { voteDate: '2016-02-01' }),
        lsVote('101', '11', 'HB2600', 'A', 'yea', { voteDate: '2017-02-02' })],
    }));
    expect(p.refusedBills).toEqual([{ externalId: 'legiscan-10', number: 'HB102', reason: 'prior_session', stored: 'introduced 2015-12-14' }]);
    expect(p.newBills.map((b) => b.externalId).sort()).toEqual(['legiscan-11', 'legiscan-12', 'legiscan-13']);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'prior_session' });
    expect(keys(p)).toEqual(['legiscan-101|A']);
    expect(p.counts.refusedVotes).toBe(2);
    // Without firstYear (or with the rule off, control only) the bill is inserted and its roll call written.
    // A bill introduced before the first year but after the earliest paired bill's introduction (prefiled) is kept.
    const pre = planSupplement(base({
      state: 'VA', firstYear: 2017, storedBills: [sBill('b1', 'HB 1500')],
      lsBills: [lsBill('9', 'HB1500', { introducedAt: '2016-11-21' }), lsBill('13', 'HB2602', { introducedAt: '2016-11-20' })],
    }));
    expect(pre.refusedBills.map((b) => b.externalId)).toEqual(['legiscan-13']);
    const off = planSupplement(base({
      state: 'VA', firstYear: 2017, disable: new Set(['prior_session']),
      lsBills: [lsBill('10', 'HB102', { introducedAt: '2015-12-14' })], lsVotes: [lsVote('100', '10', 'HB102', 'A', 'yea', { voteDate: '2016-02-01' })],
    }));
    expect(off.newBills.map((b) => b.externalId)).toEqual(['legiscan-10']);
    expect(keys(off)).toEqual(['legiscan-100|A']);
  });

  it('refuses the session when a key is not one to one', () => {
    expect(() => planSupplement(base({
      storedBills: [sBill('b1', 'HB 1'), sBill('b2', 'HB 0001')], lsBills: [lsBill('9', 'HB1')],
    }))).toThrow(/not one to one/);
  });

  it('fills a null sponsor, adds missing cosponsors, never overwrites a sponsor, and lists a different one', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1', { cosponsorIds: ['C'] }), sBill('b2', 'HB 2', { sponsorId: 'X' })],
      lsBills: [lsBill('9', 'HB1', { sponsorId: 'S', cosponsorIds: ['C', 'D'] }), lsBill('10', 'HB2', { sponsorId: 'Y' })],
    }));
    expect(p.sponsors.sponsorFills).toEqual([['b1', 'S']]);
    expect(p.sponsors.cosponsorAdds).toEqual([['b1', 'D']]);
    expect(p.sponsorDiffers).toEqual([{ billId: 'b2', stored: 'X', legiscan: 'Y' }]);
  });
});

describe('planSupplement: roll calls', () => {
  it('on an exactly paired roll call writes only members Open States lacks; Open States wins a disagreement', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea'), sVote('ocd-vote/1', 'b1', 'B', 'yea')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('100', '9', 'HB1', 'B', 'nay'), lsVote('100', '9', 'HB1', 'C', 'absent')],
    }));
    expect(keys(p)).toEqual(['legiscan-100|C']);
    expect(p.counts.osHolds).toBe(2);
    expect(p.disagreements).toEqual([expect.objectContaining({ politicianId: 'B', osVote: 'yea', lsVote: 'nay', osRollCall: 'ocd-vote/1', lsRollCall: 'legiscan-100' })]);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/1' });
  });

  it('VA: pairs on LIS\'s action text before totals, so a same-tally roll call of another action is not a pair', () => {
    // VA 2022 HB 1060 2022-02-03 (LIS HV0406 block vote, Hope not voting; HV0441 Passage #2). Open States' totals leave out the
    // Speaker. On totals alone LegiScan's block vote paired Open States' Passage #2: Hope "disagreed", and LegiScan members
    // missing from Passage #2 but held on the block vote were added beside their own row (2022: 98 member votes twice).
    const q1 = 'House: VOTE: Block Vote Passage (99-Y 0-N)', q2 = 'House: VOTE: Passage #2 (100-Y 0-N)';
    const inp = base({
      state: 'VA', storedBills: [sBill('b1', 'HB 1060')], lsBills: [lsBill('9', 'HB1060')],
      storedVotes: [sVote('ocd-vote/block', 'b1', 'H', 'not_voting', { yeaCount: 98, voteQuestion: q1 }), sVote('ocd-vote/block', 'b1', 'D', 'yea', { yeaCount: 98, voteQuestion: q1 }),
        sVote('ocd-vote/pass2', 'b1', 'H', 'yea', { yeaCount: 99, voteQuestion: q2 })],
      lsVotes: [lsVote('100', '9', 'HB1060', 'H', 'absent', { yeaCount: 99, voteQuestion: q1 }), lsVote('100', '9', 'HB1060', 'D', 'yea', { yeaCount: 99, voteQuestion: q1 }),
        lsVote('100', '9', 'HB1060', 'R', 'yea', { yeaCount: 99, voteQuestion: q1 }), lsVote('101', '9', 'HB1060', 'H', 'yea', { yeaCount: 100, voteQuestion: q2 })],
    });
    const p = planSupplement(inp);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/block' });
    expect(p.rollCalls.get('legiscan-101')).toEqual({ decision: 'supplement', against: 'ocd-vote/pass2' });
    expect(p.disagreements).toEqual([]);
    expect(keys(p)).toEqual(['legiscan-100|R']);
    // Another state pairs on totals as before (the old pairing: D added beside its own block-vote row).
    expect(keys(planSupplement({ ...inp, state: 'GA' }))).toContain('legiscan-100|D');
  });

  it('VA 2017-2019: Open States\' question has no tally, so the core text pairs first; nothing is added beside the true twin', () => {
    // VA 2019 SJ 292 2019-01-21 (Senate): Open States "Engrossment reconsidered by Senate" (SV0109) and "Agreed to by Senate"
    // (SV0112), both 38-0 with no tally in the text. On totals alone LegiScan's "Agreed to by Senate (38-Y 0-N)" paired the
    // engrossment roll call (ids sort first), and its member Open States lacked there was written beside her own row on the
    // true twin (CA_0692 deleted 120 such rows).
    const eng = 'Senate: Engrossment reconsidered by Senate', agr = 'Senate: Agreed to by Senate';
    const sen = { chamber: 'upper' as const, yeaCount: 38 };
    const inp = base({
      state: 'VA', storedBills: [sBill('b1', 'SJ 292')], lsBills: [lsBill('9', 'SJR292')],
      storedVotes: [sVote('ocd-vote/a-eng', 'b1', 'P', 'yea', { ...sen, voteQuestion: eng }),
        sVote('ocd-vote/b-agr', 'b1', 'P', 'yea', { ...sen, voteQuestion: agr }), sVote('ocd-vote/b-agr', 'b1', 'M', 'not_voting', { ...sen, voteQuestion: agr })],
      lsVotes: [lsVote('100', '9', 'SJR292', 'P', 'yea', { ...sen, voteQuestion: `${agr} (38-Y 0-N)` }), lsVote('100', '9', 'SJR292', 'M', 'absent', { ...sen, voteQuestion: `${agr} (38-Y 0-N)` })],
    });
    const p = planSupplement(inp);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/b-agr' });
    expect(keys(p)).toEqual([]);
  });

  it('VA: a member who already holds a row of the same core text on that bill and day is not written again (core_held)', () => {
    // VA 2019 SB 1468 2019-01-16: McClellan holds LegiScan's "Reported from Transportation with amendment (10-Y 0-N)";
    // LegiScan's other roll call of that vote reads "with amendments". Writing her row on it would count her vote twice.
    const q = 'Senate: Reported from Transportation with amendments (10-Y 0-N)';
    const inp = base({
      state: 'VA', storedBills: [sBill('b1', 'SB 1468')], lsBills: [lsBill('9', 'SB1468')],
      storedVotes: [sVote('legiscan-50', 'b1', 'M', 'yea', { source: 'legiscan', voteQuestion: 'Senate: Reported from Transportation with amendment (10-Y 0-N)' })],
      lsVotes: [lsVote('100', '9', 'SB1468', 'M', 'yea', { chamber: 'upper', voteQuestion: q }), lsVote('100', '9', 'SB1468', 'N', 'yea', { chamber: 'upper', voteQuestion: q })],
    });
    expect(keys(planSupplement(inp))).toEqual(['legiscan-100|N']);
    expect(planSupplement(inp).counts.coreHeld).toBe(1);
    // Another day, or another action, is another vote.
    expect(keys(planSupplement({ ...inp, storedVotes: [{ ...inp.storedVotes[0], voteDate: '2017-03-02' }] }))).toEqual(['legiscan-100|M', 'legiscan-100|N']);
    expect(keys(planSupplement({ ...inp, storedVotes: [{ ...inp.storedVotes[0], voteQuestion: 'Senate: Passed Senate (10-Y 0-N)' }] }))).toEqual(['legiscan-100|M', 'legiscan-100|N']);
    // Outside ACTION_TEXT_STATES the rule does not run.
    expect(keys(planSupplement({ ...inp, state: 'GA' }))).toEqual(['legiscan-100|M', 'legiscan-100|N']);
  });

  it('VA: a real difference on a text pair is still listed (control: the text pass does not hide disagreements)', () => {
    const q = 'House: VOTE: Passage (51-Y 49-N)';
    const p = planSupplement(base({
      state: 'VA', storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { yeaCount: 50, nayCount: 49, voteQuestion: q })],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'nay', { yeaCount: 51, nayCount: 49, voteQuestion: q }), lsVote('100', '9', 'HB1', 'B', 'yea', { yeaCount: 51, nayCount: 49, voteQuestion: q })],
    }));
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/1' });
    expect(p.disagreements).toEqual([expect.objectContaining({ politicianId: 'A', osVote: 'yea', lsVote: 'nay' })]);
    expect(keys(p)).toEqual(['legiscan-100|B']);
  });

  it('refuses the members missing on a paired roll call where two or more members disagree (os_disagree), and lists them', () => {
    // TX 86th, SB 21 2019-04-09 (Senate, 20-11): one bill, one day, several roll calls with the same tally. The Open States
    // roll call paired with LegiScan's "Read 3rd time", yet 9 of its 15 members hold the opposite value: its values are
    // those of another LegiScan roll call that day. Adding LegiScan's other members to it would mix two roll calls.
    const inp = base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea'), sVote('ocd-vote/1', 'b1', 'B', 'yea')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'nay'), lsVote('100', '9', 'HB1', 'B', 'nay'), lsVote('100', '9', 'HB1', 'C', 'yea')],
    });
    const p = planSupplement(inp);
    expect(keys(p)).toEqual([]);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'os_disagree', against: 'ocd-vote/1' });
    expect(p.disagreements.map((d) => d.politicianId).sort()).toEqual(['A', 'B']);
    expect(p.counts.byDecision.os_disagree).toBe(1);
    expect(p.counts.refusedVotes).toBe(1);
    const off = planSupplement({ ...inp, disable: new Set(['os_disagree']) });
    expect(keys(off)).toEqual(['legiscan-100|C']);
    expect(off.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/1' });
  });

  describe('storedTotalsUnknown (KY 2020RS-2024RS: every stored Open States roll call is 0-0)', () => {
    const zero = { yeaCount: 0, nayCount: 0 };
    const inp = (o: Partial<SupplementInput> = {}) => base({
      state: 'KY', storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', zero), sVote('ocd-vote/1', 'b1', 'B', 'nay', zero)],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea', { yeaCount: 2, nayCount: 1 }), lsVote('100', '9', 'HB1', 'B', 'nay', { yeaCount: 2, nayCount: 1 }),
        lsVote('100', '9', 'HB1', 'C', 'yea', { yeaCount: 2, nayCount: 1 })],
      ...o,
    });

    it('without the flag a 0-0 stored roll call refuses LegiScan\'s (os_loose), as before', () => {
      const p = planSupplement(inp());
      expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'os_loose', against: 'ocd-vote/1' });
      expect(keys(p)).toEqual([]);
    });

    it('with the flag pairs it on agreeing members and writes only the member Open States lacks', () => {
      const p = planSupplement(inp({ storedTotalsUnknown: true }));
      expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/1', by: 'members' });
      expect(keys(p)).toEqual(['legiscan-100|C']);
      expect(p.counts.pairedByMembers).toBe(1);
      expect(p.counts.osHolds).toBe(2);
    });

    it('with the flag still refuses on one member disagreement (os_loose, nothing written)', () => {
      const p = planSupplement(inp({ storedTotalsUnknown: true, storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', zero), sVote('ocd-vote/1', 'b1', 'B', 'yea', zero)] }));
      expect(p.rollCalls.get('legiscan-100')?.decision).toBe('os_loose');
      expect(keys(p)).toEqual([]);
    });

    it('with the flag a stored roll call with real totals still goes through the exact pass only', () => {
      const p = planSupplement(inp({ storedTotalsUnknown: true, storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { yeaCount: 9, nayCount: 1 }), sVote('ocd-vote/1', 'b1', 'B', 'nay', { yeaCount: 9, nayCount: 1 })] }));
      expect(p.rollCalls.get('legiscan-100')?.decision).toBe('os_loose');
      expect(p.counts.pairedByMembers).toBe(0);
    });

    it('with the flag uses lsListed: a stored voter LegiScan lists with no trusted id fits only within that slack', () => {
      const three = [sVote('ocd-vote/1', 'b1', 'A', 'yea', zero), sVote('ocd-vote/1', 'b1', 'B', 'nay', zero), sVote('ocd-vote/1', 'b1', 'D', 'yea', zero)];
      const ls = (y: number) => ['A', 'B', 'C'].map((pid, i) => lsVote('100', '9', 'HB1', pid, i === 1 ? 'nay' : 'yea', { yeaCount: y, nayCount: 1 }));
      expect(planSupplement(inp({ storedTotalsUnknown: true, storedVotes: three, lsVotes: ls(3) })).rollCalls.get('legiscan-100')?.decision).toBe('os_loose');
      const p = planSupplement(inp({ storedTotalsUnknown: true, storedVotes: three, lsVotes: ls(3), lsListed: new Map([['legiscan-100', 4]]) }));
      expect(p.rollCalls.get('legiscan-100')?.decision).toBe('supplement');
      expect(keys(p)).toEqual(['legiscan-100|C']);
    });

    it('with decidedPairs (roll-call-pairs.tsv) pairs a same-day group the members cannot separate, as the record says', () => {
      // KY 2021RS SR 101: RSN# 1854 and RSN# 1917 the same day, same members, both 38-0 (here A yea, C yea).
      const two = [sVote('ocd-vote/1', 'b1', 'A', 'yea', zero), sVote('ocd-vote/2', 'b1', 'A', 'yea', zero)];
      const ls2 = ['100', '101'].flatMap((rc) => ['A', 'C'].map((pid) => lsVote(rc, '9', 'HB1', pid, 'yea', { voteQuestion: `House: Third Reading RCS# ${rc}` })));
      const off = planSupplement(inp({ storedTotalsUnknown: true, storedVotes: two, lsVotes: ls2 }));
      expect(off.rollCalls.get('legiscan-100')?.decision).toBe('os_loose');
      expect(keys(off)).toEqual([]);
      const p = planSupplement(inp({ storedTotalsUnknown: true, storedVotes: two, lsVotes: ls2,
        decidedPairs: new Map([['ocd-vote/1', 'legiscan-101'], ['ocd-vote/2', 'legiscan-100']]) }));
      expect(p.rollCalls.get('legiscan-101')).toEqual({ decision: 'supplement', against: 'ocd-vote/1', by: 'members' });
      expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'supplement', against: 'ocd-vote/2', by: 'members' });
      expect(keys(p)).toEqual(['legiscan-100|C', 'legiscan-101|C']);
    });
  });

  it('writes a roll call whole when Open States holds none on its bill within 3 days', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { voteDate: '2017-02-01' })],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(keys(p)).toEqual(['legiscan-100|A', 'legiscan-100|B']);
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('write');
  });

  it('refuses a loose candidate: same totals within 3 days', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { voteDate: '2017-03-02' })],
      lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(keys(p)).toEqual([]);
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'os_loose', against: 'ocd-vote/1' });
  });

  it('refuses a loose candidate: same date, other totals', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { yeaCount: 3 })],
      lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('os_loose');
  });

  it('refuses an unpaired roll call within 3 days of an unpaired Open States roll call on the same bill', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { voteDate: '2017-03-03', yeaCount: 5 })],
      lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'os_near', against: 'ocd-vote/1' });
  });

  it('an Open States roll call paired with another LegiScan roll call does not hold a neighbour back', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('101', '9', 'HB1', 'B', 'yea', { voteDate: '2017-03-02', yeaCount: 9 })],
    }));
    expect(p.rollCalls.get('legiscan-101')?.decision).toBe('write');
  });

  it('pairs on the chamber the stored question names; another chamber is not a pair', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea', { voteQuestion: 'Senate/ passed' })],
      lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('write');
  });

  it('refuses a LegiScan roll call with no chamber unless run without the chamber', () => {
    const inp = base({ storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')], lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea', { voteQuestion: 'Third Reading' })] });
    expect(() => planSupplement(inp)).toThrow(/no chamber/);
    expect(planSupplement({ ...inp, ignoreChamber: true }).rollCalls.get('legiscan-100')?.decision).toBe('write');
  });

  it('refuses a roll call with no date', () => {
    const p = planSupplement(base({ lsBills: [lsBill('9', 'HB1')], lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea', { voteDate: null })] }));
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('no_date');
    expect(keys(p)).toEqual([]);
  });

  it('refuses a roll call roll-call-copies.tsv lists as a copy', () => {
    const p = planSupplement(base({
      lsBills: [lsBill('9', 'HB1')], lsCopies: new Set(['legiscan-100']),
      lsVotes: [lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('listed_copy');
  });

  it('refuses both of two LegiScan twins (same bill, date, chamber, totals, question) unless the file decides them real', () => {
    const twins = [lsVote('100', '9', 'HB1', 'B', 'yea', { voteQuestion: 'House: Third Reading RC#12' }), lsVote('101', '9', 'HB1', 'B', 'yea', { voteQuestion: 'House: Third Reading RC#13' })];
    const p = planSupplement(base({ lsBills: [lsBill('9', 'HB1')], lsVotes: twins }));
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'ls_twin', against: 'legiscan-101' });
    expect(p.rollCalls.get('legiscan-101')?.decision).toBe('ls_twin');
    const real = planSupplement(base({ lsBills: [lsBill('9', 'HB1')], lsVotes: twins, lsReal: new Set(['legiscan-100|legiscan-101', 'legiscan-101|legiscan-100']) }));
    expect(keys(real)).toEqual(['legiscan-100|B', 'legiscan-101|B']);
  });

  it('does not write a row the session already holds (a re-run), and a stored LegiScan row is never treated as Open States', () => {
    const p = planSupplement(base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('legiscan-100', 'b1', 'A', 'yea', { source: 'legiscan', voteQuestion: 'House: Third Reading' })],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(keys(p)).toEqual(['legiscan-100|B']);
    expect(p.counts.held).toBe(1);
    expect(p.rollCalls.get('legiscan-100')?.decision).toBe('write');
  });

  it('VA folded special (foldedFrom): a roll call dated before the special began is the regular session\'s (before_special)', () => {
    // VA 2021 Special Session I (LegiScan 1828) began 2021-02-10. Open States folds its bills and roll calls into "2021";
    // LegiScan keeps it apart and repeats 2,687 of the regular session's roll calls (2021-01..02-09) under new ids. Those
    // are LegiScan 1759's (already supplemented): only the special's own roll calls may be offered.
    const inp = base({
      state: 'VA', storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea', { voteDate: '2021-02-09' }), lsVote('101', '9', 'HB1', 'A', 'yea', { voteDate: '2021-02-10' })],
    });
    expect(keys(planSupplement(inp))).toEqual(['legiscan-100|A', 'legiscan-101|A']);
    const p = planSupplement({ ...inp, foldedFrom: '2021-02-10' });
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'before_special' });
    expect(keys(p)).toEqual(['legiscan-101|A']);
  });

  it('stored rows of a wrong_bill roll call (dropped from the disk plan) are listed apart, not as rows the plan does not name', () => {
    const inp = base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [
        sVote('legiscan-100', 'b1', 'A', 'yea', { source: 'legiscan', voteQuestion: 'House: Third Reading' }),
        sVote('legiscan-200', 'b1', 'A', 'nay', { source: 'legiscan', voteQuestion: 'House: Third Reading' }),
        sVote('legiscan-300', 'b1', 'B', 'nay', { source: 'legiscan', voteQuestion: 'House: Third Reading' }),
      ],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea')],
    });
    expect(planSupplement(inp).storedLsNotPlanned.sort()).toEqual(['legiscan-200|A', 'legiscan-300|B']);
    const p = planSupplement({ ...inp, wrongBill: new Set(['legiscan-200']) });
    expect(p.storedLsNotPlanned).toEqual(['legiscan-300|B']);
    expect(p.storedLsWrongBill).toEqual(['legiscan-200|A']);
    expect(planSupplement(inp).storedLsWrongBill).toEqual([]);
  });

  it('leaves out a carry-over repeat of the same member', () => {
    const carry = { sessionStartYear: 2018, held: new Set([`A|${legiscanCarryKey('HB1', '2017-03-01', 'House: Third Reading', 2, 0)}`]) };
    const p = planSupplement(base({
      lsBills: [lsBill('9', 'HB1')], carry,
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('100', '9', 'HB1', 'B', 'yea')],
    }));
    expect(keys(p)).toEqual(['legiscan-100|B']);
    expect(p.counts.carryRepeat).toBe(1);
  });

  it('VA --carry-over: a roll call dated before the session\'s first year is the first year\'s and is refused whole (prior_session)', () => {
    // VA 2023: 231 roll calls dated 2022 repeat 2022's; 14 of their 2022 twins were refused os_loose there, so Open States holds
    // them with other totals or dates and the member filter cannot see them. They are the 2022 session's: never written here.
    const p = planSupplement(base({
      state: 'VA', firstYear: 2023, refuseBeforeFirstYear: true, lsBills: [lsBill('9', 'HB1')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea', { voteDate: '2022-02-03' }), lsVote('101', '9', 'HB1', 'A', 'yea', { voteDate: '2023-01-20' })],
    }));
    expect(p.rollCalls.get('legiscan-100')).toEqual({ decision: 'prior_session' });
    expect(keys(p)).toEqual(['legiscan-101|A']);
    const without = planSupplement(base({
      state: 'VA', firstYear: 2023, lsBills: [lsBill('9', 'HB1')], lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea', { voteDate: '2022-02-03' })],
    }));
    expect(keys(without)).toEqual(['legiscan-100|A']);
  });

  it('VA: a carry-over repeat on a joint resolution is read through the state alias (LegiScan HJR1 = the stored HJ 1)', () => {
    // VA 2019 (disk-gaps W8): LegiScan's second-year dataset repeats 2018 roll calls of carried bills; the previous session
    // holds them under Open States' number (`HJ 1`), keyed as the CLI builds the held set (aliasNumber, then the carry key).
    const carry = { sessionStartYear: 2019, held: new Set([`A|${legiscanCarryKey('HJ 1', '2018-02-01', 'House: Adopted', 2, 0)}`]) };
    const p = planSupplement(base({
      state: 'VA', lsBills: [lsBill('9', 'HJR1')], carry,
      lsVotes: [lsVote('100', '9', 'HJR1', 'A', 'yea', { voteDate: '2018-02-01', voteQuestion: 'House: Adopted' }),
        lsVote('100', '9', 'HJR1', 'B', 'yea', { voteDate: '2018-02-01', voteQuestion: 'House: Adopted' })],
    }));
    expect(keys(p)).toEqual(['legiscan-100|B']);
    expect(p.counts.carryRepeat).toBe(1);
  });

  it('a rule turned off (control only) changes the plan', () => {
    const inp = base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea')],
    });
    expect(keys(planSupplement(inp))).toEqual([]);
    expect(keys(planSupplement({ ...inp, disable: new Set(['os_holds']) }))).toEqual(['legiscan-100|A']);
  });

  it('with members_missing off (control only) a paired roll call adds no member', () => {
    const inp = base({
      storedBills: [sBill('b1', 'HB 1')], lsBills: [lsBill('9', 'HB1')],
      storedVotes: [sVote('ocd-vote/1', 'b1', 'A', 'yea')],
      lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('100', '9', 'HB1', 'C', 'yea')],
    });
    expect(keys(planSupplement(inp))).toEqual(['legiscan-100|C']);
    expect(keys(planSupplement({ ...inp, disable: new Set(['members_missing']) }))).toEqual([]);
  });
});

describe('supplementRows and writeSupplement', () => {
  const plan = () => planSupplement(base({
    storedBills: [sBill('b1', 'HB 1')],
    lsBills: [lsBill('9', 'HB1', { sponsorId: 'S', cosponsorIds: ['D'] }), lsBill('10', 'HR5', { sponsorId: 'S', cosponsorIds: ['E'], subjects: ['Taxes'] })],
    lsVotes: [lsVote('100', '9', 'HB1', 'A', 'yea'), lsVote('101', '10', 'HR5', 'B', 'nay')],
  }));
  let k = 0;
  const newId = () => `id-${++k}`;

  it('gives every inserted row its own id before writing (the output file is the rollback), and resolves new bills', () => {
    k = 0;
    const rows = supplementRows(plan(), newId);
    expect(rows.bills.map((b) => [b.id, b.externalId])).toEqual([['id-1', 'legiscan-10']]);
    expect(rows.votes.map((v) => [v.externalVoteId, v.billId])).toEqual([['legiscan-100', 'b1'], ['legiscan-101', 'id-1']]);
    expect(rows.cosponsors.map((c) => [c.billId, c.politicianId])).toEqual([['b1', 'D'], ['id-1', 'E']]);
    expect(rows.sponsorFills).toEqual([['b1', 'S']]);
  });

  function fakeDb(short: Partial<Record<'bills' | 'votes' | 'cosponsors' | 'fills', boolean>> = {}) {
    const calls: string[] = [];
    const query = async (sql: string, params: unknown[]) => {
      calls.push(sql);
      const n = (Array.isArray(params[0]) ? (params[0] as unknown[]).length : 0);
      if (sql.includes('INTO essentials.legislative_bills')) return { rows: [], rowCount: n - (short.bills ? 1 : 0) };
      if (sql.includes('UPDATE essentials.legislative_bills')) return { rows: [], rowCount: n - (short.fills ? 1 : 0) };
      if (sql.includes('INTO essentials.legislative_bill_cosponsors')) return { rows: [], rowCount: n - (short.cosponsors ? 1 : 0) };
      if (sql.includes('INTO essentials.legislative_votes')) return { rows: [], rowCount: n - (short.votes ? 1 : 0) };
      if (sql.includes('essentials.bill_source_subjects')) return { rows: [{ removed: 0, added: 1, queued: 1 }] };
      if (sql.includes('INTO essentials.bill_topic_queue')) return { rows: [], rowCount: 0 };
      throw new Error(`unexpected: ${sql}`);
    };
    return { query, calls };
  }

  it('only inserts (ON CONFLICT DO NOTHING) and fills null sponsors; never deletes or overwrites', async () => {
    const db = fakeDb();
    const w = await writeSupplement(db.query, 'ses-1', 'georgia', 'GA 2017_18', plan().newBills, supplementRows(plan(), newId));
    expect(w).toMatchObject({ bills: 1, votes: 2, cosponsors: 2, sponsorsFilled: 1 });
    // Subject rows (sourceSubjects.ts) are synced only for the bills this run inserts; every other statement only inserts.
    expect(db.calls.filter((s) => !s.includes('bill_source_subjects')).some((s) => /DELETE|DO UPDATE/.test(s))).toBe(false);
    const fill = db.calls.find((s) => s.includes('UPDATE essentials.legislative_bills'))!;
    expect(fill).toMatch(/sponsor_id IS NULL/);
    for (const s of db.calls.filter((x) => /INSERT INTO essentials\.legislative_(bills|votes|bill_cosponsors)/.test(x))) expect(s).toMatch(/ON CONFLICT .* DO NOTHING/s);
    // Each statement reads `v.…` from its unnest: the unnest must be named (EXPLAIN on the real schema caught a missing one).
    for (const s of db.calls.filter((x) => /legislative_(bills|votes|bill_cosponsors)/.test(x) && /unnest/.test(x))) expect(s).toMatch(/unnest\([^;]*?\)\s+AS v\(/s);
  });

  it.each(['bills', 'votes', 'cosponsors', 'fills'] as const)('throws when a %s statement writes fewer rows than planned (a row already held)', async (t) => {
    const db = fakeDb({ [t]: true });
    await expect(writeSupplement(db.query, 'ses-1', 'georgia', 'GA 2017_18', plan().newBills, supplementRows(plan(), newId))).rejects.toThrow(/of \d+/);
  });
});

describe('the weekly add-only planner on a supplemented session (addOnly.ts)', () => {
  it('re-writes nothing held and writes nothing on an Open States bill row; only a new roll call on a LegiScan bill row', () => {
    // After a supplement: bill 9 is the Open States row ocd-bill/b1 (LegiScan votes written on it), bill 10 a LegiScan-only bill.
    const stored = [
      { externalVoteId: 'ocd-vote/1', source: 'openstates', billNumber: 'HB 1', date: '2017-03-01', yea: 2, nay: 0, question: 'House: Passage' },
      { externalVoteId: 'legiscan-100', source: 'legiscan', billNumber: 'HB 1', date: '2017-03-10', yea: 2, nay: 0, question: 'House: Third Reading' },
      { externalVoteId: 'legiscan-101', source: 'legiscan', billNumber: 'HR5', date: '2017-03-10', yea: 2, nay: 0, question: 'House: Adopt' },
    ];
    const rc = (id: number, billId: number, billNumber: string, date: string) => ({ id, billId, billNumber, date, question: 'House: X', yea: 3, nay: 1 });
    const r = planWeeklyAddOnly({
      state: 'GA', stored, heldLegiscanBills: new Set(['legiscan-10']),
      dataset: [rc(100, 9, 'HB1', '2017-03-10'), rc(101, 10, 'HR5', '2017-03-10'), rc(102, 9, 'HB1', '2017-04-20'), rc(103, 10, 'HR5', '2017-04-20')],
    });
    expect(Object.fromEntries(r.decisions.map((d) => [d.id, d.write ? 'write' : d.reason]))).toEqual({ 100: 'held', 101: 'held', 102: 'bill_not_held', 103: 'write' });
  });
});

describe('datasetYearsFit', () => {
  it('a regular dataset must have the crosswalk row\'s years exactly', () => {
    expect(datasetYearsFit({ year_start: 2017, year_end: 2018 }, { startYear: 2017, endYear: 2018 })).toBe(true);
    expect(datasetYearsFit({ year_start: 2017, year_end: 2017 }, { startYear: 2017, endYear: 2018 })).toBe(false);
    expect(datasetYearsFit({ year_start: 2019, year_end: 2020 }, { startYear: 2019, endYear: 2019 })).toBe(false);
  });
  it('a special dataset may lie inside the row\'s years (PA 2023-2024S1 = LegiScan 2045, 2023 Special Session #1, sine die 2023)', () => {
    expect(datasetYearsFit({ year_start: 2023, year_end: 2023, special: 1 }, { startYear: 2023, endYear: 2024 })).toBe(true);
    expect(datasetYearsFit({ year_start: 2022, year_end: 2023, special: 1 }, { startYear: 2023, endYear: 2024 })).toBe(false);
    expect(datasetYearsFit({ year_start: 2023, year_end: 2025, special: 1 }, { startYear: 2023, endYear: 2024 })).toBe(false);
  });
  it('a regular biennial dataset may cover a one-year row when every roll call falls in the row\'s year (TX 86th = LegiScan 1611, 2019-2020)', () => {
    expect(datasetYearsFit({ year_start: 2019, year_end: 2020 }, { startYear: 2019, endYear: 2019 }, { first: 2019, last: 2019 })).toBe(true);
    expect(datasetYearsFit({ year_start: 2019, year_end: 2020 }, { startYear: 2019, endYear: 2019 }, { first: 2019, last: 2020 })).toBe(false);
    expect(datasetYearsFit({ year_start: 2019, year_end: 2020 }, { startYear: 2019, endYear: 2019 }, { first: 2018, last: 2019 })).toBe(false);
    expect(datasetYearsFit({ year_start: 2019, year_end: 2020 }, { startYear: 2019, endYear: 2019 }, null)).toBe(false);
    expect(datasetYearsFit({ year_start: 2019, year_end: 2021 }, { startYear: 2019, endYear: 2019 }, { first: 2019, last: 2019 })).toBe(false);
    expect(datasetYearsFit({ year_start: 2018, year_end: 2019 }, { startYear: 2019, endYear: 2019 }, { first: 2019, last: 2019 })).toBe(false);
    expect(datasetYearsFit({ year_start: 2019, year_end: 2020 }, { startYear: 2019, endYear: 2020 }, { first: 2019, last: 2019 })).toBe(true);
  });
});
