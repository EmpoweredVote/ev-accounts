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
 */
import { billKey } from '../legiscanSeatCheck.js';
import type { BillPlan, SessionPlan, VotePlan } from './billHistory.js';
import { writeSubjectsAndQueue } from './billHistoryWrite.js';
import { coarse, groupRollCalls, pairRollCalls, type Chamber, type RollCall } from './rollCallPairing.js';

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
 */
export function aliasNumber(state: string, number: string): string {
  if (state === 'NV') {
    const m = number.toUpperCase().replace(/\s+/g, '').match(/^([A-Z]+)(\d+)-\d+$/);
    if (m) return `${m[1]}${m[2]}A`;
  }
  return number;
}
export const mergeBillKey = (state: string, number: string) => billKey(aliasNumber(state, number));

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
  counts: {
    lsVotes: number; lsRollCalls: number; osVotes: number; osRollCalls: number;
    pairedExact: number; collisionGroups: number; lsUnpairedRollCalls: number; lsKeptOnPaired: number;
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
  const lsRc = groupRollCalls(inp.lsVotes, (r) => r.externalVoteId, (r) => ({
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
  const flagged: Flagged[] = pairing.pairs.filter((p) => p.pass !== 'exact').map((p) => ({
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
  for (const r of inp.lsVotes) lsRow.set(`${r.externalVoteId}|${r.politicianId}`, r);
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
  for (const r of inp.lsVotes) {
    if (!deleted.has(r.id)) continue;
    const os = lsToOs.get(r.externalVoteId);
    if (!os || !written.has(`${os}|${r.politicianId}`)) throw new Error(`${state}: LegiScan row ${r.id} would be deleted with no Open States replacement`);
  }
  if (deleted.size !== lsDeletes.length) throw new Error(`${state}: a LegiScan row is listed for deletion twice`);

  const lsKeptOnPaired = inp.lsVotes.filter((r) => pairedLs.has(r.externalVoteId) && !deleted.has(r.id)).length;
  const lsKept = inp.lsVotes.length - lsDeletes.length;
  return {
    billMatch, newBills, lsOnlyBills, sponsorFills, sponsorDiffers, cosponsorAdds, osWrites, lsDeletes, disagreements, flagged,
    heldBackOsRollCalls: [...heldBack],
    counts: {
      lsVotes: inp.lsVotes.length, lsRollCalls: lsRc.size, osVotes: inp.osVotes.length, osRollCalls: osRc.size,
      pairedExact: exact.length, collisionGroups: pairing.collisionGroups, lsUnpairedRollCalls: unpairedLs.length, lsKeptOnPaired,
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
  const planned = new Set(plan.lsDeletes);
  const notPlanned = [...priorDeleted].filter((id) => !planned.has(id));
  if (notPlanned.length) {
    throw new Error(`${notPlanned.length} LegiScan row(s) an earlier run deleted would now be kept; they would need restoring from its rollback file (e.g. ${notPlanned.slice(0, 3).join(', ')})`);
  }
  const lsDeletes = plan.lsDeletes.filter((id) => !priorDeleted.has(id));
  const lsKept = plan.counts.lsVotes - priorDeleted.size - lsDeletes.length;
  return {
    ...plan, lsDeletes, disagreements: plan.disagreements.filter((d) => !priorDeleted.has(d.lsRowId)), priorDeleted: priorDeleted.size,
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
