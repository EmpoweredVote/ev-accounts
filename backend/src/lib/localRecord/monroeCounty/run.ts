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
import { parseCountyMinutes } from './minutes.js';
import { checkRoster } from './roster.js';
import { detectTextLayer } from './textLayer.js';
import type { CountyCheckCause, CountyMinutesParse, CountyRollCall, CountyVote } from './types.js';

export const COUNTY_READER = 'monroe-county-minutes';
export const COUNTY_SOURCE = 'monroe-county-minutes';
const REFETCH_DAYS = 90;

/** Where each county cause is stored, under the database's closed list. */
export const COUNTY_CAUSE_STORED: Record<CountyCheckCause | 'needs_ocr' | 'listing' | 'roster_mismatch' | 'held' | 'trailing_blank_pages', ExceptionCause> = {
  tally_mismatch: 'tally_mismatch',
  // The bracketed names are a second printed count of the same vote.
  bracket_mismatch: 'tally_mismatch',
  unknown_name: 'unknown_name',
  ambiguous_name: 'unknown_name',
  duplicate_member: 'unparsed_roll_call',
  // Who was in the room: the county's form of Bloomington's attendance-note problem.
  member_count_mismatch: 'unplaced_note',
  outcome_conflict: 'outcome_conflict',
  needs_ocr: 'unparsed_roll_call',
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
  /** Same contract as store.ts saveDocument: same URL and bytes -> same id, isNew false. */
  saveDocument(doc: { url: string; bytes: Uint8Array; cityFileId: string | null }): Promise<{ id: string; sha256: string; isNew: boolean }>;
  knownUrls(): Promise<Set<string>>;
  /** Meeting dates that already have confirmed roll calls, with the document they were confirmed from. */
  confirmedMeetings(): Promise<Map<string, { documentId: string; url: string }>>;
  /** Subjects of open file_changed exceptions ("<date> <url>"). */
  openFileChanged(): Promise<string[]>;
  writeRollCall(rc: CountyRollCallWrite, documentId: string): Promise<void>;
  /** Record an exception; true when it is new (not already logged with the same detail). */
  raise(cause: ExceptionCause, subject: string, detail: Record<string, unknown>): Promise<boolean>;
  /** A confirmed meeting to re-read from its saved copy, chosen by `seed`; null when none is confirmed yet. */
  controlCandidate(seed: string): Promise<{ date: string; documentId: string; bytes: Uint8Array; stored: StoredRollCall[] } | null>;
}

export interface CountyDeps {
  fetchListing(url: string): Promise<string>;
  fetchFile(url: string): Promise<Uint8Array>;
  pdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }>;
  names: NameFile;
  terms: TermSpan[];
}

/** What happened to one listed meeting this run. */
export interface CountyMeetingReport {
  date: string;
  url: string;
  signed: boolean;
  status: 'read' | 'needs_ocr' | 'skipped' | 'blocked' | 'held' | 'error';
  /** Why it was skipped, blocked or failed. */
  reason?: string;
  rollCalls: number;
  /** Roll calls that passed every check and had every member resolved: the ones written. */
  confirmed: number;
  votes: number;
  voiceVotes: number;
  /** Exceptions raised for this meeting, by stored cause, county cause in brackets when it differs. */
  exceptions: string[];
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
): { writes: CountyRollCallWrite[]; problems: { rc: CountyRollCall; cause: ExceptionCause; countyCause: string; detail: string }[] } {
  const date = parse.meetingDate;
  const writes: CountyRollCallWrite[] = [];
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
    const POSITION: Record<CountyVote, Position> = { yes: 'yea', no: 'nay', abstain: 'present', absent: 'absent' };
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
    writes.push({
      externalVoteId: `monroe-county-${date}-item-${slug(item)}-roll-call-${two(k)}`,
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
  return { writes, problems };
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
    const { text } = await deps.pdfText(cand.bytes);
    writes = countyWrites(parseCountyMinutes(text), deps.names, deps.terms).writes;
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
  opts: { only?: string[] } = {},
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
    // A known file is downloaded again only while the meeting is recent (to notice a replaced file).
    if (isKnown && d < cutoff) {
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
    if (conf && conf.documentId === saved.id) {
      report.status = 'skipped';
      report.reason = 'already confirmed from this copy';
      return;
    }

    const { text, pageCount } = await deps.pdfText(bytes);
    const layer = detectTextLayer(text, pageCount);
    if (layer.status === 'text_then_blank') {
      // Minutes with a text layer, then pages with none (2025-04-22: a 19-page slide deck after the signature block).
      // The text is read; the tail is recorded once per file, as with a scan, for a person to confirm it holds no minutes.
      await raise(COUNTY_CAUSE_STORED.trailing_blank_pages, `blank pages after the minutes ${saved.sha256}`, {
        countyCause: 'trailing_blank_pages', sha256: saved.sha256, meetingDate: d, pages: layer.pages,
        leadingTextPages: layer.leadingTextPages, blankPages: layer.blankPages,
      });
    } else if (layer.status !== 'text') {
      report.status = 'needs_ocr';
      // One record per scanned FILE: the subject is its sha256 and the detail holds nothing that can change while
      // the bytes stay the same (no URL, no run id). So a scan already recorded is never new again, whatever link it
      // is listed under, and only a new kind of problem fails the job. The URL is on the saved document row.
      await raise(COUNTY_CAUSE_STORED.needs_ocr, `needs OCR ${saved.sha256}`, {
        countyCause: 'needs_ocr', sha256: saved.sha256, meetingDate: d, pages: layer.pages, blankPages: layer.blankPages,
      });
      return;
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
}
