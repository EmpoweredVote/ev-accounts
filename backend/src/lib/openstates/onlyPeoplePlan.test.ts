import { describe, expect, it } from 'vitest';
import { dropVotesLegiScanHolds, legiScanHoldsKey, narrowPlanToPeople } from './onlyPeoplePlan.js';
import type { SessionPlan } from './billHistory.js';

const A = 'aaaaaaaa-0000-0000-0000-000000000000';
const B = 'bbbbbbbb-0000-0000-0000-000000000000';
const C = 'cccccccc-0000-0000-0000-000000000000';

function plan(): SessionPlan {
  return {
    identifier: 's1', status: 'load',
    bills: [
      { externalId: 'b1', sponsorId: A, cosponsorIds: [B, C] },
      { externalId: 'b2', sponsorId: C, cosponsorIds: [A] },
      { externalId: 'b3', sponsorId: null, cosponsorIds: [C] },
    ],
    votes: [{ politicianId: A }, { politicianId: A }, { politicianId: B }, { politicianId: C }],
    counts: {}, unmatched: [],
  } as unknown as SessionPlan;
}

describe('narrowPlanToPeople (--only-people)', () => {
  it('keeps only the named people\'s votes and cosponsor links, and their sponsorships', () => {
    const p = plan();
    const r = narrowPlanToPeople(p, new Set([A]), { billsOnly: false, noVotes: false });
    expect(p.votes.map((v) => v.politicianId)).toEqual([A, A]);
    expect(p.bills.map((b) => b.cosponsorIds)).toEqual([[], [A], []]);
    expect(p.bills.map((b) => b.sponsorId)).toEqual([A, null, null]);
    expect(r).toEqual({ votes: 2, perPerson: { [A]: 2 }, cosponsorships: 1, sponsored: 1 });
  });
  it('--bills-only (no one named) keeps every planned sponsor and writes no vote or cosponsor link', () => {
    const p = plan();
    const r = narrowPlanToPeople(p, new Set(), { billsOnly: true, noVotes: false });
    expect(p.votes).toEqual([]);
    expect(p.bills.map((b) => b.sponsorId)).toEqual([A, C, null]);
    expect(p.bills.every((b) => b.cosponsorIds.length === 0)).toBe(true);
    expect(r.votes).toBe(0);
  });
  it('--no-votes writes the named people\'s sponsorships and cosponsor links but none of their member votes', () => {
    // A person whose votes the session already holds from LegiScan (ADR 0010 § 3a): their Open States votes would
    // count each paired roll call twice.
    const p = plan();
    const r = narrowPlanToPeople(p, new Set([A, B]), { billsOnly: false, noVotes: true });
    expect(p.votes).toEqual([]);
    expect(p.bills.map((b) => b.cosponsorIds)).toEqual([[B], [A], []]);
    expect(p.bills.map((b) => b.sponsorId)).toEqual([A, null, null]);
    expect(r).toEqual({ votes: 0, perPerson: {}, cosponsorships: 2, sponsored: 1 });
  });
});

describe('dropVotesLegiScanHolds (--only-people on a session with a LegiScan supplement)', () => {
  // A LegiScan supplement (ADR 0010 § 3a) wrote members missing from Open States' roll calls. A vote Open States left with
  // no person id that the member list now links is the same member's vote on the same roll call: written again it would
  // count twice. A planned vote is left out when the session holds a LegiScan row of that person on the same bill and day.
  const v = (pid: string, bill: string, date: string | null, rc = 'r1') => ({ politicianId: pid, billExternalId: bill, voteDate: date, externalVoteId: rc });
  it('drops a vote LegiScan already holds for the person, bill and day, and keeps the rest', () => {
    const p = { votes: [v(A, 'b1', '2019-03-11'), v(A, 'b1', '2019-03-12'), v(B, 'b1', '2019-03-11'), v(A, 'b2', '2019-03-11'), v(A, 'b1', null)] } as unknown as SessionPlan;
    const r = dropVotesLegiScanHolds(p, new Set([legiScanHoldsKey(A, 'b1', '2019-03-11'), legiScanHoldsKey(C, 'b2', '2019-03-11')]));
    expect(p.votes).toEqual([v(A, 'b1', '2019-03-12'), v(B, 'b1', '2019-03-11'), v(A, 'b2', '2019-03-11'), v(A, 'b1', null)]);
    expect(r).toEqual({ dropped: 1, perPerson: { [A]: 1 } });
  });
  it('drops every vote of the person on that bill and day, even two roll calls (a refusal only delays a gain)', () => {
    const p = { votes: [v(A, 'b1', '2019-03-11'), v(A, 'b1', '2019-03-11')] } as unknown as SessionPlan;
    expect(dropVotesLegiScanHolds(p, new Set([legiScanHoldsKey(A, 'b1', '2019-03-11T00:00:00.000Z')])).dropped).toBe(2);
    expect(p.votes).toEqual([]);
  });
  it('keeps a vote the session already stores as an Open States row (another roll call of that bill and day)', () => {
    // The person's stored amendment vote stays in the plan, or the read-back would count a stored row the plan lacks.
    const p = { votes: [v(A, 'b1', '2019-03-11', 'amend'), v(A, 'b1', '2019-03-11', 'pass')] } as unknown as SessionPlan;
    const r = dropVotesLegiScanHolds(p, new Set([legiScanHoldsKey(A, 'b1', '2019-03-11')]), new Set([`${A}|amend`]));
    expect(p.votes).toEqual([v(A, 'b1', '2019-03-11', 'amend')]);
    expect(r.dropped).toBe(1);
  });
});
