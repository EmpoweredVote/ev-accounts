/**
 * mergeHeld.ts — plan and write "Open States base, LegiScan supplement" for one session we hold from LegiScan
 * (ADR 0010 § 3a, amendment 2026-12-07). The planner is pure (no database, no files); the writer runs inside the
 * caller's transaction. Script: scripts/bill-history/openstates-merge.ts.
 *
 * What a merge does to a LegiScan-held session:
 *   - The session row and every LegiScan bill row stay. Their subject tags, record classes, question links and queue
 *     rows hang off the bill ids (ON DELETE CASCADE), so a bill row is never deleted (Chris, 2026-12-07).
 *   - Bills match on the cross-source key of § 2 (billKey of the number, after the state's alias, which must pair
 *     one to one). An Open States bill with no LegiScan twin is inserted (source 'openstates') into the same session.
 *   - Roll calls pair on the EXACT key only (bill, date, chamber, yea, nay; collisions by fewest disagreements). A
 *     looser candidate (date within 3 days, or same date with other totals) is not paired: it is listed, and the Open
 *     States roll call is held back, so a possible second copy is never written and no LegiScan row is deleted for it.
 *   - On a paired roll call, Open States is the base: each Open States member vote is written, and the LegiScan row of
 *     the same member is deleted. A coarse difference (yea / nay / did not vote) is a disagreement: Open States wins,
 *     and the LegiScan value is listed. A LegiScan member Open States lacks keeps their LegiScan row (the supplement).
 *   - A LegiScan roll call with no exact partner keeps all its rows (committee votes and the rest: the supplement).
 *   - An Open States roll call with no partner, not held back, is written whole.
 *   - Nothing is lost: every deleted LegiScan row is replaced by the same member's Open States row on its paired roll
 *     call. planMerge asserts it.
 *   - One roll call listed twice by one source (rollCallCopies.ts, backend/data/bill-history/roll-call-copies.tsv): a
 *     listed LegiScan copy is taken out BEFORE pairing and its rows deleted, so a twin of a paired roll call is never
 *     kept whole (Nevada 2023: 267 roll calls); the stored rows of a listed Open States copy are deleted (Ohio 135th).
 *     Each deleted copy row is replaced by the same member's row on the roll call it copies; planMerge asserts it. An
 *     undecided group whose twin would be kept whole beside a paired one is listed (`copyCandidates`, doubleCounts).
 */
import { billKey } from '../legiscanSeatCheck.js';
import type { BillPlan, SessionPlan, VotePlan } from './billHistory.js';
import { writeSubjectsAndQueue } from './billHistoryWrite.js';
import { coarse, groupRollCalls, pairRollCalls, type Chamber, type RollCall } from './rollCallPairing.js';
import { copyCandidates, sameVoters } from './rollCallCopies.js';

export interface LsBillRow { id: string; externalId: string; number: string; sponsorId: string | null; cosponsorIds: string[] }
export interface LsVoteRow {
  id: string; politicianId: string; billId: string; externalVoteId: string; position: string;
  voteDate: string | null; yeaCount: number; nayCount: number; voteQuestion: string;
  /** Columns other features write; a row carrying one is never deleted. */
  rollCallId: string | null; confirmedFrom: string | null; workedOut: boolean | null;
}

/**
 * Per-state spelling of a bill number before billKey (ADR 0010 § 2: an alias enters only when proven one to one; the
 * planner refuses a run where it is not). NV: a bill carried over from the previous session is `AB 160-82` in Open
 * States and `AB160A` in LegiScan (46 in the 2025 session, 7 in 2023; measured 2026-12-07, task 35 item 2).
 * CO: Open States puts the session's two-digit year in every number (`HB 25-1031`), LegiScan does not (`HB1031`);
 * Colorado numbers each bill once a year, so dropping the year pairs one to one (2025: 733 = 733, bill-history 4.x CO).
 */
export function aliasNumber(state: string, number: string): string {
  if (state === 'NV') {
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)(\d+)-\d+$/);
    if (m) return `${m[1]}${m[2]}A`;
  }
  if (state === 'CO') {
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)\d{2}-(\d+)$/);
    if (m) return `${m[1]}${m[2]}`;
  }
  return number;
}
export const mergeBillKey = (state: string, number: string) => billKey(aliasNumber(state, number));

/** A LegiScan question without the legislature's roll call number, which LegiScan can print wrong on a copy (Maine). */
export const questionSansRc = (q: string) => q.replace(/\s*\bRC\s*#\s*\d*\s*$/i, '').trim();

/** LegiScan writes the chamber only as the question's first word. */
export function lsChamber(question: string): Chamber {
  if (/^House\b/.test(question)) return 'lower';
  if (/^Senate\b/.test(question)) return 'upper';
  return null;
}

export interface MergeInput {
  state: string;
  osBills: BillPlan[];
  osVotes: VotePlan[];
  lsBills: LsBillRow[];
  lsVotes: LsVoteRow[];
  /** Pair without the chamber (NV, ME: LegiScan questions name none). Without it, a LegiScan roll call with no chamber is refused. */
  ignoreChamber: boolean;
  /** LegiScan roll calls roll-call-copies.tsv lists as a copy: copy id → the id it copies. */
  lsCopies?: Map<string, string>;
  /** LegiScan pairs the file decides are two real roll calls (`a|b`, both orders). */
  lsReal?: Set<string>;
  /** Open States roll calls the file lists as a copy (the planner already left them out of osVotes): copy → kept. */
  osCopies?: Map<string, string>;
  /** Open States roll calls the file names as the full listing of a `partial` (kept_id): they may pair with LegiScan's incomplete listing. */
  osPartialKept?: Set<string>;
  /** Open States vote rows already stored in the session (an earlier merge), for deleting listed copies. */
  osStored?: Array<{ id: string; politicianId: string; externalVoteId: string }>;
}

export interface OsVoteWrite { vote: VotePlan; billRef: { lsBillId: string } | { osExternalId: string } }
export interface Disagreement { politicianId: string; bill: string; date: string | null; osRollCall: string; lsRollCall: string; osVote: string; lsVote: string; lsRowId: string }
export interface Flagged { kind: 'date_differs' | 'totals_differ' | 'near_unpaired'; os: string; ls: string; bill: string; osDate: string | null; lsDate: string | null }

export interface MergePlan {
  billMatch: Map<string, string>; // Open States bill id -> LegiScan bill row id
  newBills: BillPlan[];
  lsOnlyBills: number;
  sponsorFills: Array<{ billId: string; sponsorId: string }>;
  sponsorDiffers: Array<{ billId: string; ls: string; os: string }>;
  cosponsorAdds: Array<[string, string]>; // [LegiScan bill row id, politician id]
  osWrites: OsVoteWrite[];
  lsDeletes: string[]; // LegiScan vote row ids
  disagreements: Disagreement[];
  flagged: Flagged[];
  heldBackOsRollCalls: string[];
  /** LegiScan vote row ids of listed copies, and stored Open States row ids of listed copies: deleted. */
  lsCopyDeletes: string[];
  osCopyDeletes: string[];
  /** Stored Open States rows (osStored) the plan neither writes nor deletes: they would stay beside the plan. */
  osStrays: Array<{ id: string; politicianId: string; externalVoteId: string }>;
  /** LegiScan roll calls that agree on bill, date, chamber, totals, question (its "RC #" aside) and every member's vote. */
  copyCandidates: Array<{ ids: string[]; undecided: string[]; doubleCounts: boolean }>;
  counts: {
    lsVotes: number; lsRollCalls: number; osVotes: number; osRollCalls: number;
    pairedExact: number; pairedPartial: number; collisionGroups: number; lsUnpairedRollCalls: number; lsKeptOnPaired: number;
    lsKept: number; osWritten: number; heldBackVotes: number; after: number;
  };
}

const days = (a: string | null, b: string | null) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000 : Infinity);

export function planMerge(inp: MergeInput): MergePlan {
  const { state } = inp;
  // --- Bills: one to one on the merge key, or the run is refused.
  const lsByKey = new Map<string, LsBillRow[]>();
  for (const b of inp.lsBills) { const k = mergeBillKey(state, b.number); lsByKey.set(k, [...(lsByKey.get(k) ?? []), b]); }
  const osByKey = new Map<string, BillPlan[]>();
  for (const b of inp.osBills) { const k = mergeBillKey(state, b.number); osByKey.set(k, [...(osByKey.get(k) ?? []), b]); }
  const billMatch = new Map<string, string>();
  const newBills: BillPlan[] = [];
  const notOneToOne: string[] = [];
  for (const [k, os] of osByKey) {
    const ls = lsByKey.get(k) ?? [];
    if (ls.length === 0) { newBills.push(...os); continue; }
    if (ls.length > 1 || os.length > 1) { notOneToOne.push(`${k} (Open States ${os.length}, LegiScan ${ls.length})`); continue; }
    billMatch.set(os[0].externalId, ls[0].id);
  }
  if (notOneToOne.length) throw new Error(`${state}: bill key not one to one: ${notOneToOne.slice(0, 10).join('; ')}${notOneToOne.length > 10 ? ' …' : ''}`);
  const matchedLs = new Set(billMatch.values());
  const lsOnlyBills = inp.lsBills.filter((b) => !matchedLs.has(b.id)).length;

  // --- Sponsors and cosponsors on matched bills: fill what LegiScan lacks, never change what it has.
  const lsBillById = new Map(inp.lsBills.map((b) => [b.id, b]));
  const sponsorFills: MergePlan['sponsorFills'] = [];
  const sponsorDiffers: MergePlan['sponsorDiffers'] = [];
  const cosponsorAdds: Array<[string, string]> = [];
  for (const ob of inp.osBills) {
    const lid = billMatch.get(ob.externalId); if (!lid) continue;
    const lb = lsBillById.get(lid)!;
    if (ob.sponsorId && !lb.sponsorId) sponsorFills.push({ billId: lid, sponsorId: ob.sponsorId });
    else if (ob.sponsorId && lb.sponsorId && ob.sponsorId !== lb.sponsorId) sponsorDiffers.push({ billId: lid, ls: lb.sponsorId, os: ob.sponsorId });
    const have = new Set([...lb.cosponsorIds, ...(lb.sponsorId ? [lb.sponsorId] : [])]);
    for (const pid of ob.cosponsorIds) if (!have.has(pid)) { cosponsorAdds.push([lid, pid]); have.add(pid); }
  }

  // --- Roll calls.
  const osBillNumber = new Map(inp.osBills.map((b) => [b.externalId, b.number]));
  for (const v of inp.osVotes) if (!osBillNumber.has(v.billExternalId)) throw new Error(`${state}: vote ${v.externalVoteId} names bill ${v.billExternalId}, which is not in the plan`);
  const lsNumber = new Map(inp.lsBills.map((b) => [b.id, b.number]));
  for (const v of inp.lsVotes) if (!lsNumber.has(v.billId)) throw new Error(`${state}: LegiScan vote row ${v.id} names bill ${v.billId}, which is not in the session`);
  const lsCopies = inp.lsCopies ?? new Map<string, string>();
  const lsAll = groupRollCalls(inp.lsVotes, (r) => r.externalVoteId, (r) => ({
    id: r.externalVoteId, bill: mergeBillKey(state, lsNumber.get(r.billId)!), date: r.voteDate, chamber: lsChamber(r.voteQuestion),
    yea: r.yeaCount, nay: r.nayCount, question: r.voteQuestion,
  }), (r) => r.politicianId, (r) => r.position);
  const lsCopyKey = (r: RollCall) => [r.bill, r.date, inp.ignoreChamber ? '*' : r.chamber, r.yea, r.nay, questionSansRc(r.question)].join('|');
  for (const [copy, kept] of lsCopies) {
    const c = lsAll.get(copy), k = lsAll.get(kept);
    if (!c || !k) throw new Error(`${state}: roll-call-copies lists ${copy} (a copy of ${kept}); the session does not hold ${!c ? copy : kept}`);
    if (lsCopyKey(c) !== lsCopyKey(k) || !sameVoters(c.votes, k.votes, 0)) throw new Error(`${state}: ${copy} is not the same roll call as ${kept} (bill, date, chamber, totals, question or a member's vote differ)`);
  }
  const lsCopyRows = inp.lsVotes.filter((r) => lsCopies.has(r.externalVoteId));
  for (const r of lsCopyRows) {
    if (r.rollCallId || r.confirmedFrom || r.workedOut) throw new Error(`${state}: LegiScan vote row ${r.id} carries roll_call_id/confirmed_from/worked_out; refusing to delete it`);
    if (!lsAll.get(lsCopies.get(r.externalVoteId)!)!.votes.has(r.politicianId)) throw new Error(`${state}: copy row ${r.id}: no row of ${r.politicianId} on ${lsCopies.get(r.externalVoteId)}`);
  }
  const lsLive = inp.lsVotes.filter((r) => !lsCopies.has(r.externalVoteId));
  const lsRc = groupRollCalls(lsLive, (r) => r.externalVoteId, (r) => ({
    id: r.externalVoteId, bill: mergeBillKey(state, lsNumber.get(r.billId)!), date: r.voteDate, chamber: lsChamber(r.voteQuestion),
    yea: r.yeaCount, nay: r.nayCount, question: r.voteQuestion,
  }), (r) => r.politicianId, (r) => r.position);
  if (!inp.ignoreChamber) {
    const none = [...lsRc.values()].filter((r) => r.chamber === null).length;
    if (none) throw new Error(`${state}: ${none} LegiScan roll call(s) name no chamber; run with ignoreChamber (--no-chamber)`);
  }
  const osRc = groupRollCalls(inp.osVotes, (r) => r.externalVoteId, (r) => ({
    id: r.externalVoteId, bill: mergeBillKey(state, r.billNumber), date: r.voteDate,
    chamber: (r.chamber === 'lower' || r.chamber === 'upper' ? r.chamber : null) as Chamber, yea: r.yeaCount, nay: r.nayCount, question: r.voteQuestion,
  }), (r) => r.politicianId, (r) => r.position);

  const pairing = pairRollCalls(osRc, lsRc, { ignoreChamber: inp.ignoreChamber });
  const exact = pairing.pairs.filter((p) => p.pass === 'exact');
  // The full roll call of a `partial` decision (rollCallCopies.ts): LegiScan can hold the same incomplete listing (Ohio
  // 135th HB 399: 82-10 in LegiScan and an early Open States scrape; the journal's 82-11 is the full one). The totals
  // differ, so the pass above cannot pair them. Pair it with the one LegiScan roll call of its bill, date and chamber on
  // which every member LegiScan names voted the same as on the full roll call, and that names fewer members.
  const partialKept = inp.osPartialKept ?? new Set<string>();
  const inExact = (id: string) => exact.some((p) => p.a.id === id || p.b.id === id);
  const partialPairs: typeof exact = [];
  for (const id of partialKept) {
    const o = osRc.get(id);
    if (!o || inExact(id)) continue;
    const fits = [...lsRc.values()].filter((l) => !inExact(l.id) && l.bill === o.bill && l.date === o.date
      && (inp.ignoreChamber || l.chamber === o.chamber) && l.votes.size < o.votes.size
      && [...l.votes].every(([pid, pos]) => o.votes.has(pid) && coarse(o.votes.get(pid)!) === coarse(pos)));
    if (fits.length === 1) partialPairs.push({ a: o, b: fits[0], pass: 'exact', collision: false });
  }
  exact.push(...partialPairs);
  const partialIds = new Set(partialPairs.flatMap((p) => [p.a.id, p.b.id]));
  const flagged: Flagged[] = pairing.pairs.filter((p) => p.pass !== 'exact' && !partialIds.has(p.a.id) && !partialIds.has(p.b.id)).map((p) => ({
    kind: p.pass as 'date_differs' | 'totals_differ', os: p.a.id, ls: p.b.id, bill: p.a.bill, osDate: p.a.date, lsDate: p.b.date,
  }));
  const pairedOs = new Map(exact.map((p) => [p.a.id, p.b]));
  const pairedLs = new Set(exact.map((p) => p.b.id));

  // Held back: an unpaired Open States roll call within 3 days of an unpaired LegiScan roll call of the same bill (and
  // chamber, when both know it). The loose candidates above are such cases too.
  const unpairedLs = [...lsRc.values()].filter((r) => !pairedLs.has(r.id));
  const heldBack = new Set<string>();
  for (const o of osRc.values()) {
    if (pairedOs.has(o.id)) continue;
    const near = unpairedLs.find((l) => l.bill === o.bill && days(l.date, o.date) <= 3
      && (inp.ignoreChamber || l.chamber === null || o.chamber === null || l.chamber === o.chamber));
    if (near) {
      heldBack.add(o.id);
      if (!flagged.some((f) => f.os === o.id)) flagged.push({ kind: 'near_unpaired', os: o.id, ls: near.id, bill: o.bill, osDate: o.date, lsDate: near.date });
    }
  }

  // --- Votes.
  const lsRow = new Map<string, LsVoteRow>(); // `${externalVoteId}|${politicianId}` -> row
  for (const r of lsLive) lsRow.set(`${r.externalVoteId}|${r.politicianId}`, r);
  const billRef = (v: VotePlan): OsVoteWrite['billRef'] => {
    const lid = billMatch.get(v.billExternalId);
    return lid ? { lsBillId: lid } : { osExternalId: v.billExternalId };
  };
  const osWrites: OsVoteWrite[] = [];
  const lsDeletes: string[] = [];
  const disagreements: Disagreement[] = [];
  let heldBackVotes = 0;
  for (const v of inp.osVotes) {
    if (heldBack.has(v.externalVoteId)) { heldBackVotes++; continue; }
    osWrites.push({ vote: v, billRef: billRef(v) });
    const partner = pairedOs.get(v.externalVoteId);
    if (!partner) continue;
    const l = lsRow.get(`${partner.id}|${v.politicianId}`);
    if (!l) continue;
    if (coarse(v.position) !== coarse(l.position)) {
      disagreements.push({ politicianId: v.politicianId, bill: partner.bill, date: v.voteDate, osRollCall: v.externalVoteId, lsRollCall: partner.id, osVote: v.position, lsVote: l.position, lsRowId: l.id });
    }
    if (l.rollCallId || l.confirmedFrom || l.workedOut) throw new Error(`${state}: LegiScan vote row ${l.id} carries roll_call_id/confirmed_from/worked_out; refusing to delete it`);
    lsDeletes.push(l.id);
  }

  // --- No loss: every deleted row is replaced by the same member's Open States vote on its paired roll call.
  const written = new Set(osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`));
  const lsToOs = new Map(exact.map((p) => [p.b.id, p.a.id]));
  const deleted = new Set(lsDeletes);
  for (const r of lsLive) {
    if (!deleted.has(r.id)) continue;
    const os = lsToOs.get(r.externalVoteId);
    if (!os || !written.has(`${os}|${r.politicianId}`)) throw new Error(`${state}: LegiScan row ${r.id} would be deleted with no Open States replacement`);
  }
  if (deleted.size !== lsDeletes.length) throw new Error(`${state}: a LegiScan row is listed for deletion twice`);

  // --- Stored rows of listed Open States copies: deleted, each replaced by the same member's row on the kept roll call.
  const osCopies = inp.osCopies ?? new Map<string, string>();
  const osCopyDeletes: string[] = [];
  for (const r of inp.osStored ?? []) {
    const kept = osCopies.get(r.externalVoteId);
    if (!kept) continue;
    if (!written.has(`${kept}|${r.politicianId}`)) throw new Error(`${state}: stored copy row ${r.id}: no row of ${r.politicianId} on ${kept} in the plan`);
    osCopyDeletes.push(r.id);
  }
  const osCopySet = new Set(osCopyDeletes);
  const osStrays = (inp.osStored ?? []).filter((r) => !osCopySet.has(r.id) && !written.has(`${r.externalVoteId}|${r.politicianId}`));

  // --- Copy candidates: LegiScan roll calls that agree on everything. doubleCounts: one was paired and another is kept
  // whole beside it (what happened in Nevada 2023).
  const lsReal = inp.lsReal ?? new Set<string>();
  const copyCands = copyCandidates([...lsAll.values()].map((r) => ({ id: r.id, key: lsCopyKey(r), voters: r.votes }))).map((g) => {
    const live = g.ids.filter((id) => !lsCopies.has(id));
    const undecidedPairs: string[] = [];
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) if (!lsReal.has(`${live[i]}|${live[j]}`)) undecidedPairs.push(`${live[i]}|${live[j]}`);
    const paired = live.filter((id) => pairedLs.has(id)).length;
    return { ids: g.ids, undecided: undecidedPairs, doubleCounts: undecidedPairs.length > 0 && paired > 0 && paired < live.length };
  });

  const lsKeptOnPaired = lsLive.filter((r) => pairedLs.has(r.externalVoteId) && !deleted.has(r.id)).length;
  const lsCopyDeletes = lsCopyRows.map((r) => r.id);
  const lsKept = inp.lsVotes.length - lsDeletes.length - lsCopyDeletes.length;
  return {
    billMatch, newBills, lsOnlyBills, sponsorFills, sponsorDiffers, cosponsorAdds, osWrites, lsDeletes, disagreements, flagged,
    heldBackOsRollCalls: [...heldBack], lsCopyDeletes, osCopyDeletes, osStrays, copyCandidates: copyCands,
    counts: {
      lsVotes: inp.lsVotes.length, lsRollCalls: lsRc.size, osVotes: inp.osVotes.length, osRollCalls: osRc.size,
      pairedExact: exact.length - partialPairs.length, pairedPartial: partialPairs.length, collisionGroups: pairing.collisionGroups, lsUnpairedRollCalls: unpairedLs.length, lsKeptOnPaired,
      lsKept, osWritten: osWrites.length, heldBackVotes, after: lsKept + osWrites.length,
    },
  };
}

/**
 * A re-run on a session an earlier run already merged. The plan must be made against the ORIGINAL LegiScan rows (those
 * in the database now plus the earlier run's rollback file), never against what is left: with its LegiScan partner
 * deleted, an Open States roll call paired last time looks unpaired, may be held back, and the rows it wrote would no
 * longer match the plan. This turns such a plan into the writes still to do: delete only rows still in the database,
 * and refuse if a row the earlier run deleted would now be kept (the merge never restores; that is a manual repair).
 */
export function rebaseOnPriorDeletes(plan: MergePlan, priorDeleted: Set<string>): MergePlan & { priorDeleted: number } {
  const planned = new Set([...plan.lsDeletes, ...plan.lsCopyDeletes, ...plan.osCopyDeletes]);
  const notPlanned = [...priorDeleted].filter((id) => !planned.has(id));
  if (notPlanned.length) {
    throw new Error(`${notPlanned.length} LegiScan row(s) an earlier run deleted would now be kept; they would need restoring from its rollback file (e.g. ${notPlanned.slice(0, 3).join(', ')})`);
  }
  const lsDeletes = plan.lsDeletes.filter((id) => !priorDeleted.has(id));
  const lsCopyDeletes = plan.lsCopyDeletes.filter((id) => !priorDeleted.has(id));
  const osCopyDeletes = plan.osCopyDeletes.filter((id) => !priorDeleted.has(id));
  const osCopy = new Set(plan.osCopyDeletes);
  const priorLs = [...priorDeleted].filter((id) => !osCopy.has(id)).length;
  const lsKept = plan.counts.lsVotes - priorLs - lsDeletes.length - lsCopyDeletes.length;
  return {
    ...plan, lsDeletes, lsCopyDeletes, osCopyDeletes, disagreements: plan.disagreements.filter((d) => !priorDeleted.has(d.lsRowId)), priorDeleted: priorDeleted.size,
    counts: { ...plan.counts, lsKept, after: lsKept + plan.counts.osWritten },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Writer. Runs inside the caller's transaction. Changes only: new Open States bills (and their cosponsors, subjects,
// queue rows), null LegiScan sponsor_ids it fills, missing cosponsor links, Open States vote rows, and the deletion of
// the LegiScan vote rows the plan lists. Every statement checks its own row count and throws on a mismatch.
// ---------------------------------------------------------------------------------------------------------------

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
const ph = (row: number, casts: string[]) => `(${casts.map((c, k) => `$${row * casts.length + k + 1}::${c}`).join(', ')})`;
const BILL_BATCH = 1000, PAIR_BATCH = 5000, VOTE_BATCH = 5000, DELETE_BATCH = 5000;

export interface MergeWriteResult { newBills: number; sponsorsFilled: number; cosponsorsInserted: number; deleted: number; osVotes: number; subjectsAdded: number; queued: number }

export async function writeMerge(query: Query, sessionId: string, jurisdiction: string, identifier: string, plan: MergePlan): Promise<MergeWriteResult> {
  // New Open States bills, in the LegiScan session.
  const billIds = new Map<string, string>();
  const CASTS = ['uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'uuid', 'timestamptz', 'timestamptz', 'timestamptz', 'text'];
  for (let i = 0; i < plan.newBills.length; i += BILL_BATCH) {
    const part = plan.newBills.slice(i, i + BILL_BATCH);
    const params: unknown[] = [];
    for (const b of part) params.push(sessionId, b.externalId, jurisdiction, b.number, b.title, b.summary, b.rawStatus, b.statusLabel, b.sponsorId, b.introducedAt, b.passedAt, b.signedAt, b.url);
    const res = await query(
      `INSERT INTO essentials.legislative_bills
         (session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label, sponsor_id, introduced_at, passed_at, signed_at, url, source)
       SELECT v.*, 'openstates' FROM (VALUES ${part.map((_, r) => ph(r, CASTS)).join(', ')})
         AS v(session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label, sponsor_id, introduced_at, passed_at, signed_at, url)
       ON CONFLICT (external_id, jurisdiction) DO UPDATE SET
         session_id = EXCLUDED.session_id, number = EXCLUDED.number, title = EXCLUDED.title, summary = EXCLUDED.summary,
         raw_status = EXCLUDED.raw_status, status_label = EXCLUDED.status_label, sponsor_id = EXCLUDED.sponsor_id,
         introduced_at = EXCLUDED.introduced_at, passed_at = EXCLUDED.passed_at, signed_at = EXCLUDED.signed_at, url = EXCLUDED.url
       WHERE essentials.legislative_bills.source = 'openstates'
       RETURNING external_id, id`, params);
    for (const r of res.rows) billIds.set(String(r.external_id), String(r.id));
    if (res.rows.length !== part.length) throw new Error(`${identifier}: ${part.length - res.rows.length} new bill(s) already held under another source`);
  }

  // Sponsor ids LegiScan left null.
  let sponsorsFilled = 0;
  for (let i = 0; i < plan.sponsorFills.length; i += PAIR_BATCH) {
    const part = plan.sponsorFills.slice(i, i + PAIR_BATCH);
    const res = await query(
      `UPDATE essentials.legislative_bills b SET sponsor_id = v.sponsor_id
         FROM (VALUES ${part.map((_, r) => ph(r, ['uuid', 'uuid'])).join(', ')}) AS v(id, sponsor_id)
        WHERE b.id = v.id AND b.sponsor_id IS NULL AND b.source = 'legiscan' AND b.session_id = $${part.length * 2 + 1}::uuid`,
      [...part.flatMap((f) => [f.billId, f.sponsorId]), sessionId]);
    if ((res.rowCount ?? 0) !== part.length) throw new Error(`${identifier}: sponsor fill changed ${res.rowCount} of ${part.length} bills`);
    sponsorsFilled += part.length;
  }

  // Cosponsors: missing links on matched bills, and the new bills' own.
  const co: Array<[string, string]> = [...plan.cosponsorAdds];
  for (const b of plan.newBills) for (const pid of b.cosponsorIds) co.push([billIds.get(b.externalId)!, pid]);
  let cosponsorsInserted = 0;
  for (let i = 0; i < co.length; i += PAIR_BATCH) {
    const part = co.slice(i, i + PAIR_BATCH);
    const res = await query(
      `INSERT INTO essentials.legislative_bill_cosponsors (bill_id, politician_id)
       SELECT v.bill_id, v.politician_id FROM (VALUES ${part.map((_, r) => ph(r, ['uuid', 'uuid'])).join(', ')}) AS v(bill_id, politician_id)
       ON CONFLICT (bill_id, politician_id) DO NOTHING`, part.flat());
    cosponsorsInserted += res.rowCount ?? 0;
  }

  // Delete the LegiScan rows Open States replaces (by primary key, this session and source only).
  let deleted = 0;
  for (let i = 0; i < plan.lsDeletes.length; i += DELETE_BATCH) {
    const part = plan.lsDeletes.slice(i, i + DELETE_BATCH);
    const res = await query(
      `DELETE FROM essentials.legislative_votes WHERE id = ANY($1::uuid[]) AND session_id = $2::uuid AND source = 'legiscan'
         AND roll_call_id IS NULL AND confirmed_from IS NULL AND worked_out IS NOT TRUE`, [part, sessionId]);
    if ((res.rowCount ?? 0) !== part.length) throw new Error(`${identifier}: deleted ${res.rowCount} of ${part.length} LegiScan rows`);
    deleted += part.length;
  }

  // Listed copies (rollCallCopies.ts): the LegiScan copy rows, and stored Open States rows of a copy.
  for (const [ids, source] of [[plan.lsCopyDeletes, 'legiscan'], [plan.osCopyDeletes, 'openstates']] as const) {
    for (let i = 0; i < ids.length; i += DELETE_BATCH) {
      const part = ids.slice(i, i + DELETE_BATCH);
      const res = await query(
        `DELETE FROM essentials.legislative_votes WHERE id = ANY($1::uuid[]) AND session_id = $2::uuid AND source = $3
           AND roll_call_id IS NULL AND confirmed_from IS NULL AND worked_out IS NOT TRUE`, [part, sessionId, source]);
      if ((res.rowCount ?? 0) !== part.length) throw new Error(`${identifier}: deleted ${res.rowCount} of ${part.length} ${source} copy rows`);
      deleted += part.length;
    }
  }

  // Open States member votes, in politician order (fewer index pages touched, ADR 0010 § 7).
  const rows = [...plan.osWrites].sort((a, b) => a.vote.politicianId.localeCompare(b.vote.politicianId) || a.vote.externalVoteId.localeCompare(b.vote.externalVoteId));
  const VCASTS = ['uuid', 'uuid', 'uuid', 'text', 'text', 'text', 'timestamptz', 'text', 'bigint', 'bigint'];
  let osVotes = 0;
  for (let i = 0; i < rows.length; i += VOTE_BATCH) {
    const part = rows.slice(i, i + VOTE_BATCH);
    const params: unknown[] = [];
    for (const { vote: v, billRef } of part) {
      const billId = 'lsBillId' in billRef ? billRef.lsBillId : billIds.get(billRef.osExternalId);
      if (!billId) throw new Error(`${identifier}: vote ${v.externalVoteId} has no bill row`);
      params.push(v.politicianId, billId, sessionId, v.externalVoteId, v.voteQuestion, v.position, v.voteDate, v.result, v.yeaCount, v.nayCount);
    }
    const res = await query(
      `INSERT INTO essentials.legislative_votes
         (politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count, source)
       SELECT v.*, 'openstates' FROM (VALUES ${part.map((_, r) => ph(r, VCASTS)).join(', ')})
         AS v(politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count)
       ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO UPDATE SET
         vote_question = EXCLUDED.vote_question, position = EXCLUDED.position, vote_date = EXCLUDED.vote_date,
         result = EXCLUDED.result, yea_count = EXCLUDED.yea_count, nay_count = EXCLUDED.nay_count
       WHERE essentials.legislative_votes.source = 'openstates'`, params);
    if ((res.rowCount ?? 0) !== part.length) throw new Error(`${identifier}: ${part.length - (res.rowCount ?? 0)} vote row(s) held under another source`);
    osVotes += part.length;
  }

  // Subjects and topic queue for the new bills only; matched bills keep their LegiScan tags.
  const sub = { identifier, status: 'load', session: { source: 'openstates' }, bills: plan.newBills } as unknown as SessionPlan;
  const sq = plan.newBills.length ? await writeSubjectsAndQueue(query, sub, billIds) : { subjectsAdded: 0, subjectsRemoved: 0, queued: 0 };
  return { newBills: billIds.size, sponsorsFilled, cosponsorsInserted, deleted, osVotes, subjectsAdded: sq.subjectsAdded, queued: sq.queued };
}
