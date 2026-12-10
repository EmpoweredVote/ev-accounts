// Minutes reader for the Monroe County (Indiana) Council.
//
// Input is `pdftotext -layout` output of the council's "Summary Minutes". Every roll call prints one member per line
// ("Crossley         Yes") followed by a result line ("Motion Passed; 6-1; Majority [Hawk]"), so the reader takes
// each member's vote exactly as printed and never infers one. Anything that looks like a vote but does not match
// the expected shape line for line goes to `unparsed`, verbatim; nothing is guessed.
//
// PDF text has no rows: a page break inserts a form feed and a three-line running header ("County Council Meeting
// Summary Minutes" / date / "Page N") into the stream, which can fall between two member lines of one roll call.
// Those headers are removed before any pairing, and only when all three lines are present in that order.
import type { PrintedTally } from '../types.js';
import type {
  CountyAttendance,
  CountyMeetingNote,
  CountyMinutesParse,
  CountyMotion,
  CountyResult,
  CountyRollCall,
  CountyVote,
  CountyVoiceVote,
  CountyVoteLine,
  MastheadMember,
} from './types.js';

export interface NumberedLine {
  /** 1-based line number in the original text. */
  line: number;
  text: string;
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const MONTH = `(?:${MONTHS.join('|')})`;
const WEEKDAY = '(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)';

const HEADER_TITLE = /^\s+County Council Meeting Summary Minutes\s*$/;
const HEADER_DATE = new RegExp(`^\\s+${WEEKDAY}, ${MONTH} \\d{1,2}, \\d{4}\\s*$`);
const HEADER_PAGE = /^\s+Page \d+\s*$/;

/**
 * Split into numbered lines, drop form feeds, and remove each running header. A header is removed only as the full
 * three-line block; a partial one is left in place, so a roll call it interrupts fails to parse instead of being
 * silently stitched together.
 */
export function stripRunningHeaders(text: string): NumberedLine[] {
  const raw = text.replace(/\r\n?/g, '\n').split('\n').map((t, i) => ({ line: i + 1, text: t.replace(/\f/g, '') }));
  const out: NumberedLine[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (
      HEADER_TITLE.test(raw[i].text) &&
      i + 2 < raw.length &&
      HEADER_DATE.test(raw[i + 1].text) &&
      HEADER_PAGE.test(raw[i + 2].text)
    ) {
      i += 2;
      continue;
    }
    out.push(raw[i]);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Title block: masthead, date, attendance
// ---------------------------------------------------------------------------------------------------------------

/**
 * Three printed forms: "COUNTY COUNCIL MEETING SUMMARY MINUTES" (June 2026 on), "... MEETING MINUTES" (Dec 2025 to
 * May 2026) and "... SUMMARY MIINUTES" (early 2025, a typo kept for months). The running header says "Summary" in all.
 */
const TITLE = /^\s*COUNTY COUNCIL MEETING (?:SUMMARY )?MI+NUTES\s*$/;
/** Masthead names are right-aligned; anything starting left of this column is the address block. */
const MASTHEAD_COL = 60;
const PERSON = /^([A-Z][A-Za-z'’-]+(?: [A-Z]\.)?(?: [A-Z][A-Za-z'’-]+)+)(?:, (.+))?$/;

/** An empty seat in the masthead: 2025-01-14 prints "Vacant" for the seat Liz Feitl took on 2025-01-19. */
const VACANT = /^Vacant$/i;

function readMasthead(lines: NumberedLine[], unparsed: string[]): { members: MastheadMember[]; vacantSeats: number } {
  const members: MastheadMember[] = [];
  let vacantSeats = 0;
  for (const { text } of lines) {
    if (TITLE.test(text)) break;
    // Take the right-most run of text after a gap of 3+ spaces (or after the indent).
    const line = text.replace(/\s+$/, '');
    if (!line) continue;
    let start = line.length - line.trimStart().length;
    const gap = / {3,}(?=\S)/g;
    let g: RegExpExecArray | null;
    while ((g = gap.exec(line))) start = g.index + g[0].length;
    if (start < MASTHEAD_COL) continue;
    const seg = line.slice(start);
    if (VACANT.test(seg)) {
      vacantSeats++;
      continue;
    }
    const p = PERSON.exec(seg);
    if (!p) {
      unparsed.push(`masthead: ${seg}`);
      continue;
    }
    const fullName = p[1];
    members.push({ fullName, surname: fullName.split(' ').at(-1)!, title: p[2] ?? null });
  }
  return { members, vacantSeats };
}

const DATE_LINE = new RegExp(`^\\s*${WEEKDAY}, (${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?, (\\d{4})\\b`);

function readMeetingDate(lines: NumberedLine[]): string {
  const t = lines.findIndex((l) => TITLE.test(l.text));
  const m = t >= 0 && t + 1 < lines.length ? DATE_LINE.exec(lines[t + 1].text) : null;
  if (!m) throw new Error('Monroe County minutes: no meeting date under the title');
  const mm = String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0');
  return `${m[3]}-${mm}-${m[2].padStart(2, '0')}`;
}

/** "*Not Present – Jennifer Crossley, President": the "*" marks a member who joined later (a "joined" note follows). */
const ATTENDANCE_LINE = /^\*?(In Person|Virtual|Not Present)\s*(?:--|[–-])\s*([^,]+?)\s*(?:,.*)?$/;

function readAttendance(lines: NumberedLine[], unparsed: string[]): CountyAttendance[] {
  const start = lines.findIndex((l) => l.text.trim() === 'Members');
  if (start < 0) return [];
  const out: CountyAttendance[] = [];
  for (let i = start + 1; i < lines.length && lines[i].text.trim(); i++) {
    const m = ATTENDANCE_LINE.exec(lines[i].text.trim());
    if (!m) {
      unparsed.push(`attendance: ${lines[i].text.trim()}`);
      continue;
    }
    out.push({ nameAsPrinted: m[2], mode: m[1] === 'Virtual' ? 'virtual' : m[1] === 'Not Present' ? 'not_present' : 'in_person' });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------------------------------------------

/** "3.      ADOPTION OF AGENDA – 5:03 PM" at column 0. */
const SECTION = /^(\d{1,2})\.\s+(\S.*)$/;
/** "A.     HEALTH DEPARTMENT, Lori Kelley" at column 0. Indented "A." lines inside a motion are not headings. */
const LETTERED = /^([A-Z])\.\s+(\S.*)$/;
const SEPARATOR = /^\s*(?:_{10,}|(?:<>){4,})\s*$/;
/** 2025-02-11 also prints "asked for a roll call vote to table item." */
const ROLL_REQUEST = /^([A-Z][A-Za-z'’-]+) asked for a roll call vote(?: on item (\d{1,2}[A-Z]?)| to [^.]+)?\.$/i;
/** 05-26 prints "asked for a Voice Vote to adopt the agenda as presented." */
const VOICE_REQUEST = /^([A-Z][A-Za-z'’-]+) asked for a Voice Vote(?: (?:on|to) .+)?\.$/i;
const ROLL_CALLED = /^[A-Z][A-Za-z'’-]+ called the Roll\.$/i;
const MEMBER_LINE = /^([A-Z][A-Za-z'’-]+)\s{2,}(Yes|No|Abstain|Absent)$/;
const RESULT_LIKE = /^Motion (?:passed|failed|carried)\b/i;
const RESULT =
  /^Motion (passed|failed); (\d+)-(\d+)(?:-(\d+)(?: abstain(?:ed|ing|s)?)?)?; (Unanimous|Majority)((?: ?\[[^\]]*\])*)$/i;
/**
 * Printed variants, all real: "at" is optional (07-28 "Feitl returned to the meeting 6:42 PM."), the final period
 * is optional (05-12 "Henry returned to the meeting at 5:41 PM"), "meetings" and a lower-case "pm" occur (06-23
 * "Crossley left the meetings at 6:58 pm."), and a member not present at the start "joined", sometimes "virtually",
 * with a leading "*" (05-12 "*Hawk joined the meeting at 5:03 PM."). The verb's case and tense vary (05-26
 * "Henry Left the meeting at 8:14 PM", "Hawk leaves the meeting at 8:29 PM."), and "the meeting" can be missing
 * (2025-02-11 "*Hawk joined virtually at 5:57 PM.").
 */
const NOTE =
  /^\*?([A-Z][A-Za-z'’-]+) ([Ll]eft|[Ll]eaves|[Rr]eturned to|[Rr]eturns to|[Jj]oined|[Rr]ejoined)(?: the meetings?)?(?: virtually)? (?:at )?(\d{1,2}:\d{2} [AaPp][Mm])\.?$/;
/**
 * Any other sentence about a member leaving or returning goes to `unparsed`: it changes who is on the roll. Two
 * shapes: a known verb in any case, or (for a verb nobody listed) a member's surname first with "meeting" and a
 * clock time in the same line. A miss here is not silent: the member-count check fails the roll calls it affects.
 */
const NOTE_VERB = /^\*?[A-Z][A-Za-z'’-]+ (?:left|leaves|leaving|returned|returns|arrived|arrives|rejoined|joined|joins)\b.*\bmeetings?\b/i;
const CLOCK = /\b\d{1,2}:\d{2}\s*[AaPp]\.?[Mm]\b/;
/** "Crossley called the meeting to order at 7:57 PM." / "... to recess at 8:01 PM": the chair, not attendance. */
const CHAIR_CALL = /^[A-Z][A-Za-z'’-]+ called the meeting (?:back )?to (?:order|recess)\b/;
const MOTION_START = /^([A-Z][A-Za-z'’-]+) moved to /;
const MOTION_SECONDER = / ([A-Z][A-Za-z'’-]+) seconded\.$/;
const SECOND_READING = /^Second reading required\b/;

const VOTE_WORD: Record<string, CountyVote> = { yes: 'yes', no: 'no', abstain: 'abstain', absent: 'absent' };

function headingText(s: string): string {
  return s.replace(/\s+[–-]\s+\d{1,2}:\d{2}\s*[AP]M\s*$/, '').replace(/\s+/g, ' ').trim();
}

export function parseResultLine(text: string): CountyResult | null {
  const m = RESULT.exec(text.trim().replace(/\s+/g, ' '));
  if (!m) return null;
  const tally: PrintedTally = { yes: Number(m[2]), no: Number(m[3]), abstain: m[4] ? Number(m[4]) : 0 };
  // 2025-04-08 prints the No and the abstention in two brackets: "Majority [Hawk] [Henry]". All groups are read.
  const groups = [...(m[6] ?? '').matchAll(/\[([^\]]*)\]/g)].map((g) => g[1]);
  const bracketNames = groups.length
    ? groups.flatMap((g) => g.split(/\s*,\s*|\s+and\s+/)).map((s) => s.trim()).filter(Boolean)
    : null;
  return {
    outcome: m[1].toLowerCase() as 'passed' | 'failed',
    tally,
    label: m[5],
    bracketNames,
    verbatim: text.trim(),
  };
}

function readMotion(paragraph: string[]): CountyMotion | null {
  const sentence = paragraph.map((l) => l.trim()).join(' ').replace(/\s+/g, ' ').trim();
  const start = MOTION_START.exec(sentence);
  if (!start) return null;
  const sec = MOTION_SECONDER.exec(sentence);
  return { sentence, mover: start[1], seconder: sec ? sec[1] : null };
}

export function parseCountyMinutes(text: string): CountyMinutesParse {
  const unparsed: string[] = [];
  const all = stripRunningHeaders(text);
  const { members: masthead, vacantSeats } = readMasthead(all, unparsed);
  const meetingDate = readMeetingDate(all);
  const attendance = readAttendance(all, unparsed);

  const notes: CountyMeetingNote[] = [];
  const rollCalls: CountyRollCall[] = [];
  const voiceVotes: CountyVoiceVote[] = [];

  let section: string | null = null;
  let item: string | null = null;
  let heading: string | null = null;
  /** Motions printed in the current item that no vote has taken yet, oldest first. */
  let open: CountyMotion[] = [];
  /** Every item heading seen so far, so "a roll call vote on item 6A" can name 6A's heading. */
  const headings = new Map<string, string>();
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      const m = readMotion(paragraph);
      if (m) open.push(m);
    }
    paragraph = [];
  };
  /** A vote takes the most recent open motion; `before` reports how many were open, so >1 is visible. */
  const takeMotion = (): { motion: CountyMotion | null; before: number } => {
    const before = open.length;
    const motion = open.pop() ?? null;
    return { motion, before };
  };
  /** Members out of the room now: not present at the start, or left, and not since joined or returned. */
  const departed = (): string[] => {
    const gone = new Set<string>(
      attendance.filter((a) => a.mode === 'not_present').map((a) => a.nameAsPrinted.trim().split(/\s+/).at(-1)!),
    );
    for (const n of notes) {
      if (n.kind === 'left') gone.add(n.surname);
      else gone.delete(n.surname);
    }
    return [...gone];
  };
  const nextNonBlank = (from: number): number => {
    let j = from;
    while (j < all.length && !all[j].text.trim()) j++;
    return j;
  };

  const bodyStart = all.findIndex((l) => SECTION.test(l.text));
  for (let i = Math.max(bodyStart, 0); i < all.length; i++) {
    const raw = all[i].text;
    const t = raw.trim();

    const sec = SECTION.exec(raw);
    const let_ = LETTERED.exec(raw);
    if (sec || let_) {
      flushParagraph();
      if (sec) {
        section = sec[1];
        item = section;
        heading = headingText(sec[2]);
      } else {
        item = `${section ?? ''}${let_![1]}`;
        heading = headingText(let_![2]);
      }
      headings.set(item, heading);
      open = [];
      continue;
    }
    if (!t || SEPARATOR.test(raw)) {
      flushParagraph();
      continue;
    }

    const note = NOTE.exec(t);
    if (note) {
      flushParagraph();
      const verb = note[2].toLowerCase();
      const kind = verb === 'left' || verb === 'leaves' ? 'left' : verb === 'joined' ? 'joined' : 'returned';
      notes.push({ kind, surname: note[1], time: note[3].toUpperCase(), line: all[i].line });
      continue;
    }

    const firstWord = /^\*?([A-Z][A-Za-z'’-]+)\s/.exec(t)?.[1];
    const noteLike =
      NOTE_VERB.test(t) ||
      (firstWord !== undefined && masthead.some((m) => m.surname === firstWord) && /\bmeetings?\b/i.test(t) && CLOCK.test(t) &&
        t.length < 120 && !CHAIR_CALL.test(t));
    if (noteLike) {
      flushParagraph();
      unparsed.push(t);
      continue;
    }

    const roll = ROLL_REQUEST.exec(t);
    if (roll) {
      flushParagraph();
      // Expect: "<X> called the Roll.", then member lines, then the result line. Any other line breaks the block.
      const block: string[] = [t];
      const votes: CountyVoteLine[] = [];
      let j = i + 1;
      let ok = j < all.length && ROLL_CALLED.test(all[j].text.trim());
      if (ok) {
        block.push(all[j].text.trim());
        j++;
      }
      let result: CountyResult | null = null;
      while (ok && j < all.length) {
        const lt = all[j].text.trim();
        const mem = MEMBER_LINE.exec(lt);
        if (mem) {
          block.push(lt);
          votes.push({ nameAsPrinted: mem[1], vote: VOTE_WORD[mem[2].toLowerCase()], printed: mem[2] });
          j++;
          continue;
        }
        block.push(lt);
        result = parseResultLine(lt);
        if (!result) ok = false;
        break;
      }
      if (!ok || !result || votes.length === 0) {
        // Keep the block up to the result-looking line (or the next blank line) verbatim.
        while (j + 1 < all.length && !RESULT_LIKE.test(block.at(-1)!) && all[j + 1].text.trim()) {
          j++;
          block.push(all[j].text.trim());
        }
        unparsed.push(block.join('\n'));
        i = j;
        continue;
      }
      const { motion, before } = takeMotion();
      const after = nextNonBlank(j + 1);
      // A consent agenda prints items 6A and 6B, then one motion, then "a roll call vote on item 6A": the item named in
      // the request wins over the last heading, but only when that heading was printed earlier in the document.
      const requested = roll[2] ?? null;
      const named = requested !== null && headings.has(requested);
      rollCalls.push({
        index: rollCalls.length,
        agendaItem: named ? requested : item,
        agendaHeading: named ? headings.get(requested)! : heading,
        requestedItem: requested,
        motion,
        motionsBefore: before,
        votes,
        result,
        departedBefore: departed(),
        secondReadingRequired: after < all.length && SECOND_READING.test(all[after].text.trim()),
        line: all[i].line,
        verbatim: block.join('\n'),
      });
      i = j;
      continue;
    }

    if (VOICE_REQUEST.test(t)) {
      flushParagraph();
      const j = nextNonBlank(i + 1);
      const result = j < all.length ? parseResultLine(all[j].text) : null;
      if (!result) {
        unparsed.push([t, j < all.length ? all[j].text.trim() : ''].join('\n'));
        i = j;
        continue;
      }
      const { motion } = takeMotion();
      voiceVotes.push({ agendaItem: item, motion, result, line: all[i].line });
      i = j;
      continue;
    }

    // A result line with no request before it, or a member line outside a roll call, is roll-call-looking text the
    // reader cannot place.
    if (RESULT_LIKE.test(t) || (MEMBER_LINE.test(t) && masthead.some((m) => t.startsWith(m.surname + ' ')))) {
      flushParagraph();
      unparsed.push(t);
      continue;
    }

    paragraph.push(raw);
  }
  flushParagraph();

  return { meetingDate, masthead, vacantSeats, attendance, notes, rollCalls, voiceVotes, unparsed };
}
