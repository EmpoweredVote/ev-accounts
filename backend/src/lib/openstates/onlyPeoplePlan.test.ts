import { describe, expect, it } from 'vitest';
import { narrowPlanToPeople } from './onlyPeoplePlan.js';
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
