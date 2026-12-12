// BoardDocs minutes (POST <site>/Board.nsf/BD-GetMinutes?open), as pasted by the clerk. MCCSC prints each vote as
//
//   Motion by Ross Grimes, seconded by April Hennessey
//   Final Resolution: Motion Carries
//   Yea: Erin Cooperman, Ross Grimes, ... and Dr. Erin Wyatt
//   Nay: April Hennessey
//
// A vote is a run of consecutive name lines (Yea / Nay / Abstain). It takes the motion and result lines printed
// since the previous vote, when there are any: after a split motion (MCCSC 2026-03-24) each part prints only a
// label line and a Yea line, so it has no result of its own, and the checks refuse it rather than guess one.
// Any other line that looks like a vote, and a motion or result line no name line follows, goes to `unparsed`.
import { htmlLines } from './html.js';

export type BdVote = 'yes' | 'no' | 'abstain';

export interface BdVoteLine {
  nameAsPrinted: string;
  vote: BdVote;
  /** A note printed in brackets after the name, verbatim (MCCSC 2026-03-24: an abstention with its reason). */
  note?: string;
}

export interface BdMotion {
  /** The line as printed. */
  sentence: string;
  /** Null when the line prints no name. */
  mover: string | null;
  seconder: string | null;
}

export interface BdVoteGroup {
  /** Position among the minutes' votes, from 0. */
  index: number;
  /** 1-based line of the first name line. */
  line: number;
  motion: BdMotion | null;
  /** "Final Resolution: Motion Carries" -> text 'Motion Carries', outcome 'passed'. */
  result: { text: string; outcome: 'passed' | 'failed' | null } | null;
  votes: BdVoteLine[];
  /** The other lines since the previous vote, oldest first: what the vote is about. */
  context: string[];
  /** From the first motion or result line since the previous vote (else the first name line) to the last name line. */
  verbatim: string;
}

export interface BdMinutes {
  lines: string[];
  /** Dates printed in the first lines (the header), as found. */
  headerDates: { text: string; month: number; day: number; year: number | null }[];
  /** "Members present: …", or null when no such line is printed. */
  present: string[] | null;
  absent: string[];
  /**
   * Set when the file prints two attendance lines that name different members. MCCSC 2026-07-28 prints the executive
   * session's minutes, then the regular meeting's, each with its own "Members present" and "absent" lines; the run
   * reads them only when they agree.
   */
  attendanceConflict: string | null;
  groups: BdVoteGroup[];
  unparsed: { line: number; text: string }[];
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DATE = new RegExp(`\\b(${MONTHS.join('|')})\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s*(\\d{4}))?`, 'gi');
const HEADER_LINES = 6;

const PRESENT = /^(?:board\s+)?members?\s+present\s*:\s*(.*)$/i;
const ABSENT = /^(?:(?:board\s+)?members?\s+)?absent\s*:\s*(.*)$/i;
export const MOTION = /^(?:second\s+)?motion\s+(?:was\s+made\s+)?by\s+(.+?)(?:,\s*|\s+)second(?:ed)?\s+by\s+(.+?)\.?$/i;
export const MOTION_NO_SECOND = /^(?:second\s+)?motion\s+(?:was\s+made\s+)?by\s+(.+?)\.?$/i;
export const RESULT = /^final\s+resolution\s*:\s*(.+?)\.?$/i;
export const NAMES = /^(yeas?|ayes?|nays?|no|abstain(?:ed|s)?|abstentions?)\s*:\s*(.*)$/i;
/** Lines that look like a vote. Each one must be read as part of a vote or be reported. */
const VOTE_LIKE = [
  /^(?:yeas?|ayes?|nays?|abstain\w*|abstentions?)\b/i,
  /\bmotion\s+(?:carries|carried|passes|passed|fails|failed)\b/i,
  /\broll[\s-]call\b/i,
  /^(?:second\s+)?motion\b.*\bby\b/i,
  /^final\s+resolution\b/i,
];
export const HONORIFIC = /^(?:dr|mr|mrs|ms|mx)\.?\s+/i;

/**
 * "A, B, Dr. C and D." -> ['A', 'B', 'C', 'D'] (honorifics dropped; the printed list is kept in the vote's verbatim).
 * A bracketed note is not split: notesOf takes it out first.
 */
export function splitNames(s: string): string[] {
  return s
    .replace(/\.\s*$/, '')
    .split(/\s*,\s*(?:and\s+)?|\s+and\s+/i)
    .map((x) => x.trim().replace(HONORIFIC, '').trim())
    .filter((x) => x !== '');
}

/** Bracketed notes taken out of a name list, each attached to the name printed just before it. */
export function namesWithNotes(s: string): { name: string; note?: string }[] {
  const out: { name: string; note?: string }[] = [];
  const re = /\(([^()]*)\)/g;
  let rest = '';
  let last = 0;
  const notes = new Map<number, string>();
  for (const m of s.matchAll(re)) {
    rest += s.slice(last, m.index);
    notes.set(splitNames(rest).length - 1, m[1].trim());
    last = m.index! + m[0].length;
  }
  rest += s.slice(last);
  splitNames(rest).forEach((name, i) => out.push(notes.has(i) ? { name, note: notes.get(i) } : { name }));
  return out;
}

/**
 * The mover's name, or null when the line prints none: "Motion by second by" (MCCSC 2026-01-06, both names left
 * blank) would otherwise read as a mover called "second by".
 */
function cleanMover(raw: string): string | null {
  const s = raw.split(/\s+to\s+/i)[0].trim().replace(HONORIFIC, '');
  return s === '' || /^second(?:ed)?\b/i.test(s) ? null : s;
}

export function voteOf(word: string): BdVote {
  const w = word.toLowerCase();
  if (w.startsWith('yea') || w.startsWith('aye')) return 'yes';
  if (w.startsWith('nay') || w === 'no') return 'no';
  return 'abstain';
}

export function outcomeOf(text: string): 'passed' | 'failed' | null {
  const passed = /\b(?:carries|carried|passes|passed|adopted|approved)\b/i.test(text);
  const failed = /\b(?:fails|failed|defeated|lost)\b/i.test(text);
  return passed === failed ? null : passed ? 'passed' : 'failed';
}

export function parseBoardMinutes(html: string): BdMinutes {
  const lines = htmlLines(html);
  const out: BdMinutes = { lines, headerDates: [], present: null, absent: [], attendanceConflict: null, groups: [], unparsed: [] };
  const absentLines: { line: number; names: string[] }[] = [];
  const sameSet = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

  for (const l of lines.slice(0, HEADER_LINES)) {
    for (const m of l.matchAll(DATE)) {
      out.headerDates.push({ text: m[0], month: MONTHS.indexOf(m[1].toLowerCase()) + 1, day: Number(m[2]), year: m[3] ? Number(m[3]) : null });
    }
  }

  let motion: { m: BdMotion; line: number } | null = null;
  let result: { r: NonNullable<BdVoteGroup['result']>; line: number } | null = null;
  let context: string[] = [];
  let group: BdVoteGroup | null = null;
  let groupFrom = 0; // first line of the group's verbatim
  let groupTo = 0; // its last name line

  const orphan = (what: { line: number } | null) => {
    if (what) out.unparsed.push({ line: what.line, text: lines[what.line - 1] });
  };
  const closeGroup = () => {
    if (!group) return;
    group.verbatim = lines.slice(groupFrom - 1, groupTo).join('\n');
    out.groups.push(group);
    group = null;
    motion = null;
    result = null;
    context = [];
  };

  lines.forEach((text, i) => {
    const n = i + 1;
    const names = NAMES.exec(text);
    if (names) {
      if (!group) {
        groupFrom = Math.min(motion?.line ?? n, result?.line ?? n);
        group = { index: out.groups.length, line: n, motion: motion?.m ?? null, result: result?.r ?? null, votes: [], context, verbatim: '' };
      }
      // A name line printing no name ("Nay:") adds nothing; the checks see the list as printed.
      for (const nm of namesWithNotes(names[2])) {
        group.votes.push({ nameAsPrinted: nm.name, vote: voteOf(names[1]), ...(nm.note ? { note: nm.note } : {}) });
      }
      groupTo = n;
      return;
    }
    // Some minutes print the result after the names (MCCSC 2026-04-28, 2026-05-19, 2026-03-24): a result line right
    // after the names belongs to that vote when it printed none before them, unless the next line starts another
    // vote's names: then it is that vote's result, printed before its names as usual.
    const after = group ? RESULT.exec(text) : null;
    if (group && after && !group.result && !NAMES.test(lines[i + 1] ?? '')) {
      group.result = { text: after[1], outcome: outcomeOf(after[1]) };
      groupTo = n;
      closeGroup();
      return;
    }
    // Only consecutive name lines are one vote: any other line ends it.
    closeGroup();
    let m: RegExpExecArray | null;
    if (n <= HEADER_LINES * 3 && (m = PRESENT.exec(text))) {
      const names = splitNames(m[1]);
      if (out.present && !sameSet(out.present, names)) {
        out.attendanceConflict ??= `line ${n} prints present ${names.join(', ')}; an earlier line prints ${out.present.join(', ')}`;
      }
      out.present = names;
      return;
    }
    if (n <= HEADER_LINES * 3 && (m = ABSENT.exec(text))) {
      absentLines.push({ line: n, names: splitNames(m[1]) });
      return;
    }
    if ((m = MOTION.exec(text)) || (m = MOTION_NO_SECOND.exec(text))) {
      orphan(motion);
      const mover = cleanMover(m[1]);
      const seconder = m[2] ? m[2].replace(/^board\s+member\s+/i, '').replace(HONORIFIC, '').trim() || null : null;
      motion = { m: { sentence: text, mover, seconder }, line: n };
      return;
    }
    if ((m = RESULT.exec(text))) {
      orphan(result);
      result = { r: { text: m[1], outcome: outcomeOf(m[1]) }, line: n };
      return;
    }
    if (VOTE_LIKE.some((re) => re.test(text))) {
      out.unparsed.push({ line: n, text });
      return;
    }
    context.push(text);
  });
  if (group) closeGroup();
  else {
    orphan(motion);
    orphan(result);
  }
  out.unparsed.sort((a, b) => a.line - b.line);
  // A file can print the absent line twice ("Board Members absent: …" and "Absent: …", MCCSC 2026-05-19; the
  // executive session's and the meeting's, 2026-07-28). Copies must agree.
  out.absent = absentLines[0]?.names ?? [];
  for (const a of absentLines.slice(1)) {
    if (!sameSet(out.absent, a.names)) {
      out.attendanceConflict ??= `line ${a.line} prints absent ${a.names.join(', ') || 'none'}; an earlier line prints ${out.absent.join(', ') || 'none'}`;
    }
  }
  return out;
}
