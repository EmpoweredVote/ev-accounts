/**
 * weeklyGuard.ts — the weekly LegiScan job's reading of the two reviewed files that say where LegiScan's data is wrong
 * (bill-history follow-ups run 2, Chris's decision 2 of 2026-12-09: "fix the job first, then delete"):
 *
 *   backend/data/bill-history/legiscan-corrections.tsv  values the official record contradicts (diskHistory.ts parseCorrections,
 *                                                        the same strict reader the disk loader and the supplement use)
 *   backend/data/bill-history/roll-call-copies.tsv      roll calls LegiScan lists twice (rollCallCopies.ts)
 *
 * Before this, the job read neither in a LegiScan-held session: a changed dataset re-queued every roll call, so its upsert
 * wrote LegiScan's position back over a corrected row (CA_0662 NC, CA_0663 MS, CA_0667 VA, CA_0671 ID) and re-added any
 * roll call a clean-up deleted (TX wrong-bill, ND 69, AK 34 copies).
 *
 * Applied the way planDiskSession applies them (diskHistory.ts), per roll call:
 *   wrong_bill   the roll call is another bill's vote: not written, for anyone.
 *   copy         roll-call-copies.tsv lists it as a copy (or partial listing) of another roll call: not written.
 *   wrong_person the dataset names a member the record shows is someone else: that member's row is not written.
 *   member       a member's position: the official value is written in place of LegiScan's.
 *   tally        the roll call's yea and nay: the official counts are written.
 *   date         an undated roll call gets its official date (the importer would write today's).
 *   result       the roll call's official outcome (passed/failed) where LegiScan's `passed` flag says the other: written on every row.
 *   not_a_bill   a bill number the legislature does not hold: the bill is not created.
 *
 * One difference, on purpose. The disk planner throws when a row no longer matches its dataset ("stale"): a person runs it
 * and reads the error. Here a throw would fail a whole state every week. So a stale row still refuses (a wrong_bill or
 * wrong_person row still leaves the roll call or the member out; a member row whose dataset value is neither LegiScan's old
 * value nor the official one leaves that member's row unwritten, so a stored corrected row is not overwritten), and the
 * mismatch is listed in `stale` for the run's log row. A refusal only delays a gain; a wrong write undoes a correction.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCorrections, type Correction } from './diskHistory.js';
import { normalizeVoteCast, parseIsoDate } from './helpers.js';
import { loadCopies, sessionCopies, type CopyDecision } from '../openstates/rollCallCopies.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export const CORRECTIONS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/bill-history/legiscan-corrections.tsv');

/** The corrections file, parsed strictly. A missing file throws: running without it would undo every correction. */
export function loadLegiscanCorrections(file = CORRECTIONS_FILE): Correction[] {
  return parseCorrections(fs.readFileSync(file, 'utf8'));
}

export type KnownBad = 'wrong_bill' | 'listed_copy';

/** What the guard did, summed over a run. */
export interface GuardTally {
  /** Roll calls left out: the corrections file's wrong_bill rows, and roll-call-copies.tsv copies. */
  wrongBill: number;
  listedCopy: number;
  /** Member rows written with the official position in place of LegiScan's. */
  membersCorrected: number;
  /** Member rows left out (wrong_person, or a stale member row). */
  membersLeftOut: number;
  /** Roll calls written with the official yea and nay. */
  talliesApplied: number;
  datesApplied: number;
  /** Roll calls written with the official result in place of LegiScan's (result rows). */
  resultsApplied: number;
  /** Bills not created (not_a_bill). */
  notABill: number;
  /** Rows that no longer match the dataset: `<ST> <session> <kind> <roll call>[/<people_id>]: <why>`. */
  stale: string[];
}

export const emptyGuardTally = (): GuardTally => ({
  wrongBill: 0, listedCopy: 0, membersCorrected: 0, membersLeftOut: 0, talliesApplied: 0, datesApplied: 0, resultsApplied: 0, notABill: 0, stale: [],
});

/** Adds one tally into another (the run's totals). */
export function addGuardTally(into: GuardTally, from: GuardTally | undefined): void {
  if (!from) return;
  into.wrongBill += from.wrongBill; into.listedCopy += from.listedCopy; into.membersCorrected += from.membersCorrected;
  into.membersLeftOut += from.membersLeftOut; into.talliesApplied += from.talliesApplied; into.datesApplied += from.datesApplied;
  into.resultsApplied += from.resultsApplied ?? 0;
  into.notABill += from.notABill;
  for (const s of from.stale) if (!into.stale.includes(s)) into.stale.push(s);
}

/** One LegiScan session's guard. Counts each roll call, member row and bill once, however often it is asked about. */
export class WeeklyGuard {
  readonly tally: GuardTally;
  private readonly memberFix = new Map<string, Correction>();
  private readonly wrongPerson = new Map<string, Correction>();
  private readonly tallyFix = new Map<number, Correction>();
  private readonly wrongBill = new Map<number, Correction>();
  private readonly dateFix = new Map<number, Correction>();
  private readonly resultFix = new Map<number, Correction>();
  private readonly notABillFix = new Map<string, Correction>();
  private readonly copies: Set<string>;
  private readonly counted = new Set<string>();

  constructor(readonly state: string, readonly sessionId: number, corrections: Correction[], copies: CopyDecision[], tally?: GuardTally) {
    this.tally = tally ?? emptyGuardTally();
    for (const c of corrections) {
      if (c.sessionId !== sessionId) continue;
      if (c.kind === 'member') this.memberFix.set(`${c.rollCallId}|${c.peopleId}`, c);
      else if (c.kind === 'wrong_person') this.wrongPerson.set(`${c.rollCallId}|${c.peopleId}`, c);
      else if (c.kind === 'tally') this.tallyFix.set(c.rollCallId, c);
      else if (c.kind === 'wrong_bill') this.wrongBill.set(c.rollCallId, c);
      else if (c.kind === 'date') this.dateFix.set(c.rollCallId, c);
      else if (c.kind === 'result') this.resultFix.set(c.rollCallId, c);
      else if (c.kind === 'not_a_bill') this.notABillFix.set(c.billNumber, c);
    }
    this.copies = new Set(sessionCopies(copies, state, 'legiscan', String(sessionId)).copies.keys());
  }

  /** Rows this guard holds for its session (0: the guard changes nothing). */
  get size(): number {
    return this.memberFix.size + this.wrongPerson.size + this.tallyFix.size + this.wrongBill.size + this.dateFix.size +
      this.resultFix.size + this.notABillFix.size + this.copies.size;
  }

  private once(key: string, bump: () => void): void {
    if (this.counted.has(key)) return;
    this.counted.add(key);
    bump();
  }

  private stale(kind: string, what: string, why: string): void {
    const s = `${this.state} ${this.sessionId} ${kind} ${what}: ${why}`;
    if (!this.tally.stale.includes(s)) this.tally.stale.push(s);
  }

  /** Why the roll call must not be written at all, or null. `billNumber` is the bill the dataset files it under. */
  knownBad(rc: Json, billNumber: string): KnownBad | null {
    const id = Number(rc.roll_call_id);
    const wb = this.wrongBill.get(id);
    if (wb) {
      if (wb.billNumber !== billNumber || wb.date !== String(rc.date ?? '')) {
        this.stale('wrong_bill', String(id), `the dataset files it under ${billNumber} on ${rc.date}, the file says ${wb.billNumber} on ${wb.date}; still left out`);
      }
      this.once(`wb|${id}`, () => this.tally.wrongBill++);
      return 'wrong_bill';
    }
    if (this.copies.has(`legiscan-${id}`)) {
      this.once(`cp|${id}`, () => this.tally.listedCopy++);
      return 'listed_copy';
    }
    return null;
  }

  /** True when the bill is a not_a_bill row: the bill is not created. */
  notABill(billNumber: string): boolean {
    if (!this.notABillFix.has(billNumber)) return false;
    this.once(`nb|${billNumber}`, () => this.tally.notABill++);
    return true;
  }

  /** The vote text to write for one member, or null to write no row for that member. */
  memberVote(rcId: number, peopleId: number, voteText: string): string | null {
    const key = `${rcId}|${peopleId}`;
    const wrong = this.wrongPerson.get(key);
    if (wrong) {
      if (voteText !== wrong.legiscanVote) this.stale('wrong_person', key.replace('|', '/'), `the dataset says ${voteText}, the file says ${wrong.legiscanVote}; still left out`);
      this.once(`wp|${key}`, () => this.tally.membersLeftOut++);
      return null;
    }
    const fix = this.memberFix.get(key);
    if (!fix) return voteText;
    if (voteText === fix.legiscanVote) {
      this.once(`mf|${key}`, () => this.tally.membersCorrected++);
      return fix.officialVote;
    }
    // LegiScan changed its value. Where it now agrees with the record, write it; otherwise write nothing for this member.
    if (normalizeVoteCast(voteText) === normalizeVoteCast(fix.officialVote)) return voteText;
    this.stale('member', key.replace('|', '/'), `the dataset says ${voteText}, the file says ${fix.legiscanVote} (official ${fix.officialVote}); left out`);
    this.once(`ml|${key}`, () => this.tally.membersLeftOut++);
    return null;
  }

  /** The official yea and nay for the roll call, or null to keep the dataset's. */
  officialTally(rcId: number): { yea: number; nay: number } | null {
    const t = this.tallyFix.get(rcId);
    if (!t) return null;
    this.once(`tl|${rcId}`, () => this.tally.talliesApplied++);
    return { yea: t.officialYea!, nay: t.officialNay! };
  }

  /**
   * The official result to write in place of LegiScan's, or null (LegiScan's own stands). Applied only while LegiScan still gives
   * the value the row names: once LegiScan's `passed` flag agrees with the record, its own value is the record's (nothing to
   * correct, nothing stale; the flag has only the two values).
   */
  officialResult(rc: Json): string | null {
    const id = Number(rc.roll_call_id);
    const r = this.resultFix.get(id);
    if (!r) return null;
    if ((rc.passed === 1 ? 'passed' : 'failed') !== r.legiscanVote) return null;
    this.once(`rs|${id}`, () => this.tally.resultsApplied++);
    return r.officialVote;
  }

  /** The official date of an undated roll call, or null (the dataset's own date stands). */
  officialDate(rc: Json): string | null {
    const id = Number(rc.roll_call_id);
    const d = this.dateFix.get(id);
    if (!d) return null;
    if (parseIsoDate(rc.date)) {
      this.stale('date', String(id), `the dataset now dates it ${rc.date}; the file's ${d.date} is not used`);
      return null;
    }
    this.once(`dt|${id}`, () => this.tally.datesApplied++);
    return d.date!;
  }
}

/** The guard for one session, from the two files (read once per state by the caller). */
export function weeklyGuardFor(
  state: string, sessionId: number, corrections: Correction[] = loadLegiscanCorrections(), copies: CopyDecision[] = loadCopies(), tally?: GuardTally,
): WeeklyGuard {
  return new WeeklyGuard(state, sessionId, corrections, copies, tally);
}
