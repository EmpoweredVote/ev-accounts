/**
 * onlyPeopleReadback.ts — the read-back of `openstates-import.ts --only-people` on a session that holds rows of another
 * source (task 9x FL follow-ups, 2026-12-08).
 *
 * --only-people writes the member votes, cosponsorships and primary sponsorships of people whose trusted Open States id was
 * added after the session was loaded. Its first read-back compares the session with the FULL Open States plan, and wants no
 * row of another source. A session given a LegiScan supplement from disk (ADR 0010 § 3a) holds LegiScan member votes,
 * cosponsor links and sponsor fills by design, and a reviewed chamber-person-fixes.tsv row can plan Open States votes for a
 * member whose votes the supplement already holds as LegiScan rows (FL 2024: Sen. Ileana Garcia). So for such a session the
 * read-back compares the session BEFORE and AFTER the write instead:
 *   - the named people's Open States votes equal the plan, person by person;
 *   - every other Open States vote, and every vote of another source, is unchanged;
 *   - the bills are unchanged in number, and the Open States bills equal the plan;
 *   - no primary sponsor is lost, and every new one is a named person's;
 *   - the cosponsor links changed by exactly what the writer reports (inserted, dropped as the bill's sponsor).
 */
export interface SessionSnapshot {
  bills: number;
  /** Bills of another source than Open States. */
  billsOther: number;
  /** Bills with a primary sponsor. */
  sponsors: number;
  /** Bills whose primary sponsor is one of the named people. */
  namedSponsored: number;
  cosponsors: number;
  votesOpenstates: number;
  /** Member votes of any other source. */
  votesOther: number;
  /** Open States member votes of each named person (uuid → count; absent = 0). */
  perPerson: Record<string, number>;
}

export interface OnlyPeopleExpect {
  /** The plan's bill count (every Open States bill of the session). */
  planBills: number;
  /** The plan's member votes per named person. */
  perPerson: Record<string, number>;
  /** What the writer reports. */
  cosponsorsInserted: number;
  cosponsorsDropped: number;
}

/** The differences from what the run should have done; empty = the read-back passes. */
export function onlyPeopleDiffs(before: SessionSnapshot, after: SessionSnapshot, want: OnlyPeopleExpect): string[] {
  const d: string[] = [];
  if (after.bills !== before.bills) d.push(`bills ${before.bills} → ${after.bills}`);
  if (after.billsOther !== before.billsOther) d.push(`bills of another source ${before.billsOther} → ${after.billsOther}`);
  if (after.bills - after.billsOther !== want.planBills) d.push(`Open States bills stored ${after.bills - after.billsOther} planned ${want.planBills}`);
  if (after.votesOther !== before.votesOther) d.push(`votes of another source ${before.votesOther} → ${after.votesOther}`);
  let added = 0;
  for (const [pid, planned] of Object.entries(want.perPerson)) {
    const got = after.perPerson[pid] ?? 0;
    if (got !== planned) d.push(`${pid.slice(0, 8)}: Open States votes stored ${got} planned ${planned}`);
    added += got - (before.perPerson[pid] ?? 0);
  }
  for (const pid of Object.keys(after.perPerson)) if (!(pid in want.perPerson)) d.push(`${pid.slice(0, 8)}: stored votes of a person not named`);
  if (after.votesOpenstates - before.votesOpenstates !== added) {
    d.push(`Open States votes ${before.votesOpenstates} → ${after.votesOpenstates}: other people's votes changed (named people +${added})`);
  }
  if (after.sponsors < before.sponsors) d.push(`primary sponsors lost: ${before.sponsors} → ${after.sponsors}`);
  if (after.sponsors - before.sponsors !== after.namedSponsored - before.namedSponsored) {
    d.push(`primary sponsors ${before.sponsors} → ${after.sponsors}, of the named people ${before.namedSponsored} → ${after.namedSponsored}: another bill's sponsor changed`);
  }
  if (after.cosponsors - before.cosponsors !== want.cosponsorsInserted - want.cosponsorsDropped) {
    d.push(`cosponsor links ${before.cosponsors} → ${after.cosponsors}, writer: +${want.cosponsorsInserted} −${want.cosponsorsDropped}`);
  }
  return d;
}

/**
 * The named people's Open States votes the session should hold after the write: the plan's, person by person; with
 * --no-votes (the run writes no member vote) what the session already holds. A sponsor-only fill of people whose votes are
 * stored would otherwise fail the read-back (MI lead sponsors, follow-ups run 3).
 */
export function expectedPerPerson(
  named: string[], planVotes: { politicianId: string }[], before: SessionSnapshot, noVotes: boolean,
): Record<string, number> {
  const per: Record<string, number> = Object.fromEntries(named.map((id) => [id, noVotes ? (before.perPerson[id] ?? 0) : 0]));
  if (!noVotes) for (const v of planVotes) per[v.politicianId] = (per[v.politicianId] ?? 0) + 1;
  return per;
}

/** The snapshot's two reads; both lead with session_id or (politician_id, …) as ADR 0010 § 7 asks. */
export const SNAPSHOT_SQL = `SELECT
   (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1)::int AS bills,
   (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1 AND source IS DISTINCT FROM 'openstates')::int AS bills_other,
   (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1 AND sponsor_id IS NOT NULL)::int AS sponsors,
   (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1 AND sponsor_id = ANY($2::uuid[]))::int AS named_sponsored,
   (SELECT count(*) FROM essentials.legislative_bill_cosponsors c
      WHERE c.bill_id IN (SELECT id FROM essentials.legislative_bills WHERE session_id = $1))::int AS cosponsors,
   (SELECT count(*) FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'openstates')::int AS votes_openstates,
   (SELECT count(*) FROM essentials.legislative_votes WHERE session_id = $1 AND source IS DISTINCT FROM 'openstates')::int AS votes_other`;
export const PER_PERSON_SQL = `SELECT politician_id::text AS pid, count(*)::int AS n FROM essentials.legislative_votes
  WHERE politician_id = ANY($2::uuid[]) AND session_id = $1 AND source = 'openstates' GROUP BY 1`;

type Q = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
export async function snapshotSession(query: Q, sessionId: string, people: string[]): Promise<SessionSnapshot> {
  const r = (await query(SNAPSHOT_SQL, [sessionId, people])).rows[0];
  const per = (await query(PER_PERSON_SQL, [sessionId, people])).rows;
  return {
    bills: Number(r.bills), billsOther: Number(r.bills_other), sponsors: Number(r.sponsors), namedSponsored: Number(r.named_sponsored),
    cosponsors: Number(r.cosponsors), votesOpenstates: Number(r.votes_openstates), votesOther: Number(r.votes_other),
    perPerson: Object.fromEntries(per.map((x) => [String(x.pid), Number(x.n)])),
  };
}
