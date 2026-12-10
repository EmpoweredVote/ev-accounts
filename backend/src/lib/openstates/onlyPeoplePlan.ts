/**
 * --only-people / --bills-only / --no-votes (scripts/bill-history/openstates-import.ts): narrow a full session plan to the
 * rows a fill may write. The plan's counts are kept (the read-back target); only its bills' sponsor and cosponsor links and
 * its member votes are narrowed, in place.
 *
 * - The named people's member votes and cosponsor links are kept; everyone else's are dropped.
 * - A bill keeps its planned primary sponsor only when a named person sponsors it (it fills a NULL, fillSponsorOnly in
 *   billHistoryWrite.ts); --bills-only (no one named) keeps every planned sponsor (the old upsert, South Dakota task 39).
 * - noVotes (--no-votes) drops the named people's member votes too: for a person whose votes the session already holds
 *   from a LegiScan supplement (ADR 0010 § 3a). Their Open States votes there would be a second row for each roll call the
 *   supplement paired (GA, Freddie Powell Sims, bill-history 4x GA follow-ups 2026-12-08).
 */
import type { SessionPlan } from './billHistory.js';

export interface NarrowResult {
  votes: number;
  perPerson: Record<string, number>;
  cosponsorships: number;
  sponsored: number;
}

export function narrowPlanToPeople(
  p: SessionPlan, people: Set<string>, opts: { billsOnly: boolean; noVotes: boolean },
): NarrowResult {
  p.votes = opts.noVotes ? [] : p.votes.filter((v) => people.has(v.politicianId));
  for (const b of p.bills) b.cosponsorIds = b.cosponsorIds.filter((id) => people.has(id));
  if (!opts.billsOnly) for (const b of p.bills) if (b.sponsorId && !people.has(b.sponsorId)) b.sponsorId = null;
  const perPerson: Record<string, number> = {};
  for (const v of p.votes) perPerson[v.politicianId] = (perPerson[v.politicianId] ?? 0) + 1;
  return {
    votes: p.votes.length,
    perPerson,
    cosponsorships: p.bills.reduce((a, b) => a + b.cosponsorIds.length, 0),
    sponsored: p.bills.filter((b) => b.sponsorId && people.has(b.sponsorId)).length,
  };
}

/** The key a stored LegiScan row and a planned Open States vote share: person, Open States bill id, day (YYYY-MM-DD). */
export function legiScanHoldsKey(politicianId: string, billExternalId: string, date: string): string {
  return `${politicianId}|${billExternalId}|${date.slice(0, 10)}`;
}

/**
 * The supplement's own near window (supplementFromDisk.ts `os_near`: a stored roll call of the same bill within 3 days). One
 * vote can carry two dates: LegiScan dates a Texas Senate vote after midnight by the calendar, Open States by the journal's
 * sitting day (TX 87R HB 558: LegiScan 2021-05-25, Open States 2021-05-26; 9x TX Birdwell, 2026-12-10).
 */
export const NEAR_DAYS = 3;

/**
 * --only-people on a session that holds a LegiScan supplement (ADR 0010 § 3a; 4x TN follow-ups item 2, 2026-12-09). The
 * supplement wrote the members missing from Open States' roll calls; a vote Open States left with no person id that a
 * member list now links (convert.py --override-routes, `official_list`) is that same member's vote, and written again it
 * would count twice. A planned vote is left out when the session holds a LegiScan row of the same person on the same bill
 * and day (`held`: legiScanHoldsKey of each stored row). Two roll calls of one bill and day both go (a refusal only delays
 * a gain); a vote with no date is kept (no stored row can share its day), and so is a vote the session already stores as
 * an Open States row (`stored`: "<politician>|<external_vote_id>"; the read-back counts it). In place; returns what was dropped.
 * `windowDays` widens "the same day" to that many days either side (openstates-import.ts passes NEAR_DAYS).
 */
export function dropVotesLegiScanHolds(
  p: SessionPlan, held: Set<string>, stored: Set<string> = new Set(), windowDays = 0,
): { dropped: number; perPerson: Record<string, number> } {
  const perPerson: Record<string, number> = {};
  let dropped = 0;
  const heldNear = (pid: string, bill: string, date: string): boolean => {
    const t = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
    for (let k = -windowDays; k <= windowDays; k++) {
      if (held.has(legiScanHoldsKey(pid, bill, new Date(t + k * 86_400_000).toISOString()))) return true;
    }
    return false;
  };
  p.votes = p.votes.filter((v) => {
    if (stored.has(`${v.politicianId}|${v.externalVoteId}`)) return true;
    if (!v.voteDate || !heldNear(v.politicianId, v.billExternalId, v.voteDate)) return true;
    perPerson[v.politicianId] = (perPerson[v.politicianId] ?? 0) + 1;
    dropped++;
    return false;
  });
  return { dropped, perPerson };
}
