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
