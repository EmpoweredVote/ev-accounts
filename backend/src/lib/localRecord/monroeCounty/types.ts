// Types for the Monroe County (Indiana) Council minutes reader.
//
// The county prints a roll call one member per line ("Crossley   Yes"), so unlike the Bloomington minutes every
// member's vote is printed by name. Shared shapes (PrintedTally, Side) come from ../types.ts; the rest is specific to
// the county's layout.
import type { PrintedTally, Side } from '../types.js';

/** One member as printed in the masthead: "Jennifer Crossley, President" -> name 'Jennifer Crossley', title 'President'. */
export interface MastheadMember {
  fullName: string;
  /** Last word of the full name, as the roll call prints it. */
  surname: string;
  title: string | null;
}

/** One line of the "Members" attendance block: "In Person – David Henry" / "Virtual – Peter Iversen, ...". */
export interface CountyAttendance {
  nameAsPrinted: string;
  /** 'not_present': printed "Not Present" (05-12, 05-26). Such a member is out of the room until a "joined" note. */
  mode: 'in_person' | 'virtual' | 'not_present';
}

/** "Hawk left the meeting at 7:57 PM." / "Iversen returned to the meeting at 9:34 PM." / "*Hawk joined the meeting at 5:03 PM." */
export interface CountyMeetingNote {
  kind: 'left' | 'returned' | 'joined';
  surname: string;
  /** Printed time, e.g. '7:57 PM'. */
  time: string;
  /** 1-based line number in the original text. */
  line: number;
}

/** A vote as printed on a roll-call line. 'absent' is accepted because the county may print it; neither fixture does. */
export type CountyVote = Side | 'absent';

export interface CountyVoteLine {
  nameAsPrinted: string;
  vote: CountyVote;
  /** The vote word exactly as printed ('Yes', 'No', 'Abstain', 'Absent'). */
  printed: string;
}

/** "Feitl moved to approve .... Deckard seconded." */
export interface CountyMotion {
  sentence: string;
  mover: string;
  seconder: string | null;
}

/** The printed result line: "Motion Passed; 6-0-1 abstained; Majority [Henry]". */
export interface CountyResult {
  outcome: 'passed' | 'failed';
  tally: PrintedTally;
  /** 'Unanimous' | 'Majority' as printed (case kept). */
  label: string;
  /** Names inside the brackets, or null when the line prints no brackets. */
  bracketNames: string[] | null;
  /**
   * The vote word printed after each bracket name ("[Henry- Abstain]" -> ['Abstain']), in the order of
   * `bracketNames`; null when the brackets print names only. Scanned minutes print labels; digital ones do not.
   */
  bracketLabels: string[] | null;
  verbatim: string;
}

/** One roll-call vote, with every member's line. */
export interface CountyRollCall {
  /** Position among roll calls in the document, from 0. */
  index: number;
  /** '3' for a top-level item, '6A' / '8H' for a lettered item; null before the first numbered heading. */
  agendaItem: string | null;
  /** Heading text of that item, without the time: 'HEALTH DEPARTMENT, Lori Kelley'. */
  agendaHeading: string | null;
  /** Item named by the request itself: "asked for a roll call vote on item 6A" -> '6A'. */
  requestedItem: string | null;
  /** The last motion sentence printed in the same agenda item before this roll call. */
  motion: CountyMotion | null;
  /** How many motion sentences the item printed before this roll call. More than 1 means `motion` may be the wrong one. */
  motionsBefore: number;
  votes: CountyVoteLine[];
  result: CountyResult;
  /**
   * Surnames out of the room at this roll call: printed "Not Present" at the start and not yet joined, or left and not
   * yet returned, from the printed notes.
   */
  departedBefore: string[];
  /** "Second reading required due to lack of a unanimous vote." printed right after the result. */
  secondReadingRequired: boolean;
  /** 1-based line of "asked for a roll call vote" in the original text. */
  line: number;
  /** The block from the request to the result line, running headers removed. */
  verbatim: string;
}

/** A voice vote: a printed result with no member lines. Kept for completeness; it names no one except in brackets. */
export interface CountyVoiceVote {
  agendaItem: string | null;
  motion: CountyMotion | null;
  result: CountyResult;
  line: number;
}

export interface CountyMinutesParse {
  /** ISO date from the title block ("Tuesday, July 14th, 2026, at 5:00 PM"). */
  meetingDate: string;
  masthead: MastheadMember[];
  /** Masthead seats printed "Vacant" (not members). */
  vacantSeats: number;
  attendance: CountyAttendance[];
  notes: CountyMeetingNote[];
  rollCalls: CountyRollCall[];
  voiceVotes: CountyVoiceVote[];
  /** Every agenda heading read, in order: '1', '2', '7', '7A', '7B', ... (see agendaOrderProblems). */
  agendaHeadings: { item: string; line: number }[];
  /** Column-0 lines shaped like a heading that did not read as one ("2       PLEDGE ..."). Held against OCR text only. */
  headingLike: string[];
  /** Blocks that look like a vote but could not be read, verbatim. Nothing in here was guessed at. */
  unparsed: string[];
}

/** Why a roll call failed its checks. */
export type CountyCheckCause =
  /** Per-member Yes/No/Abstain counts differ from the printed tally. */
  | 'tally_mismatch'
  /** The bracketed names differ from the members who did not vote Yes. */
  | 'bracket_mismatch'
  /** A printed surname matches no masthead member. */
  | 'unknown_name'
  /** A printed surname matches two or more masthead members. */
  | 'ambiguous_name'
  /** The same member has two lines in one roll call. */
  | 'duplicate_member'
  /** The members on the roll differ from those present (attendance minus departures). */
  | 'member_count_mismatch'
  /** The printed outcome or label contradicts the tally ("Failed" on 7-0, "Unanimous" with a No). */
  | 'outcome_conflict';

export interface CountyCheckException {
  cause: CountyCheckCause;
  detail: string;
}

/**
 * Every gate runs and every failure is reported, so a test can tell which gate a fault tripped.
 * `votes` maps each line to its masthead member; it is only set when there are no exceptions.
 */
export type CountyCheckResult =
  | { ok: true; votes: { member: MastheadMember; vote: CountyVote }[] }
  | { ok: false; exceptions: CountyCheckException[] };

/** Whether pdftotext output carries a text layer. */
export interface TextLayerReport {
  /**
   * `text_then_blank`: a run of at least 3 text pages from page 1, then only blank pages, and most pages blank. Seen on
   * 2025-04-22: 14 pages of digital minutes, then a 19-page slide deck with no usable text. The text is read; the
   * blank tail is recorded for a person to confirm it holds no minutes.
   */
  status: 'text' | 'text_then_blank' | 'needs_ocr' | 'empty';
  pages: number;
  /** Pages with fewer than the minimum printable characters. */
  blankPages: number;
  /** Text pages from page 1 up to the first blank page. */
  leadingTextPages: number;
  printableChars: number;
}
