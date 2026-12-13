// Parse one Ellettsville (Indiana) Town Council minutes file, from the OCR text of the scan.
//
// The clerk writes prose. Members are named in full ("William Ellis"), and a roll call is one run-on sentence:
//   "William Ellis made a motion to approve Ordinance 2026-04. Dan Swafford seconded. Roll call vote: Scott Oldham –
//    yes; Dan Swafford – yes; William Ellis – yes; Trevor Sager – yes. Motion passes"
// Other motions are voice votes ("All in favor. Motion carried."): no member is named, so nothing is written for them.
// The attendance is one paragraph: "Roll Call: Members present were Scott Oldham – President, Dan Swafford – Vice
// President, William Ellis and Trevor Sager. Pamela Samples was absent."
//
// Every member name is matched against the members seated on the meeting date only (`matchName`, the closed list of
// monroeCounty/ocrNames.ts: one member within edit distance 1, or refused). The text is read as one stream with line
// breaks removed, because a roll call runs across lines and the scan's right edge cuts off characters (often the
// semicolon between two voters), so voters are found by name, never by splitting on ';'.
//
// Nothing is guessed. Anything inside a roll call that is not "<member> – <vote>" is kept as unread, and check.ts
// refuses the roll call. A vote-shaped run outside every roll call ("<member> – yes" with no "Roll call vote" before
// it) is kept too: it can be a roll call whose opening words OCR lost, and run.ts refuses every roll call after it,
// because the numbering of the meeting's roll calls is no longer certain.

import { ocrEditDistance } from '../monroeCounty/ocrNames.js';

export type EllettsvilleVote = 'yes' | 'no' | 'abstain' | 'absent';

/** A member name as read: the printed text and the seated member's canonical name it was matched to (null: refused). */
export interface ReadName {
  printed: string;
  name: string | null;
  line: number;
}

export interface EllettsvilleRollCall {
  /** Position among the meeting's roll calls, from 0. */
  index: number;
  /** Line (1-based, in the OCR text) where "Roll call vote" starts. */
  line: number;
  /** The motion sentence before the roll call, as printed (line breaks removed); null when none is found. */
  motion: string | null;
  /** The nearest heading-shaped line above the motion; null when none. */
  heading: string | null;
  votes: { member: ReadName; vote: EllettsvilleVote; printedVote: string }[];
  /** Text inside the roll call that is neither a member, a vote word nor a separator. Non-empty: refused. */
  unread: string[];
  /** The printed result; null when the minutes print none after the votes. */
  outcome: 'passed' | 'failed' | null;
  printedOutcome: string | null;
  /** The roll call as printed, from "Roll call vote" through the result (or the end of the votes). */
  verbatim: string;
}

export interface EllettsvilleAttendance {
  /** The attendance paragraph as printed; null when no "Roll Call:" paragraph was found. */
  text: string | null;
  line: number | null;
  present: ReadName[];
  absent: ReadName[];
  /** Words in a name position that matched no seated member (or more than one). */
  unread: string[];
}

export interface EllettsvilleMinutesParse {
  /** The date the minutes print at the top, YYYY-MM-DD; null when none is read. */
  meetingDate: string | null;
  attendance: EllettsvilleAttendance;
  rollCalls: EllettsvilleRollCall[];
  /** Motions decided without a roll call ("All in favor"), counted only. */
  voiceVotes: number;
  /** Sentences that say a member arrived or left during the meeting, with the line they start on. */
  memberNotes: { line: number; text: string; name: string | null }[];
  /** Vote-shaped runs outside every roll call: "<member> – yes" with no "Roll call vote" before it. */
  strayVotes: { line: number; text: string }[];
}

export interface ParseOptions {
  /**
   * The canonical name of the one seated member `printed` reads as, or null. Called for every two-word run that could
   * be a full name; a null is not an error by itself (most two-word runs are not names).
   */
  matchName(printed: string, line: number): string | null;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DATE_RE = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})\s*,\s*(\d{4})\b/i;

/**
 * A roll call's opening. OCR garbles it at the scan's edge, and the clerk varies it, so four printed shapes are known
 * (each seen in the 2024-2026 corpus):
 *   - "... call vote:"  with "Roll" garbled or lost: "R¢  1 call vote" (2025-03-10), "i  11 call vote" (2024-12-23),
 *     "Roll ca / vote" (2024-01-22), "Roll call v te" (2024-10-14), "Roll call LJ / vote" (edge noise between,
 *     2026-03-09), "Roll call / ote:" (the "v" cut off at the left edge, 2025-05-12). No other sentence says "call vote".
 *   - "Roll § vote:" (2025-05-12): "call" read as a symbol.
 *   - "Roll call:" directly followed by "<First> <Last> – <vote>" (2025-03-24). The attendance paragraph also opens
 *     "Roll Call:", but with "Members present", never a name and a dash.
 */
const ROLL_CALL_RE = new RegExp(
  [
    String.raw`(?:(?<!\S)\S{1,4}\s+){0,2}?\bca[l1I]{1,2}\s*(?:\S{1,2}\s+)?v\s?\S{0,2}?te\b\s*[:;.,]?`,
    String.raw`(?:(?<!\S)\S{1,4}\s+){0,2}?\bca[l1I]{1,2}\s+[o0]te\b\s*[:;.,]?`,
    // "Roll ca / vote" (2024-01-22) needs "Roll" before it: "can vote" is ordinary prose ("people can vote").
    String.raw`\bR[o0]l{1,2}\s+ca\s+v[o0]te\b\s*[:;.,]?`,
    String.raw`\bR[o0]l{1,2}\s+\S{1,2}\s+v[o0]te\b\s*[:;.,]?`,
    String.raw`\bR[o0]l{1,2}\s*ca[l1I]{1,2}\s*:(?=\s*[A-Z][a-z]+\s+[A-Z][a-z]+\s*[—–-])`,
  ].join('|'),
  'gi',
);
/**
 * The attendance paragraph: from "Members present" (its first words, "Roll Call:", are often cut at the scan's left
 * edge: "oll Call:", "Rall Call:", "Rdll Call:") to the staff list's "Supervisors" (also edge-cut: "upervisors").
 */
const ATTENDANCE_RE = /\bMembers?\s+present\b/i;
// Up to two leading letters can be lost at the edge ("pervisors participating", 2024-06-10 and 2025-02-10); with one
// allowed, the paragraph ran on into the motions and named members twice.
const ATTENDANCE_END_RE = /(?<!\S)\S{0,2}pervisors?\b/i;
/** The word before the result: "Motion", with OCR's edge cuts and slips ("otion", "tion", "Motiof]", "Motid"). */
const MOTION_WORD_RE = /\b(?:M[o0]ti\S{0,3}|[o0]ti[o0]n|ti[o0]n)\s+(\S+)/gi;
/** Result words. Matched within OCR edit distance 1 for words of five letters or more ("cafries"). */
const OUTCOME_WORDS: Record<string, 'passed' | 'failed'> = {
  passes: 'passed', passed: 'passed', pass: 'passed', carries: 'passed', carried: 'passed', carry: 'passed', adopted: 'passed',
  fails: 'failed', failed: 'failed', fail: 'failed', dies: 'failed', died: 'failed', denied: 'failed', rejected: 'failed',
};
/** A vote word after a dash. */
const VOTE_WORD: Record<string, EllettsvilleVote> = {
  yes: 'yes', aye: 'yes', yea: 'yes', no: 'no', nay: 'no', abstain: 'abstain', abstains: 'abstain', abstained: 'abstain', absent: 'absent',
};
/** Dashes the clerk and OCR use between a name and a vote. */
const DASH = /^[—–\-−~=]+$/;
/** A voice vote: no member named, the room as a whole. */
/** Words allowed between a member's name and the dash: "Pamela Samples via zoom – yes" (2024-12-09). */
const NAME_TRAILER = /^(via|zoom|by|phone)$/i;
const VOICE_RE = /\b(All in favor|all those in favor|unanimous(ly)? (approved|carried))\b/gi;
/** A member arriving or leaving during the meeting. */
const NOTE_RE = /\b(arrived|arrives|left the meeting|leaves the meeting|departed|joined the meeting|excused (himself|herself)|stepped out|returned to the meeting)\b/i;
/** The running header on pages after the first: "Town Council meeting January 8, 2024 continued", page numbers. */
const RUNNING_HEADER_RE = /^\s*(\d{1,4}\s+)?(Ellettsville\s+)?Town\s+Council\s+(Regular\s+)?Meeting\s+.*\bcontinued\b.*$/i;

interface Tok {
  text: string;
  line: number;
  /** Offset in the joined stream. */
  start: number;
  end: number;
}

/** The whole text as one stream (running headers and page numbers removed), with a line number per character. */
function stream(text: string): { s: string; lineAt: (i: number) => number; lines: string[] } {
  const lines = text.replace(/\f/g, '\n').split('\n');
  let s = '';
  const starts: { at: number; line: number }[] = [];
  lines.forEach((raw, k) => {
    if (RUNNING_HEADER_RE.test(raw)) return;
    const t = raw.trim();
    if (!t || /^\d{1,4}$/.test(t)) return;
    starts.push({ at: s.length, line: k + 1 });
    s += `${t} `;
  });
  const lineAt = (i: number) => {
    let line = starts[0]?.line ?? 1;
    for (const x of starts) {
      if (x.at > i) break;
      line = x.line;
    }
    return line;
  };
  return { s, lineAt, lines };
}

function tokens(s: string, from: number, to: number, lineAt: (i: number) => number): Tok[] {
  const out: Tok[] = [];
  const re = /\S+/g;
  re.lastIndex = from;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) && m.index < to) {
    // Split a dash glued to a word ("Samples—", "—yes") so the name and the vote read on their own.
    const parts = m[0].split(/(?<=[—–])|(?=[—–])/);
    let at = m.index;
    for (const p of parts) {
      out.push({ text: p, line: lineAt(at), start: at, end: at + p.length });
      at += p.length;
    }
  }
  return out;
}

const bare = (w: string) => w.replace(/^[^A-Za-z0-9!]+|[^A-Za-z0-9!]+$/g, '');

/**
 * Members named in a run of tokens: every pair of adjacent words that reads as one seated member's full name. A pair is
 * tried only when both words start with a capital (OCR keeps case), so ordinary prose is not matched.
 */
function namesIn(toks: Tok[], opts: ParseOptions): { at: number; read: ReadName }[] {
  const out: { at: number; read: ReadName }[] = [];
  for (let k = 0; k + 1 < toks.length; k++) {
    const a = bare(toks[k].text);
    const b = bare(toks[k + 1].text);
    if (!/^[A-Z]/.test(a) || !/^[A-Z]/.test(b)) continue;
    const printed = `${a} ${b}`;
    const name = opts.matchName(printed, toks[k].line);
    if (name) {
      out.push({ at: k, read: { printed, name, line: toks[k].line } });
      k++;
    }
  }
  return out;
}

/** The meeting date printed at the top of page 1 (the first date in the first lines). */
function meetingDateOf(lines: string[]): string | null {
  for (const l of lines.slice(0, 8)) {
    const m = DATE_RE.exec(l);
    if (m) {
      const month = MONTHS.indexOf(m[1].toLowerCase()) + 1;
      return `${m[3]}-${String(month).padStart(2, '0')}-${String(Number(m[2])).padStart(2, '0')}`;
    }
  }
  return null;
}

/** The sentence ending just before offset `at`, and the one before it when the last one is only the second. */
function motionBefore(s: string, at: number, floor: number): string | null {
  const head = s.slice(floor, at);
  const sentences = head.split(/(?<=[.!?])\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean);
  // Walk back past the seconder ("Dan Swafford seconded.") to the sentence that makes the motion.
  for (let k = sentences.length - 1; k >= 0 && k >= sentences.length - 3; k--) {
    if (/\b(made a motion|so moved|moved to|motion to|entertained a motion)\b/i.test(sentences[k])) {
      return sentences.slice(k).join(' ');
    }
  }
  return null;
}

/** The nearest line above `line` that reads as a heading: short, no sentence end, not a vote line. */
function headingAbove(lines: string[], line: number): string | null {
  for (let k = line - 2; k >= 0 && k >= line - 40; k--) {
    const t = lines[k].trim();
    if (!t || RUNNING_HEADER_RE.test(lines[k])) continue;
    const prev = (lines[k - 1] ?? '').trim();
    const looksHeading = t.length <= 100 && !/[.;:,]$/.test(t) && !/[—–-]\s*(yes|no)\b/i.test(t) && /^[A-Z0-9]/.test(t);
    const startsBlock = !prev || /[.:]$/.test(prev);
    if (looksHeading && startsBlock) return t.replace(/\s{2,}/g, ' ');
  }
  return null;
}

export function parseEllettsvilleMinutes(text: string, opts: ParseOptions): EllettsvilleMinutesParse {
  const { s, lineAt, lines } = stream(text);
  const meetingDate = meetingDateOf(lines);

  // Attendance: from "Members present" to "Supervisors", within 700 characters. A sentence that says "absent" (or "not
  // present", or "excused") lists absent members, whatever else it says ("were also present Pamela Samples and
  // President Scott Oldham were absent.", 2025-01-27); any other sentence naming members lists present ones. Staff are
  // in the same paragraph but are not on the closed list, so they are never read as members. Sentences end at a period
  // only: the clerk also writes the absent list after a colon ("Members absent: Trevor Sager", 2024-11-12; "Absent
  // Members: Pamela Samples", 2025-04-14), and splitting there read those members as present.
  const attendance: EllettsvilleAttendance = { text: null, line: null, present: [], absent: [], unread: [] };
  const am = ATTENDANCE_RE.exec(s);
  if (am) {
    const from = am.index;
    const tail = s.slice(from, from + 700);
    const endM = ATTENDANCE_END_RE.exec(tail);
    const to = from + (endM ? endM.index : tail.length);
    attendance.text = s.slice(from, to).trim();
    attendance.line = lineAt(from);
    let at = from;
    for (const sentence of s.slice(from, to).split(/(?<=\.)\s+/)) {
      const sFrom = s.indexOf(sentence, at);
      at = sFrom + sentence.length;
      const found = namesIn(tokens(s, sFrom, sFrom + sentence.length, lineAt), opts).map((x) => x.read);
      if (/\b(a?bsent|not present|excused)\b/i.test(sentence)) attendance.absent.push(...found);
      else attendance.present.push(...found);
    }
  }

  // Roll calls.
  const starts: { at: number; end: number }[] = [];
  ROLL_CALL_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = ROLL_CALL_RE.exec(s))) starts.push({ at: m.index, end: m.index + m[0].length });
  const rollCalls: EllettsvilleRollCall[] = [];
  const covered: [number, number][] = [];
  starts.forEach((st, k) => {
    const limit = Math.min(k + 1 < starts.length ? starts[k + 1].at : s.length, st.end + 500);
    const window = s.slice(st.end, limit);
    const om = outcomeIn(window);
    // The votes end at the result, or where the next sentence that is not a vote starts (no result printed).
    const bodyEnd = om ? st.end + om.index : st.end + votesEnd(window);
    const toks = tokens(s, st.end, bodyEnd, lineAt);
    const names = namesIn(toks, opts);
    const votes: EllettsvilleRollCall['votes'] = [];
    const unread: string[] = [];
    let k2 = 0;
    const skip = (t: string) => DASH.test(t) || /^[;,.:]+$/.test(t) || /^and$/i.test(t) || t === '';
    const nameAt = new Map(names.map((n) => [n.at, n]));
    while (k2 < toks.length) {
      const n = nameAt.get(k2);
      if (n) {
        let j = k2 + 2;
        while (j < toks.length && (skip(bare(toks[j].text) === '' ? '' : toks[j].text) || NAME_TRAILER.test(bare(toks[j].text)))) j++;
        const word = j < toks.length ? bare(toks[j].text).toLowerCase() : '';
        const vote = VOTE_WORD[word];
        if (vote) {
          votes.push({ member: n.read, vote, printedVote: bare(toks[j].text) });
          k2 = j + 1;
        } else {
          unread.push(`${n.read.printed} (no vote word after the name)`);
          k2 = k2 + 2;
        }
        continue;
      }
      const t = toks[k2].text;
      if (!skip(bare(t) === '' ? '' : t)) unread.push(t);
      k2++;
    }
    const outcome = om ? om.outcome : null;
    const vEnd = om ? st.end + om.index + om.text.length : bodyEnd;
    covered.push([st.at, vEnd]);
    const floor = rollCalls.length ? covered[covered.length - 2][1] : Math.max(0, st.at - 1500);
    const motion = motionBefore(s, st.at, floor);
    const line = lineAt(st.at);
    rollCalls.push({
      index: rollCalls.length,
      line,
      motion,
      heading: headingAbove(lines, motion ? lineAt(s.indexOf(motion, floor)) : line),
      votes,
      unread,
      outcome,
      printedOutcome: om ? om.text : null,
      verbatim: s.slice(st.at, vEnd).trim(),
    });
  });

  // Vote-shaped runs outside every roll call: a member name, a dash, a vote word.
  const strayVotes: { line: number; text: string }[] = [];
  const inside = (i: number) => covered.some(([a, b]) => i >= a && i < b);
  const allToks = tokens(s, 0, s.length, lineAt);
  for (const n of namesIn(allToks, opts)) {
    const tk = allToks[n.at];
    if (inside(tk.start)) continue;
    // "All in favor. Dan Swafford – abstain. Motion carried." (2026-04-27): a voice vote that names an abstainer is
    // not a lost roll call.
    if (/\bAll (those )?in favou?r\b[^.]*\.?\s*$/i.test(s.slice(Math.max(0, tk.start - 40), tk.start))) continue;
    const after = allToks.slice(n.at + 2, n.at + 5).map((t) => t.text);
    const dashIdx = after.findIndex((t) => DASH.test(t));
    if (dashIdx >= 0 && VOTE_WORD[bare(after[dashIdx + 1] ?? '').toLowerCase()]) {
      strayVotes.push({ line: tk.line, text: s.slice(tk.start, allToks[Math.min(allToks.length - 1, n.at + 4)].end) });
    }
  }

  // Member notes: a sentence naming a member that says they arrived or left.
  const memberNotes: EllettsvilleMinutesParse['memberNotes'] = [];
  for (const sentence of s.split(/(?<=[.!?])\s+/)) {
    if (!NOTE_RE.test(sentence)) continue;
    const at = s.indexOf(sentence);
    const found = namesIn(tokens(s, at, at + sentence.length, lineAt), opts);
    if (!found.length) continue;
    memberNotes.push({ line: lineAt(at), text: sentence.trim(), name: found[0].read.name });
  }

  const voiceVotes = (s.match(VOICE_RE) ?? []).length;
  return { meetingDate, attendance, rollCalls, voiceVotes, memberNotes, strayVotes };
}

/** Where a roll call with no printed result ends: at the first sentence that does not start with a name and a dash. */
function votesEnd(window: string): number {
  // The votes are "<First> <Last> – <word>" runs separated by ';' or ','. The first full stop that is not inside such a
  // run ends them.
  const re = /\.\s+(?=[A-Z])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(window))) {
    const next = window.slice(m.index + m[0].length, m.index + m[0].length + 60);
    if (!/^[A-Z][a-z]+\s+[A-Z][a-z]+\s*[—–-]/.test(next)) return m.index + 1;
  }
  return Math.min(window.length, 300);
}

/** The first printed result in `window`: "Motion carries", "otion Carries.", "Motiof] Carries", "Motion cafries". */
function outcomeIn(window: string): { index: number; text: string; outcome: 'passed' | 'failed' } | null {
  MOTION_WORD_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MOTION_WORD_RE.exec(window))) {
    const word = bare(m[1]).toLowerCase();
    const hit = Object.entries(OUTCOME_WORDS).find(([w]) => w === word || (w.length >= 5 && word.length >= 4 && ocrEditDistance(word, w) <= 1));
    if (hit) return { index: m.index, text: m[0].replace(/[^A-Za-z]+$/, ''), outcome: hit[1] };
  }
  return null;
}
