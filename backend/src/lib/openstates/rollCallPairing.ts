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

export type PairPass = 'exact' | 'date_differs' | 'totals_differ';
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
export function pairRollCalls(aRc: Map<string, RollCall>, bRc: Map<string, RollCall>, opts: { ignoreChamber?: boolean } = {}): Pairing {
  const ch = (r: RollCall) => (opts.ignoreChamber ? '*' : r.chamber);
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
      if (collision && name === 'exact') collisionGroups++;
      const cands: Array<{ a: RollCall; b: RollCall; d: number }> = [];
      for (const a of g.a) for (const b of g.b) if (!near || near(a, b)) cands.push({ a, b, d: disagreementCount(a, b) });
      cands.sort((x, y) => x.d - y.d || x.a.id.localeCompare(y.a.id) || x.b.id.localeCompare(y.b.id));
      for (const c of cands) {
        if (!freeA.has(c.a.id) || !freeB.has(c.b.id)) continue;
        freeA.delete(c.a.id); freeB.delete(c.b.id);
        pairs.push({ a: c.a, b: c.b, pass: name, collision });
      }
    }
  }
  pass('exact', (r) => (r.date && ch(r) ? `${r.bill}|${r.date}|${ch(r)}|${r.yea}|${r.nay}` : null));
  pass('date_differs', (r) => (ch(r) ? `${r.bill}|${ch(r)}|${r.yea}|${r.nay}` : null), (a, b) => days(a.date, b.date) <= 3);
  pass('totals_differ', (r) => (r.date && ch(r) ? `${r.bill}|${r.date}|${ch(r)}` : null));
  return { pairs, freeA, freeB, collisionGroups };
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
