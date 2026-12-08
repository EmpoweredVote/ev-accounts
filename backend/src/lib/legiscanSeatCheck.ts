/**
 * legiscanSeatCheck — does a LegiScan person sit in the seat our politician holds (or held)?
 *
 * WHY. The LegiScan state importer (src/lib/legiscan/importer.ts) used to link a LegiScan person to us by name
 * alone, and every vote and sponsorship follows that link. A name is not identity (ADR 0009): on 2026-11-20 five
 * California senators' LegiScan ids sat on Assembly members with the same names. A LegiScan people record carries
 * the person's chamber and district for its session, so a link is CONFIRMED when that seat equals a seat our
 * politician holds or held, and it CONFLICTS when it equals none of them.
 *
 * Used by scripts/member-ids/rematch-legiscan-by-seat.ts (the one-off re-check of the name-made rows, task ID-3)
 * and by the importer, which now writes a new link only when the seat agrees.
 *
 * Seat spellings differ by source and state. Both sides are reduced to (chamber, number, words):
 *   LegiScan  "SD-005" → upper 5;  "HD-001A" (WA) → lower 1;  "HD-01-BAR" (MA) → lower 1 [bar];
 *             "SD-NORFOL" (MA, truncated by LegiScan) → upper [norfol]
 *   ours      "State House District 6" → lower 6;  "Legislative (House) District 26" → lower 26;
 *             "1st Barnstable District" → lower 1 [barnstable];  "Fifth Middlesex District" → upper 5 [middlesex];
 *             "Norfolk and Suffolk District" → upper [norfolk, suffolk];  legislative_service "61" → 61
 * Numbers must be equal when both sides have one; LegiScan's words must each begin one of our words (LegiScan cuts
 * Massachusetts county names to three to six letters). Sub-district letters (WA "A/B" positions, MD "1A", ID "16B")
 * are dropped: a multi-member seat cannot tell its members apart by seat, and the name match is the other half of
 * the evidence. A seat with neither a number nor a word gives no verdict.
 */

import { getNameVariants } from './legiscan/helpers.js';
import { nameWords } from './legislatorSeatMatch.js';

export type Chamber = 'upper' | 'lower';

export interface Seat { chamber: Chamber; num: string | null; words: string[] }

export type SeatAgreement = 'agree' | 'disagree' | 'unknown';

const ORDINALS: Record<string, string> = {
  first: '1', second: '2', third: '3', fourth: '4', fifth: '5', sixth: '6', seventh: '7', eighth: '8', ninth: '9',
  tenth: '10', eleventh: '11', twelfth: '12', thirteenth: '13', fourteenth: '14', fifteenth: '15',
  sixteenth: '16', seventeenth: '17', eighteenth: '18', nineteenth: '19', twentieth: '20',
};
const STOP = new Set(['state', 'house', 'senate', 'assembly', 'district', 'districts', 'legislative', 'representative',
  'delegate', 'delegates', 'of', 'the', 'and', 'sldl', 'sldu', 'seat', 'position', 'subdistrict', 'no', 'number']);

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** LegiScan role → chamber. 'Jnt' (joint committees) and anything else is not a legislator's seat. */
export function legiscanChamber(role: string): Chamber | null {
  const r = role.trim().toLowerCase();
  if (r === 'sen') return 'upper';
  if (r === 'rep' || r === 'del' || r === 'asm') return 'lower';
  return null;
}

/** "SD-005" → {upper, 5}; "HD-001A" → {lower, 1}; "HD-01-BAR" → {lower, 1, [bar]}; "" → null. */
export function parseLegiscanSeat(role: string, district: string): Seat | null {
  const chamber = legiscanChamber(role);
  if (!chamber) return null;
  const body = fold(district).replace(/^(sd|hd|ad)-/, '');
  if (!body) return null;
  let num: string | null = null;
  const words: string[] = [];
  for (const part of body.split(/[^a-z0-9]+/).filter(Boolean)) {
    const m = part.match(/^0*(\d+)[a-z]?$/);
    if (m && num === null) num = m[1] === '' ? '0' : m[1];
    else if (/^[a-z]+$/.test(part) && !STOP.has(part)) words.push(part);
  }
  if (num === null && !words.length) return null;
  return { chamber, num, words };
}

/** Our district label (or a bare legislative_service district) → seat. `fallbackNum` is used only when the label
 * gives neither a number nor a word (an ocd-division tail such as "61"). */
export function parseOurSeat(chamber: Chamber, label: string, fallbackNum = ''): Seat | null {
  let num: string | null = null;
  const words: string[] = [];
  for (const raw of fold(label).replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter(Boolean)) {
    const m = raw.match(/^0*(\d+)(?:st|nd|rd|th)?[a-z]?$/);
    if (m && num === null) { num = m[1] === '' ? '0' : m[1]; continue; }
    if (ORDINALS[raw] && num === null) { num = ORDINALS[raw]; continue; }
    if (/^[a-z]+$/.test(raw) && !STOP.has(raw)) words.push(raw);
  }
  if (num === null && !words.length) {
    const f = fallbackNum.match(/^0*(\d+)[a-z]?$/i);
    if (f) num = f[1] === '' ? '0' : f[1];
  }
  if (num === null && !words.length) return null;
  return { chamber, num, words };
}

/** Does LegiScan's seat name our seat? */
export function seatsAgree(theirs: Seat | null, ours: Seat | null): SeatAgreement {
  if (!theirs || !ours) return 'unknown';
  if (theirs.chamber !== ours.chamber) return 'disagree';
  if (theirs.num !== null && ours.num !== null && theirs.num !== ours.num) return 'disagree';
  if (theirs.num !== null && ours.num === null && !theirs.words.length) return 'unknown';
  if (theirs.words.length) {
    if (!ours.words.length) return theirs.num !== null && ours.num !== null ? 'agree' : 'unknown';
    const hit = theirs.words.every((w) => ours.words.some((o) => o.startsWith(w) || (w.length > o.length && w.startsWith(o))));
    return hit ? 'agree' : 'disagree';
  }
  // Numbers only on their side: equal numbers (checked above) when ours has one.
  return ours.num !== null ? 'agree' : 'unknown';
}

export const seatText = (s: Seat | null): string =>
  s ? `${s.chamber}${s.num !== null ? ` ${s.num}` : ''}${s.words.length ? ` [${s.words.join(' ')}]` : ''}` : '(none)';

// ---------------------------------------------------------------------------------------------------------------
// Bills: for states where no LegiScan people file is on disk, the same person is found through the bills they
// sponsored. Open States lists each bill's sponsors by Open States person id, and our politician's Open States id
// was matched by SEAT (memberIdSync). For every Open States person the overlap with our politician's
// LegiScan-credited bills is measured as Jaccard similarity: shared bills / bills on either list. "Who is on the most
// of these bills" is the wrong question (measured 2026-12-05: in Colorado one prolific cosponsor is on 85% of a
// senator's bills, more than the senator's own Open States record); the share of BOTH lists is not fooled by that,
// because most of the prolific cosponsor's bills are not our politician's.
// ---------------------------------------------------------------------------------------------------------------

/** "SR0021" / "SB 408" / "H.B. 12" → "SR21" / "SB408" / "HB12". */
export function billKey(number: string): string {
  const t = number.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const m = t.match(/^([A-Z]+)0*(\d+)([A-Z]*)$/);
  return m ? `${m[1]}${m[2]}${m[3]}` : t;
}

export interface BillsVerdict {
  verdict: 'confirmed' | 'conflicts' | 'unknown';
  /** Bills of ours found in Open States. */
  found: number;
  /** Bills of ours, in all. */
  total: number;
  top: string | null;
  topScore: number;
  /** The best score of anyone but the top person. */
  secondScore: number;
  ownScore: number;
  reason: string;
}

export const BILLS_MIN_FOUND = 5;
/** Jaccard at or above which the top person is taken to be the LegiScan person. */
export const BILLS_MATCH = 0.5;
/** Below BILLS_MATCH the top person still counts when it scores at least this AND at least twice anyone else
 * (Utah: Open States names only 60% of sponsors by id, so even the right person overlaps by 0.2–0.5). */
export const BILLS_MATCH_WITH_MARGIN = 0.2;
/** At or above BILLS_MATCH the top person must still lead the runner-up by this factor. */
export const BILLS_LEAD = 1.25;
/** The politician's own Open States record must score at most this to call a conflict. */
export const BILLS_CONFLICT_OWN = 0.2;

/** Open States bills per person, counted over the given years only (the years our LegiScan sessions cover). */
export function sponsorTotals(osSponsors: Map<string, Set<string>>, years: Set<number>): Map<string, number> {
  const t = new Map<string, number>();
  for (const [k, ps] of osSponsors) {
    if (!years.has(Number(k.split('|')[1]))) continue;
    for (const p of ps) t.set(p, (t.get(p) ?? 0) + 1);
  }
  return t;
}

/**
 * @param ourBills    keys "<billKey>|<year>" our politician is sponsor or cosponsor of, from LegiScan rows
 * @param osSponsors  "<billKey>|<year>" → Open States person ids on that bill
 * @param totals      sponsorTotals(osSponsors, years)
 * @param ownOcd      the politician's trusted Open States ids (seat / id_crosswalk / manual)
 */
export function billsVerdict(
  ourBills: Iterable<string>, osSponsors: Map<string, Set<string>>, totals: Map<string, number>, ownOcd: Set<string>,
): BillsVerdict {
  const inter = new Map<string, number>();
  let total = 0, found = 0;
  for (const k of ourBills) {
    total++;
    const [bk, y] = k.split('|');
    const s = osSponsors.get(k) ?? osSponsors.get(`${bk}|${Number(y) + 1}`);
    if (!s || !s.size) continue;
    found++;
    for (const p of s) inter.set(p, (inter.get(p) ?? 0) + 1);
  }
  const score = (p: string) => {
    const i = inter.get(p) ?? 0;
    return i ? i / (found + Math.max(totals.get(p) ?? 0, i) - i) : 0;
  };
  let top: string | null = null, topScore = 0, secondScore = 0;
  for (const p of inter.keys()) {
    const sc = score(p);
    if (sc > topScore || (sc === topScore && ownOcd.has(p))) { secondScore = Math.max(secondScore, topScore); top = p; topScore = sc; }
    else secondScore = Math.max(secondScore, sc);
  }
  const ownScore = Math.max(0, ...[...ownOcd].map(score));
  const f = (x: number) => x.toFixed(2);
  const base = { found, total, top, topScore, secondScore, ownScore };
  // A verdict needs a clear lead over the runner-up, whatever the score: where a caucus cosponsors as a block
  // (Kansas Senate, 2026-12-05) two members of it overlap a third almost equally (0.63 vs 0.59), which says
  // nothing about who the third is.
  const clear = (topScore >= BILLS_MATCH && topScore >= BILLS_LEAD * secondScore)
    || (topScore >= BILLS_MATCH_WITH_MARGIN && topScore >= 2 * secondScore);
  const tail = `on ${found} bills (overlap ${f(topScore)}, next ${f(secondScore)})`;
  if (!ownOcd.size) return { ...base, verdict: 'unknown', reason: 'politician has no trusted Open States id' };
  if (found < BILLS_MIN_FOUND) return { ...base, verdict: 'unknown', reason: `only ${found} of ${total} bills found in Open States` };
  if (top && ownOcd.has(top) && clear) return { ...base, verdict: 'confirmed', reason: `own Open States id is the closest sponsor ${tail}` };
  // A conflict needs the strong form of a lead: the margin-only path (BILLS_MATCH_WITH_MARGIN) is for confirming a
  // politician's own record, and on few bills two members of one multi-member seat overlap by chance (South Dakota
  // HD-28, 8 bills, 0.20 vs 0.08).
  if (top && !ownOcd.has(top) && clear && topScore >= BILLS_MATCH && ownScore <= BILLS_CONFLICT_OWN) {
    return { ...base, verdict: 'conflicts', reason: `another Open States person (${top}) is the closest sponsor ${tail}; own id ${f(ownScore)}` };
  }
  return { ...base, verdict: 'unknown', reason: `no clear sponsor: top ${top} ${tail}, own id ${f(ownScore)}` };
}

// ---------------------------------------------------------------------------------------------------------------
// The importer's rule for a LegiScan person it has not linked before (ADR 0009: LegiScan is linked through the
// primary id by seat, never by name alone).
// ---------------------------------------------------------------------------------------------------------------

export interface LegiscanPersonName { name: string; first_name?: string; nickname?: string }

/**
 * Can LegiScan's given name be our politician's? The seat and the family name say "this seat, this family"; on
 * 2026-12-06 that alone linked NC Rep. John L. Lowery to Jarrod Lowery (HD-47 before him) and OH Gayle Manning to
 * Sen. Nathan Manning (SD-13, which she held until 2018), and each took the other person's votes.
 *
 * 'disagree' when both sides name a given name of two letters or more and no pair of them matches: equal,
 * one a prefix of the other (3+ letters: Jen ~ Jennifer), or a nickname pair (getNameVariants: Bob ~ Robert).
 * A single letter matches any given name with that first letter ("R. Lee James" ~ Robert, "J.M. Lozano" ~ Jose
 * Manuel, "Robert B Johnson" ~ Blake): John L. Lowery vs Jarrod is still a disagreement (no J. initial, no L. name).
 * 'disagree' also when both sides give initials only and share none ("G.A." vs "T.J.").
 * 'unknown' when either side has no given name: no verdict, and the caller does not refuse on it.
 */
export function givenAgrees(ourFullName: string, theirs: LegiscanPersonName): 'agree' | 'disagree' | 'unknown' {
  const ours = nameWords(ourFullName);
  const theirAll = nameWords(theirs.name);
  if (ours.length < 2) return 'unknown';
  // The last word on each side is the family name ("A. Cory Maloy": Cory is given, not a second family word).
  const ourGiven = ours.slice(0, -1);
  const theirGiven = [
    ...nameWords(theirs.first_name ?? ''),
    ...theirAll.slice(0, -1),
    ...nameWords(theirs.nickname ?? ''),
  ];
  if (!theirGiven.length || theirAll.length < 2 && !theirs.first_name) return 'unknown';
  const full = (w: string[]) => w.filter((x) => x.length > 1);
  if (!full(ourGiven).length && !full(theirGiven).length) {
    // Initials only on both sides: two sets with no letter in common name two people (TN HD-93, task 63: LegiScan
    // 7170 "G.A. Hardaway" is not our "T.J. Hardaway"; Open States holds them as two). A shared letter decides
    // nothing ("J." may be "J.M.").
    const o = new Set(ourGiven), t = new Set(theirGiven);
    return [...o].some((x) => t.has(x)) ? 'unknown' : 'disagree';
  }
  const same = (a: string, b: string): boolean => {
    if (a === b) return true;
    const [s, l] = a.length <= b.length ? [a, b] : [b, a];
    if (s.length >= 3 && l.startsWith(s)) return true;
    return getNameVariants(a).includes(b) || getNameVariants(b).includes(a);
  };
  for (const a of full(ourGiven)) for (const b of full(theirGiven)) if (same(a, b)) return 'agree';
  // An initial on either side stands for any given name with that letter: legislators go by a middle name
  // (IN Rep. "Robert B Johnson" is LegiScan's "Blake Johnson") or by initials ("J.M. Lozano").
  const inits = (w: string[]) => new Set(w.filter((x) => x.length === 1));
  const oi = inits(ourGiven), ti = inits(theirGiven);
  if (full(theirGiven).some((b) => oi.has(b[0])) || full(ourGiven).some((a) => ti.has(a[0]))) return 'agree';
  if (!full(ourGiven).length || !full(theirGiven).length) return 'unknown';
  return 'disagree';
}

export interface SeatCandidate {
  politicianId: string;
  fullName: string;
  /** Every seat the politician holds or held: office_terms districts and legislative_service rows. */
  seats: (Seat | null)[];
  /** Holds an Open States id made by seat, id crosswalk or hand (memberIdSync). */
  hasTrustedOpenStatesId: boolean;
}

export type PairResult =
  | { ok: true; politicianId: string; rule: string }
  | { ok: false; reason: string };

/**
 * Pair a LegiScan person with one of our politicians: their LegiScan seat must equal a seat the politician holds or
 * held, their family names must agree, exactly one politician may qualify, its given name must not disagree
 * (givenAgrees), and that politician must already carry a
 * trusted Open States id (the weekly member-ids sync, which runs first in the same cron, gives one to every seated
 * member it can match by seat). Anything else is unmatched and is logged, never guessed.
 */
export function pairLegiscanPerson(
  person: { role: string; district: string } & LegiscanPersonName,
  candidates: SeatCandidate[],
  familyAgrees: (ourFullName: string, theirName: string) => boolean,
): PairResult {
  const seat = parseLegiscanSeat(person.role, person.district);
  if (!seat) return { ok: false, reason: `no legislative seat in the LegiScan record (${person.role} ${person.district || 'no district'})` };
  const atSeat = candidates.filter((c) => c.seats.some((s) => seatsAgree(seat, s) === 'agree'));
  if (!atSeat.length) return { ok: false, reason: `nobody we hold sits or sat in ${seatText(seat)}` };
  const named = atSeat.filter((c) => familyAgrees(c.fullName, person.name));
  if (!named.length) return { ok: false, reason: `${seatText(seat)} is held by ${atSeat.map((c) => c.fullName).join('; ')}; no family name agrees` };
  if (named.length > 1) return { ok: false, reason: `${named.length} politicians at ${seatText(seat)} share the family name (${named.map((c) => c.fullName).join('; ')})` };
  const [c] = named;
  if (givenAgrees(c.fullName, person) === 'disagree') {
    return { ok: false, reason: `${seatText(seat)}: ${c.fullName} shares the family name but not the given name (LegiScan: ${person.name})` };
  }
  if (!c.hasTrustedOpenStatesId) return { ok: false, reason: `${c.fullName} has no trusted Open States id yet` };
  return { ok: true, politicianId: c.politicianId, rule: `LegiScan seat ${seatText(seat)} = a seat held by the politician; family name agrees; politician has a seat-matched Open States id` };
}
