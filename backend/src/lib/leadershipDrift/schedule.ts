/**
 * leadershipDrift/schedule — which days the leadership check runs (ruling 2026-11-29). Pure.
 *
 * Render starts the job every day (one cron line cannot say this); the job runs the check only when `isRunDay`:
 *   - every Monday (the weekly check, so job-health's 8-day heartbeat always has a run to see);
 *   - every day from January 1 to January 21 of an odd year, when a new Congress convenes and leadership turns over;
 *   - every day for two weeks after a federal general election (the Tuesday after the first Monday in November of an
 *     even year), when the parties elect their leaders for the next Congress.
 * All dates are UTC; the cron fires at 13:30 UTC, which is the same calendar day in Washington.
 */

/** The Tuesday after the first Monday in November of `year`. */
export function generalElectionDay(year: number): Date {
  const nov1 = new Date(Date.UTC(year, 10, 1));
  const firstMonday = 1 + ((8 - nov1.getUTCDay()) % 7); // getUTCDay: 0 Sunday … 6 Saturday
  return new Date(Date.UTC(year, 10, firstMonday + 1));
}

const DAY_MS = 86_400_000;

export function isRunDay(d: Date): { run: boolean; why: string } {
  const y = d.getUTCFullYear();
  if (y % 2 === 1 && d.getUTCMonth() === 0 && d.getUTCDate() <= 21) return { run: true, why: 'January 1-21 of an odd year (new Congress)' };
  if (y % 2 === 0) {
    const e = generalElectionDay(y);
    const days = Math.floor((Date.UTC(y, d.getUTCMonth(), d.getUTCDate()) - e.getTime()) / DAY_MS);
    if (days >= 1 && days <= 14) return { run: true, why: `day ${days} of the two weeks after the ${y} general election` };
  }
  if (d.getUTCDay() === 1) return { run: true, why: 'Monday (weekly)' };
  return { run: false, why: 'not Monday, not January 1-21 of an odd year, not within two weeks after a general election' };
}
