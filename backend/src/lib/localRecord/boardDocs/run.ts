// The weekly run for a board that publishes on BoardDocs (first: MCCSC, the Monroe County Community School
// Corporation board): read the meeting list, and for each meeting download the minutes and the detailed agenda, read
// and check every vote, and hand what passes to a store.
//
// It writes through the county reader's store (monroeCounty/run.ts CountyStore: sqlStore.ts in production,
// recordingStore.ts for the stand-in run and the tests), and reports each meeting in the county reader's shape, so
// the job, the stand-in run, the dry run and the run summary handle both readers the same way. Only the reading
// differs: BoardDocs serves HTML, so there is no PDF, no OCR and no masthead.
//
// What one meeting saves: one text/plain document holding the minutes HTML and the agenda HTML together (a JSON
// "bundle", see meetingBundle), under the minutes request's own URL. The control re-reads that copy, so it sees both.
// A later edit to either one changes the copy, which is recorded as file_changed and blocks the meeting for a person.
//
// Exception causes are stored under the database's closed list, with the reader's own cause in the detail
// (`countyCause`), as the county reader does. See BOARDDOCS_CAUSE_STORED.
import { sharedVariantsError, type NameFile, type TermSpan } from '../names.js';
import { sha256Hex } from '../store.js';
import type { ExceptionCause } from '../types.js';
import type { CountyMeetingReport, CountyRollCallWrite, CountyRunResult, CountyStore, StoredRollCall } from '../monroeCounty/run.js';
import { parseBoardAgenda } from './agenda.js';
import { checkVote, matchAgenda, type BoardCheckCause } from './check.js';
import { meetingsToRead, parseMeetingList, type BoardDocsMeeting } from './meetings.js';
import { parseBoardMinutes, type BdMinutes } from './minutes.js';

export const BOARDDOCS_READER = 'boarddocs-minutes';
const REFETCH_DAYS = 90;

type MeetingCause = 'listing' | 'held' | 'other_date' | 'no_attendance' | 'unparsed' | 'agenda_vote_not_in_minutes' | 'agenda_problem' | 'download_failed';

/** Where each reader cause is stored, under the database's closed list (types.ts EXCEPTION_CAUSES). */
export const BOARDDOCS_CAUSE_STORED: Record<BoardCheckCause | MeetingCause, ExceptionCause> = {
  unknown_name: 'unknown_name',
  ambiguous_name: 'unknown_name',
  not_seated: 'not_seated',
  duplicate_member: 'unparsed_roll_call',
  // Who was in the room: the county reader stores its attendance mismatch here too.
  member_count_mismatch: 'unplaced_note',
  roster_mismatch: 'not_seated',
  no_result: 'unparsed_roll_call',
  outcome_conflict: 'outcome_conflict',
  // Two printed records of one vote disagree on a member's position.
  agenda_disagrees: 'tally_mismatch',
  agenda_vote_not_in_minutes: 'inventory_disagrees',
  agenda_problem: 'inventory_disagrees',
  listing: 'inventory_disagrees',
  held: 'not_seated',
  other_date: 'unparsed_roll_call',
  no_attendance: 'unplaced_note',
  unparsed: 'unparsed_roll_call',
  download_failed: 'unparsed_roll_call',
};

export interface BoardDocsCityConfig {
  scope: string;
  slug: string;
  /** BoardDocs site path, '<state>/<name>': 'in/mccsc'. */
  site: string;
  /** The board's committee id, from the Public page source: MCCSC 'AAL89X1D4770'. */
  committeeId: string;
  /** First meeting date read (YYYY-MM-DD). Older meetings are never asked for. */
  fromDate: string;
  /** Prefix of every id this body writes: roll calls `<idPrefix>-<date>-<meeting>-vote-NN`, sessions `<idPrefix>-<year>`. */
  idPrefix: string;
  /** Meetings on or after this date are not read; each is recorded once as held (see monroeCounty/run.ts). */
  holdFrom?: string;
  holdReason?: string;
}

export interface BoardDocsDeps {
  fetchMeetings(site: string, committeeId: string): Promise<string>;
  /** Null when the site says the minutes are not posted. */
  fetchMinutes(site: string, committeeId: string, meetingId: string): Promise<string | null>;
  fetchAgenda(site: string, committeeId: string, meetingId: string): Promise<string>;
  names: NameFile;
  terms: TermSpan[];
}

/** What is saved for one meeting: both documents, so a re-read sees exactly what the run read. */
export interface MeetingBundle {
  kind: 'boarddocs-meeting';
  site: string;
  meetingId: string;
  date: string;
  name: string;
  minutesHtml: string;
  agendaHtml: string;
}

export function minutesUrl(site: string, meetingId: string): string {
  return `https://go.boarddocs.com/${site}/Board.nsf/BD-GetMinutes?open&id=${meetingId}`;
}

export function encodeBundle(b: MeetingBundle): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(b, ['kind', 'site', 'meetingId', 'date', 'name', 'minutesHtml', 'agendaHtml']));
}

export function decodeBundle(bytes: Uint8Array): MeetingBundle {
  const b = JSON.parse(new TextDecoder().decode(bytes)) as MeetingBundle;
  if (b.kind !== 'boarddocs-meeting') throw new Error('the saved copy is not a BoardDocs meeting bundle');
  return b;
}

const two = (n: number) => String(n).padStart(2, '0');
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1)}…`);

export interface BundleProblem {
  cause: BoardCheckCause | MeetingCause;
  /** Stable within the meeting: 'vote 03', 'header', 'line 26', 'agenda 6.05'. */
  at: string;
  detail: string;
  verbatim?: string;
}

/** The header prints the listed date: month and day, and the year when it prints one. */
export function headerMatches(parse: BdMinutes, date: string): boolean {
  const [y, m, d] = date.split('-').map(Number);
  return parse.headerDates.some((h) => h.month === m && h.day === d && (h.year === null || h.year === y));
}

/**
 * The writes one saved meeting would produce, and every problem. Pure: the weekly run and the control re-read both
 * use it, so a control compares like with like. A meeting-level problem (wrong date, no attendance line) refuses
 * every vote; any other problem refuses only its own vote.
 */
export function boardDocsWrites(
  bundle: MeetingBundle,
  idPrefix: string,
  names: NameFile,
  terms: TermSpan[],
): { writes: CountyRollCallWrite[]; problems: BundleProblem[]; votesFound: number } {
  const { date, meetingId } = bundle;
  const parse = parseBoardMinutes(bundle.minutesHtml);
  const problems: BundleProblem[] = [];
  const votesFound = parse.groups.length;
  if (!headerMatches(parse, date)) {
    problems.push({
      cause: 'other_date', at: 'header',
      detail: `the minutes header prints ${parse.headerDates.map((h) => h.text).join(', ') || 'no date'}, not the listed ${date}`,
    });
    return { writes: [], problems, votesFound };
  }
  if (!parse.present) {
    if (votesFound) problems.push({ cause: 'no_attendance', at: 'header', detail: 'no "Members present" line: who was in the room is unknown' });
    return { writes: [], problems, votesFound };
  }
  if (parse.attendanceConflict) {
    problems.push({ cause: 'no_attendance', at: 'header', detail: `two attendance lines disagree: ${parse.attendanceConflict}` });
    return { writes: [], problems, votesFound };
  }
  for (const u of parse.unparsed) problems.push({ cause: 'unparsed', at: `line ${u.line}`, detail: u.text });

  const agenda = parseBoardAgenda(bundle.agendaHtml);
  for (const p of agenda.problems) problems.push({ cause: 'agenda_problem', at: `agenda ${sha256Hex(new TextEncoder().encode(p)).slice(0, 8)}`, detail: p });
  const ctx = { date, names, terms };
  const match = matchAgenda(parse.groups, agenda.votes, ctx);
  for (const b of match.missing) {
    problems.push({ cause: 'agenda_vote_not_in_minutes', at: `agenda ${b.items.join(',')}`, detail: `agenda item ${b.items.join(', ')} "${b.title}" prints a vote the minutes do not`, verbatim: b.text });
  }

  const writes: CountyRollCallWrite[] = [];
  for (const g of parse.groups) {
    const at = `vote ${two(g.index + 1)}`;
    const disputed = match.disputed.get(g.index);
    const res = checkVote(g, parse.present, parse.absent, ctx);
    if (disputed) problems.push({ cause: 'agenda_disagrees', at, detail: disputed.detail, verbatim: g.verbatim });
    if (!res.ok) for (const p of res.problems) problems.push({ cause: p.cause, at, detail: p.detail, verbatim: g.verbatim });
    if (!res.ok || disputed) continue;
    const block = match.matched.get(g.index);
    const said = g.context.at(-1) ?? g.motion?.sentence ?? `Vote ${g.index + 1}`;
    const title = clip(block?.title ?? said, 300);
    writes.push({
      externalVoteId: `${idPrefix}-${date}-${meetingId}-${at.replace(' ', '-')}`,
      meetingDate: date,
      question: clip(title, 200),
      motion: g.motion?.sentence ?? null,
      questionOrder: g.index,
      outcome: res.outcome,
      tally: res.tally,
      notPresentCount: parse.absent.length,
      bill: {
        externalId: `${idPrefix}:${meetingId}:${at.replace(' ', '-')}`,
        number: block ? `${date} item ${block.items.join(', ')}` : `${date} ${at}`,
        title,
        summary: g.context.slice(-4).join('\n'),
        year: date.slice(0, 4),
      },
      votes: res.votes,
      verbatim: g.verbatim,
    });
  }
  return { writes, problems, votesFound };
}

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
async function control(store: CountyStore, runId: string, city: BoardDocsCityConfig, deps: BoardDocsDeps): Promise<CountyRunResult['controlFailed']> {
  const cand = await store.controlCandidate(runId);
  if (!cand) return null;
  const subject = `control ${cand.date} ${cand.documentId}`;
  let writes: CountyRollCallWrite[];
  try {
    writes = boardDocsWrites(decodeBundle(cand.bytes), city.idPrefix, deps.names, deps.terms).writes;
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
 * Run one BoardDocs board once. `only` limits the meetings read to those dates (the stand-in run); the weekly job
 * reads every meeting from `fromDate` to today.
 */
export async function runBoardDocs(
  store: CountyStore,
  city: BoardDocsCityConfig,
  runId: string,
  now: Date,
  deps: BoardDocsDeps,
  opts: { only?: string[] } = {},
): Promise<CountyRunResult> {
  const result: CountyRunResult = { meetings: [], rollCallsConfirmed: 0, votesWritten: 0, exceptions: {}, controlFailed: null };
  const shared = sharedVariantsError(deps.names);
  if (shared) throw new Error(shared);

  let meetingExceptions: string[] = [];
  const raise = async (cause: BoardCheckCause | MeetingCause | 'file_changed', subject: string, detail: Record<string, unknown>) => {
    const stored: ExceptionCause = cause === 'file_changed' ? 'file_changed' : BOARDDOCS_CAUSE_STORED[cause];
    const full = cause === 'file_changed' ? detail : { countyCause: cause, ...detail };
    const fresh = await store.raise(stored, subject, full);
    if (fresh) result.exceptions[stored] = (result.exceptions[stored] ?? 0) + 1;
    meetingExceptions.push(stored === cause ? stored : `${stored} (${cause})`);
  };

  result.controlFailed = await control(store, runId, city, deps);
  if (result.controlFailed) return result;

  const list = parseMeetingList(JSON.parse(await deps.fetchMeetings(city.site, city.committeeId)));
  for (const p of list.problems) {
    await raise('listing', `listing ${sha256Hex(new TextEncoder().encode(p)).slice(0, 12)}`, { entry: p });
  }
  meetingExceptions = [];
  const today = now.toISOString().slice(0, 10);
  const picked = meetingsToRead(list.meetings, city.fromDate, today);
  const meetings = opts.only ? picked.filter((m) => opts.only!.includes(m.date)) : picked;

  const known = await store.knownUrls();
  const confirmedUrls = new Map([...(await store.confirmedMeetings()).values()].map((c) => [c.url, c.documentId]));
  const blocked = await store.openFileChanged();
  const cutoff = new Date(now.getTime() - REFETCH_DAYS * 86_400_000).toISOString().slice(0, 10);

  for (const m of meetings) {
    meetingExceptions = [];
    const url = minutesUrl(city.site, m.id);
    const report: CountyMeetingReport = {
      date: m.date, url, signed: false, status: 'read', rollCalls: 0, confirmed: 0, votes: 0, voiceVotes: 0, exceptions: meetingExceptions,
    };
    result.meetings.push(report);
    await readMeeting(m, url, report);
  }
  return result;

  async function readMeeting(m: BoardDocsMeeting, url: string, report: CountyMeetingReport): Promise<void> {
    const d = m.date;
    if (city.holdFrom && d >= city.holdFrom) {
      report.status = 'held';
      report.reason = `on or after holdFrom ${city.holdFrom}`;
      await raise('held', `${d} ${m.id} held`, { holdFrom: city.holdFrom, reason: city.holdReason ?? null });
      return;
    }
    if (blocked.some((s) => s === `${d} ${url}`)) {
      report.status = 'blocked';
      report.reason = 'an open file_changed exception: a person must look first';
      return;
    }
    const isKnown = known.has(url);
    if (isKnown && d < cutoff) {
      report.status = 'skipped';
      report.reason = confirmedUrls.has(url) ? 'already confirmed' : 'already read, older than the re-check window';
      return;
    }
    let minutesHtml: string | null;
    let agendaHtml: string;
    try {
      minutesHtml = await deps.fetchMinutes(city.site, city.committeeId, m.id);
      if (minutesHtml === null) {
        report.status = 'not_posted';
        report.reason = 'the site says the minutes are not available';
        return;
      }
      agendaHtml = await deps.fetchAgenda(city.site, city.committeeId, m.id);
    } catch (e) {
      report.status = 'error';
      report.reason = (e as Error).message;
      await raise('download_failed', `${d} ${m.id} download`, { url, error: (e as Error).message });
      return;
    }
    const bundle: MeetingBundle = { kind: 'boarddocs-meeting', site: city.site, meetingId: m.id, date: d, name: m.name, minutesHtml, agendaHtml };
    const saved = await store.saveDocument({ url, bytes: encodeBundle(bundle), cityFileId: null, contentType: 'text/plain' });
    if (isKnown && saved.isNew) {
      await raise('file_changed', `${d} ${url}`, { url, newSha256: saved.sha256 });
      report.status = 'blocked';
      report.reason = 'the minutes or the agenda behind a known meeting changed';
      return;
    }
    if (confirmedUrls.get(url) === saved.id) {
      report.status = 'skipped';
      report.reason = 'already confirmed from this copy';
      return;
    }
    let read: ReturnType<typeof boardDocsWrites>;
    try {
      read = boardDocsWrites(bundle, city.idPrefix, deps.names, deps.terms);
    } catch (e) {
      report.status = 'error';
      report.reason = (e as Error).message;
      await raise('unparsed', `${d} ${m.id} document`, { url, error: (e as Error).message });
      return;
    }
    report.rollCalls = read.votesFound;
    report.textSource = 'text';
    const refusals: Record<string, number> = {};
    for (const p of read.problems) refusals[p.cause] = (refusals[p.cause] ?? 0) + 1;
    report.refusals = refusals;
    for (const p of read.problems) {
      await raise(p.cause, `${d} ${m.id} ${p.at} ${p.cause}`, { detail: p.detail, url, ...(p.verbatim ? { verbatim: p.verbatim } : {}) });
    }
    if (read.problems.some((p) => p.at === 'header')) {
      report.status = 'blocked';
      report.reason = read.problems.find((p) => p.at === 'header')!.cause;
    }
    for (const w of read.writes) {
      await store.writeRollCall(w, saved.id);
      report.confirmed++;
      report.votes += w.votes.length;
      result.rollCallsConfirmed++;
      result.votesWritten += w.votes.length;
    }
    report.refused = read.votesFound - read.writes.length;
    if (report.status === 'read' && report.refused > 0) report.reason = `${report.refused} vote(s) refused`;
  }
}
