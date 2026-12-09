import { describe, expect, it } from 'vitest';
import { narrowDiskPlanToPeople } from './diskOnlyPeople.js';
import type { SessionPlan } from '../openstates/billHistory.js';

const A = 'aaaaaaaa-0000-0000-0000-000000000000';
const B = 'bbbbbbbb-0000-0000-0000-000000000000';
const C = 'cccccccc-0000-0000-0000-000000000000';

function plan(): SessionPlan {
  return {
    identifier: '1429', status: 'load',
    bills: [
      { externalId: 'b1', sponsorId: A, cosponsorIds: [B, C] },
      { externalId: 'b2', sponsorId: C, cosponsorIds: [A] },
    ],
    votes: [{ politicianId: A }, { politicianId: B }, { politicianId: C }],
    counts: { bills: 2, sponsors: 2, cosponsors: 3, memberVotes: 3, rollCalls: 1 }, unmatched: [],
  } as unknown as SessionPlan;
}
const bridge = new Map<number, string>([[11, A], [12, B], [13, C]]);

describe('narrowDiskPlanToPeople (legiscan-disk-import --only-people)', () => {
  it('writes only the named people\'s votes, cosponsor links and sponsorships, and keeps the full plan\'s counts', () => {
    const p = plan();
    const r = narrowDiskPlanToPeople(p, new Set([A]), bridge);
    expect(p.votes.map((v) => v.politicianId)).toEqual([A]);
    expect(p.bills.map((b) => b.cosponsorIds)).toEqual([[], [A]]);
    expect(p.bills.map((b) => b.sponsorId)).toEqual([A, null]);
    // the read-back compares the session with the FULL plan: stored rows plus these people's rows make the whole session
    expect(p.counts).toEqual({ bills: 2, sponsors: 2, cosponsors: 3, memberVotes: 3, rollCalls: 1 });
    expect(r).toEqual({ votes: 1, perPerson: { [A]: 1 }, cosponsorships: 1, sponsored: 1 });
  });
  it('refuses a named person who holds no trusted LegiScan id in this dataset (a typo or an unlinked person)', () => {
    const D = 'dddddddd-0000-0000-0000-000000000000';
    expect(() => narrowDiskPlanToPeople(plan(), new Set([A, D]), bridge)).toThrow(/dddddddd.*no trusted LegiScan id/);
  });
  it('refuses an empty list', () => {
    expect(() => narrowDiskPlanToPeople(plan(), new Set(), bridge)).toThrow(/names no one/);
  });
});
