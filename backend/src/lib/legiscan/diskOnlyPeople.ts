/**
 * legiscan-disk-import.ts --only-people: narrow a disk-loaded session's FULL plan to the rows of people whose trusted
 * LegiScan id was added after the session was loaded ("a record follows the official", ADR 0010 § 5; TX 85th Regular,
 * Goldman / Israel / Krause, CA_0650). A full re-run would rewrite every row of the session; this writes only theirs.
 *
 * The narrowing is the Open States importer's (onlyPeoplePlan.ts): the named people's member votes and cosponsor links, and
 * a bill's primary sponsor only when a named person sponsors it (written with fillSponsorOnly, so it only fills a NULL). The
 * plan's counts are kept: the loader's read-back compares the stored session with the FULL plan, so it passes only when the
 * stored rows plus these people's rows make the whole session.
 *
 * Refused: an empty list, and a named person who holds no trusted LegiScan id in this dataset (bridge), so a typo or an
 * unlinked person cannot pass as "0 rows to write".
 */
import type { SessionPlan } from '../openstates/billHistory.js';
import { narrowPlanToPeople, type NarrowResult } from '../openstates/onlyPeoplePlan.js';

export function narrowDiskPlanToPeople(plan: SessionPlan, people: Set<string>, bridge: Map<number, string>): NarrowResult {
  if (!people.size) throw new Error('--only-people names no one');
  const linked = new Set(bridge.values());
  const missing = [...people].filter((id) => !linked.has(id));
  if (missing.length) throw new Error(`--only-people: ${missing.join(', ')}: no trusted LegiScan id in this dataset`);
  return narrowPlanToPeople(plan, people, { billsOnly: false, noVotes: false });
}
