/**
 * legiscanMemberFill.ts — plan the rows a LegiScan dataset holds for NAMED people only (bill-history task 3.5).
 *
 * The weekly importer skips a member whose LegiScan id is not linked yet, and it adds sponsorships only to bills it
 * creates. Once the link exists (a reviewed migration), this plans that member's rows from the session's dataset:
 * every roll-call vote (the exact row the importer writes, through its own queueRollCall), every cosponsorship, and
 * the primary sponsor where the bill has none. It never creates a bill, never touches another person's row, and
 * never overwrites a bill's sponsor: a bill whose sponsor is someone else is listed as a conflict. Pure.
 */
import { VoteBuffer, queueRollCall } from '../../src/lib/legiscan/importer.js';
import type { CarryOverFilter } from '../../src/lib/legiscan/carryOver.js';
import type { WeeklyGuard } from '../../src/lib/legiscan/weeklyGuard.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export type DbBill = { id: string; sponsor_id: string | null };
export type VoteRow = Parameters<VoteBuffer['add']>[0][number];

export type MemberFillPlan = {
  votes: VoteRow[];
  cosponsors: Array<[billId: string, politicianId: string]>;
  sponsorFills: Array<[billId: string, politicianId: string]>;
  sponsorConflicts: Array<{ bill: string; legiscan: string; held: string }>;
  billsNotInDb: number; // dataset bills that name one of the people but are not in the database (never created here)
  perPerson: Map<string, { votes: number; cosponsors: number; sponsors: number }>;
  /** Member votes left out as carry-over repeats the previous session holds (carry-over states only, task 46). */
  carryRepeatsSkipped: number;
};

/** Collects the rows queueRollCall would buffer, so the vote rows are the importer's own. */
class Capture extends VoteBuffer {
  captured: VoteRow[] = [];
  override add(rows: VoteRow[]): void { this.captured.push(...rows); }
}

export function planMemberFill(
  bills: Iterable<[number, Json]>,
  readRollCall: (id: number) => Json | undefined,
  people: Map<number, string>, // LegiScan people_id -> politician id (trusted map rows only)
  dbBills: Map<string, DbBill>, // `legiscan-<bill_id>` -> bill row of THIS session
  sessionId: string,
  carry?: CarryOverFilter, // a carry-over state's second-year session: leave out what the previous session holds
  guard?: WeeklyGuard, // legiscan-corrections.tsv and roll-call-copies.tsv, as the weekly job reads them (weeklyGuard.ts)
): MemberFillPlan {
  const cap = new Capture();
  const plan: MemberFillPlan = { votes: [], cosponsors: [], sponsorFills: [], sponsorConflicts: [], billsNotInDb: 0, perPerson: new Map(), carryRepeatsSkipped: 0 };
  const carryTally = { skipped: 0 };
  const tally = (pid: string, k: 'votes' | 'cosponsors' | 'sponsors') => {
    const t = plan.perPerson.get(pid) ?? { votes: 0, cosponsors: 0, sponsors: 0 };
    t[k]++;
    plan.perPerson.set(pid, t);
  };
  for (const [billId, bill] of bills) {
    const db = dbBills.get(`legiscan-${billId}`);
    const rolls = (bill.votes ?? []).map((s: Json) => (s.roll_call_id ? readRollCall(s.roll_call_id) : undefined)).filter(Boolean);
    const names = (bill.sponsors ?? []).some((sp: Json) => people.has(sp.people_id))
      || rolls.some((rc: Json) => (rc.votes ?? []).some((mv: Json) => people.has(mv.people_id)));
    if (!db) { if (names) plan.billsNotInDb++; continue; }
    for (const rc of rolls) {
      // A wrong_bill roll call or a listed copy is never written, as in the weekly job: a clean-up deleted its rows.
      if (guard?.knownBad(rc, String(bill.bill_number ?? ''))) continue;
      const before = cap.captured.length;
      queueRollCall(rc, db.id, sessionId, people, cap, false,
        carry && typeof bill.bill_number === 'string' ? { filter: carry, billNumber: bill.bill_number, tally: carryTally } : undefined, guard);
      for (const r of cap.captured.slice(before)) tally(r[0], 'votes');
    }
    for (const sp of bill.sponsors ?? []) {
      const pid = people.get(sp.people_id);
      if (!pid) continue;
      // The bill's own sponsor is never also its cosponsor, whatever LegiScan's order says: SD 2025/2026 hold the
      // own-chamber prime as sponsor where LegiScan put the alphabetically first prime first (CA_0613/CA_0614, task 82).
      if ((sp.sponsor_order ?? 99) !== 1) { if (db.sponsor_id !== pid) { plan.cosponsors.push([db.id, pid]); tally(pid, 'cosponsors'); } continue; }
      if (db.sponsor_id === pid) continue;
      if (db.sponsor_id) { plan.sponsorConflicts.push({ bill: `legiscan-${billId}`, legiscan: pid, held: db.sponsor_id }); continue; }
      plan.sponsorFills.push([db.id, pid]);
      tally(pid, 'sponsors');
    }
  }
  plan.votes = cap.captured;
  plan.carryRepeatsSkipped = carryTally.skipped;
  return plan;
}
