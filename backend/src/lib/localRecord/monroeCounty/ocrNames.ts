// Closed-list name matching for OCR text (scans only; digital text keeps exact matching).
//
// OCR misreads one glyph of a member's name often enough to refuse whole files: "Liz Feit!", "Peter lversen", "Feit"
// (2026-12-11 stand-in: the largest single cause of refused scans). A printed name is matched against the members
// SEATED ON THE MEETING DATE and nobody else, and accepted only when exactly one of them is within edit distance 1.
// Case is ignored, and the glyphs OCR swaps for each other cost nothing: l, I and 1, and ! for l. Anything else is
// refused: no member within 1 (a name two edits away, or someone who is not seated), or two members within 1.
//
// Ruling (Chris, PR #2195, 2026-12-11): header, attendance and roll-call names go through this; never match against
// names outside the seated list.
import type { NameFile, TermSpan } from '../names.js';

/** Glyph pairs OCR confuses, compared case-insensitively. A substitution between them costs 0. */
const CONFUSABLE = new Set(['l|i', 'i|l', 'l|1', '1|l', 'i|1', '1|i', '!|l', 'l|!']);

/** Levenshtein distance, case-insensitive, with the confusable pairs free. Whitespace runs count as one space. */
export function ocrEditDistance(a: string, b: string): number {
  const x = [...a.trim().replace(/\s+/g, ' ').toLowerCase()];
  const y = [...b.trim().replace(/\s+/g, ' ').toLowerCase()];
  let prev = Array.from({ length: y.length + 1 }, (_, j) => j);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      const sub = x[i - 1] === y[j - 1] || CONFUSABLE.has(`${x[i - 1]}|${y[j - 1]}`) ? 0 : 1;
      cur.push(Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + sub));
    }
    prev = cur;
  }
  return prev[y.length];
}

/** One seated member and the names they may be printed under (names.json variants). */
export interface ClosedMember {
  id: string;
  names: string[];
}

export type ClosedMatch =
  | { ok: true; id: string; name: string; distance: number }
  | { ok: false; reason: 'none' | 'ambiguous'; within: string[] };

/**
 * `form` picks which variants a printed name is compared with: 'surname' (one word, as a roll-call line prints it) or
 * 'full' (more than one word, as the masthead and the attendance list print it). The accepted name is the member's
 * closest variant of that form, so it resolves exactly afterwards (names.ts resolveName).
 */
export function matchClosedList(printed: string, members: ClosedMember[], form: 'surname' | 'full'): ClosedMatch {
  const within: { id: string; name: string; distance: number }[] = [];
  for (const m of members) {
    const candidates = m.names.filter((n) => (form === 'surname' ? !/\s/.test(n.trim()) : /\s/.test(n.trim())));
    let best: { name: string; distance: number } | null = null;
    for (const n of candidates) {
      const d = ocrEditDistance(printed, n);
      if (!best || d < best.distance) best = { name: n, distance: d };
    }
    if (best && best.distance <= 1) within.push({ id: m.id, ...best });
  }
  if (within.length === 1) return { ok: true, ...within[0] };
  return { ok: false, reason: within.length ? 'ambiguous' : 'none', within: within.map((w) => w.id) };
}

/** The members seated on `date` by `terms`, with their names.json variants. Members without an id are left out. */
export function seatedMembers(names: NameFile, terms: TermSpan[], date: string): ClosedMember[] {
  return names.members
    .filter((m): m is typeof m & { politicianId: string } => m.politicianId !== null)
    .filter((m) => terms.some((t) => t.politicianId === m.politicianId && t.start <= date && (t.end === null || date <= t.end)))
    .map((m) => ({ id: m.politicianId, names: m.variants }));
}

/** Where in the minutes a name was read. */
export type NameKind = 'masthead' | 'attendance' | 'vote' | 'bracket' | 'note';

/** One name read from OCR text, for the audit trail: what was printed, what it was read as, or why it was refused. */
export interface NameRead {
  kind: NameKind;
  line: number;
  printed: string;
  /** The seated member's variant the name was read as; null when refused. */
  read: string | null;
  distance: number | null;
  refused: 'none' | 'ambiguous' | null;
}

/**
 * The parser's hook (minutes.ts ParseOptions.matchName): the canonical name, or null when refused. Every call is kept
 * in `reads`, refusals included.
 */
export function closedListMatcher(members: ClosedMember[]): {
  matchName: (printed: string, kind: NameKind, line: number) => string | null;
  reads: NameRead[];
} {
  const reads: NameRead[] = [];
  const matchName = (printed: string, kind: NameKind, line: number): string | null => {
    const r = matchClosedList(printed, members, kind === 'masthead' || kind === 'attendance' ? 'full' : 'surname');
    reads.push({ kind, line, printed, read: r.ok ? r.name : null, distance: r.ok ? r.distance : null, refused: r.ok ? null : r.reason });
    return r.ok ? r.name : null;
  };
  return { matchName, reads };
}
