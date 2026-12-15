// The weekly run for the Monroe County (Indiana) Council: read the minutes list page, download each meeting's
// minutes, read and check every roll call, and hand what passes to a store. Everything the run writes goes through
// `CountyStore`, so the same code runs against production (sqlStore.ts) or a stand-in that only records what would
// be written (recordingStore.ts).
//
// Exception causes: the database CHECK (CA_0428 + CA_0436) allows only EXCEPTION_CAUSES, so the county's own causes
// are stored under the nearest existing one, with the county cause kept in the detail (`countyCause`). See
// COUNTY_CAUSE_STORED. Adding real causes needs a migration; that is Chris's call (PR #2149).
import { resolveName, sharedVariantsError, type NameFile, type TermSpan } from '../names.js';
import { sha256Hex } from '../store.js';
import type { ExceptionCause, Position } from '../types.js';
import { checkRollCall } from './check.js';
import { motionLabel } from './labels.js';
import { meetingsToRead, parseMinutesListing, type MeetingToRead } from './listing.js';
import { agendaOrderFlags, parseCountyMinutes } from './minutes.js';
import { closedListMatcher, seatedMembers, type NameRead } from './ocrNames.js';
import { checkRoster } from './roster.js';
import { detectTextLayer } from './textLayer.js';
import type { CountyCheckCause, CountyMinutesParse, CountyRollCall, CountyVote, TextLayerReport } from './types.js';

export const COUNTY_READER = 'monroe-county-minutes';
export const COUNTY_SOURCE = 'monroe-county-minutes';
const REFETCH_DAYS = 90;

/** Where each county cause is stored, under the database's closed list. */
export const COUNTY_CAUSE_STORED: Record<
  CountyCheckCause | 'needs_ocr' | 'ocr_unclean' | 'listing' | 'roster_mismatch' | 'held' | 'trailing_blank_pages',
  ExceptionCause
> = {
  tally_mismatch: 'tally_mismatch',
  // The bracketed names are a second printed count of the same vote.
  bracket_mismatch: 'tally_mismatch',
  unknown_name: 'unknown_name',
  ambiguous_name: 'unknown_name',
  duplicate_member: 'unparsed_roll_call',
  // Who was in the room: the county's form of Bloomington's attendance-note problem.
  member_count_mismatch: 'unplaced_note',
  // A Pass the printed tally does not count apart: the tally and the lines disagree on how the vote was cast.
  pass_not_counted: 'tally_mismatch',
  outcome_conflict: 'outcome_conflict',
  needs_ocr: 'unparsed_roll_call',
  // A scan whose OCR text did not pass every check: nothing of it is written (scanProblems).
  ocr_unclean: 'unparsed_roll_call',
  listing: 'inventory_disagrees',
  // Digital minutes followed by pages with no text layer (textLayer.ts `text_then_blank`).
  trailing_blank_pages: 'unparsed_roll_call',
  // The masthead is not the council seated on the meeting date (roster.ts).
  roster_mismatch: 'not_seated',
  // A meeting on or after cities.json holdFrom: who sits is not settled in the database yet.
  held: 'not_seated',
};

export interface CountyCityConfig {
  scope: string;
  slug: string;
  /** The minutes list page. */
  listUrl?: string;
  /**
   * Meetings on or after this date (YYYY-MM-DD) are not downloaded or read; each is recorded once as `held`.
   * Set while a seat change is not yet in office_terms (Deckard leaves 2027-01-01; his term is still open).
   */
  holdFrom?: string;
  /** Why, kept in the held record. */
  holdReason?: string;
}

/** One member's vote as it would be written. */
export interface CountyVoteWrite {
  politicianId: string;
  nameAsPrinted: string;
  position: Position;
}

/** One confirmed roll call, with the bill row it hangs on, as it would be written. */
export interface CountyRollCallWrite {
  externalVoteId: string;
  meetingDate: string;
  /** A short readable label made from the motion (labels.ts), e.g. 'Approve Resolution 2026-23B'. */
  question: string;
  /** The motion sentence as printed, verbatim, for audit; null when the minutes print none before the roll call. */
  motion: string | null;
  /** Position among the meeting's roll calls, from 0. */
  questionOrder: number;
  outcome: 'passed' | 'failed';
  tally: { yes: number; no: number; abstain: number };
  notPresentCount: number;
  /** One bill row per meeting and agenda item: the county prints no bill numbers. */
  bill: { externalId: string; number: string; title: string; summary: string; year: string };
  votes: CountyVoteWrite[];
  /** Verbatim block, for audit. */
  verbatim: string;
}

export interface StoredRollCall {
  externalVoteId: string;
  outcome: string;
  yes: number | null;
  no: number | null;
  abstain: number | null;
  votes: { politicianId: string; position: string }[];
}

/** The database step. Production: sqlStore.ts. Stand-in: recordingStore.ts. */
export interface CountyStore {
  /**
   * Same contract as store.ts saveDocument: same URL and bytes -> same id, isNew false. `contentType` 'text/plain'
   * saves a text copy (the OCR text of a scan, under the scan's URL plus OCR_TEXT_SUFFIX).
   */
  saveDocument(doc: { url: string; bytes: Uint8Array; cityFileId: string | null; contentType?: 'text/plain' }): Promise<{ id: string; sha256: string; isNew: boolean }>;
  knownUrls(): Promise<Set<string>>;
  /** Meeting dates that already have confirmed roll calls, with the document they were confirmed from. */
  confirmedMeetings(): Promise<Map<string, { documentId: string; url: string }>>;
  /** Subjects of open file_changed exceptions ("<date> <url>"). */
  openFileChanged(): Promise<string[]>;
  writeRollCall(rc: CountyRollCallWrite, documentId: string): Promise<void>;
  /** Record an exception; true when it is new (not already logged with the same detail). */
  raise(cause: ExceptionCause, subject: string, detail: Record<string, unknown>): Promise<boolean>;
  /** The confirmed roll calls written from one saved document (empty when none). A re-read must agree with them. */
  storedRollCalls(documentId: string): Promise<StoredRollCall[]>;
  /** A confirmed meeting to re-read from its saved copy, chosen by `seed`; null when none is confirmed yet. */
  controlCandidate(seed: string): Promise<{ date: string; documentId: string; bytes: Uint8Array; stored: StoredRollCall[] } | null>;
}

/** What OCR gives back (ocr.ts ocrPdf): layout text in countyPdfText's shape, and what read it. */
export interface CountyOcrOutput {
  text: string;
  pageCount: number;
  pages: { page: number; words: number; meanConfidence: number }[];
  engine: { name: string; version: string; core: string; model: string; dpi: number; mastheadDpi: number; render?: string };
}

export interface CountyDeps {
  fetchListing(url: string): Promise<string>;
  fetchFile(url: string): Promise<Uint8Array>;
  pdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }>;
  /**
   * Whether the PDF is a copier scan (scanDetect.ts), whatever text layer it carries. Used only with `ocrText`.
   * Without both, a scan with no text layer is recorded as needs_ocr and nothing is read from it, as before OCR.
   */
  detectScan?(bytes: Uint8Array): Promise<{ scan: boolean; pages: number; imagePages: number[] }>;
  /** OCR of every page (ocr.ts ocrPdf). */
  ocrText?(bytes: Uint8Array): Promise<CountyOcrOutput>;
  names: NameFile;
  terms: TermSpan[];
}

/** What happened to one listed meeting this run. */
export interface CountyMeetingReport {
  date: string;
  url: string;
  signed: boolean;
  /**
   * `ocr_partial`: a scan with some roll calls written and some refused (each refused one is its own exception).
   * `ocr_unclean`: a scan of which nothing was written: its header or date did not read cleanly, or every roll call
   * was refused, or it held no roll call and something else failed.
   * `not_posted` (BoardDocs reader only): the site says the minutes are not posted yet. Not an exception; the meeting
   * is asked for again next run.
   */
  status: 'read' | 'needs_ocr' | 'ocr_partial' | 'ocr_unclean' | 'skipped' | 'blocked' | 'held' | 'error' | 'not_posted';
  /** Where the text came from: the PDF's own text layer, or OCR of a scan. Unset when no text was read. */
  textSource?: 'text' | 'ocr';
  /** Why it was skipped, blocked or failed. */
  reason?: string;
  rollCalls: number;
  /** Roll calls that passed every check and had every member resolved: the ones written. */
  confirmed: number;
  votes: number;
  voiceVotes: number;
  /** Exceptions raised for this meeting, by stored cause, county cause in brackets when it differs. */
  exceptions: string[];
  /** Scans only: roll calls refused, and every problem that refused a roll call or the file, by cause. */
  refused?: number;
  refusals?: Record<string, number>;
  /**
   * Scans only: the OCR core build and the sha256 of the OCR text (form feeds included), so two runs on different
   * machines can tell "the engine read differently" from "the reader treated the same text differently".
   */
  ocr?: { core: string; textSha256: string };
}

export interface CountyRunResult {
  meetings: CountyMeetingReport[];
  rollCallsConfirmed: number;
  votesWritten: number;
  /** New exceptions this run, by stored cause. */
  exceptions: Partial<Record<ExceptionCause, number>>;
  controlFailed: { subject: string; detail: unknown } | null;
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const two = (n: number) => String(n).padStart(2, '0');
const lastWord = (s: string) => s.trim().split(/\s+/).at(-1)!;

/**
 * The writes one parsed meeting would produce, and the problems that stop a roll call being written. Pure: the
 * weekly run and the control re-read both use it, so a control compares like with like.
 */
export function countyWrites(
  parse: CountyMinutesParse,
  names: NameFile,
  terms: TermSpan[],
): {
  writes: CountyRollCallWrite[];
  /** The roll call each write came from, in the same order. */
  written: CountyRollCall[];
  problems: { rc: CountyRollCall; cause: ExceptionCause; countyCause: string; detail: string }[];
  /** Every roll call's externalVoteId by its index, written or not. */
  ids: Map<number, string>;
} {
  const date = parse.meetingDate;
  const writes: CountyRollCallWrite[] = [];
  const written: CountyRollCall[] = [];
  const ids = new Map<number, string>();
  const problems: { rc: CountyRollCall; cause: ExceptionCause; countyCause: string; detail: string }[] = [];
  const perItem = new Map<string, number>();
  // One bill row per agenda item, so its summary is every motion sentence of the item, in order: the same text on
  // every roll call of the item (a per-roll-call summary would rewrite the bill, and requeue it, on each write).
  const itemMotions = new Map<string, string[]>();
  for (const rc of parse.rollCalls) {
    const item = rc.agendaItem ?? 'none';
    const list = itemMotions.get(item) ?? [];
    if (rc.motion && !list.includes(rc.motion.sentence)) list.push(rc.motion.sentence);
    itemMotions.set(item, list);
  }
  for (const rc of parse.rollCalls) {
    const item = rc.agendaItem ?? 'none';
    const k = (perItem.get(item) ?? 0) + 1;
    perItem.set(item, k);
    const externalVoteId = `monroe-county-${date}-item-${slug(item)}-roll-call-${two(k)}`;
    ids.set(rc.index, externalVoteId);
    const res = checkRollCall(rc, parse.masthead, parse.attendance);
    if (!res.ok) {
      for (const e of res.exceptions) problems.push({ rc, cause: COUNTY_CAUSE_STORED[e.cause], countyCause: e.cause, detail: e.detail });
      continue;
    }
    const votes: CountyVoteWrite[] = [];
    let failed = false;
    const resolve = (fullName: string, printed: string, position: Position) => {
      const r = resolveName(fullName, date, names, terms);
      if ('politicianId' in r) votes.push({ politicianId: r.politicianId, nameAsPrinted: printed, position });
      else {
        failed = true;
        const cause: ExceptionCause = r.error === 'not_seated' ? 'not_seated' : 'unknown_name';
        problems.push({ rc, cause, countyCause: r.error, detail: r.detail });
      }
    };
    // 'pass' reaches here only when the tally printed a fourth number counting it (check.ts gate 2b).
    const POSITION: Record<CountyVote, Position> = { yes: 'yea', no: 'nay', abstain: 'present', absent: 'absent', pass: 'not_voting' };
    for (const v of res.votes) resolve(v.member.fullName, v.member.surname, POSITION[v.vote]);
    // Members out of the room: 'absent' when printed Not Present and never joined before this vote, else 'not_voting'.
    for (const s of rc.departedBefore) {
      const member = parse.masthead.find((m) => m.surname === s);
      if (!member) continue; // the check already proved every roll-call name; a departed name not in the masthead is a note problem
      const notPresent = parse.attendance.some((a) => a.mode === 'not_present' && lastWord(a.nameAsPrinted) === s);
      const joined = parse.notes.some((n) => n.surname === s && n.kind === 'joined' && n.line < rc.line);
      resolve(member.fullName, s, notPresent && !joined ? 'absent' : 'not_voting');
    }
    if (failed) continue;
    const heading = rc.agendaHeading ?? '(before the first agenda item)';
    written.push(rc);
    writes.push({
      externalVoteId,
      meetingDate: date,
      question: motionLabel(rc.motion?.sentence ?? null, rc.agendaHeading),
      motion: rc.motion?.sentence ?? null,
      questionOrder: rc.index,
      outcome: rc.result.outcome,
      tally: rc.result.tally,
      notPresentCount: rc.departedBefore.length,
      bill: {
        externalId: `monroe-county-minutes:${date}:${item}`,
        number: `${date} item ${item}`,
        title: heading,
        summary: (itemMotions.get(item) ?? []).join('\n'),
        year: date.slice(0, 4),
      },
      votes,
      verbatim: rc.verbatim,
    });
  }
  return { writes, written, problems, ids };
}

/** A scan's OCR text copy is saved under the scan's own URL plus this, so the two sit side by side. */
export const OCR_TEXT_SUFFIX = '#ocr-text';

/** The text of one minutes file, and where it came from. */
export type CountyDocText =
  | { source: 'text'; text: string; pageCount: number; layer: TextLayerReport }
  | { source: 'ocr'; text: string; pageCount: number; ocr: CountyOcrOutput; copierTextLayer: boolean }
  | { source: 'needs_ocr'; pageCount: number; layer: TextLayerReport };

/**
 * The weekly run and the control both read a file through this, so a confirmed scan is re-read by OCR too.
 * A copier scan goes to OCR even when it carries a text layer: that layer is the copier's own OCR (scanDetect.ts).
 */
export async function countyDocumentText(bytes: Uint8Array, deps: Pick<CountyDeps, 'pdfText' | 'detectScan' | 'ocrText'>): Promise<CountyDocText> {
  const scan = deps.detectScan && deps.ocrText ? await deps.detectScan(bytes) : null;
  if (scan?.scan) {
    const ocr = await deps.ocrText!(bytes);
    const { text } = await deps.pdfText(bytes);
    return { source: 'ocr', text: ocr.text, pageCount: ocr.pageCount, ocr, copierTextLayer: detectTextLayer(text, ocr.pageCount).status !== 'needs_ocr' };
  }
  const { text, pageCount } = await deps.pdfText(bytes);
  const layer = detectTextLayer(text, pageCount);
  if (layer.status === 'needs_ocr' || layer.status === 'empty') {
    if (!deps.ocrText) return { source: 'needs_ocr', pageCount: layer.pages, layer };
    const ocr = await deps.ocrText(bytes);
    return { source: 'ocr', text: ocr.text, pageCount: ocr.pageCount, ocr, copierTextLayer: false };
  }
  return { source: 'text', text, pageCount, layer };
}

/** One reason a scan's OCR text, or one of its roll calls, is not written. */
export interface ScanProblem {
  cause: string;
  /** Where: 'item 8G line 412', 'line 30', 'masthead', 'document'. */
  at: string;
  detail: string;
}

/** What a scan's OCR text gives: what stops the whole file, each refused roll call, and what is written. */
export interface ScanRead {
  /** Problems that stop every roll call: another date, a masthead or attendance list that did not read cleanly. */
  fileProblems: ScanProblem[];
  /** Each roll call not written, with its own problems. Empty when the file is refused as a whole. */
  refused: { rc: CountyRollCall; id: string; problems: ScanProblem[] }[];
  /**
   * Problems near no roll call: a vote-looking block in an item with no roll call read (possibly a roll call OCR
   * broke), or a heading out of order where no roll call sits. Nothing is withheld for them; they are recorded.
   */
  leftovers: ScanProblem[];
  writes: CountyRollCallWrite[];
}

const lineOf = (s: string): number => Number(/^line (\d+):/.exec(s)?.[1] ?? NaN);

/**
 * Which roll calls of a scan are written. Ruling (Chris, PR #2195, 2026-12-11): one roll call at a time, on two
 * conditions.
 *   1. The header read cleanly: the text prints the listed date, the masthead is the seated council (roster.ts) with
 *      every name resolved, every attendance name resolves to a seated member, and no masthead or attendance line
 *      was left unread. Otherwise nothing of the file is written: who is in the room underlies every roll call.
 *   2. The roll call passes all of its own checks (countyWrites: tally, Pass, brackets, members, outcome, names), and
 *      its agenda heading is sound: the heading it sits under, and the one it is filed under when the request names an
 *      item, each follow the heading before them and are followed by the next one in order (agendaOrderFlags), with no
 *      heading-shaped line left unread and no vote-looking line left unread between that heading and the next. A
 *      missed heading would put the right votes on the wrong item; a broken block beside it can shift its number.
 *      And no sentence about a member leaving or returning was left unread before it (it changes who is present).
 * A roll call that fails is refused on its own, and the rest of the file is still written.
 *
 * Known blind spot, as before: a missed LAST lettered heading of a section (8G lost into prose, then 9) breaks no
 * order; only HEADING_LIKE can see it.
 */
export function scanRead(parse: CountyMinutesParse, listedDate: string, names: NameFile, terms: TermSpan[]): ScanRead {
  const fileProblems: ScanProblem[] = [];
  if (parse.meetingDate !== listedDate) fileProblems.push({ cause: 'other_date', at: 'document', detail: `the text prints ${parse.meetingDate}` });
  for (const r of checkRoster(listedDate, parse.masthead, names, terms)) fileProblems.push({ cause: 'roster_mismatch', at: 'masthead', detail: r });
  parse.unparsedAt.forEach((u, k) => {
    if (u.kind === 'header') fileProblems.push({ cause: 'header_unread', at: `line ${u.line}`, detail: parse.unparsed[k] });
  });
  for (const a of parse.attendance) {
    const r = resolveName(a.nameAsPrinted, listedDate, names, terms);
    if (!('politicianId' in r)) fileProblems.push({ cause: 'attendance_name', at: 'attendance', detail: `${a.nameAsPrinted}: ${r.error}: ${r.detail}` });
  }
  if (fileProblems.length) return { fileProblems, refused: [], leftovers: [], writes: [] };

  const H = parse.agendaHeadings;
  const outOfOrder = agendaOrderFlags(H);
  const span = (line: number) => {
    let c = -1;
    H.forEach((h, k) => { if (h.line < line) c = k; });
    return c;
  };
  const end = (c: number) => (c + 1 < H.length ? H[c + 1].line : Infinity);
  const headingLike = parse.headingLike.map((t) => ({ line: lineOf(t), text: t, used: false }));
  const unparsed = parse.unparsedAt.map((u, k) => ({ ...u, text: parse.unparsed[k], used: false }));
  const orderUsed = new Set<number>();

  const { writes, written, problems, ids } = countyWrites(parse, names, terms);
  const refused: ScanRead['refused'] = [];
  for (const rc of parse.rollCalls) {
    const probs: ScanProblem[] = [];
    const at = `item ${rc.agendaItem ?? 'none'} line ${rc.line}`;
    const c = span(rc.line);
    if (c < 0 || rc.agendaItem === null) probs.push({ cause: 'no_heading', at, detail: 'no agenda heading read before this roll call' });
    let f = -1;
    H.forEach((h, k) => { if (h.item === rc.agendaItem && h.line < rc.line) f = k; });
    for (const k of new Set([c, f])) {
      if (k < 0) continue;
      if (outOfOrder[k]) {
        orderUsed.add(k);
        probs.push({ cause: 'agenda_order', at, detail: `heading ${H[k].item} (line ${H[k].line}) does not follow the heading before it` });
      }
      if (k + 1 < H.length && outOfOrder[k + 1]) {
        orderUsed.add(k + 1);
        probs.push({ cause: 'agenda_order', at, detail: `the heading after ${H[k].item}, ${H[k + 1].item} (line ${H[k + 1].line}), does not follow it` });
      }
    }
    if (c >= 0) {
      for (const h of headingLike) {
        if (h.line > H[c].line && h.line < end(c)) { h.used = true; probs.push({ cause: 'heading_unread', at, detail: h.text }); }
      }
      for (const u of unparsed) {
        if (u.kind === 'vote' && u.line > H[c].line && u.line < end(c)) { u.used = true; probs.push({ cause: 'unparsed', at, detail: u.text }); }
      }
    }
    for (const u of unparsed) {
      if (u.kind === 'note' && u.line < rc.line) { u.used = true; probs.push({ cause: 'unparsed_note', at, detail: u.text }); }
    }
    for (const p of problems) if (p.rc === rc) probs.push({ cause: p.countyCause, at, detail: p.detail });
    if (probs.length) refused.push({ rc, id: ids.get(rc.index)!, problems: probs });
  }
  const leftovers: ScanProblem[] = [
    ...unparsed.filter((u) => !u.used).map((u) => ({ cause: u.kind === 'note' ? 'unparsed_note' : 'unparsed', at: `line ${u.line}`, detail: u.text })),
    ...headingLike.filter((h) => !h.used).map((h) => ({ cause: 'heading_unread', at: `line ${h.line}`, detail: h.text })),
    ...H.flatMap((h, k) => (outOfOrder[k] && !orderUsed.has(k) ? [{ cause: 'agenda_order', at: `line ${h.line}`, detail: `heading ${h.item} does not follow the heading before it` }] : [])),
  ];
  const refusedSet = new Set(refused.map((r) => r.rc));
  return { fileProblems, refused, leftovers, writes: writes.filter((_, k) => !refusedSet.has(written[k])) };
}

/** Parse a scan's OCR text with every member name matched against the council seated on `date` (ocrNames.ts). */
export function parseScan(text: string, date: string, names: NameFile, terms: TermSpan[]): { parse: CountyMinutesParse; reads: NameRead[] } {
  const m = closedListMatcher(seatedMembers(names, terms, date));
  return { parse: parseCountyMinutes(text, { matchName: m.matchName }), reads: m.reads };
}

/** The OCR text copy saved beside a scan: a header naming the file and what read it, then the text the parser read. */
export function ocrTextCopy(url: string, sha256: string, d: Extract<CountyDocText, { source: 'ocr' }>, reads: NameRead[] = []): string {
  const e = d.ocr.engine;
  const conf = d.ocr.pages.map((p) => `${p.page}:${p.meanConfidence}`).join(' ');
  // Every member name not printed exactly as a seated member's name (a glyph swap included): what OCR printed, and
  // what it was read as or why it was refused.
  const notExact = reads.filter((r) => r.read !== r.printed);
  const nameLine = notExact.length
    ? notExact.map((r) => `line ${r.line} ${r.kind} "${r.printed}" -> ${r.read === null ? `refused (${r.refused})` : `"${r.read}"`}`).join('; ')
    : 'every name printed exactly';
  return [
    'OCR text of a scanned minutes file, made by the local-record job. The county did not print this text.',
    `source_url: ${url}`,
    `source_sha256: ${sha256}`,
    `engine: ${e.name} ${e.version} (core ${e.core}), model ${e.model}, ${e.dpi} dpi (masthead at ${e.mastheadDpi} dpi)`,
    `render: ${e.render ?? 'not recorded'}`,
    `copier_text_layer: ${d.copierTextLayer ? 'present, not used' : 'none'}`,
    `page_confidence: ${conf}`,
    `name_reads (closed list, edit distance 1): ${nameLine}`,
    '',
    d.text,
  ].join('\n');
}

/** Compare a stored roll call with a fresh read of the same document; empty when they agree. */
function differences(stored: StoredRollCall, w: CountyRollCallWrite): string[] {
  const out: string[] = [];
  if (stored.outcome !== w.outcome) out.push(`outcome ${stored.outcome} -> ${w.outcome}`);
  if (stored.yes !== w.tally.yes || stored.no !== w.tally.no || stored.abstain !== w.tally.abstain) {
    out.push(`tally ${stored.yes}-${stored.no}-${stored.abstain} -> ${w.tally.yes}-${w.tally.no}-${w.tally.abstain}`);
  }
  const before = new Map(stored.votes.map((v) => [v.politicianId, v.position]));
  const after = new Map(w.votes.map((v) => [v.politicianId, v.position as string]));
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(id) !== after.get(id)) out.push(`${id}: ${before.get(id) ?? 'none'} -> ${after.get(id) ?? 'none'}`);
  }
  return out;
}

/** Re-read one confirmed meeting from its saved copy; a disagreement means the reader or the names changed. */
async function control(store: CountyStore, runId: string, deps: CountyDeps): Promise<CountyRunResult['controlFailed']> {
  const cand = await store.controlCandidate(runId);
  if (!cand) return null;
  const subject = `control ${cand.date} ${cand.documentId}`;
  let writes: CountyRollCallWrite[];
  try {
    const doc = await countyDocumentText(cand.bytes, deps);
    if (doc.source === 'needs_ocr') return { subject, detail: { document: cand.documentId, error: 'the saved copy has no text and no OCR is available' } };
    if (doc.source === 'ocr') {
      // A confirmed scan is re-read by the same OCR and the same rules; every roll call written from it must come back.
      const s = scanRead(parseScan(doc.text, cand.date, deps.names, deps.terms).parse, cand.date, deps.names, deps.terms);
      if (s.fileProblems.length) return { subject, detail: { document: cand.documentId, problems: s.fileProblems.map((p) => `${p.at}: ${p.cause}: ${p.detail}`) } };
      writes = s.writes;
    } else writes = countyWrites(parseCountyMinutes(doc.text), deps.names, deps.terms).writes;
  } catch (e) {
    return { subject, detail: { document: cand.documentId, error: (e as Error).message } };
  }
  const problems: string[] = [];
  for (const s of cand.stored) {
    const w = writes.find((x) => x.externalVoteId === s.externalVoteId);
    if (!w) problems.push(`${s.externalVoteId}: not confirmed from the saved copy`);
    else for (const d of differences(s, w)) problems.push(`${s.externalVoteId}: ${d}`);
  }
  return problems.length ? { subject, detail: { document: cand.documentId, problems } } : null;
}

/**
 * Run the county once. `only` limits the meetings read (the stand-in run passes 4-6 dates); the weekly job reads
 * every council and special meeting the page lists.
 */
export async function runCounty(
  store: CountyStore,
  city: CountyCityConfig,
  runId: string,
  now: Date,
  deps: CountyDeps,
  opts: {
    only?: string[];
    /**
     * Read again every scan already OCR'd (its text copy is saved), whatever its date: the 90-day re-check window and
     * "already confirmed from this copy" do not skip it. For after an OCR or reader change (job
     * local-record-reread-scans). Same checks; roll calls already written must read the same, or nothing is written.
     */
    rereadScans?: boolean;
  } = {},
): Promise<CountyRunResult> {
  const result: CountyRunResult = { meetings: [], rollCallsConfirmed: 0, votesWritten: 0, exceptions: {}, controlFailed: null };
  const shared = sharedVariantsError(deps.names);
  if (shared) throw new Error(shared);
  if (!city.listUrl) throw new Error(`cities.json: ${city.slug} has no listUrl`);

  let meetingExceptions: string[] = [];
  const raise = async (cause: ExceptionCause, subject: string, detail: Record<string, unknown>) => {
    const fresh = await store.raise(cause, subject, detail);
    if (fresh) result.exceptions[cause] = (result.exceptions[cause] ?? 0) + 1;
    const cc = typeof detail.countyCause === 'string' && detail.countyCause !== cause ? ` (${detail.countyCause})` : '';
    meetingExceptions.push(`${cause}${cc}`);
  };

  // Control first: a bad control means the reader or the names changed under us, so nothing is written.
  result.controlFailed = await control(store, runId, deps);
  if (result.controlFailed) return result;

  const listing = parseMinutesListing(await deps.fetchListing(city.listUrl));
  for (const p of listing.problems) {
    await raise(COUNTY_CAUSE_STORED.listing, `listing ${sha256Hex(new TextEncoder().encode(p)).slice(0, 12)}`, { countyCause: 'listing', problem: p });
  }
  const picked = meetingsToRead(listing.entries);
  for (const c of picked.conflicts) {
    await raise(COUNTY_CAUSE_STORED.listing, `listing ${c.date} two copies`, { countyCause: 'listing', reason: 'two_copies', ...c });
  }
  meetingExceptions = [];

  const known = await store.knownUrls();
  const confirmed = await store.confirmedMeetings();
  const blocked = await store.openFileChanged();
  const cutoff = new Date(now.getTime() - REFETCH_DAYS * 86_400_000).toISOString().slice(0, 10);
  const meetings = opts.only ? picked.meetings.filter((m) => opts.only!.includes(m.date)) : picked.meetings;

  for (const m of meetings) {
    meetingExceptions = [];
    const report: CountyMeetingReport = {
      date: m.date, url: m.url, signed: m.signed, status: 'read', rollCalls: 0, confirmed: 0, votes: 0, voiceVotes: 0, exceptions: meetingExceptions,
    };
    result.meetings.push(report);
    await readMeeting(m, report);
  }
  return result;

  async function readMeeting(m: MeetingToRead, report: CountyMeetingReport): Promise<void> {
    const d = m.date;
    if (city.holdFrom && d >= city.holdFrom) {
      report.status = 'held';
      report.reason = `on or after holdFrom ${city.holdFrom}`;
      await raise(COUNTY_CAUSE_STORED.held, `${d} held`, { countyCause: 'held', holdFrom: city.holdFrom, reason: city.holdReason ?? null });
      return;
    }
    if (blocked.some((s) => s.startsWith(`${d} `))) {
      report.status = 'blocked';
      report.reason = 'an open file_changed exception: a person must look first';
      return;
    }
    const conf = confirmed.get(d);
    if (conf && conf.url !== m.url) {
      await raise(COUNTY_CAUSE_STORED.listing, `${d} listed file changed`, {
        countyCause: 'listing', reason: 'confirmed_from_another_link', confirmedFrom: conf.url, listedNow: m.url,
      });
      report.status = 'blocked';
      report.reason = 'confirmed from another link';
      return;
    }
    const isKnown = known.has(m.url);
    const rereadScan = !!opts.rereadScans && known.has(`${m.url}${OCR_TEXT_SUFFIX}`);
    // A known file is downloaded again only while the meeting is recent (to notice a replaced file), or on a re-read.
    if (isKnown && d < cutoff && !rereadScan) {
      report.status = 'skipped';
      report.reason = conf ? 'already confirmed' : 'already read, older than the re-check window';
      return;
    }
    let bytes: Uint8Array;
    try {
      bytes = await deps.fetchFile(m.url);
    } catch (e) {
      report.status = 'error';
      report.reason = (e as Error).message;
      await raise('unparsed_roll_call', `${d} download`, { countyCause: 'download_failed', url: m.url, error: (e as Error).message });
      return;
    }
    const saved = await store.saveDocument({ url: m.url, bytes, cityFileId: null });
    if (isKnown && saved.isNew) {
      await raise('file_changed', `${d} ${m.url}`, { url: m.url, newSha256: saved.sha256 });
      report.status = 'blocked';
      report.reason = 'the file behind a known link changed';
      return;
    }
    if (conf && conf.documentId === saved.id && !rereadScan) {
      report.status = 'skipped';
      report.reason = 'already confirmed from this copy';
      return;
    }

    const doc = await countyDocumentText(bytes, deps);
    if (doc.source === 'ocr') {
      await readScan(m, report, saved, doc);
      return;
    }
    if (doc.source === 'needs_ocr') {
      report.status = 'needs_ocr';
      // One record per scanned FILE: the subject is its sha256 and the detail holds nothing that can change while
      // the bytes stay the same (no URL, no run id). So a scan already recorded is never new again, whatever link it
      // is listed under, and only a new kind of problem fails the job. The URL is on the saved document row.
      await raise(COUNTY_CAUSE_STORED.needs_ocr, `needs OCR ${saved.sha256}`, {
        countyCause: 'needs_ocr', sha256: saved.sha256, meetingDate: d, pages: doc.layer.pages, blankPages: doc.layer.blankPages,
      });
      return;
    }
    const { text, layer } = doc;
    report.textSource = 'text';
    if (layer.status === 'text_then_blank') {
      // Minutes with a text layer, then pages with none (2025-04-22: a 19-page slide deck after the signature block).
      // The text is read; the tail is recorded once per file, as with a scan, for a person to confirm it holds no minutes.
      await raise(COUNTY_CAUSE_STORED.trailing_blank_pages, `blank pages after the minutes ${saved.sha256}`, {
        countyCause: 'trailing_blank_pages', sha256: saved.sha256, meetingDate: d, pages: layer.pages,
        leadingTextPages: layer.leadingTextPages, blankPages: layer.blankPages,
      });
    }
    let parse: CountyMinutesParse;
    try {
      parse = parseCountyMinutes(text);
    } catch (e) {
      report.status = 'error';
      report.reason = (e as Error).message;
      await raise('unparsed_roll_call', `${d} document`, { countyCause: 'parse_error', url: m.url, error: (e as Error).message });
      return;
    }
    if (parse.meetingDate !== d) {
      report.status = 'error';
      report.reason = `the file prints ${parse.meetingDate}`;
      await raise('unparsed_roll_call', `${d} document`, { countyCause: 'other_date', url: m.url, printedDate: parse.meetingDate });
      return;
    }
    report.rollCalls = parse.rollCalls.length;
    report.voiceVotes = parse.voiceVotes.length;
    // Who the masthead prints must be who is seated that day; otherwise no vote of this meeting can be placed safely.
    const roster = checkRoster(d, parse.masthead, deps.names, deps.terms);
    if (roster.length) {
      report.status = 'blocked';
      report.reason = 'masthead is not the seated council';
      await raise(COUNTY_CAUSE_STORED.roster_mismatch, `${d} roster`, {
        countyCause: 'roster_mismatch', problems: roster, vacantSeats: parse.vacantSeats, url: m.url,
      });
      return;
    }
    for (const u of parse.unparsed) {
      await raise('unparsed_roll_call', `${d} ${sha256Hex(new TextEncoder().encode(u)).slice(0, 12)}`, { countyCause: 'unparsed', text: u, url: m.url });
    }
    const { writes, problems } = countyWrites(parse, deps.names, deps.terms);
    for (const p of problems) {
      await raise(p.cause, `${d} item ${p.rc.agendaItem ?? 'none'} line ${p.rc.line} ${p.countyCause}`, {
        countyCause: p.countyCause, detail: p.detail, url: m.url, verbatim: p.rc.verbatim,
      });
    }
    for (const w of writes) {
      await store.writeRollCall(w, saved.id);
      report.confirmed++;
      report.votes += w.votes.length;
      result.rollCallsConfirmed++;
      result.votesWritten += w.votes.length;
    }
  }

  /**
   * A scan, read by OCR. Its text goes through the same parser and checks as a digital file, with member names
   * matched against the seated council (ocrNames.ts), and more (scanRead). Roll calls are written one at a time when
   * the header read cleanly and the roll call passes everything of its own; each refused roll call is its own record.
   * A file whose header did not read is one record, keyed by sha256 like needs_ocr. Every record's detail holds only
   * what the bytes and the OCR engine decide, so the same file read by the same engine never fails the job twice; a
   * new engine version or reader rule that changes the reading makes new records, which a person should look at.
   * The OCR text is saved beside the scan either way, with every name that was not read exactly.
   */
  async function readScan(
    m: MeetingToRead,
    report: CountyMeetingReport,
    saved: { id: string; sha256: string },
    doc: Extract<CountyDocText, { source: 'ocr' }>,
  ): Promise<void> {
    const d = m.date;
    report.textSource = 'ocr';
    const e = doc.ocr.engine;
    const engine = `${e.name} ${e.version} core ${e.core} ${e.model} ${e.dpi} dpi, masthead ${e.mastheadDpi}${e.render ? `, render ${e.render}` : ''}`;
    report.ocr = { core: e.core, textSha256: sha256Hex(new TextEncoder().encode(doc.text)) };
    let parse: CountyMinutesParse | null = null;
    let reads: NameRead[] = [];
    let read: ScanRead;
    try {
      ({ parse, reads } = parseScan(doc.text, d, deps.names, deps.terms));
      read = scanRead(parse, d, deps.names, deps.terms);
    } catch (err) {
      read = { fileProblems: [{ cause: 'parse_error', at: 'document', detail: (err as Error).message }], refused: [], leftovers: [], writes: [] };
    }
    const copy = new TextEncoder().encode(ocrTextCopy(m.url, saved.sha256, doc, reads));
    const textDoc = await store.saveDocument({ url: `${m.url}${OCR_TEXT_SUFFIX}`, bytes: copy, cityFileId: null, contentType: 'text/plain' });
    report.rollCalls = parse?.rollCalls.length ?? 0;
    report.voiceVotes = parse?.voiceVotes.length ?? 0;
    const count = (ps: ScanProblem[]) => {
      const causes: Record<string, number> = {};
      for (const p of ps) causes[p.cause] = (causes[p.cause] ?? 0) + 1;
      return causes;
    };
    const summary = (causes: Record<string, number>) => Object.entries(causes).map(([c, n]) => `${c} ${n}`).join(', ');

    if (read.fileProblems.length) {
      report.status = 'ocr_unclean';
      const causes = count(read.fileProblems);
      report.reason = summary(causes);
      report.refused = report.rollCalls; // the whole file is refused
      report.refusals = causes;
      await raise(COUNTY_CAUSE_STORED.ocr_unclean, `OCR not clean ${saved.sha256}`, {
        countyCause: 'ocr_unclean', sha256: saved.sha256, meetingDate: d, pages: doc.pageCount, engine,
        ocrTextSha256: textDoc.sha256, rollCallsFound: report.rollCalls, causes, problems: read.fileProblems,
      });
      return;
    }

    // Roll calls already written from this copy (a re-read) must read exactly the same, or nothing is written.
    const stored = await store.storedRollCalls(saved.id);
    const disagree: string[] = [];
    for (const st of stored) {
      const w = read.writes.find((x) => x.externalVoteId === st.externalVoteId);
      if (!w) disagree.push(`${st.externalVoteId}: written before, not confirmed by this reading`);
      else for (const diff of differences(st, w)) disagree.push(`${st.externalVoteId}: ${diff}`);
    }
    if (disagree.length) {
      report.status = 'blocked';
      report.reason = 'this reading disagrees with roll calls already written from the same copy';
      await raise(COUNTY_CAUSE_STORED.ocr_unclean, `OCR reading disagrees ${saved.sha256}`, {
        countyCause: 'ocr_reread_disagrees', sha256: saved.sha256, meetingDate: d, engine, ocrTextSha256: textDoc.sha256, problems: disagree,
      });
      return;
    }

    for (const r of read.refused) {
      await raise(COUNTY_CAUSE_STORED.ocr_unclean, `OCR roll call not clean ${saved.sha256} ${r.id}`, {
        countyCause: 'ocr_roll_call', sha256: saved.sha256, meetingDate: d, rollCall: r.id, engine,
        causes: count(r.problems), problems: r.problems, verbatim: r.rc.verbatim,
      });
    }
    if (read.leftovers.length) {
      await raise(COUNTY_CAUSE_STORED.ocr_unclean, `OCR lines not read ${saved.sha256}`, {
        countyCause: 'ocr_lines', sha256: saved.sha256, meetingDate: d, engine, causes: count(read.leftovers), problems: read.leftovers,
      });
    }
    for (const w of read.writes) {
      await store.writeRollCall(w, saved.id);
      report.confirmed++;
      report.votes += w.votes.length;
      result.rollCallsConfirmed++;
      result.votesWritten += w.votes.length;
    }
    const left = [...read.refused.flatMap((r) => r.problems), ...read.leftovers];
    if (left.length) {
      report.status = report.confirmed ? 'ocr_partial' : 'ocr_unclean';
      report.reason = `${read.refused.length} roll call(s) refused; ${summary(count(left))}`;
    }
    report.refused = read.refused.length;
    report.refusals = count(left);
  }
}
