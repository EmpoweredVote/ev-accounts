import { describe, it, expect, vi } from 'vitest';

// importer.ts imports the pool and the LegiScan client; planning touches neither.
vi.mock('../../src/lib/db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('../../src/lib/legiscan/client.js', () => ({ legiscanQuery: vi.fn() }));
import { planMemberFill, type DbBill } from './legiscanMemberFill.js';

const ME = 'pid-me';
const OTHER = 'pid-other';
const people = new Map([[20641, ME]]);
const rc = (id: number, votes: Array<[number, string]>) => ({
  roll_call_id: id, date: '2023-03-01', desc: 'Final Passage', passed: 1, yea: 90, nay: 5,
  votes: votes.map(([people_id, vote_text]) => ({ people_id, vote_text })),
});
const rolls = new Map([[1, rc(1, [[20641, 'Yea'], [999, 'Nay']])], [2, rc(2, [[999, 'Yea']])]]);
const bill = (sponsors: Array<[number, number]>, votes = [1, 2]) => ({
  sponsors: sponsors.map(([people_id, sponsor_order]) => ({ people_id, sponsor_order })),
  votes: votes.map((roll_call_id) => ({ roll_call_id })),
});
const plan = (bills: Array<[number, unknown]>, db: Record<string, DbBill>) =>
  planMemberFill(bills, (id) => rolls.get(id), people, new Map(Object.entries(db)), 'sess');

describe('planMemberFill', () => {
  it('plans only the named person\'s votes, in the importer\'s row shape', () => {
    const p = plan([[10, bill([])]], { 'legiscan-10': { id: 'b10', sponsor_id: null } });
    expect(p.votes).toEqual([[ME, 'b10', 'sess', 'legiscan-1', 'Final Passage', 'yea', '2023-03-01', 'passed', 90, 5]]);
    expect(p.perPerson.get(ME)).toEqual({ votes: 1, cosponsors: 0, sponsors: 0 });
  });
  it('adds cosponsorships, and fills an empty primary sponsor', () => {
    const p = plan([[10, bill([[20641, 2]])], [11, bill([[20641, 1]], [])]], {
      'legiscan-10': { id: 'b10', sponsor_id: OTHER }, 'legiscan-11': { id: 'b11', sponsor_id: null },
    });
    expect(p.cosponsors).toEqual([['b10', ME]]);
    expect(p.sponsorFills).toEqual([['b11', ME]]);
  });
  it('never overwrites a bill\'s sponsor: lists the conflict instead', () => {
    const p = plan([[11, bill([[20641, 1]], [])]], { 'legiscan-11': { id: 'b11', sponsor_id: OTHER } });
    expect(p.sponsorFills).toEqual([]);
    expect(p.sponsorConflicts).toEqual([{ bill: 'legiscan-11', legiscan: ME, held: OTHER }]);
  });
  it('leaves a sponsor that is already the person alone', () => {
    const p = plan([[11, bill([[20641, 1]], [])]], { 'legiscan-11': { id: 'b11', sponsor_id: ME } });
    expect(p.sponsorFills).toEqual([]);
    expect(p.sponsorConflicts).toEqual([]);
  });
  it('creates no bill: a dataset bill missing from the database is only counted, when it names the person', () => {
    const p = plan([[10, bill([])], [12, bill([], [2])]], {});
    expect(p.votes).toEqual([]);
    expect(p.billsNotInDb).toBe(1); // bill 10 has the person's vote; bill 12 does not name them
  });
});
