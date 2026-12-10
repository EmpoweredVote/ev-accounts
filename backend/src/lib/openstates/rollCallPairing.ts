/**
 * rollCallPairing.ts — pair two sources' copies of one session's roll calls, and compare their member votes.
 *
 * Moved out of scripts/bill-history/overlap-check.ts (Task 3.2) so the legislature loader's gate (Task 5.b,
 * legislatureHistory.ts) pairs roll calls exactly as the overlap check does. Pure: no database, no files.
 *
 * Roll calls are paired by bill number + date + chamber + yea and nay totals, never by order, in three passes:
 *   1. exact: bill, date, chamber, yea, nay;
 *   2. date_differs: bill, chamber, yea, nay, dates within 3 days;
 *   3. totals_differ: bill, date, chamber.
 * A key shared by several roll calls on one side (two amendments on one day with the same tally) is a collision: it
 * is paired by fewest member disagreements, ties by id, so the result does not depend on input order.
 * A roll call stored with totals 0-0 although its members voted has unknown totals: pairUnknownTotals (opt-in) pairs it on
 * bill + date + chamber and its members instead (pass `members`).
 *
 * Action text (opt-in, `text`; ACTION_TEXT_STATES): where both sources carry the legislature's own action text with its tally
 * (Virginia: LIS writes "House: VOTE: Passage #2 (100-Y 0-N)", and LegiScan and Open States both copy it), a pass `text` runs
 * first: bill + date + chamber + that text, one roll call on each side only. In every later pass two roll calls whose texts
 * are both known and differ are never a pair. Why: Open States' VA House floor totals leave out the Speaker (it stores 99-0 for
 * LIS's 100-Y), so on totals alone LegiScan's "Block Vote Passage (99-Y 0-N)" paired Open States' "Passage #2 (100-Y 0-N)" (VA
 * 2022 HB 1060 and 19 more bills on 2022-02-03; bill-history 9x VA people leads, 2026-12-08).
 * Core text (opt-in, `core`): where one side's text carries no tally (Open States' VA 2017-2019 questions: "Senate: Engrossment
 * reconsidered by Senate"), the text pass cannot key it, so a pass `core` runs next: bill + date + chamber + the text with its
 * tally aside, one roll call on each side only. In every later pass a candidate of the same core text is taken first. A
 * different core text still pairs on totals (a wording variant is the same vote). Why: on totals alone VA 2019 SJ 292's
 * LegiScan "Agreed to by Senate (38-Y 0-N)" paired Open States' "Engrossment reconsidered by Senate" (ties broken by id), and
 * members were written beside their own row on the true twin (CA_0692 deleted 120; 9x VA superseded copies, 2026-12-09).
 */

export type Chamber = 'lower' | 'upper' | null;

export interface RollCall {
  id: string;
  /** billKey() of the bill number. */
  bill: string;
  date: string | null;
  chamber: Chamber;
  yea: number;
  nay: number;
  question: string;
  /** politician id → position (yea, nay, absent, not_voting, …). */
  votes: Map<string, string>;
}

export type PairPass = 'text' | 'core' | 'exact' | 'date_differs' | 'totals_differ' | 'members';

/** States whose two sources both carry the legislature's action text with its tally (see the header). */
export const ACTION_TEXT_STATES: ReadonlySet<string> = new Set(['VA']);

/**
 * The action text of a stored or LegiScan question, as a pairing key: a trailing "RC #n" dropped, "House Committee:" read as
 * "House:", spaces folded. Null unless it ends with a tally ("(21-Y 0-N)", "(52-Y 46-N 1-A)"): a text with no tally names
 * no single roll call.
 */
export function actionText(question: string | null | undefined): string | null {
  const q = (question ?? '').replace(/\s*\bRC\s*#\s*\d*\s*$/i, '').replace(/^(House|Senate) Committee:/, '$1:').replace(/\s+/g, ' ').trim();
  return /\(\d+-Y \d+-N(?: \d+-A)?\)$/.test(q) ? q : null;
}
/**
 * The core of an action text: actionText's normalisation with the tally ("(21-Y 0-N)") set aside, so a text without a tally
 * (Open States' VA 2017-2019 questions: "Senate: Engrossment reconsidered by Senate") can be compared with LegiScan's. Null
 * when empty. Used by pairRollCalls' `core` pass (see there).
 */
export function coreText(question: string | null | undefined): string | null {
  const q = (question ?? '').replace(/\s*\bRC\s*#\s*\d*\s*$/i, '').replace(/^(House|Senate) Committee:/, '$1:').replace(/\s+/g, ' ').trim()
    .replace(/\s*\(\d+-Y \d+-N(?: \d+-A)?\)$/, '').trim();
  return q === '' ? null : q;
}
export interface Pair { a: RollCall; b: RollCall; pass: PairPass; collision: boolean }

export interface Pairing {
  pairs: Pair[];
  /** Ids of side A / side B roll calls left without a partner. */
  freeA: Set<string>;
  freeB: Set<string>;
  /** Exact-key groups with more than one roll call on a side. */
  collisionGroups: number;
}

/** yea and nay stay; every other position (absent, not voting, excused, present, other) is "did not vote". */
export const coarse = (p: string): 'yea' | 'nay' | 'did_not_vote' => (p === 'yea' || p === 'nay' ? p : 'did_not_vote');

/** Members held on both sides whose coarse positions differ. */
export function disagreementCount(a: RollCall, b: RollCall): number {
  let n = 0;
  for (const [pid, p] of a.votes) { const q = b.votes.get(pid); if (q !== undefined && coarse(p) !== coarse(q)) n++; }
  return n;
}

const days = (a: string | null, b: string | null) => (a && b ? Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000 : Infinity);

/**
 * Pair side A's roll calls with side B's. `ignoreChamber` pairs on bill, date and totals only (overlap-check
 * --no-chamber, for sessions where one side records no chamber).
 */
export function pairRollCalls(aRc: Map<string, RollCall>, bRc: Map<string, RollCall>, opts: { ignoreChamber?: boolean; text?: (r: RollCall) => string | null; core?: (r: RollCall) => string | null } = {}): Pairing {
  const ch = (r: RollCall) => (opts.ignoreChamber ? '*' : r.chamber);
  const textOf = new Map<RollCall, string | null>();
  const text = (r: RollCall) => { if (!opts.text) return null; if (!textOf.has(r)) textOf.set(r, opts.text(r)); return textOf.get(r)!; };
  // Two known texts that differ are two actions: never a pair, in any pass.
  const textsAllow = (a: RollCall, b: RollCall) => { const x = text(a), y = text(b); return x === null || y === null || x === y; };
  const coreOf = new Map<RollCall, string | null>();
  const core = (r: RollCall) => { if (!opts.core) return null; if (!coreOf.has(r)) coreOf.set(r, opts.core(r)); return coreOf.get(r)!; };
  // 0 when both core texts are known and equal: such a candidate goes first in every totals pass.
  const coreRank = (a: RollCall, b: RollCall) => { const x = core(a), y = core(b); return x !== null && x === y ? 0 : 1; };
  const pairs: Pair[] = [];
  const freeA = new Set(aRc.keys());
  const freeB = new Set(bRc.keys());
  let collisionGroups = 0;
  function pass(name: PairPass, key: (r: RollCall) => string | null, near?: (a: RollCall, b: RollCall) => boolean) {
    const byKey = new Map<string, { a: RollCall[]; b: RollCall[] }>();
    const add = (r: RollCall, side: 'a' | 'b') => {
      const k = key(r); if (k === null) return;
      const g = byKey.get(k) ?? { a: [], b: [] }; g[side].push(r); byKey.set(k, g);
    };
    for (const id of freeA) add(aRc.get(id)!, 'a');
    for (const id of freeB) add(bRc.get(id)!, 'b');
    for (const g of byKey.values()) {
      if (!g.a.length || !g.b.length) continue;
      const collision = g.a.length > 1 || g.b.length > 1;
      if (collision && (name === 'text' || name === 'core')) continue; // one text twice on a side (a repeat): the totals passes decide
      if (collision && name === 'exact') collisionGroups++;
      const cands: Array<{ a: RollCall; b: RollCall; d: number; c: number }> = [];
      for (const a of g.a) for (const b of g.b) if ((!near || near(a, b)) && textsAllow(a, b)) cands.push({ a, b, d: disagreementCount(a, b), c: coreRank(a, b) });
      cands.sort((x, y) => x.c - y.c || x.d - y.d || x.a.id.localeCompare(y.a.id) || x.b.id.localeCompare(y.b.id));
      for (const c of cands) {
        if (!freeA.has(c.a.id) || !freeB.has(c.b.id)) continue;
        freeA.delete(c.a.id); freeB.delete(c.b.id);
        pairs.push({ a: c.a, b: c.b, pass: name, collision });
      }
    }
  }
  if (opts.text) pass('text', (r) => { const t = text(r); return r.date && ch(r) && t !== null ? `${r.bill}|${r.date}|${ch(r)}|${t}` : null; });
  // Core text, where one side's text carries no tally (so the text pass could not key it): bill + date + chamber + core text,
  // one roll call on each side only. A group where both sides carry a tally is the text pass's, and stays unpaired here.
  if (opts.core) pass('core', (r) => { const c = core(r); return r.date && ch(r) && c !== null ? `${r.bill}|${r.date}|${ch(r)}|${c}` : null; }, (a, b) => text(a) === null || text(b) === null);
  pass('exact', (r) => (r.date && ch(r) ? `${r.bill}|${r.date}|${ch(r)}|${r.yea}|${r.nay}` : null));
  pass('date_differs', (r) => (ch(r) ? `${r.bill}|${ch(r)}|${r.yea}|${r.nay}` : null), (a, b) => days(a.date, b.date) <= 3);
  pass('totals_differ', (r) => (r.date && ch(r) ? `${r.bill}|${r.date}|${ch(r)}` : null));
  return { pairs, freeA, freeB, collisionGroups };
}

/** A 0-0 roll call on which a member voted yea or nay: its totals are unknown, not zero (the KY Open States dump, 2020RS-2024RS). */
export const totalsUnknown = (r: RollCall): boolean => r.yea === 0 && r.nay === 0 && [...r.votes.values()].some((p) => coarse(p) !== 'did_not_vote');

export type UnknownTotalsRefusal = 'no_candidate' | 'ambiguous' | 'known_in_group' | 'decided_misfit' | 'decided_absent';
export interface UnknownTotalsPairing { pairs: Pair[]; refused: Map<string, UnknownTotalsRefusal> }

/**
 * Pair side A's roll calls whose totals are unknown (totalsUnknown) with side B's, where the exact pass cannot: the tally
 * cannot help, so the members decide. Pure. Within one bill + date + chamber key (chamber '*' with ignoreChamber), A's
 * roll call `a` and B's `b` are candidates when all of these hold:
 *   - no member both hold differs in coarse position (yea / nay / did not vote);
 *   - B holds at least half of a's members (and at least one);
 *   - a's yeas and nays fit inside b's totals;
 *   - a's members B does not hold fit among the members B's roll call lists with no trusted id: `listed` (every member
 *     the LegiScan roll call names) minus b's held members. Without `listed`, b's held members are all it lists.
 * A pair is made only when `a` has exactly one candidate and that candidate has exactly one (`a`): a same-day group whose
 * members cannot tell its roll calls apart is refused (`ambiguous`), never guessed. A key on which side A also holds a
 * roll call with known totals is left alone (`known_in_group`: the exact pass decides it). Pass name: `members`.
 * `decided` (roll-call-pairs.tsv, read on the legislature's record; stored id -> LegiScan id): a same-day group the members
 * cannot tell apart (KY: two Senate passage votes minutes apart, same members) pairs as the file says, and only if the pair
 * still passes every member check above (else `decided_misfit`) and the LegiScan roll call is in the same group (else
 * `decided_absent`). A decided LegiScan roll call is no other stored roll call's candidate; the rest of the group pairs as usual.
 */
export function pairUnknownTotals(aRc: Map<string, RollCall>, bRc: Map<string, RollCall>, opts: { ignoreChamber?: boolean; listed?: ReadonlyMap<string, number>; decided?: ReadonlyMap<string, string> } = {}): UnknownTotalsPairing {
  const key = (r: RollCall) => (r.date && (opts.ignoreChamber || r.chamber) ? `${r.bill}|${r.date}|${opts.ignoreChamber ? '*' : r.chamber}` : null);
  const groups = new Map<string, { a: RollCall[]; b: RollCall[] }>();
  for (const [side, m] of [['a', aRc], ['b', bRc]] as const) for (const r of m.values()) {
    const k = key(r); if (k === null) continue;
    const g = groups.get(k) ?? { a: [], b: [] }; g[side].push(r); groups.set(k, g);
  }
  const fits = (a: RollCall, b: RollCall) => {
    let shared = 0, missing = 0, yea = 0, nay = 0;
    for (const [pid, p] of a.votes) {
      const c = coarse(p); if (c === 'yea') yea++; else if (c === 'nay') nay++;
      const q = b.votes.get(pid);
      if (q === undefined) { missing++; continue; }
      if (coarse(q) !== c) return false;
      shared++;
    }
    const slack = (opts.listed?.get(b.id) ?? b.votes.size) - b.votes.size;
    return shared > 0 && shared * 2 >= a.votes.size && yea <= b.yea && nay <= b.nay && missing <= Math.max(0, slack);
  };
  const pairs: Pair[] = [];
  const refused = new Map<string, UnknownTotalsRefusal>();
  for (const g of groups.values()) {
    const unknown = g.a.filter(totalsUnknown);
    if (!unknown.length) continue;
    if (unknown.length !== g.a.length) { for (const a of unknown) refused.set(a.id, 'known_in_group'); continue; }
    const collision = g.a.length > 1 || g.b.length > 1;
    const taken = new Set<string>();
    const open: RollCall[] = [];
    for (const a of g.a) {
      const want = opts.decided?.get(a.id);
      if (want === undefined) { open.push(a); continue; }
      const b = g.b.find((x) => x.id === want);
      if (!b) { refused.set(a.id, 'decided_absent'); continue; }
      taken.add(b.id);
      if (!fits(a, b)) { refused.set(a.id, 'decided_misfit'); continue; }
      pairs.push({ a, b, pass: 'members', collision });
    }
    const freeB = g.b.filter((b) => !taken.has(b.id));
    const candA = new Map(open.map((a) => [a.id, freeB.filter((b) => fits(a, b))]));
    const candB = new Map<string, number>();
    for (const cs of candA.values()) for (const b of cs) candB.set(b.id, (candB.get(b.id) ?? 0) + 1);
    for (const a of open) {
      const cs = candA.get(a.id)!;
      if (!cs.length) { refused.set(a.id, 'no_candidate'); continue; }
      if (cs.length > 1 || candB.get(cs[0].id)! > 1) { refused.set(a.id, 'ambiguous'); continue; }
      pairs.push({ a, b: cs[0], pass: 'members', collision });
    }
  }
  return { pairs, refused };
}

/** Group vote rows into roll calls keyed by roll call id. */
export function groupRollCalls<T>(rows: T[], id: (r: T) => string, make: (r: T) => Omit<RollCall, 'votes'>, pid: (r: T) => string, pos: (r: T) => string): Map<string, RollCall> {
  const out = new Map<string, RollCall>();
  for (const r of rows) {
    let rc = out.get(id(r));
    if (!rc) { rc = { ...make(r), votes: new Map() }; out.set(id(r), rc); }
    rc.votes.set(pid(r), pos(r));
  }
  return out;
}
