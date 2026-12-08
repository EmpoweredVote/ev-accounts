/**
 * carryOver.ts — LegiScan's second-year session of a carry-over state repeats the first year's roll calls.
 *
 * Hawaii (bill-history task 46, measured 2026-12-07/08): a bill lives for the two-year term, and LegiScan's 2026 session
 * (2245) lists each bill carried over from 2025 again, with its 2025 roll calls under NEW roll-call ids. 1,227 roll calls
 * of 2245 are dated 2025; 1,225 of them (6,939 member votes) are a roll call the 2025 session (2175) holds on the same
 * bill number, date, chamber and yea/nay totals, and every one of those member votes has the same member's vote there.
 * Loaded as they are, each counts twice. The Open States importer drops the same repeats (CARRY_OVER_STATES,
 * carryOverVerdict, billHistory.ts); this is the LegiScan side, used by the weekly job (importer.ts) and by the one-off
 * clean-up (scripts/bill-history/legiscan-carry-over-cleanup.ts).
 *
 * The key differs from the Open States one (carryKey: bill|date|motion): the previous session can hold the twin as an
 * Open States row (ADR 0010 § 3a merge, task 45), whose question text is not LegiScan's. Totals and the chamber word
 * (every stored question starts "House …" or "Senate …") are what both sources agree on.
 *
 * Member by member: a member's vote is a repeat only when the previous session holds THAT member's vote on a roll call
 * of the same key. A member the earlier listing lacks keeps the row, so nothing is lost by construction.
 */
import { carryOverVerdict } from '../openstates/billHistory.js';

/** "House" or "Senate" from a stored question ("Senate Judiciary: Passed", "House Committee: …"); else ''. */
export function chamberWord(question: string | null | undefined): string {
  // LegiScan writes "House: …" / "Senate: …" (VA, disk-gaps W8); Open States "House Committee: …": the colon is not the word.
  const w = ((question ?? '').trim().split(/\s+/)[0] ?? '').replace(/:$/, '');
  return w === 'House' || w === 'Senate' ? w : '';
}

/** One roll call across the two years of a term: bill number (spacing ignored), date, chamber word, yea, nay. */
export function legiscanCarryKey(billNumber: string, date: string | null, question: string | null | undefined, yea: number, nay: number): string {
  return `${billNumber.replace(/\s+/g, '').toUpperCase()}|${date ?? ''}|${chamberWord(question)}|${Number(yea)}|${Number(nay)}`;
}

/** A stored member vote of the previous session, as read for the held set. */
export interface HeldVote {
  politician_id: string;
  number: string;
  date: string; // YYYY-MM-DD
  question: string | null;
  yea: number | string;
  nay: number | string;
}

/** `${politicianId}|${legiscanCarryKey}` for every member vote the previous session holds. */
export function heldKeys(rows: HeldVote[]): Set<string> {
  const out = new Set<string>();
  for (const r of rows) out.add(`${r.politician_id}|${legiscanCarryKey(r.number, r.date, r.question, Number(r.yea), Number(r.nay))}`);
  return out;
}

/** The weekly job's filter for one session: its first year and the previous session's held member votes. */
export interface CarryOverFilter {
  sessionStartYear: number;
  held: Set<string>;
}

/**
 * Is this member's vote, listed in the session `filter` describes, a repeat of one the previous session holds?
 * Only a vote dated the year before the session's first year can be (carryOverVerdict 'repeat'); a vote dated earlier
 * still ('before_term') is kept here: LegiScan has shown none, and keeping is the no-loss choice.
 */
export function isCarryRepeat(
  filter: CarryOverFilter, politicianId: string, billNumber: string, date: string | null, question: string | null | undefined,
  yea: number, nay: number,
): boolean {
  const key = `${politicianId}|${legiscanCarryKey(billNumber, date, question, yea, nay)}`;
  return carryOverVerdict(filter.sessionStartYear, date, key, filter.held) === 'repeat';
}

/** A stored member vote of the session being cleaned. */
export interface StoredVote extends HeldVote {
  id: string;
  external_vote_id: string;
  source: string;
}

export interface CarryCleanupPlan {
  /** Ids of the member votes to delete (each a repeat of the same member's vote in the previous session). */
  deletes: string[];
  /** Roll calls dated the year before with every member vote a repeat. */
  repeatRollCalls: number;
  /** Roll calls dated the year before with some member votes kept (no twin for that member). */
  partRollCalls: number;
  /** Roll calls dated the year before with no member vote a repeat (kept whole), as external ids. */
  keptRollCalls: string[];
  /** Member votes dated the year before that are kept. */
  keptVotes: number;
  /** Member votes dated before the year before (kept; listed). */
  beforeTerm: number;
  /** Non-LegiScan rows dated the year before (never touched; the clean-up is for LegiScan rows only). */
  otherSource: number;
}

/** Plan the clean-up of one session's stored LegiScan repeats against the previous session's held member votes. */
export function planCarryCleanup(rows: StoredVote[], sessionStartYear: number, held: Set<string>): CarryCleanupPlan {
  const filter: CarryOverFilter = { sessionStartYear, held };
  const byRollCall = new Map<string, { del: string[]; keep: number }>();
  const plan: CarryCleanupPlan = { deletes: [], repeatRollCalls: 0, partRollCalls: 0, keptRollCalls: [], keptVotes: 0, beforeTerm: 0, otherSource: 0 };
  for (const r of rows) {
    const y = Number(r.date.slice(0, 4));
    if (y >= sessionStartYear) continue;
    if (y < sessionStartYear - 1) { plan.beforeTerm++; continue; }
    if (r.source !== 'legiscan') { plan.otherSource++; continue; }
    const g = byRollCall.get(r.external_vote_id) ?? { del: [], keep: 0 };
    byRollCall.set(r.external_vote_id, g);
    if (isCarryRepeat(filter, r.politician_id, r.number, r.date, r.question, Number(r.yea), Number(r.nay))) g.del.push(r.id);
    else g.keep++;
  }
  for (const [ext, g] of byRollCall) {
    plan.deletes.push(...g.del);
    plan.keptVotes += g.keep;
    if (!g.del.length) plan.keptRollCalls.push(ext);
    else if (g.keep) plan.partRollCalls++;
    else plan.repeatRollCalls++;
  }
  plan.keptRollCalls.sort();
  return plan;
}
