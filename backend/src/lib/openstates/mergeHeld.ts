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
 * FL: LegiScan writes only the chamber letter and a padded number (`H0001`, `S0580`); Open States writes the measure's
 * type and, in a special session, the session's letter (`HJR 1F`, `HR 8001C`, `SB 580`). Florida numbers every measure of
 * a chamber from one sequence per session, so chamber + number pairs one to one: measured on the 2026-11 dump, 0
 * collisions over all 24 FL sessions 2017–2027 (24,750 bills; control: an added `HB 1F` beside `HJR 1F` collides), and
 * the six 2025–2026 specials pair 64 = 64 (bill-history task 74). `SPB` (a committee's proposed bill) is left alone.
 * GA: in an extraordinary session Open States writes `HR 1EX`, LegiScan `HR1`. Measured on the 2026-11 dump: only 2018_ss
 * (18 bills) and 2020_ss (9) carry EX, every bill of each does, and dropping it collides nowhere over all 12 GA sessions
 * 2013–2026 (disk-gaps run, W1, 2026-12-08); 2020_ss then pairs 9 = 9, 2018_ss 18 of LegiScan's 40.
 */
export function aliasNumber(state: string, number: string): string {
  if (state === 'GA') {
    const m = number.toUpperCase().match(/^([A-Z]+)\s*(\d+)EX$/);
    if (m) return `${m[1]} ${m[2]}`;
  }
  if (state === 'FL') {
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([HS])(?:B|JR|M|R|CR)?0*(\d+)[A-Z]?$/);
    if (m) return `${m[1]}${m[2]}`;
  }
  if (state === 'NV') {
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)(\d+)-\d+$/);
    if (m) return `${m[1]}${m[2]}A`;
  }
  if (state === 'NC') {
    // North Carolina numbers every House measure in one series and every Senate measure in another (HB 1, HJR 2, HR 778 never
    // share a number); LegiScan prints H1 / S12 for each kind. Measured on the 2026-11 dump 2015-2025: no two bills of one
    // session fold to the same key, except one pair in 2023 (task 4.x NC; 2023 stays LegiScan).
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([HS])(?:B|R|JR|CR)?0*(\d+)$/);
    if (m) return `${m[1]}${m[2]}`;
  }
  if (state === 'CO') {
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)\d{2}-(\d+)$/);
    if (m) return `${m[1]}${m[2]}`;
  }
  if (state === 'VA') {
    // Virginia: LegiScan writes a joint resolution `HJR1` / `SJR22`, Open States and LIS `HJ 1` / `SJ 22`. Measured on every
    // VA dataset on disk (2013-2027) and the 2026-11 dump: LegiScan never writes HJ/SJ and Open States never HJR/SJR, and
    // no two LegiScan bills of one session fold together (disk-gaps run, W8, 2026-12-08). HR/SR are their own series.
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([HS])JR(\d+)$/);
    if (m) return `${m[1]}J ${m[2]}`;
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
  /**
   * roll-call-pairs.tsv, this LegiScan session: Open States roll call -> LegiScan roll call, read on the legislature's record
   * (9x MS 2026 second pass: the vote sheet equals LegiScan's totals and Open States miscounts). Paired although the totals
   * differ; the bill, day and chamber must agree, and every member both hold must vote the same (the file decides WHICH roll
   * call, never that the members agree). The Open States votes written on it carry the LegiScan (= record) totals.
   */
  decidedPairs?: Map<string, string>;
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
  /** The exact pairs: [Open States roll call, LegiScan roll call]. */
  pairs: Array<[string, string]>;
  /** LegiScan vote row ids of listed copies, and stored Open States row ids of listed copies: deleted. */
  lsCopyDeletes: string[];
  osCopyDeletes: string[];
  /** Stored Open States rows (osStored) the plan neither writes nor deletes: they would stay beside the plan. */
  osStrays: Array<{ id: string; politicianId: string; externalVoteId: string }>;
  /** LegiScan roll calls that agree on bill, date, chamber, totals, question (its "RC #" aside) and every member's vote. */
  copyCandidates: Array<{ ids: string[]; undecided: string[]; doubleCounts: boolean }>;
  counts: {
    lsVotes: number; lsRollCalls: number; osVotes: number; osRollCalls: number;
    pairedExact: number; pairedPartial: number; pairedDecided: number; collisionGroups: number; lsUnpairedRollCalls: number; lsKeptOnPaired: number;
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
  // Pairs read on the record (roll-call-pairs.tsv): made despite the totals, after every check that does not read them.
  const decidedPairs: typeof exact = [];
  for (const [osId, lsId] of inp.decidedPairs ?? new Map<string, string>()) {
    const o = osRc.get(osId), l = lsRc.get(lsId);
    if (!o || !l) throw new Error(`${state}: roll-call-pairs lists ${osId} = ${lsId}; the session does not hold ${!o ? osId : lsId}`);
    const already = exact.find((p) => p.a.id === osId || p.b.id === lsId);
    if (already) {
      if (already.a.id === osId && already.b.id === lsId) continue;
      throw new Error(`${state}: roll-call-pairs lists ${osId} = ${lsId}, but ${already.a.id} already paired with ${already.b.id}`);
    }
    if (o.bill !== l.bill || o.date !== l.date || (!inp.ignoreChamber && o.chamber !== l.chamber)) {
      throw new Error(`${state}: roll-call-pairs lists ${osId} = ${lsId}, which differ in bill, day or chamber`);
    }
    const differ = [...o.votes].filter(([pid, pos]) => l.votes.has(pid) && coarse(l.votes.get(pid)!) !== coarse(pos)).map(([pid]) => pid);
    if (differ.length) throw new Error(`${state}: roll-call-pairs lists ${osId} = ${lsId}, but ${differ.length} member(s) both hold vote differently (e.g. ${differ[0]}); settle them on the record first`);
    decidedPairs.push({ a: o, b: l, pass: 'exact', collision: false });
  }
  exact.push(...decidedPairs);
  const decidedOs = new Set(decidedPairs.map((p) => p.a.id));
  const partialIds = new Set([...partialPairs, ...decidedPairs].flatMap((p) => [p.a.id, p.b.id]));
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
    const partner = pairedOs.get(v.externalVoteId);
    // A decided pair: the record's totals are LegiScan's (the file says so; the totals are what the pair was decided on).
    const vote = partner && decidedOs.has(v.externalVoteId) ? { ...v, yeaCount: partner.yea, nayCount: partner.nay } : v;
    osWrites.push({ vote, billRef: billRef(v) });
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
    heldBackOsRollCalls: [...heldBack], pairs: exact.map((p) => [p.a.id, p.b.id] as [string, string]), lsCopyDeletes, osCopyDeletes, osStrays, copyCandidates: copyCands,
    counts: {
      lsVotes: inp.lsVotes.length, lsRollCalls: lsRc.size, osVotes: inp.osVotes.length, osRollCalls: osRc.size,
      pairedExact: exact.length - partialPairs.length - decidedPairs.length, pairedPartial: partialPairs.length, pairedDecided: decidedPairs.length, collisionGroups: pairing.collisionGroups, lsUnpairedRollCalls: unpairedLs.length, lsKeptOnPaired,
      lsKept, osWritten: osWrites.length, heldBackVotes, after: lsKept + osWrites.length,
    },
  };
}

/**
 * § 3a with every stored LegiScan row kept (4x TN item 3, Chris Andrews 2026-12-09, TN 113): "Open States as base, LegiScan's
 * stored rows kept, no swap, no deletes of LegiScan rows to load Open States instead". The merge's plan is made as usual (same
 * pairing, hold-backs, bills, sponsor fills, cosponsor links), then:
 *   - no LegiScan row is deleted: an Open States vote whose member LegiScan already holds on the paired roll call is left out
 *     (a disagreement keeps LegiScan's value and stays listed; settle it on the record before the run, a correction goes into
 *     legiscan-corrections.tsv and a migration);
 *   - the double-count guard of openstates-import.ts --only-people (#2121, onlyPeoplePlan.ts dropVotesLegiScanHolds): an Open
 *     States vote is left out when LegiScan holds a row of the same member on the same bill and day (a roll call the exact pass
 *     did not pair, e.g. one LegiScan filed with other totals). A refusal only delays a gain; a wrong write counts a vote twice.
 *   - an unpaired Open States roll call is not written when it has an Open States twin (same bill, day, chamber and tally), or
 *     when LegiScan holds, that day, a roll call with its tally on which every member both hold votes the same (the vote filed
 *     under a companion bill). With `lsBills`, that last rule skips a roll call on a bill kind (the number's letters: SN, HB)
 *     no LegiScan bill of the session has: LegiScan cannot hold it under a companion of its own kind (9x MS 2026: 89 Senate
 *     confirmation roll calls on SN bills, unanimous like the bill votes that day; LegiScan holds no nomination).
 * What is written: Open States roll calls LegiScan lacks, and members Open States adds to a paired roll call.
 * Refused when the plan deletes a listed copy (LegiScan or Open States): a delete is outside this mode.
 */
export interface KeepLegiScanPlan extends MergePlan {
  keep: { heldOnPairedRollCall: number; sameBillAndDay: number; openStatesTwin: number; legiScanUnderOtherBill: number; billKindLegiScanLacks: number };
}
/** The letters of a bill number after the state's alias (`SN 12` -> SN, `HB1` -> HB). */
const billKind = (state: string, number: string) => mergeBillKey(state, number).match(/^[A-Z]*/)![0];
export function keepLegiScan(plan: MergePlan, lsVotes: LsVoteRow[], osVotes: VotePlan[], lsBills?: LsBillRow[], state = ''): KeepLegiScanPlan {
  if (plan.lsCopyDeletes.length || plan.osCopyDeletes.length) {
    throw new Error(`keep-LegiScan: the plan deletes ${plan.lsCopyDeletes.length} LegiScan and ${plan.osCopyDeletes.length} Open States copy row(s); a delete is outside this mode`);
  }
  const onRollCall = new Set(lsVotes.map((r) => `${r.externalVoteId}|${r.politicianId}`));
  const onBillDay = new Set(lsVotes.map((r) => `${r.billId}|${r.voteDate}|${r.politicianId}`));
  const partner = new Map(plan.pairs);
  // An Open States twin: another Open States roll call of the session with the same bill, day, chamber, yea and nay (TN 113:
  // the dump lists ~1,400 roll calls twice, "Passed" and "Passed (1)"). An unpaired one is never written: if its twin paired,
  // the paired one carries the members LegiScan lacks; if neither paired, which one the record holds is not known here.
  const osKey = (v: VotePlan) => [v.billExternalId, v.voteDate, v.chamber, v.yeaCount, v.nayCount].join('|');
  const osRcByKey = new Map<string, Set<string>>();
  for (const v of osVotes) { const k = osKey(v); if (!osRcByKey.has(k)) osRcByKey.set(k, new Set()); osRcByKey.get(k)!.add(v.externalVoteId); }
  // The same roll call under another bill (a companion bill: TN substitutes one chamber's bill for the other's, and the two
  // sources may file the vote under different numbers): LegiScan holds, on the same day, a roll call with the same yea and nay
  // on which every member both sources hold votes the same. An unpaired Open States roll call like that is not written.
  const lsByDayTally = new Map<string, Map<string, Map<string, string>>>(); // day|yea|nay -> LegiScan roll call -> member -> vote
  for (const r of lsVotes) {
    const k = `${r.voteDate}|${r.yeaCount}|${r.nayCount}`;
    if (!lsByDayTally.has(k)) lsByDayTally.set(k, new Map());
    const rc = lsByDayTally.get(k)!; if (!rc.has(r.externalVoteId)) rc.set(r.externalVoteId, new Map());
    rc.get(r.externalVoteId)!.set(r.politicianId, coarse(r.position));
  }
  const osRcVotes = new Map<string, Map<string, string>>();
  for (const v of osVotes) { if (!osRcVotes.has(v.externalVoteId)) osRcVotes.set(v.externalVoteId, new Map()); osRcVotes.get(v.externalVoteId)!.set(v.politicianId, coarse(v.position)); }
  const underOtherBill = new Map<string, boolean>();
  const isUnderOtherBill = (v: VotePlan) => {
    if (underOtherBill.has(v.externalVoteId)) return underOtherBill.get(v.externalVoteId)!;
    const mine = osRcVotes.get(v.externalVoteId)!;
    const hit = [...(lsByDayTally.get(`${v.voteDate}|${v.yeaCount}|${v.nayCount}`)?.values() ?? [])].some((ls) => {
      const both = [...mine].filter(([pid]) => ls.has(pid));
      return both.length > 0 && both.every(([pid, pos]) => ls.get(pid) === pos);
    });
    underOtherBill.set(v.externalVoteId, hit);
    return hit;
  };
  const lsKinds = lsBills ? new Set(lsBills.map((b) => billKind(state, b.number))) : null;
  const kindLacking = (v: VotePlan) => lsKinds !== null && !lsKinds.has(billKind(state, v.billNumber));
  const osWrites: OsVoteWrite[] = [];
  let heldOnPairedRollCall = 0, sameBillAndDay = 0, openStatesTwin = 0, legiScanUnderOtherBill = 0, billKindLegiScanLacks = 0;
  for (const w of plan.osWrites) {
    const ls = partner.get(w.vote.externalVoteId);
    if (ls && onRollCall.has(`${ls}|${w.vote.politicianId}`)) { heldOnPairedRollCall++; continue; }
    if ('lsBillId' in w.billRef && onBillDay.has(`${w.billRef.lsBillId}|${w.vote.voteDate}|${w.vote.politicianId}`)) { sameBillAndDay++; continue; }
    if (!ls && (osRcByKey.get(osKey(w.vote))?.size ?? 0) > 1) { openStatesTwin++; continue; }
    if (!ls && isUnderOtherBill(w.vote)) {
      if (!kindLacking(w.vote)) { legiScanUnderOtherBill++; continue; }
      billKindLegiScanLacks++;
    }
    osWrites.push(w);
  }
  const paired = new Set(plan.pairs.map(([, l]) => l));
  return {
    ...plan, osWrites, lsDeletes: [],
    keep: { heldOnPairedRollCall, sameBillAndDay, openStatesTwin, legiScanUnderOtherBill, billKindLegiScanLacks },
    counts: {
      ...plan.counts, lsKept: lsVotes.length, lsKeptOnPaired: lsVotes.filter((r) => paired.has(r.externalVoteId)).length,
      osWritten: osWrites.length, after: lsVotes.length + osWrites.length,
    },
  };
}

/**
 * A second keep-LegiScan pass (9x MS 2026, follow-ups run 4): the session was merged with --keep-legiscan once and holds that
 * run's Open States rows; a later change (a decided pair, the bill-kind rule) lets the plan write more. Nothing is deleted and
 * nothing stored is written again: the plan is made exactly as the first pass made it (same LegiScan rows: keep-LegiScan
 * deleted none), then
 *   - every stored Open States row must be one the plan writes (else the plan is not the first pass plus additions: refused);
 *   - the rows already stored are left out; the rest are written;
 *   - the plan's new (Open States only) bills must be exactly the session's stored Open States bills: their ids are used, none
 *     is inserted again;
 *   - votes only: a sponsor fill or cosponsor link left in the plan is refused (the first pass wrote them).
 */
export interface SecondPassPlan extends KeepLegiScanPlan {
  heldBillIds: Map<string, string>;
  secondPass: { storedOs: number; alreadyStored: number; toWrite: number };
}
export function planSecondPass(plan: KeepLegiScanPlan, stored: { osKeys: Set<string>; osBills: Map<string, string> }): SecondPassPlan {
  if (plan.sponsorFills.length || plan.cosponsorAdds.length) {
    throw new Error(`second pass: the plan still has ${plan.sponsorFills.length} sponsor fill(s) and ${plan.cosponsorAdds.length} cosponsor link(s); a second pass writes votes only`);
  }
  if (plan.lsDeletes.length || plan.lsCopyDeletes.length || plan.osCopyDeletes.length) throw new Error('second pass: the plan deletes rows; a second pass never deletes');
  const planned = new Set(plan.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`));
  const notPlanned = [...stored.osKeys].filter((k) => !planned.has(k));
  if (notPlanned.length) throw new Error(`second pass: ${notPlanned.length} stored Open States row(s) not in the plan (e.g. ${notPlanned[0]}); the plan is not the first pass plus additions`);
  const newIds = new Set(plan.newBills.map((b) => b.externalId));
  const missing = [...newIds].filter((id) => !stored.osBills.has(id));
  const extra = [...stored.osBills.keys()].filter((id) => !newIds.has(id));
  if (missing.length || extra.length) {
    throw new Error(`second pass: the plan's new bills are not the stored Open States bills (${missing.length} not stored, e.g. ${missing[0] ?? '-'}; ${extra.length} stored, not planned, e.g. ${extra[0] ?? '-'})`);
  }
  const osWrites = plan.osWrites.filter((w) => !stored.osKeys.has(`${w.vote.externalVoteId}|${w.vote.politicianId}`));
  return {
    ...plan, osWrites, newBills: [], heldBillIds: new Map(stored.osBills),
    secondPass: { storedOs: stored.osKeys.size, alreadyStored: plan.osWrites.length - osWrites.length, toWrite: osWrites.length },
    counts: { ...plan.counts, osWritten: osWrites.length, after: plan.counts.lsKept + stored.osKeys.size + osWrites.length },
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

/**
 * Add-only (ADR 0010 § 3a item 5; bill-history task 37). A session already merged, and people linked to LegiScan only
 * AFTER the merge: their LegiScan rows were never loaded, so the session holds only their Open States rows. A plain
 * LegiScan fill would add a row on every roll call Open States already holds (a second copy under another
 * external_vote_id). This answers: which of their LegiScan rows would the merge have KEPT, had they been linked then?
 *
 * The merge is planned twice against the ORIGINAL LegiScan rows (`lsVotes` = the database's plus every earlier run's
 * rollback file, as `--prior-rollback` does): once as it ran, once with the named people's dataset rows (`addRows`)
 * added. Pairing reads the roll call's own totals, so the added rows cannot move it; that is asserted, with every other
 * decision on the rows already held (a collision is settled by member disagreements, which the added rows could tip).
 * An added row the merge would delete (Open States holds that member's vote on the paired roll call) is not written;
 * every other added row is: a roll call Open States lacks or held back, or a member Open States leaves out of a paired
 * one. An added row on a roll call roll-call-copies.tsv lists as a LegiScan copy is not written either (`onCopy`): the
 * merge deletes copy rows, and planMerge has asserted the copy is the same roll call as the one it copies, with the same
 * voters, so the member's row on that roll call stands for it (ME 131/132, task 57, 2026-12-18). Refused: a session
 * whose merge is not complete (a row still to delete, a stored Open States row outside the plan, or a plan Open States
 * row not stored), and an added row of a person who already holds LegiScan rows in it.
 * Pure. Never deletes, never overwrites.
 */
export interface AddOnlyInput extends MergeInput {
  /** The named people's rows from the session's LegiScan dataset; ids unique and not row ids of the database. */
  addRows: LsVoteRow[];
  /** Ids of the rows earlier runs deleted (their rollback files). They are in `lsVotes` too. */
  priorDeleted: Set<string>;
  /** Open States rows the database holds for the session now (`${externalVoteId}|${politicianId}`). */
  osStoredKeys: Set<string>;
}
export interface AddOnlyPlan {
  adds: LsVoteRow[];
  /** Added rows not written: Open States holds the member's vote on the paired roll call. */
  replacedByOs: LsVoteRow[];
  /** Added rows not written: on a listed LegiScan copy; the member's row on the roll call it copies stands for it. */
  onCopy: LsVoteRow[];
  perPerson: Map<string, { adds: number; replacedByOs: number; onPaired: number; onCopy: number }>;
  counts: { addRows: number; adds: number; addsOnPaired: number; replacedByOs: number; onCopy: number; pairedExact: number; heldBack: number; lsKeptNow: number };
}
export function planAddOnly(inp: AddOnlyInput): AddOnlyPlan {
  const { addRows, priorDeleted, osStoredKeys, ...merge } = inp;
  const held = new Set(merge.lsVotes.map((r) => r.id));
  const named = new Set(addRows.map((r) => r.politicianId));
  const already = merge.lsVotes.filter((r) => named.has(r.politicianId));
  if (already.length) throw new Error(`add-only: ${new Set(already.map((r) => r.politicianId)).size} named person(s) already hold LegiScan rows in the session (e.g. ${already[0].politicianId}); add-only is for people linked after the merge`);
  const addIds = new Set(addRows.map((r) => r.id));
  if (addIds.size !== addRows.length || addRows.some((r) => held.has(r.id))) throw new Error('add-only: an added row id is repeated or is a row id of the session');
  const keys = new Set(addRows.map((r) => `${r.externalVoteId}|${r.politicianId}`));
  if (keys.size !== addRows.length) throw new Error('add-only: a person has two added rows on one roll call');

  // The merge as it ran (re-planned): it must be complete, and the Open States rows it writes must be the stored ones.
  const fullBase = planMerge(merge);
  const base = rebaseOnPriorDeletes(fullBase, priorDeleted);
  const left = base.lsDeletes.length + base.lsCopyDeletes.length + base.osCopyDeletes.length;
  if (left) throw new Error(`add-only: the merge of this session is not complete (${left} row(s) still to delete); run openstates-merge.ts first`);
  const planned = new Set(base.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`));
  const notStored = [...planned].filter((k) => !osStoredKeys.has(k));
  const notPlanned = [...osStoredKeys].filter((k) => !planned.has(k));
  if (notStored.length || notPlanned.length) {
    throw new Error(`add-only: the stored Open States rows are not the merge's (${notStored.length} planned but not stored, e.g. ${notStored[0] ?? '-'}; ${notPlanned.length} stored but not planned, e.g. ${notPlanned[0] ?? '-'})`);
  }

  // The merge with the named people's rows added. Every decision on the rows already held must be unchanged.
  const withAdds = planMerge({ ...merge, lsVotes: [...merge.lsVotes, ...addRows] });
  const sameSet = (a: Iterable<string>, b: Iterable<string>) => { const x = new Set(a), y = new Set(b); return x.size === y.size && [...x].every((k) => y.has(k)); };
  const changed: string[] = [];
  if (!sameSet(withAdds.lsDeletes.filter((id) => !addIds.has(id)), fullBase.lsDeletes)) changed.push('LegiScan rows deleted');
  if (!sameSet(withAdds.lsCopyDeletes.filter((id) => !addIds.has(id)), fullBase.lsCopyDeletes)) changed.push('copy rows deleted');
  if (!sameSet(withAdds.heldBackOsRollCalls, fullBase.heldBackOsRollCalls)) changed.push('Open States roll calls held back');
  if (!sameSet(withAdds.osWrites.map((w) => `${w.vote.externalVoteId}|${w.vote.politicianId}`), planned)) changed.push('Open States rows written');
  // A flagged pair is listed against its nearest LegiScan candidate; only the Open States side is a decision (held back).
  const flagKey = (f: Flagged) => `${f.kind}|${f.os}`;
  if (!sameSet(withAdds.flagged.map(flagKey), fullBase.flagged.map(flagKey))) changed.push('flagged roll calls');
  // Every pair the merge made stays, with the same partner. A new pair (an Open States roll call the merge wrote whole now
  // meets a LegiScan roll call only the added rows hold) changes nothing held: those added rows are simply not written.
  const pairsNow = new Map(withAdds.pairs);
  if (fullBase.pairs.some(([os, ls]) => pairsNow.get(os) !== ls)) changed.push('roll calls paired');
  if (changed.length) throw new Error(`add-only: the added rows change the merge's decisions on rows already held (${changed.join(', ')}); not an add-only case`);
  const copyWith = new Set(withAdds.lsCopyDeletes);

  const deletedWith = new Set(withAdds.lsDeletes);
  const pairedLs = new Set(withAdds.pairs.map(([, ls]) => ls));
  const adds: LsVoteRow[] = [], replacedByOs: LsVoteRow[] = [], onCopy: LsVoteRow[] = [];
  const perPerson = new Map<string, { adds: number; replacedByOs: number; onPaired: number; onCopy: number }>();
  let addsOnPaired = 0;
  for (const r of addRows) {
    const t = perPerson.get(r.politicianId) ?? { adds: 0, replacedByOs: 0, onPaired: 0, onCopy: 0 };
    if (copyWith.has(r.id)) { onCopy.push(r); t.onCopy++; } else if (deletedWith.has(r.id)) { replacedByOs.push(r); t.replacedByOs++; } else {
      adds.push(r); t.adds++;
      if (pairedLs.has(r.externalVoteId)) { t.onPaired++; addsOnPaired++; }
    }
    perPerson.set(r.politicianId, t);
  }
  return {
    adds, replacedByOs, onCopy, perPerson,
    counts: { addRows: addRows.length, adds: adds.length, addsOnPaired, replacedByOs: replacedByOs.length, onCopy: onCopy.length, pairedExact: fullBase.counts.pairedExact,
      heldBack: fullBase.heldBackOsRollCalls.length, lsKeptNow: base.counts.lsKept },
  };
}

/**
 * Add-only SPONSORSHIPS (bill-history task 48). The vote add-only above leaves out the named people's LegiScan
 * sponsorships: the weekly importer writes sponsors only when it creates a bill, so a person linked after the session's
 * bills were loaded has none from LegiScan; the merge then added the Open States links it found for them. This plans the
 * LegiScan ones the session does not hold yet, from planMemberFill's `cosponsors` and `sponsorFills` (a fill is offered
 * only where the bill has no sponsor). Rules, in order, for a cosponsorship (bill, person):
 *   - the bill already lists the person as a cosponsor (Open States put it there, or LegiScan did): held, not written;
 *   - the person is the bill's sponsor, now or by a fill in this plan: not written (both importers keep the lead out of
 *     the cosponsor list; billHistoryWrite.ts since #1979);
 *   - otherwise written.
 * A sponsor fill whose person is already a cosponsor of that bill is REFUSED (listed, not written): filling it would
 * leave the lead in the cosponsor list, and add-only never deletes the link. Pure. Never deletes, never overwrites.
 */
export interface SponsorAddOnlyInput {
  lsBills: LsBillRow[];
  /** planMemberFill output for the named people: [bill row id, politician id]. */
  cosponsors: Array<[string, string]>;
  sponsorFills: Array<[string, string]>;
}
export interface SponsorAddOnlyPlan {
  cosponsorAdds: Array<[string, string]>;
  sponsorFills: Array<[string, string]>;
  heldCosponsor: Array<[string, string]>;
  leadNotCosponsor: Array<[string, string]>;
  fillRefused: Array<[string, string]>;
  perPerson: Map<string, { cosponsors: number; sponsors: number; held: number; lead: number; refused: number }>;
}
export function planAddOnlySponsors(inp: SponsorAddOnlyInput): SponsorAddOnlyPlan {
  const bills = new Map(inp.lsBills.map((b) => [b.id, b]));
  const out: SponsorAddOnlyPlan = { cosponsorAdds: [], sponsorFills: [], heldCosponsor: [], leadNotCosponsor: [], fillRefused: [], perPerson: new Map() };
  const tally = (pid: string, k: 'cosponsors' | 'sponsors' | 'held' | 'lead' | 'refused') => {
    const t = out.perPerson.get(pid) ?? { cosponsors: 0, sponsors: 0, held: 0, lead: 0, refused: 0 };
    t[k]++; out.perPerson.set(pid, t);
  };
  const fillOf = new Map<string, string>();
  for (const [bid, pid] of inp.sponsorFills) {
    const b = bills.get(bid);
    if (!b) throw new Error(`add-only sponsors: sponsor fill on bill ${bid}, not a LegiScan bill of the session`);
    if (b.sponsorId) throw new Error(`add-only sponsors: sponsor fill on bill ${bid}, which has a sponsor (${b.sponsorId}); a fill never overwrites`);
    if (fillOf.has(bid)) throw new Error(`add-only sponsors: two sponsor fills on bill ${bid}`);
    if (b.cosponsorIds.includes(pid)) { out.fillRefused.push([bid, pid]); tally(pid, 'refused'); continue; }
    fillOf.set(bid, pid); out.sponsorFills.push([bid, pid]); tally(pid, 'sponsors');
  }
  const seen = new Set<string>();
  for (const [bid, pid] of inp.cosponsors) {
    const b = bills.get(bid);
    if (!b) throw new Error(`add-only sponsors: cosponsorship on bill ${bid}, not a LegiScan bill of the session`);
    const k = `${bid}|${pid}`;
    if (seen.has(k)) throw new Error(`add-only sponsors: cosponsorship ${k} offered twice`);
    seen.add(k);
    if (b.cosponsorIds.includes(pid)) { out.heldCosponsor.push([bid, pid]); tally(pid, 'held'); continue; }
    if ((fillOf.get(bid) ?? b.sponsorId) === pid) { out.leadNotCosponsor.push([bid, pid]); tally(pid, 'lead'); continue; }
    out.cosponsorAdds.push([bid, pid]); tally(pid, 'cosponsors');
  }
  return out;
}

/**
 * The control for planAddOnlySponsors: people linked BEFORE the session's bills were loaded. Their stored links on the
 * session's LegiScan bills must be exactly what LegiScan names (planMemberFill run for them with their own sponsor_ids
 * hidden, so their leads come back as fills) plus what the merge added from Open States (matched bills where Open States
 * names them, as cosponsor or as the sponsor of a bill LegiScan left without one). `lacking`: LegiScan names it, the
 * session does not hold it. `unexplained`: the session holds it and neither source names it. Pure.
 */
export function sponsorControl(inp: {
  pid: string; lsBills: LsBillRow[]; osBills: BillPlan[]; billMatch: Map<string, string>;
  lsCosponsors: Array<[string, string]>; lsLeads: Array<[string, string]>;
}): { heldCo: number; heldLead: number; lacking: string[]; unexplained: string[] } {
  const { pid } = inp;
  const expCo = new Set(inp.lsCosponsors.filter(([, p]) => p === pid).map(([b]) => b));
  const expLead = new Set(inp.lsLeads.filter(([, p]) => p === pid).map(([b]) => b));
  const osCo = new Set<string>(), osLead = new Set<string>();
  for (const ob of inp.osBills) {
    const lid = inp.billMatch.get(ob.externalId); if (!lid) continue;
    if (ob.cosponsorIds.includes(pid)) osCo.add(lid);
    if (ob.sponsorId === pid) osLead.add(lid);
  }
  const heldCo = new Set(inp.lsBills.filter((b) => b.cosponsorIds.includes(pid)).map((b) => b.id));
  const heldLead = new Set(inp.lsBills.filter((b) => b.sponsorId === pid).map((b) => b.id));
  const lacking = [...[...expCo].filter((b) => !heldCo.has(b)).map((b) => `cosponsor ${b}`), ...[...expLead].filter((b) => !heldLead.has(b)).map((b) => `sponsor ${b}`)];
  const unexplained = [...[...heldCo].filter((b) => !expCo.has(b) && !osCo.has(b)).map((b) => `cosponsor ${b}`),
    ...[...heldLead].filter((b) => !expLead.has(b) && !osLead.has(b)).map((b) => `sponsor ${b}`)];
  return { heldCo: heldCo.size, heldLead: heldLead.size, lacking, unexplained };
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

export async function writeMerge(query: Query, sessionId: string, jurisdiction: string, identifier: string, plan: MergePlan,
  heldBillIds?: Map<string, string>): Promise<MergeWriteResult> {
  // New Open States bills, in the LegiScan session. A second pass (planSecondPass) inserts none: its bills are stored (heldBillIds).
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
      const billId = 'lsBillId' in billRef ? billRef.lsBillId : billIds.get(billRef.osExternalId) ?? heldBillIds?.get(billRef.osExternalId);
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
