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
import type { NameKind } from './ocrNames.js';

/**
 * OCR text only (run.ts passes it for a scan): every member name read from the text goes through `matchName`, which
 * returns the seated member's name or null to refuse it (ocrNames.ts, closed-list matching). Without it, names are
 * taken exactly as printed, as for digital minutes.
 */
export interface ParseOptions {
  matchName?: (printed: string, kind: NameKind, line: number) => string | null;
}

type Bad = (text: string, line: number, kind: 'header' | 'note' | 'vote') => void;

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

/**
 * A special meeting prints "County Council Special Meeting Summary Minutes" (2025-08-26). OCR text keeps the
 * printed word gaps as runs of spaces, so words are matched with \s+, never a single space.
 */
const HEADER_TITLE = /^\s+County\s+Council\s+(?:Special\s+)?Meeting\s+Summary\s+Minutes\s*$/;
const HEADER_DATE = new RegExp(`^\\s+${WEEKDAY},\\s+${MONTH}\\s+\\d{1,2},\\s+\\d{4}\\s*$`);
const HEADER_PAGE = /^\s+Page\s+\d+\s*$/;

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
const TITLE = /^\s*COUNTY\s+COUNCIL\s+(?:SPECIAL\s+)?MEETING\s+(?:SUMMARY\s+)?MI+NUTES\s*$/;
/** Masthead names are right-aligned; anything starting left of this column is the address block. */
const MASTHEAD_COL = 60;
const PERSON = /^([A-Z][A-Za-z'’-]+(?: [A-Z]\.)?(?: [A-Z][A-Za-z'’-]+)+)(?:, (.+))?$/;

/** An empty seat in the masthead: 2025-01-14 prints "Vacant" for the seat Liz Feitl took on 2025-01-19. */
const VACANT = /^Vacant$/i;

function readMasthead(lines: NumberedLine[], bad: Bad, opts: ParseOptions): { members: MastheadMember[]; vacantSeats: number } {
  const members: MastheadMember[] = [];
  let vacantSeats = 0;
  for (const { text, line: at } of lines) {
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
    if (opts.matchName) {
      // OCR: the name before the first comma is matched against the seated council; the rest is the title.
      const [printed, ...title] = seg.split(/\s*,\s*/);
      const read = opts.matchName(printed, 'masthead', at);
      if (read === null) {
        bad(`masthead: ${seg}`, at, 'header');
        continue;
      }
      members.push({ fullName: read, surname: read.split(' ').at(-1)!, title: title.length ? title.join(', ') : null });
      continue;
    }
    const p = PERSON.exec(seg);
    if (!p) {
      bad(`masthead: ${seg}`, at, 'header');
      continue;
    }
    const fullName = p[1];
    members.push({ fullName, surname: fullName.split(' ').at(-1)!, title: p[2] ?? null });
  }
  return { members, vacantSeats };
}

const DATE_LINE = new RegExp(`^\\s*${WEEKDAY},\\s+(${MONTH})\\s+(\\d{1,2})(?:st|nd|rd|th)?,\\s+(\\d{4})\\b`);

function readMeetingDate(lines: NumberedLine[]): string {
  const t = lines.findIndex((l) => TITLE.test(l.text));
  const m = t >= 0 && t + 1 < lines.length ? DATE_LINE.exec(lines[t + 1].text) : null;
  if (!m) throw new Error('Monroe County minutes: no meeting date under the title');
  const mm = String(MONTHS.indexOf(m[1]) + 1).padStart(2, '0');
  return `${m[3]}-${mm}-${m[2].padStart(2, '0')}`;
}

/** "*Not Present – Jennifer Crossley, President": the "*" marks a member who joined later (a "joined" note follows). */
/** Scans print "--" (2025) and OCR can read the en dash as an em dash; all three are the same separator. */
const ATTENDANCE_LINE = /^\*?(In Person|Virtual|Not Present)\s*(?:--|[–—-])\s*([^,]+?)\s*(?:,.*)?$/;

function readAttendance(lines: NumberedLine[], bad: Bad, opts: ParseOptions): CountyAttendance[] {
  const start = lines.findIndex((l) => l.text.trim() === 'Members');
  if (start < 0) return [];
  const out: CountyAttendance[] = [];
  for (let i = start + 1; i < lines.length && lines[i].text.trim(); i++) {
    const m = ATTENDANCE_LINE.exec(lines[i].text.trim());
    if (!m) {
      bad(`attendance: ${lines[i].text.trim()}`, lines[i].line, 'header');
      continue;
    }
    const name = opts.matchName ? opts.matchName(m[2], 'attendance', lines[i].line) : m[2];
    if (name === null) {
      bad(`attendance: ${lines[i].text.trim()}`, lines[i].line, 'header');
      continue;
    }
    out.push({ nameAsPrinted: name, mode: m[1] === 'Virtual' ? 'virtual' : m[1] === 'Not Present' ? 'not_present' : 'in_person' });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Body
// ---------------------------------------------------------------------------------------------------------------

/** "3.      ADOPTION OF AGENDA – 5:03 PM" at column 0. */
/**
 * OCR reads the period after a section number as a comma ("4,      PUBLIC COMMENT", 2026-08-25) or loses it ("1
 * CALL TO ORDER"). Those forms count only before a gap and a capitalised word, and agendaOrderProblems still has to
 * find the numbers in unbroken order. OCR can set a heading one column in from the margin (2025-01-14 " 8."); one
 * leading space is allowed, as a motion's own lettered list is indented far deeper.
 */
const SECTION = /^ ?([1-9]\d?)(?:\.\s+|,\s{2,}(?=[A-Z]{3})|\s{2,}(?=[A-Z]{3}))(\S.*)$/;
/**
 * The closing line after ADJOURNMENT: "The County Council Summary Minutes for Tuesday, August 25, 2026, were
 * presented and approved on October 27, 2026." What follows is the signature block and attachments, not minutes;
 * on a scan the signature block's tick boxes read as heading-shaped junk ("oe   LC] Nay  [1 Abstain/Pass").
 */
const MINUTES_END = /\bwere\s+presented\s+and\s+approved\s+on\b/i;
/**
 * "A.     HEALTH DEPARTMENT, Lori Kelley" at column 0. Indented "A." lines inside a motion are not headings. OCR reads
 * the period as a colon ("C:      PLANNING DEPARTMENT", 2026-08-11) and "I." as "l." ("l.      BOARD OF
 * COMMISSIONERS"), and "O." as "0." (2026-02-24; no section is numbered 0); those forms count only before a gap and a
 * capitalised word, and agendaOrderProblems still has to find the letters in unbroken order.
 */
const LETTERED = /^ ?(?:([A-Z])(?:\.\s+|:\s{2,}(?=[A-Z]{3}))|([l0])\.\s{2,}(?=[A-Z]{3}))(\S.*)$/;
const SEPARATOR = /^\s*(?:_{10,}|(?:<>){4,})\s*$/;
/** 2025-02-11 also prints "asked for a roll call vote to table item."; 2026-02-10 "... roll call vote on the amendment." */
const ROLL_REQUEST = /^([A-Z][A-Za-z'’-]+) asked for a roll call vote(?: on item (\d{1,2}[A-Z]?)| (?:on|to) [^.]+)?\.$/i;
/** 05-26 prints "asked for a Voice Vote to adopt the agenda as presented."; 2025-01-14 "... Voice Vote for the amendment." */
const VOICE_REQUEST = /^([A-Z][A-Za-z'’-]+) asked for a Voice Vote(?: (?:on|to|for) .+)?\.$/i;
const ROLL_CALLED = /^[A-Z][A-Za-z'’-]+ called the Roll\.$/i;
const MEMBER_LINE = /^([A-Z][A-Za-z'’-]+)\s{2,}(Yes|No|Abstain|Absent|Pass)$/;
/** OCR text: the name is any one token ("Feit!   Yes"); closed-list matching decides who it is, or refuses it. */
const MEMBER_LINE_OCR = /^(\S+)\s{2,}(Yes|No|Abstain|Absent|Pass)$/;
const RESULT_LIKE = /^Motion (?:passed|failed|carried)\b/i;
/** "6-0-1 abstained"; "4-0-2-1" prints a fourth number, the Passes (2026-08-25). */
const RESULT =
  /^Motion (passed|failed); (\d+)-(\d+)(?:-(\d+)(?:-(\d+))?(?: abstain(?:ed|ing|s)?)?)?((?: ?\[[^\]]*\])*); (Unanimous|Majority)((?: ?\[[^\]]*\])*)\.?$/i;
/**
 * Printed variants, all real: "at" is optional (07-28 "Feitl returned to the meeting 6:42 PM."), the final period
 * is optional (05-12 "Henry returned to the meeting at 5:41 PM"), "meetings" and a lower-case "pm" occur (06-23
 * "Crossley left the meetings at 6:58 pm."), and a member not present at the start "joined", sometimes "virtually",
 * with a leading "*" (05-12 "*Hawk joined the meeting at 5:03 PM."). The verb's case and tense vary (05-26
 * "Henry Left the meeting at 8:14 PM", "Hawk leaves the meeting at 8:29 PM."), and "the meeting" can be missing
 * (2025-02-11 "*Hawk joined virtually at 5:57 PM.").
 */
const NOTE_VERBS =
  "([Ll]eft|[Ll]eaves|[Rr]eturned(?: to)?|[Rr]eturns(?: to)?|[Jj]oined|[Rr]ejoined)(?: the meetings?)?(?: virtually)? (?:at |by )?(\\d{1,2}:\\d{2} [AaPp][Mm])\\.?$";
/** OCR text: the name is any one token; closed-list matching decides who it is, or refuses the note. */
const NOTE_OCR = new RegExp(`^\\*?([^\\s*]\\S*) ${NOTE_VERBS}`);
const NOTE =
  /^\*?([A-Z][A-Za-z'’-]+) ([Ll]eft|[Ll]eaves|[Rr]eturned(?: to)?|[Rr]eturns(?: to)?|[Jj]oined|[Rr]ejoined)(?: the meetings?)?(?: virtually)? (?:at |by )?(\d{1,2}:\d{2} [AaPp][Mm])\.?$/;
/**
 * 2026-08-25: "Crossley noted for the record Hawk and Deckard left the meeting during the recess." Each named
 * member left; the time is the recess, printed nowhere else. Names are masthead surnames, checked by the caller.
 */
const RECORD_LEFT = /^[A-Z][A-Za-z'’-]+ noted for the record (?:that )?(.+?) left the meeting during the recess\.?$/;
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
/**
 * A short token at column 0, a gap and a capital: what a heading looks like when its number or letter is misread.
 * Not a line with "<" or ">": OCR reads the "<><><>" separator as "OES   IOIBIOIBIB>L>".
 */
const HEADING_LIKE = /^(?![^<>]*[<>])\S{1,3}\s{2,}[A-Z]{2,}/;
/** A name, a gap and a vote word, including words the reader does not accept ("Pass", 2026-02-10 7A). */
const MEMBER_LIKE = /^\S+\s{2,}(?:Yes|No|Abstain|Absent|Pass)\.?$/i;
/** "roll call" or "the Roll", but not "roll-off containers" (2026-06-23). */
const ROLL_WORD = /\broll\s*call\b|\bthe\s+roll\b/i;

const VOTE_WORD: Record<string, CountyVote> = { yes: 'yes', no: 'no', abstain: 'abstain', absent: 'absent', pass: 'pass' };

function headingText(s: string): string {
  return s.replace(/\s+[–—-]+\s*\d{1,2}:\d{2}\s*[AaPp][Mm]\S*\s*$/, '').replace(/\s+/g, ' ').trim();
}

export function parseResultLine(text: string): CountyResult | null {
  const m = RESULT.exec(text.trim().replace(/\s+/g, ' '));
  if (!m) return null;
  const tally: PrintedTally = { yes: Number(m[2]), no: Number(m[3]), abstain: m[4] ? Number(m[4]) : 0 };
  const passCount = m[5] ? Number(m[5]) : null;
  // 2025-04-08 prints the No and the abstention in two brackets: "Majority [Hawk] [Henry]". All groups are read.
  // Most of 2025 prints the bracket before the word: "Motion Passed; 6-1 [Hawk]; Majority" (2025-06-24, 2025-10-14).
  // Brackets on both sides is not a shape we have seen, so it fails to parse.
  if (m[6] && m[8]) return null;
  const groups = [...(m[6] || m[8] || '').matchAll(/\[([^\]]*)\]/g)].map((g) => g[1]);
  if (!groups.length) return { outcome: m[1].toLowerCase() as 'passed' | 'failed', tally, passCount, label: m[7], bracketNames: null, bracketLabels: null, verbatim: text.trim() };
  // The scanned minutes label each name with its vote: "[Henry- Abstain]" (2026-02-10), "[Hawk-Pass; Wiltz-No]",
  // "[Hawk - Pass; Henry, Wiltz – Abstain]" (2026-08-25). A label covers the names before it back to the previous
  // label. Either every group carries labels or none does; a mix is not a shape we have seen, so it fails to parse.
  const names: string[] = [];
  const labels: string[] = [];
  let labelled = 0;
  let plain = 0;
  for (const g of groups) {
    for (const part of g.split(/\s*;\s*/)) {
      // The label is a vote word only, so a hyphenated surname is never read as name plus label.
      const lab = /^(.*?)\s*[–—-]\s*(Yes|No|Abstain(?:ed)?|Pass|Absent)\s*$/i.exec(part);
      const who = (lab ? lab[1] : part).split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean);
      if (lab) labelled++;
      else plain++;
      for (const w of who) {
        names.push(w);
        labels.push(lab ? lab[2] : '');
      }
    }
  }
  if (labelled && plain) return null;
  return {
    outcome: m[1].toLowerCase() as 'passed' | 'failed',
    tally,
    passCount,
    label: m[7],
    bracketNames: names,
    bracketLabels: labelled ? labels : null,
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

export function parseCountyMinutes(text: string, opts: ParseOptions = {}): CountyMinutesParse {
  const unparsed: string[] = [];
  const unparsedAt: CountyMinutesParse['unparsedAt'] = [];
  const bad: Bad = (t, line, kind) => {
    unparsed.push(t);
    unparsedAt.push({ line, kind });
  };
  const all = stripRunningHeaders(text);
  const { members: masthead, vacantSeats } = readMasthead(all, bad, opts);
  const meetingDate = readMeetingDate(all);
  const attendance = readAttendance(all, bad, opts);
  /** A surname read from the body: as printed, or (OCR) the seated member it matches; refused is marked so no check can accept it. */
  const surname = (printed: string, kind: NameKind, line: number): string | null =>
    opts.matchName ? opts.matchName(printed, kind, line) : printed;
  const memberLine = opts.matchName ? MEMBER_LINE_OCR : MEMBER_LINE;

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
  /** Every agenda heading in order, for the order check (agendaOrderProblems). */
  const agendaHeadings: { item: string; line: number }[] = [];
  const headingLike: string[] = [];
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
  let adjourned = false;
  for (let i = Math.max(bodyStart, 0); i < all.length; i++) {
    const raw = all[i].text;
    const t = raw.trim();
    if (adjourned && MINUTES_END.test(t)) break;

    const sec = SECTION.exec(raw);
    const let_ = LETTERED.exec(raw);
    if (sec || let_) {
      flushParagraph();
      if (sec) {
        section = sec[1];
        item = section;
        heading = headingText(sec[2]);
        adjourned = /^ADJOURNMENT\b/i.test(heading);
      } else {
        item = `${section ?? ''}${let_![1] ?? (let_![2] === '0' ? 'O' : 'I')}`;
        heading = headingText(let_![3]);
      }
      headings.set(item, heading);
      agendaHeadings.push({ item, line: all[i].line });
      open = [];
      continue;
    }
    // A line at column 0 shaped like a heading that is not one ("2       PLEDGE OF ALLEGIANCE": OCR lost the period).
    // A missed heading would file every later roll call under the previous item. Kept apart from `unparsed`: digital
    // minutes print such lines too (2026-06-23 "AA." after 9Z), and only OCR text is held to them (run.ts).
    if (HEADING_LIKE.test(raw)) {
      flushParagraph();
      headingLike.push(`line ${all[i].line}: ${t}`);
      continue;
    }
    if (!t || SEPARATOR.test(raw)) {
      flushParagraph();
      continue;
    }

    // OCR layout can leave two spaces between words of a sentence ("Henry  left the meeting at 6:28 PM.").
    const oneSpaced = t.replace(/\s+/g, ' ');
    const note = (opts.matchName ? NOTE_OCR : NOTE).exec(oneSpaced);
    if (note) {
      flushParagraph();
      const verb = note[2].toLowerCase();
      const kind = verb === 'left' || verb === 'leaves' ? 'left' : verb === 'joined' ? 'joined' : 'returned';
      const who = surname(note[1], 'note', all[i].line);
      if (who === null) bad(t, all[i].line, 'note');
      else notes.push({ kind, surname: who, time: note[3].toUpperCase(), line: all[i].line });
      continue;
    }

    const recLeft = RECORD_LEFT.exec(oneSpaced);
    if (recLeft) {
      flushParagraph();
      const who = recLeft[1].split(/\s*,\s*|\s+and\s+/).map((x) => x.trim()).filter(Boolean).map((w) => surname(w, 'note', all[i].line));
      if (who.every((w) => w !== null && masthead.some((m) => m.surname === w))) {
        for (const w of who) notes.push({ kind: 'left', surname: w!, time: 'recess', line: all[i].line });
      } else bad(t, all[i].line, 'note');
      continue;
    }

    const firstWord = /^\*?([A-Z][A-Za-z'’-]+)\s/.exec(t)?.[1];
    const noteLike =
      NOTE_VERB.test(t) ||
      (firstWord !== undefined && masthead.some((m) => m.surname === firstWord) && /\bmeetings?\b/i.test(t) && CLOCK.test(t) &&
        t.length < 120 && !CHAIR_CALL.test(t));
    if (noteLike) {
      flushParagraph();
      bad(t, all[i].line, 'note');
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
        // OCR line spacing can leave one blank line between two member lines (2026-04-28). Skip it only there.
        if (!lt && j + 1 < all.length && memberLine.test(all[j + 1].text.trim())) {
          j++;
          continue;
        }
        const mem = memberLine.exec(lt);
        if (mem) {
          block.push(lt);
          // A refused name keeps its printed form inside "?...?", which no member's surname can equal, so every
          // check that needs the name fails (unknown_name) instead of reading the vote as someone else's.
          const who = surname(mem[1], 'vote', all[j].line) ?? `?${mem[1]}?`;
          votes.push({ nameAsPrinted: who, vote: VOTE_WORD[mem[2].toLowerCase()], printed: mem[2] });
          j++;
          continue;
        }
        block.push(lt);
        result = parseResultLine(lt);
        if (!result) ok = false;
        else if (result.bracketNames && opts.matchName) {
          const line = all[j].line;
          result = { ...result, bracketNames: result.bracketNames.map((n) => surname(n, 'bracket', line) ?? `?${n}?`) };
        }
        break;
      }
      if (!ok || !result || votes.length === 0) {
        // Keep the block up to the result-looking line (or the next blank line) verbatim.
        while (j + 1 < all.length && !RESULT_LIKE.test(block.at(-1)!) && all[j + 1].text.trim()) {
          j++;
          block.push(all[j].text.trim());
        }
        bad(block.join('\n'), all[i].line, 'vote');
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
        bad([t, j < all.length ? all[j].text.trim() : ''].join('\n'), all[i].line, 'vote');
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
    // Any name-and-vote line counts, not only a masthead surname: an OCR slip in the name ("Hawlk   Yes") must not
    // turn a vote line into prose. "roll" anywhere is a roll call the request pattern did not recognise.
    if (RESULT_LIKE.test(t) || MEMBER_LIKE.test(t) || ROLL_WORD.test(t)) {
      flushParagraph();
      bad(t, all[i].line, 'vote');
      continue;
    }

    paragraph.push(raw);
  }
  flushParagraph();

  return { meetingDate, masthead, vacantSeats, attendance, notes, rollCalls, voiceVotes, agendaHeadings, headingLike, unparsed, unparsedAt };
}

/**
 * The agenda headings must run 1, 2, 3, ... and, under each number, A, B, C, ... with nothing skipped. A heading the
 * reader missed (OCR read "2." as "2", or "C." as "©.") shows up as a gap, and without this check every roll call
 * after it would be filed under the item before it: the right votes on the wrong bill.
 *
 * Empty means the order is whole. It cannot see a missed LAST letter of a section; HEADING_LIKE covers that.
 *
 * Applied to OCR text only (run.ts). The clerk's own numbering is not whole: 2025-04-08 prints section 6 twice and
 * no 10, 2026-06-23 runs 9A to 9Z and then "AA.". In a digital file that is what was printed; in OCR text a gap
 * cannot be told from a misread, so the scan is not written.
 */
export function agendaOrderProblems(headings: { item: string; line: number }[]): string[] {
  return agendaOrderReport(headings).flatMap((r) => (r ? [r] : []));
}

/**
 * One flag per heading: true when it does not follow the heading before it (a gap, a repeat, or no section yet).
 * A scan writes a roll call only when the heading it sits under is not flagged and neither is the next one
 * (run.ts scanRead), so a gap anywhere else does not hold it back.
 */
export function agendaOrderFlags(headings: { item: string; line: number }[]): boolean[] {
  return agendaOrderReport(headings).map((r) => r !== null);
}

function agendaOrderReport(headings: { item: string; line: number }[]): (string | null)[] {
  const out: (string | null)[] = [];
  let section = 0;
  let letter = 0;
  for (const h of headings) {
    const m = /^(\d{1,2})([A-Z])?$/.exec(h.item);
    if (!m) {
      out.push(`line ${h.line}: item "${h.item}" before any numbered section`);
      continue;
    }
    const n = Number(m[1]);
    let problem: string | null = null;
    if (!m[2]) {
      if (n !== section + 1) problem = `line ${h.line}: section ${n} after section ${section}`;
      section = n;
      letter = 0;
    } else {
      const k = m[2].charCodeAt(0) - 64;
      if (n !== section || k !== letter + 1) {
        problem = `line ${h.line}: item ${h.item} after ${section}${letter ? String.fromCharCode(64 + letter) : ''}`;
      }
      letter = k;
    }
    out.push(problem);
  }
  return out;
}
