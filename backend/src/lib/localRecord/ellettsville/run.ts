// The weekly run for the Ellettsville (Indiana) Town Council: read the document center's minutes list, download each
// council meeting's minutes, read every roll call and hand what passes to a store.
//
// Shared with the Monroe County reader, imported rather than copied: the store (monroeCounty/run.ts CountyStore;
// sqlStore.ts in production, recordingStore.ts for the stand-in and tests), the per-meeting report and run result, the
// text step (countyDocumentText: scan detection, then OCR, or the PDF's own text), the OCR text copy saved beside a
// scan (ocrTextCopy), and closed-list name matching (ocrNames.ts). Only the listing, the parser and the checks are
// Ellettsville's own.
//
// Every minutes file seen so far (2024-2026) is a scan. A file is written one roll call at a time (the rule Chris set
// for Monroe County's scans, PR #2195):
//   - the whole file is refused when its text prints another date, or its attendance paragraph does not account for
//     every seated member exactly once (check.ts checkAttendance);
//   - one roll call is refused when it fails its own checks (check.ts checkRollCall), or when, before it, the text holds
//     a sentence about a member arriving or leaving (who was in the room changed, and the reader does not follow it) or
//     a vote-shaped run outside any roll call (a roll call whose opening OCR lost: every later roll call's number is
//     uncertain);
//   - what is left over after the last roll call (a stray vote run) is recorded and holds nothing back.
//
// Exception causes are stored under the database's closed list (types.ts EXCEPTION_CAUSES), with the reader's own
// cause in the detail (`countyCause`), as the county and BoardDocs readers do.
import { resolveName, sharedVariantsError, type NameFile, type TermSpan } from '../names.js';
import { sha256Hex } from '../store.js';
import type { ExceptionCause, Position } from '../types.js';
import { motionLabel } from '../monroeCounty/labels.js';
import { matchClosedList, seatedMembers, type NameRead } from '../monroeCounty/ocrNames.js';
import {
  OCR_TEXT_SUFFIX,
  countyDocumentText,
  ocrTextCopy,
  type CountyDeps,
  type CountyMeetingReport,
  type CountyRollCallWrite,
  type CountyRunResult,
  type CountyStore,
  type CountyVoteWrite,
  type StoredRollCall,
} from '../monroeCounty/run.js';
import { checkAttendance, checkRollCall } from './check.js';
import { meetingsToRead, type ListedFile } from './listing.js';
import { parseEllettsvilleMinutes, type EllettsvilleMinutesParse, type EllettsvilleRollCall } from './minutes.js';

export const ELLETTSVILLE_READER = 'ellettsville-minutes';
const REFETCH_DAYS = 90;

/** Where each reader cause is stored, under the database's closed list. */
export const ELLETTSVILLE_CAUSE_STORED: Record<string, ExceptionCause> = {
  // One roll call.
  unread: 'unparsed_roll_call',
  no_votes: 'unparsed_roll_call',
  duplicate_member: 'unparsed_roll_call',
  no_result: 'unparsed_roll_call',
  member_count_mismatch: 'unplaced_note',
  outcome_conflict: 'outcome_conflict',
  member_note: 'unplaced_note',
  stray_vote: 'unparsed_roll_call',
  unknown_name: 'unknown_name',
  not_seated: 'not_seated',
  // The whole file.
  other_date: 'unparsed_roll_call',
  no_attendance: 'unplaced_note',
  attendance_conflict: 'unplaced_note',
  attendance_incomplete: 'unplaced_note',
  parse_error: 'unparsed_roll_call',
  // The run.
  needs_ocr: 'unparsed_roll_call',
  listing: 'inventory_disagrees',
  held: 'not_seated',
  download_failed: 'unparsed_roll_call',
};

export interface EllettsvilleCityConfig {
  scope: string;
  slug: string;
  /** The document center's Town Council minutes list (view=browse ... eGov_searchType=12&eGov_searchDepartment=11). */
  listUrl: string;
  /** First meeting date read (YYYY-MM-DD). */
  fromDate: string;
  /** Prefix of every id this body writes: roll calls `<idPrefix>-<date>-roll-call-NN`. */
  idPrefix: string;
  holdFrom?: string;
  holdReason?: string;
}

export interface EllettsvilleDeps extends Pick<CountyDeps, 'pdfText' | 'detectScan' | 'ocrText' | 'names' | 'terms'> {
  /** Every file the list shows, newest posted first, down to `stopBefore` (fetch.ts fetchListing). */
  fetchListing(listUrl: string, stopBefore: string): Promise<ListedFile[]>;
  fetchFile(url: string): Promise<Uint8Array>;
}

export interface ScanProblem {
  cause: string;
  at: string;
  detail: string;
}

export interface EllettsvilleRead {
  fileProblems: ScanProblem[];
  refused: { rc: EllettsvilleRollCall; id: string; problems: ScanProblem[] }[];
  leftovers: ScanProblem[];
  writes: CountyRollCallWrite[];
}

const two = (n: number) => String(n).padStart(2, '0');

/** Parse with every member name matched against the members seated on `date` only, every read kept for the audit. */
export function parseWithClosedList(text: string, date: string, names: NameFile, terms: TermSpan[]): { parse: EllettsvilleMinutesParse; reads: NameRead[] } {
  const members = seatedMembers(names, terms, date);
  const reads: NameRead[] = [];
  const parse = parseEllettsvilleMinutes(text, {
    matchName: (printed, line) => {
      const r = matchClosedList(printed, members, 'full');
      // Two-word runs that are no member within two edits are ordinary prose ("Town Hall"): not recorded.
      if (r.ok) reads.push({ kind: 'vote', line, printed, read: r.name, distance: r.distance, refused: null });
      else if (r.reason === 'ambiguous') reads.push({ kind: 'vote', line, printed, read: null, distance: null, refused: 'ambiguous' });
      return r.ok ? r.name : null;
    },
  });
  return { parse, reads };
}

/** "William Ellis made a motion to approve X" -> "Ellis moved to approve X", the form motionLabel reads. */
function asMoved(motion: string): string {
  return motion
    .replace(/^.*?\b([A-Z][a-z]+)\s+(?:made a motion to|entertained a motion to|moved to)\s+/, '$1 moved to ')
    .replace(/\b([A-Z][a-z]+) seconded\b/, '$1 seconded');
}

/**
 * Which roll calls of one meeting are written. Pure: the run and the control re-read both use it.
 */
export function ellettsvilleRead(parse: EllettsvilleMinutesParse, listedDate: string, cfg: { idPrefix: string; source: string }, names: NameFile, terms: TermSpan[]): EllettsvilleRead {
  const seated = seatedMembers(names, terms, listedDate);
  // The canonical name of each seated member: the variant the parser returns is one of their names.json variants, so
  // compare by member: map every variant to the member's first variant.
  const canon = new Map<string, string>();
  for (const m of seated) for (const v of m.names) canon.set(v, m.names[0]);
  const c = (n: string | null) => (n === null ? null : canon.get(n) ?? n);
  const norm: EllettsvilleMinutesParse = {
    ...parse,
    attendance: {
      ...parse.attendance,
      present: parse.attendance.present.map((r) => ({ ...r, name: c(r.name) })),
      absent: parse.attendance.absent.map((r) => ({ ...r, name: c(r.name) })),
    },
    rollCalls: parse.rollCalls.map((rc) => ({ ...rc, votes: rc.votes.map((v) => ({ ...v, member: { ...v.member, name: c(v.member.name) } })) })),
  };
  const fileProblems: ScanProblem[] = checkAttendance(norm, listedDate, seated.map((m) => m.names[0])).map((p) => ({ cause: p.cause, at: 'attendance', detail: p.detail }));
  if (fileProblems.length) return { fileProblems, refused: [], leftovers: [], writes: [] };

  const present = norm.attendance.present.map((r) => r.name!);
  const absent = norm.attendance.absent.map((r) => r.name!);
  const writes: CountyRollCallWrite[] = [];
  const refused: EllettsvilleRead['refused'] = [];
  const POSITION: Record<string, Position> = { yes: 'yea', no: 'nay', abstain: 'present', absent: 'absent' };
  for (const rc of norm.rollCalls) {
    const id = `${cfg.idPrefix}-${listedDate}-roll-call-${two(rc.index + 1)}`;
    const at = `roll call ${rc.index + 1} line ${rc.line}`;
    const probs: ScanProblem[] = [];
    const res = checkRollCall(rc, present, seated.length);
    if (!res.ok) for (const p of res.problems) probs.push({ cause: p.cause, at, detail: p.detail });
    for (const n of norm.memberNotes) if (n.line < rc.line) probs.push({ cause: 'member_note', at, detail: `line ${n.line}: ${n.text}` });
    for (const sv of norm.strayVotes) if (sv.line < rc.line) probs.push({ cause: 'stray_vote', at, detail: `line ${sv.line}: ${sv.text}` });
    const votes: CountyVoteWrite[] = [];
    if (res.ok && !probs.length) {
      const place = (name: string, printed: string, position: Position) => {
        const r = resolveName(name, listedDate, names, terms);
        if ('politicianId' in r) votes.push({ politicianId: r.politicianId, nameAsPrinted: printed, position });
        else probs.push({ cause: r.error === 'not_seated' ? 'not_seated' : 'unknown_name', at, detail: r.detail });
      };
      for (const v of rc.votes) place(v.member.name!, v.member.printed, POSITION[v.vote]);
      // Members the attendance lists absent, and who are not in the roll call: absent from this vote too.
      for (const n of absent) if (!rc.votes.some((v) => v.member.name === n)) place(n, n, 'absent');
    }
    if (probs.length) {
      refused.push({ rc, id, problems: probs });
      continue;
    }
    const tally = (res as { ok: true; tally: { yes: number; no: number; abstain: number } }).tally;
    writes.push({
      externalVoteId: id,
      meetingDate: listedDate,
      question: motionLabel(rc.motion ? asMoved(rc.motion) : null, rc.heading),
      motion: rc.motion,
      questionOrder: rc.index,
      outcome: rc.outcome!,
      tally,
      notPresentCount: absent.length,
      // The minutes number no agenda items, so each roll call is its own item.
      bill: {
        externalId: `${cfg.source}:${listedDate}:roll-call-${two(rc.index + 1)}`,
        number: `${listedDate} roll call ${rc.index + 1}`,
        title: rc.heading ?? motionLabel(rc.motion ? asMoved(rc.motion) : null, null),
        summary: rc.motion ?? '',
        year: listedDate.slice(0, 4),
      },
      votes,
      verbatim: rc.verbatim,
    });
  }
  const lastLine = norm.rollCalls.at(-1)?.line ?? 0;
  const leftovers: ScanProblem[] = [
    ...norm.strayVotes.filter((sv) => sv.line >= lastLine).map((sv) => ({ cause: 'stray_vote', at: `line ${sv.line}`, detail: sv.text })),
    ...norm.memberNotes.filter((n) => n.line >= lastLine).map((n) => ({ cause: 'member_note', at: `line ${n.line}`, detail: n.text })),
  ];
  return { fileProblems, refused, leftovers, writes };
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

export async function runEllettsville(
  store: CountyStore,
  city: EllettsvilleCityConfig,
  runId: string,
  now: Date,
  deps: EllettsvilleDeps,
  opts: { only?: string[]; rereadScans?: boolean; source?: string } = {},
): Promise<CountyRunResult> {
  const result: CountyRunResult = { meetings: [], rollCallsConfirmed: 0, votesWritten: 0, exceptions: {}, controlFailed: null };
  const shared = sharedVariantsError(deps.names);
  if (shared) throw new Error(shared);
  const cfg = { idPrefix: city.idPrefix, source: opts.source ?? ELLETTSVILLE_READER };

  let meetingExceptions: string[] = [];
  const raise = async (cause: ExceptionCause, subject: string, detail: Record<string, unknown>) => {
    const fresh = await store.raise(cause, subject, detail);
    if (fresh) result.exceptions[cause] = (result.exceptions[cause] ?? 0) + 1;
    const cc = typeof detail.countyCause === 'string' && detail.countyCause !== cause ? ` (${detail.countyCause})` : '';
    meetingExceptions.push(`${cause}${cc}`);
  };

  // Control first: re-read one confirmed meeting from its saved copy. A disagreement means the reader, the names or
  // the OCR changed under us, so nothing is written.
  const cand = await store.controlCandidate(runId);
  if (cand) {
    const subject = `control ${cand.date} ${cand.documentId}`;
    try {
      const doc = await countyDocumentText(cand.bytes, deps);
      if (doc.source === 'needs_ocr') {
        result.controlFailed = { subject, detail: { document: cand.documentId, error: 'the saved copy has no text and no OCR is available' } };
      } else {
        const r = ellettsvilleRead(parseWithClosedList(doc.text, cand.date, deps.names, deps.terms).parse, cand.date, cfg, deps.names, deps.terms);
        const problems: string[] = r.fileProblems.map((p) => `${p.at}: ${p.cause}: ${p.detail}`);
        for (const s of cand.stored) {
          const w = r.writes.find((x) => x.externalVoteId === s.externalVoteId);
          if (!w) problems.push(`${s.externalVoteId}: not confirmed from the saved copy`);
          else for (const d of differences(s, w)) problems.push(`${s.externalVoteId}: ${d}`);
        }
        if (problems.length) result.controlFailed = { subject, detail: { document: cand.documentId, problems } };
      }
    } catch (e) {
      result.controlFailed = { subject, detail: { document: cand.documentId, error: (e as Error).message } };
    }
    if (result.controlFailed) return result;
  }

  const listed = await deps.fetchListing(city.listUrl, city.fromDate);
  const picked = meetingsToRead(listed, city.fromDate);
  for (const c of picked.conflicts) {
    await raise(ELLETTSVILLE_CAUSE_STORED.listing, `listing ${c.date} two files`, { countyCause: 'listing', reason: 'two_files_one_date', ...c });
  }
  for (const u of picked.undated) {
    await raise(ELLETTSVILLE_CAUSE_STORED.listing, `listing ${u.url} no date`, { countyCause: 'listing', reason: 'title_has_no_date', title: u.title, url: u.url });
  }

  const known = await store.knownUrls();
  const confirmed = await store.confirmedMeetings();
  const blocked = await store.openFileChanged();
  const cutoff = new Date(now.getTime() - REFETCH_DAYS * 86_400_000).toISOString().slice(0, 10);
  const meetings = opts.only ? picked.meetings.filter((m) => opts.only!.includes(m.date)) : picked.meetings;

  for (const m of meetings) {
    meetingExceptions = [];
    const report: CountyMeetingReport = {
      date: m.date, url: m.url, signed: false, status: 'read', rollCalls: 0, confirmed: 0, votes: 0, voiceVotes: 0, exceptions: meetingExceptions,
    };
    result.meetings.push(report);
    await readMeeting(m, report);
  }
  return result;

  async function readMeeting(m: { date: string; url: string }, report: CountyMeetingReport): Promise<void> {
    const d = m.date;
    if (city.holdFrom && d >= city.holdFrom) {
      report.status = 'held';
      report.reason = `on or after holdFrom ${city.holdFrom}`;
      await raise(ELLETTSVILLE_CAUSE_STORED.held, `${d} held`, { countyCause: 'held', holdFrom: city.holdFrom, reason: city.holdReason ?? null });
      return;
    }
    if (blocked.some((s) => s.startsWith(`${d} `))) {
      report.status = 'blocked';
      report.reason = 'an open file_changed exception: a person must look first';
      return;
    }
    const conf = confirmed.get(d);
    if (conf && conf.url !== m.url) {
      await raise(ELLETTSVILLE_CAUSE_STORED.listing, `${d} listed file changed`, {
        countyCause: 'listing', reason: 'confirmed_from_another_link', confirmedFrom: conf.url, listedNow: m.url,
      });
      report.status = 'blocked';
      report.reason = 'confirmed from another link';
      return;
    }
    const isKnown = known.has(m.url);
    const reread = !!opts.rereadScans && known.has(`${m.url}${OCR_TEXT_SUFFIX}`);
    if (isKnown && d < cutoff && !reread) {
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
      await raise(ELLETTSVILLE_CAUSE_STORED.download_failed, `${d} download`, { countyCause: 'download_failed', url: m.url, error: (e as Error).message });
      return;
    }
    const saved = await store.saveDocument({ url: m.url, bytes, cityFileId: null });
    if (isKnown && saved.isNew) {
      await raise('file_changed', `${d} ${m.url}`, { url: m.url, newSha256: saved.sha256 });
      report.status = 'blocked';
      report.reason = 'the file behind a known link changed';
      return;
    }
    if (conf && conf.documentId === saved.id && !reread) {
      report.status = 'skipped';
      report.reason = 'already confirmed from this copy';
      return;
    }
    const doc = await countyDocumentText(bytes, deps);
    if (doc.source === 'needs_ocr') {
      report.status = 'needs_ocr';
      await raise(ELLETTSVILLE_CAUSE_STORED.needs_ocr, `needs OCR ${saved.sha256}`, {
        countyCause: 'needs_ocr', sha256: saved.sha256, meetingDate: d, pages: doc.layer.pages, blankPages: doc.layer.blankPages,
      });
      return;
    }
    report.textSource = doc.source;
    let parse: EllettsvilleMinutesParse | null = null;
    let reads: NameRead[] = [];
    let read: EllettsvilleRead;
    try {
      ({ parse, reads } = parseWithClosedList(doc.text, d, deps.names, deps.terms));
      read = ellettsvilleRead(parse, d, cfg, deps.names, deps.terms);
    } catch (err) {
      read = { fileProblems: [{ cause: 'parse_error', at: 'document', detail: (err as Error).message }], refused: [], leftovers: [], writes: [] };
    }
    let engine = 'text layer';
    let textSha = sha256Hex(new TextEncoder().encode(doc.text));
    if (doc.source === 'ocr') {
      const e = doc.ocr.engine;
      engine = `${e.name} ${e.version} core ${e.core} ${e.model} ${e.dpi} dpi, masthead ${e.mastheadDpi}${e.render ? `, render ${e.render}` : ''}`;
      report.ocr = { core: e.core, textSha256: textSha };
      const copy = new TextEncoder().encode(ocrTextCopy(m.url, saved.sha256, doc, reads));
      textSha = (await store.saveDocument({ url: `${m.url}${OCR_TEXT_SUFFIX}`, bytes: copy, cityFileId: null, contentType: 'text/plain' })).sha256;
    }
    report.rollCalls = parse?.rollCalls.length ?? 0;
    report.voiceVotes = parse?.voiceVotes ?? 0;
    const count = (ps: ScanProblem[]) => {
      const causes: Record<string, number> = {};
      for (const p of ps) causes[p.cause] = (causes[p.cause] ?? 0) + 1;
      return causes;
    };
    const summary = (causes: Record<string, number>) => Object.entries(causes).map(([c, n]) => `${c} ${n}`).join(', ');
    // Every record is keyed by the file's sha256 and holds only what the bytes and the engine decide, so the same file
    // read the same way never fails the job twice.
    if (read.fileProblems.length) {
      const causes = count(read.fileProblems);
      report.status = 'ocr_unclean';
      report.reason = summary(causes);
      report.refused = report.rollCalls;
      report.refusals = causes;
      // A file with no roll call loses nothing; it is reported, not raised.
      if (report.rollCalls === 0 && !(parse?.strayVotes.length ?? 0)) return;
      const stored = read.fileProblems.some((p) => p.cause === 'other_date' || p.cause === 'parse_error') ? 'unparsed_roll_call' : 'unplaced_note';
      await raise(stored, `file not clean ${saved.sha256}`, {
        countyCause: 'file_not_clean', sha256: saved.sha256, meetingDate: d, engine, textSha256: textSha, rollCallsFound: report.rollCalls, causes, problems: read.fileProblems,
      });
      return;
    }
    const storedRcs = await store.storedRollCalls(saved.id);
    const disagree: string[] = [];
    for (const st of storedRcs) {
      const w = read.writes.find((x) => x.externalVoteId === st.externalVoteId);
      if (!w) disagree.push(`${st.externalVoteId}: written before, not confirmed by this reading`);
      else for (const diff of differences(st, w)) disagree.push(`${st.externalVoteId}: ${diff}`);
    }
    if (disagree.length) {
      report.status = 'blocked';
      report.reason = 'this reading disagrees with roll calls already written from the same copy';
      await raise('unparsed_roll_call', `reading disagrees ${saved.sha256}`, {
        countyCause: 'reread_disagrees', sha256: saved.sha256, meetingDate: d, engine, textSha256: textSha, problems: disagree,
      });
      return;
    }
    for (const r of read.refused) {
      const causes = count(r.problems);
      // Stored under the cause of its first problem; every problem is in the detail.
      await raise(ELLETTSVILLE_CAUSE_STORED[r.problems[0].cause] ?? 'unparsed_roll_call', `roll call not clean ${saved.sha256} ${r.id}`, {
        countyCause: 'roll_call', sha256: saved.sha256, meetingDate: d, rollCall: r.id, engine, causes, problems: r.problems, verbatim: r.rc.verbatim,
      });
    }
    if (read.leftovers.length) {
      await raise('unparsed_roll_call', `lines not read ${saved.sha256}`, {
        countyCause: 'lines', sha256: saved.sha256, meetingDate: d, engine, causes: count(read.leftovers), problems: read.leftovers,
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
