/**
 * addOnly.ts — the weekly LegiScan job's add-only mode for a merged session (ADR 0010 § 3a item 5, bill-history task 49).
 *
 * A session the crosswalk marks `openstates+legiscan` was merged (scripts/bill-history/openstates-merge.ts): Open States
 * is its base, and LegiScan supplies only what Open States lacks. A plain reload would re-create the LegiScan rows the
 * merge deleted (a second copy of every roll call Open States holds), so until this mode the job skipped such a session
 * and a roll call LegiScan added later never reached the database.
 *
 * This decides, per roll call of the session's LegiScan dataset, whether the job may write it. Pure: no database, no
 * files. The rule, in the order it is applied (the first that fits decides):
 *
 *   held          The session already holds a LegiScan row of this roll call. Never re-written, never extended: the
 *                 merge (or an earlier week) decided it. Members linked to LegiScan after the merge are added by
 *                 `openstates-merge.ts --add-only`, which re-plans the merge for them; not here.
 *   no_date       LegiScan gives no date (the importer would write today's): it cannot be paired, so it is not written.
 *   bill_not_held Its bill is not a LegiScan bill row of the session. Add-only mode writes votes only, never a bill: a
 *                 new LegiScan bill could be the twin of an Open States bill the merge inserted (one bill, two rows).
 *   listed_copy   roll-call-copies.tsv lists it as a copy (or a partial listing) of another roll call.
 *   wrong_bill    legiscan-corrections.tsv lists it as another bill's vote (the journal shows it; weeklyGuard.ts).
 *   os_same_key   A stored roll call of another source (Open States, or any non-LegiScan row) has its bill, date, yea and
 *                 nay: Open States holds it. This is the merge's exact pass (rollCallPairing.ts) without the chamber,
 *                 because stored Open States rows carry none; so it refuses at least everything the merge would pair,
 *                 and a collision (several roll calls with one key) is refused rather than settled by member votes.
 *   os_near       A stored roll call of another source on the same bill within 3 days, not taken by another LegiScan
 *                 roll call. The merge would have held that Open States roll call back as a possible second copy and
 *                 kept the LegiScan one; here the Open States one is already written, so writing this one could count
 *                 a vote twice. "Taken" means its exact key is shared by exactly one stored roll call of another source
 *                 and exactly one other LegiScan roll call (the merge's pair, collision-free). It also covers the merge's
 *                 loose passes (same totals within 3 days; same date, other totals).
 *   ls_twin       Another LegiScan roll call (stored, or in the dataset) agrees on bill, date, chamber, totals and
 *                 question (its "RC #" aside), and roll-call-copies.tsv has not decided the pair `real`: LegiScan re-adds
 *                 roll calls under new ids (Nevada 2023: 267), so a twin could count twice.
 *   write         None of the above: Open States holds no roll call it pairs with. Written whole, for every member the
 *                 job's bridge links (a carry-over repeat is still left out, carryOver.ts), insert-only.
 *
 * A refusal only delays a gain: the roll call stays in LegiScan's dataset and the refusal is counted in the run's log
 * row. A wrong write would count a vote twice. So every doubt refuses.
 *
 * As a second check, the merge's own pairing (pairRollCalls, without the chamber) is run over the stored roll calls of
 * other sources against every LegiScan roll call; a roll call it pairs in any pass that the rule above would write
 * throws, because that would mean the two disagree.
 */
import { mergeBillKey, lsChamber, questionSansRc } from '../openstates/mergeHeld.js';
import { pairRollCalls, type RollCall } from '../openstates/rollCallPairing.js';

/** One roll call of the LegiScan dataset, as the job reads it. */
export interface DatasetRollCall {
  /** LegiScan roll_call_id. Stored as external_vote_id `legiscan-<id>`. */
  id: number;
  /** LegiScan bill_id (`legiscan-<bill_id>` is the bill row's external_id). */
  billId: number;
  billNumber: string;
  /** YYYY-MM-DD, or null when LegiScan gives none. */
  date: string | null;
  question: string;
  yea: number;
  nay: number;
}

/** One roll call the session holds, any source, read by session_id. */
export interface StoredRollCall {
  externalVoteId: string;
  source: string;
  /** The number of the bill row its votes point at. */
  billNumber: string;
  date: string | null;
  yea: number;
  nay: number;
  question: string;
}

export type AddOnlyReason = 'held' | 'no_date' | 'bill_not_held' | 'listed_copy' | 'wrong_bill' | 'os_same_key' | 'os_near' | 'ls_twin';

export interface AddOnlyDecision {
  id: number;
  write: boolean;
  reason?: AddOnlyReason;
  /** For a refusal: the roll call it was refused for (`ocd-vote/…`, `legiscan-…`). */
  against?: string;
}

export interface AddOnlyInput {
  state: string;
  dataset: DatasetRollCall[];
  stored: StoredRollCall[];
  /** external_id of every LegiScan bill row of the session (`legiscan-<bill_id>`). */
  heldLegiscanBills: ReadonlySet<string>;
  /** roll-call-copies.tsv, this session's LegiScan decisions (sessionCopies): copy ids, and pairs decided real. */
  lsCopies?: ReadonlySet<string>;
  lsReal?: ReadonlySet<string>;
  /** legiscan-corrections.tsv `wrong_bill` roll calls of this session (`legiscan-<id>`): another bill's vote, never written. */
  lsWrongBill?: ReadonlySet<string>;
}

export interface AddOnlyResult {
  decisions: AddOnlyDecision[];
  /** Roll calls to write (ids). */
  write: Set<number>;
  counts: Record<AddOnlyReason | 'write', number>;
}

const NEAR_DAYS = 3;
const days = (a: string, b: string) => Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;
const lsId = (id: number) => `legiscan-${id}`;

export function planWeeklyAddOnly(inp: AddOnlyInput): AddOnlyResult {
  const { state } = inp;
  const key = (number: string) => mergeBillKey(state, number);
  const exactKey = (bill: string, date: string, yea: number, nay: number) => `${bill}|${date}|${yea}|${nay}`;
  const twinKey = (number: string, date: string | null, question: string, yea: number, nay: number) =>
    [key(number), date ?? '', lsChamber(question) ?? '', yea, nay, questionSansRc(question)].join('|');

  const storedLs = inp.stored.filter((r) => r.source === 'legiscan');
  const others = inp.stored.filter((r) => r.source !== 'legiscan');
  const heldLs = new Set(storedLs.map((r) => r.externalVoteId));
  const lsCopies = inp.lsCopies ?? new Set<string>();
  const lsReal = inp.lsReal ?? new Set<string>();
  const lsWrongBill = inp.lsWrongBill ?? new Set<string>();

  // Every LegiScan roll call we know of: the dataset's, and stored ones the dataset no longer lists.
  const lsAll = new Map<string, { bill: string; date: string | null; yea: number; nay: number; twin: string }>();
  for (const r of inp.dataset) lsAll.set(lsId(r.id), { bill: key(r.billNumber), date: r.date, yea: r.yea, nay: r.nay, twin: twinKey(r.billNumber, r.date, r.question, r.yea, r.nay) });
  for (const r of storedLs) if (!lsAll.has(r.externalVoteId)) lsAll.set(r.externalVoteId, { bill: key(r.billNumber), date: r.date, yea: r.yea, nay: r.nay, twin: twinKey(r.billNumber, r.date, r.question, r.yea, r.nay) });

  // Exact-key groups, chamber left out: which roll calls of other sources and which LegiScan roll calls share a key.
  const otherByKey = new Map<string, string[]>();
  for (const o of others) {
    if (!o.date) continue;
    const k = exactKey(key(o.billNumber), o.date, o.yea, o.nay);
    otherByKey.set(k, [...(otherByKey.get(k) ?? []), o.externalVoteId]);
  }
  const lsByKey = new Map<string, string[]>();
  for (const [id, r] of lsAll) {
    if (!r.date) continue;
    const k = exactKey(r.bill, r.date, r.yea, r.nay);
    lsByKey.set(k, [...(lsByKey.get(k) ?? []), id]);
  }
  /** The LegiScan roll call a stored roll call of another source is paired with, when the pair is collision-free. */
  const takenBy = (o: StoredRollCall): string | null => {
    if (!o.date) return null;
    const k = exactKey(key(o.billNumber), o.date, o.yea, o.nay);
    const os = otherByKey.get(k) ?? [], ls = lsByKey.get(k) ?? [];
    return os.length === 1 && ls.length === 1 ? ls[0] : null;
  };
  const othersByBill = new Map<string, StoredRollCall[]>();
  for (const o of others) { const b = key(o.billNumber); othersByBill.set(b, [...(othersByBill.get(b) ?? []), o]); }
  const lsByTwin = new Map<string, string[]>();
  for (const [id, r] of lsAll) lsByTwin.set(r.twin, [...(lsByTwin.get(r.twin) ?? []), id]);

  const decisions: AddOnlyDecision[] = [];
  const seen = new Set<number>();
  for (const r of inp.dataset) {
    if (seen.has(r.id)) continue; // a roll call listed under two bills' vote stubs is decided once
    seen.add(r.id);
    const id = lsId(r.id);
    const refuse = (reason: AddOnlyReason, against?: string) => decisions.push({ id: r.id, write: false, reason, against });
    if (heldLs.has(id)) { refuse('held'); continue; }
    if (!r.date) { refuse('no_date'); continue; }
    if (!inp.heldLegiscanBills.has(`legiscan-${r.billId}`)) { refuse('bill_not_held'); continue; }
    if (lsCopies.has(id)) { refuse('listed_copy'); continue; }
    if (lsWrongBill.has(id)) { refuse('wrong_bill'); continue; }
    const bill = key(r.billNumber);
    const same = otherByKey.get(exactKey(bill, r.date, r.yea, r.nay));
    if (same?.length) { refuse('os_same_key', same[0]); continue; }
    const near = (othersByBill.get(bill) ?? []).find((o) => o.date && days(o.date, r.date!) <= NEAR_DAYS && (takenBy(o) ?? id) === id);
    if (near) { refuse('os_near', near.externalVoteId); continue; }
    const twin = (lsByTwin.get(twinKey(r.billNumber, r.date, r.question, r.yea, r.nay)) ?? []).find((t) => t !== id && !lsReal.has(`${id}|${t}`));
    if (twin) { refuse('ls_twin', twin); continue; }
    decisions.push({ id: r.id, write: true });
  }

  const write = new Set(decisions.filter((d) => d.write).map((d) => d.id));
  crossCheckWithMergePairing(state, others, lsAll, write);

  const counts = { held: 0, no_date: 0, bill_not_held: 0, listed_copy: 0, wrong_bill: 0, os_same_key: 0, os_near: 0, ls_twin: 0, write: 0 } as AddOnlyResult['counts'];
  for (const d of decisions) counts[d.write ? 'write' : d.reason!]++;
  return { decisions, write, counts };
}

/**
 * The merge's pairing, run as it runs (rollCallPairing.ts, without the chamber): every pass, every LegiScan roll call.
 * A roll call it pairs with a stored roll call of another source must not be written. Throws if the rule disagrees.
 */
export function crossCheckWithMergePairing(
  state: string, others: StoredRollCall[], lsAll: Map<string, { bill: string; date: string | null; yea: number; nay: number }>, write: Set<number>,
): void {
  if (!write.size || !others.length) return;
  const rc = (id: string, bill: string, date: string | null, yea: number, nay: number): RollCall => ({ id, bill, date, chamber: null, yea, nay, question: '', votes: new Map() });
  const a = new Map<string, RollCall>();
  for (const o of others) if (!a.has(o.externalVoteId)) a.set(o.externalVoteId, rc(o.externalVoteId, mergeBillKey(state, o.billNumber), o.date, o.yea, o.nay));
  const b = new Map<string, RollCall>();
  for (const [id, r] of lsAll) b.set(id, rc(id, r.bill, r.date, r.yea, r.nay));
  const paired = pairRollCalls(a, b, { ignoreChamber: true }).pairs.filter((p) => write.has(Number(p.b.id.slice('legiscan-'.length))));
  if (paired.length) {
    const p = paired[0];
    throw new Error(`${state}: add-only would write ${p.b.id}, which the merge's pairing pairs with ${p.a.id} (${p.pass}); refusing the session`);
  }
}
