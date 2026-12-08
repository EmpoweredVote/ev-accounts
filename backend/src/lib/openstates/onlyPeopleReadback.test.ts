import { describe, expect, it } from 'vitest';
import { onlyPeopleDiffs, type SessionSnapshot } from './onlyPeopleReadback.js';

const A = 'aaaaaaaa-0000-0000-0000-000000000000';
const B = 'bbbbbbbb-0000-0000-0000-000000000000';
// A supplemented session: 100 bills (all Open States), LegiScan votes and sponsor fills present.
const before: SessionSnapshot = { bills: 100, billsOther: 0, sponsors: 80, namedSponsored: 0, cosponsors: 300, votesOpenstates: 5000, votesOther: 700, perPerson: {} };
// The run writes A's 40 votes, B's 10, A's 3 sponsorships and 5 cosponsor links.
const good: SessionSnapshot = { ...before, sponsors: 83, namedSponsored: 3, cosponsors: 305, votesOpenstates: 5050, perPerson: { [A]: 40, [B]: 10 } };
const want = { planBills: 100, perPerson: { [A]: 40, [B]: 10 }, cosponsorsInserted: 5, cosponsorsDropped: 0 };

describe('onlyPeopleDiffs (--only-people on a session holding rows of another source)', () => {
  it('passes a run that wrote exactly the named people\'s rows', () => {
    expect(onlyPeopleDiffs(before, good, want)).toEqual([]);
  });
  it('passes a re-run that writes nothing new', () => {
    expect(onlyPeopleDiffs(good, good, { ...want, cosponsorsInserted: 0 })).toEqual([]);
  });
  it('fails when a LegiScan sponsor fill is written back to NULL (the plain upsert)', () => {
    expect(onlyPeopleDiffs(before, { ...good, sponsors: 70 }, want).join(' ')).toMatch(/primary sponsors lost/);
  });
  it('fails when another bill\'s sponsor changes to someone not named', () => {
    expect(onlyPeopleDiffs(before, { ...good, sponsors: 84 }, want).join(' ')).toMatch(/another bill's sponsor changed/);
  });
  it('fails when a named person is short of the plan', () => {
    expect(onlyPeopleDiffs(before, { ...good, votesOpenstates: 5049, perPerson: { [A]: 39, [B]: 10 } }, want).join(' ')).toMatch(/aaaaaaaa: Open States votes stored 39 planned 40/);
  });
  it('fails when other people\'s Open States votes change', () => {
    expect(onlyPeopleDiffs(before, { ...good, votesOpenstates: 5051 }, want).join(' ')).toMatch(/other people's votes changed/);
  });
  it('fails when votes of another source change', () => {
    expect(onlyPeopleDiffs(before, { ...good, votesOther: 699 }, want).join(' ')).toMatch(/votes of another source 700 → 699/);
  });
  it('fails when bills are added or the Open States bills differ from the plan', () => {
    expect(onlyPeopleDiffs(before, { ...good, bills: 101 }, want).join(' ')).toMatch(/bills 100 → 101/);
    expect(onlyPeopleDiffs(before, good, { ...want, planBills: 99 }).join(' ')).toMatch(/Open States bills stored 100 planned 99/);
  });
  it('fails when cosponsor links change by more than the writer reports', () => {
    expect(onlyPeopleDiffs(before, { ...good, cosponsors: 299 }, want).join(' ')).toMatch(/cosponsor links 300 → 299/);
  });
});
