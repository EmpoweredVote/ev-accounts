import { describe, it, expect } from 'vitest';
import { generalElectionDay, isRunDay } from './schedule.js';

const d = (s: string) => new Date(`${s}T13:30:00Z`);

describe('generalElectionDay: the Tuesday after the first Monday in November', () => {
  it.each([
    [2024, '2024-11-05'], // Nov 1 a Friday
    [2026, '2026-11-03'], // Nov 1 a Sunday
    [2028, '2028-11-07'], // Nov 1 a Wednesday
    [2030, '2030-11-05'],
    [2032, '2032-11-02'], // Nov 1 a Monday: the election is the next day
  ])('%i → %s', (y, want) => expect(generalElectionDay(y).toISOString().slice(0, 10)).toBe(want));
});

describe('isRunDay', () => {
  it.each([
    ['2026-11-30', true, /Monday/], // a Monday
    ['2026-12-02', false, /not Monday/], // a Wednesday
    ['2027-01-01', true, /odd year/],
    ['2027-01-21', true, /odd year/],
    ['2027-01-22', false, /not Monday/], // a Friday after the window
    ['2028-01-05', false, /not Monday/], // January of an EVEN year, a Wednesday
    ['2026-11-03', false, /not Monday/], // election day itself (a Tuesday)
    ['2026-11-04', true, /day 1 of the two weeks after the 2026 general election/],
    ['2026-11-17', true, /day 14 /],
    ['2026-11-18', false, /not Monday/], // day 15, a Wednesday
    ['2027-11-10', false, /not Monday/], // an odd year has no general election
  ])('%s → %s', (day, run, why) => {
    const r = isRunDay(d(day));
    expect(r.run).toBe(run);
    expect(r.why).toMatch(why);
  });

  it('every week has at least one run day, so the 8-day heartbeat always has a run to see', () => {
    for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2029, 0, 1); t += 86_400_000) {
      const week = Array.from({ length: 7 }, (_, i) => isRunDay(new Date(t + i * 86_400_000)).run);
      expect(week.some(Boolean)).toBe(true);
    }
  });
});
