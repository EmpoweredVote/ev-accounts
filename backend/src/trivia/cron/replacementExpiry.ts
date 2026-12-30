/**
 * Expiry rules for replacement questions.
 *
 * Why: locale configs carry hand-kept term-end dates. Once one passed, the generator
 * still wrote about that official and copied the past date into expiresAt, so the
 * replacement was inserted already expired and the next hourly sweep replaced it again.
 * Santa Monica's mayor questions looped this way from 2026-12-01.
 */

/** A replacement has to stay live at least this long, matching the sweep's "expiring soon" window. */
export const MIN_REPLACEMENT_LIFE_MS = 30 * 24 * 60 * 60 * 1000;

/** True when the question never expires, or expires far enough ahead to be worth inserting. */
export function outlivesMinimum(expiresAt: string | null | undefined, now: Date): boolean {
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() - now.getTime() >= MIN_REPLACEMENT_LIFE_MS;
}

/** Officeholders who have taken office and whose term still has at least the minimum life left. */
export function currentOfficeholders<T extends { termEnd: string; termStart?: string }>(
  officeholders: T[] | undefined,
  now: Date,
): T[] {
  return (officeholders ?? []).filter(
    o => outlivesMinimum(o.termEnd, now) && (!o.termStart || new Date(o.termStart) <= now),
  );
}
