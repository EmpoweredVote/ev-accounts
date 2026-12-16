// The weekly run: read a city's feeds, save and read its vote documents, confirm what passes the four checks,
// and log what does not. One database transaction per city; a dry run rolls it back.
import { readFileSync } from 'node:fs';
import { checkRollCall, type CheckContext } from './checks.js';
import { sharedVariantsError, type NameFile, type TermSpan } from './names.js';
import { fetchJson, fetchJsonWithBytes, listPacketDocuments, listVoteDocuments, parseLegislationFeed, type PacketDocument, type VoteDocument } from './onboard/feed.js';
import { agendaHeadings, minutesHeadings } from './onboard/headings.js';
import { locateFindings, pdfLayout, type PdfLayout } from './onboard/locate.js';
import { minutesTextFromPdf, parseMinutes, printedMeetingDate, stripMargin } from './onboard/minutes.js';
import { packetSponsorSentences, type IgnoredSponsorLine } from './onboard/packets.js';
import { itemSponsorSentencesFromSynopsis, sponsorSentencesWithItems } from './onboard/sponsors.js';
import { normaliseItemNumber, resolveSponsorships, sponsorSubject, type SponsorFinding } from './sponsorships.js';
import { externalVoteId, saveDocument, sha256Hex, type Queryable, type StorageLike } from './store.js';
import { sameItem, storedForm } from './itemNumber.js';
import { pickRecordBills, type HeadingSeen } from './recordBills.js';
import { findBill, recordException, writeConfirmed, writeFeed, writeRecordBills, writeSponsorships } from './write.js';
import { EXCEPTION_CAUSES } from './types.js';
import { fetchListingPage, fetchSharePointFile } from './monroeCounty/fetch.js';
import { countyPdfText } from './monroeCounty/pdf.js';
import { ocrPdf } from './monroeCounty/ocr.js';
import { detectScan } from './monroeCounty/scanDetect.js';
import { COUNTY_READER, runCounty, type CountyDeps, type CountyMeetingReport } from './monroeCounty/run.js';
import { sqlCountyStore } from './monroeCounty/sqlStore.js';
import { fetchBoardDocsAgenda, fetchBoardDocsMeetings, fetchBoardDocsMinutes } from './boardDocs/fetch.js';
import { BOARDDOCS_READER, runBoardDocs, type BoardDocsDeps } from './boardDocs/run.js';
import { fetchEllettsvilleFile, fetchListing as fetchEllettsvilleListing } from './ellettsville/fetch.js';
import { ELLETTSVILLE_READER, runEllettsville, type EllettsvilleDeps } from './ellettsville/run.js';
import type { CheckResult, CityScope, ExceptionCause, FeedItem, MinutesParse, ResolvedVote } from './types.js';

export interface CityConfig {
  scope: CityScope;
  slug: string;
  /**
   * Which reader runs this city: 'onboard' (Bloomington's OnBoard feeds), 'monroe-county-minutes',
   * 'boarddocs-minutes' (any board on BoardDocs; first MCCSC) or 'ellettsville-minutes' (Ellettsville IN town council,
   * scanned minutes on the town's eGov document center). See READERS.
   */
  reader: string;
  base: string;
  /** chambers.slug of the council; its offices are read for terms. */
  chamberSlug: string;
  /** offices.normalized_position_name of the council's seats. The chamber also holds the clerk, who is no seat. */
  seatPositionName: string;
  /** OnBoard committee id. Required by the onboard reader only. */
  committeeId?: number;
  /** The minutes list page. Required by the monroe-county-minutes and ellettsville-minutes readers. */
  listUrl?: string;
  /**
   * boarddocs-minutes reader only (boardDocs/run.ts): the BoardDocs site path and committee id, the first meeting
   * date read, the prefix of every id the body writes, and the name its yearly session takes ('<year> <sessionName>').
   */
  boardDocs?: { site: string; committeeId: string; fromDate: string; idPrefix: string; sessionName: string };
  /**
   * ellettsville-minutes reader only (ellettsville/run.ts): the first meeting date read, the prefix of every id the body
   * writes, and the name its yearly session takes ('<year> <sessionName>').
   */
  ellettsville?: { fromDate: string; idPrefix: string; sessionName: string };
  /** County, BoardDocs and Ellettsville readers: meetings on or after this date are held, not read (see monroeCounty/run.ts). */
  holdFrom?: string;
  holdReason?: string;
  trust?: { file: string; sha256: string; date: string } | null;
  /**
   * Fields whose values are a best guess not yet checked against the database. While this list is non-empty the job
   * refuses the city even when enabled, and the API does not read the row.
   */
  unverified?: string[];
  /** Flips to true only in the go-live PR. */
  enabled: boolean;
}

/** The cities file, checked: a city without seatPositionName would match no office (NULL), so it fails loudly. */
export function parseCityConfigs(raw: unknown): CityConfig[] {
  const list = raw as CityConfig[];
  for (const c of list) {
    if (typeof c.seatPositionName !== 'string' || c.seatPositionName === '') {
      throw new Error(`cities.json: city ${c.slug ?? c.scope} has no seatPositionName`);
    }
  }
  return list;
}

export interface RunSummary {
  runId: string;
  cities: {
    scope: string;
    pendingAdded: number;
    rollCallsConfirmed: number;
    votesWritten: number;
    sponsorshipsWritten: number;
    /** Packet-only subjects whose stored sponsors already match: left as stored, not rewritten. */
    sponsorshipsKept: number;
    /** Packets downloaded, read and saved as text this run. */
    packetsRead: number;
    /** Packets not read (too large, too slow, a failed download, or no text). Never an exception. */
    packetsSkipped: number;
    /** Which packets were skipped, and why. */
    packetSkips: PacketSkip[];
    /** Sponsor lines the packet reader deliberately did not read, by reason. Never an exception. */
    packetIgnored: Record<IgnoredSponsorLine['reason'], number>;
    /** New exceptions recorded this run (one already logged with the same detail is not new). */
    exceptions: Record<ExceptionCause, number>;
    /** County reader only: what happened to each listed meeting. */
    meetings?: CountyMeetingReport[];
  }[];
}

export interface PacketSkip { url: string; reason: 'too_large' | 'timeout' | 'http' | 'no_text'; detail: string }

export type PacketFetchResult = Uint8Array | { skipped: 'too_large' | 'timeout' | 'http'; detail: string };

export interface Connection extends Queryable {
  release(): void;
}

/** Everything the run touches outside this module. Tests pass stubs; `productionDeps()` builds the real ones. */
export interface RefreshDeps {
  connect(): Promise<Connection>;
  storage: StorageLike & { download(path: string): Promise<Uint8Array> };
  fetchJson(url: string): Promise<unknown>;
  /** The legislation feed as served: parsed, and the exact bytes (saved as the source document). Optional; without it the parsed JSON is saved. */
  fetchFeed?(url: string): Promise<{ json: unknown; bytes: Uint8Array }>;
  fetchBytes(url: string): Promise<Uint8Array>;
  /**
   * A meeting packet's bytes, or why it was not downloaded. Never throws for a size, time or HTTP problem.
   * Optional; without it no packet is read.
   */
  fetchPacket?(url: string): Promise<PacketFetchResult>;
  /** Layout text of a vote document's PDF. */
  pdfText(bytes: Uint8Array): Promise<string>;
  /**
   * The same layout kept per page, to record each sponsor sentence's page and an amendment's Synopsis (locate.ts).
   * Optional; without it those two fields are left empty.
   */
  pdfLayout?(bytes: Uint8Array): Promise<PdfLayout>;
  loadCities(): CityConfig[];
  /** The names file for a city (Task 9: backend/data/local-record/<slug>/names.json). */
  loadNames(city: CityConfig): NameFile;
  /** Council terms from office_terms, as spans. */
  loadTerms(db: Queryable, city: CityConfig): Promise<TermSpan[]>;
  /** What the monroe-county-minutes reader downloads and reads. `only` limits the meetings read (stand-in runs). */
  county?: {
    fetchListing(url: string): Promise<string>;
    fetchFile(url: string): Promise<Uint8Array>;
    pdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }>;
    /** Scan detection and OCR (monroeCounty/scanDetect.ts, ocr.ts). Without them a scan is recorded as needs_ocr. */
    detectScan?: CountyDeps['detectScan'];
    ocrText?: CountyDeps['ocrText'];
    only?: string[];
    /** Read again every scan already OCR'd, outside the 90-day window too (job local-record-reread-scans). */
    rereadScans?: boolean;
  };
  /** What the boarddocs-minutes reader downloads. `only` limits the meetings read (stand-in and dry runs). */
  boardDocs?: Pick<BoardDocsDeps, 'fetchMeetings' | 'fetchMinutes' | 'fetchAgenda'> & { only?: string[] };
  /**
   * What the ellettsville-minutes reader downloads and reads (the PDF text, scan detection and OCR are the county
   * reader's). `only` limits the meetings read; `rereadScans` as for the county reader.
   */
  ellettsville?: Pick<EllettsvilleDeps, 'fetchListing' | 'fetchFile' | 'pdfText' | 'detectScan' | 'ocrText'> & { only?: string[]; rereadScans?: boolean };
}

const BUCKET = 'local-record-sources';
const REFETCH_DAYS = 90;

const zeroCounts = (): Record<ExceptionCause, number> =>
  Object.fromEntries(EXCEPTION_CAUSES.map((c) => [c, 0])) as Record<ExceptionCause, number>;

const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );

/** Production storage: the private bucket, uploads overwrite (paths are content-addressed). */
export function makeStorage(client: { storage: { from(bucket: string): any } }, bucket = BUCKET) {
  const b = () => client.storage.from(bucket);
  return {
    async upload(path: string, bytes: Uint8Array, contentType: string): Promise<void> {
      const { error } = await b().upload(path, bytes, { contentType, upsert: true });
      if (error) throw new Error(`Upload of ${path} failed: ${error.message ?? String(error)}`);
    },
    async download(path: string): Promise<Uint8Array> {
      const { data, error } = await b().download(path);
      if (error || !data) throw new Error(`Download of ${path} failed: ${error?.message ?? 'no data'}`);
      return new Uint8Array(await data.arrayBuffer());
    },
  };
}

const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';

export async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' } });
  if (!res.ok) throw new Error(`GET ${url} failed: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const PACKET_MAX_BYTES = 80 * 1024 * 1024;
const PACKET_TIMEOUT_MS = 120_000;

/**
 * Download a meeting packet. Packets can be very large, so the size cap is enforced without holding an over-cap body:
 * the declared length is checked first, then the body is read in pieces and dropped once it passes the cap.
 * Returns why it was skipped instead of throwing, so one packet never stops the run.
 */
export async function fetchPacketBytes(
  url: string, opts: { maxBytes?: number; timeoutMs?: number } = {},
): Promise<PacketFetchResult> {
  const maxBytes = opts.maxBytes ?? PACKET_MAX_BYTES;
  const timeoutMs = opts.timeoutMs ?? PACKET_TIMEOUT_MS;
  const ac = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ac.abort(); }, timeoutMs);
  const tooLarge = (what: string) => ({ skipped: 'too_large' as const, detail: `${what} is over the ${maxBytes}-byte cap` });
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Encoding': 'gzip' }, signal: ac.signal });
    if (!res.ok) {
      ac.abort();
      return { skipped: 'http', detail: `GET ${url} failed: ${res.status}` };
    }
    const declared = Number(res.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > maxBytes) {
      ac.abort();
      return tooLarge(`content-length ${declared}`);
    }
    if (!res.body) {
      const all = new Uint8Array(await res.arrayBuffer());
      return all.byteLength > maxBytes ? tooLarge(`body of ${all.byteLength} bytes`) : all;
    }
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        ac.abort();
        return tooLarge(`body past ${total} bytes`);
      }
      chunks.push(value);
    }
    const out = new Uint8Array(total);
    let at = 0;
    for (const c of chunks) { out.set(c, at); at += c.byteLength; }
    return out;
  } catch (e) {
    if (timedOut) return { skipped: 'timeout', detail: `GET ${url} took longer than ${timeoutMs} ms` };
    return { skipped: 'http', detail: `GET ${url} failed: ${(e as Error).message}` };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The city's `updated` time for a file ("2026-11-17 16:17:02", Bloomington clock time) as an instant, or null when it
 * cannot be read. A bare clock time is read at UTC-5, the later of Bloomington's two offsets, so a file is never
 * judged older than it is (at worst it is downloaded once more and found unchanged).
 */
export function cityUpdatedAt(updated: string): Date | null {
  const bare = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}(?::\d{2})?)$/.exec(updated.trim());
  const ms = bare ? Date.parse(`${bare[1]}T${bare[2]}-05:00`) : /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/.test(updated.trim()) ? Date.parse(updated.trim()) : NaN;
  return Number.isNaN(ms) ? null : new Date(ms);
}

/**
 * Council terms from office_terms, found by the council's chamber and its position name (the chamber also holds the City Clerk; the six district seats do not sit on the
 * place's own geo_id). Isolated here: the one query that reads who held a seat.
 */
export async function loadCouncilTerms(db: Queryable, city: CityConfig): Promise<TermSpan[]> {
  const r = await db.query(
    `SELECT ot.politician_id,
            to_char(ot.term_start, 'YYYY-MM-DD') AS start,
            to_char(ot.term_end, 'YYYY-MM-DD') AS "end"
     FROM essentials.office_terms ot
     JOIN essentials.offices o ON o.id = ot.office_id
     JOIN essentials.chambers ch ON ch.id = o.chamber_id
     WHERE ch.slug = $1 AND o.normalized_position_name = $2
       AND ot.term_start IS NOT NULL AND ot.politician_id IS NOT NULL`,
    [city.chamberSlug, city.seatPositionName],
  );
  return r.rows.map((x: any) => ({ politicianId: x.politician_id, start: x.start, end: x.end ?? null }));
}

export async function productionDeps(): Promise<RefreshDeps> {
  // Loaded here, not at the top, so importing this module (tests, the job registry) opens no connection.
  const { pool } = await import('../db.js');
  const { supabaseAdmin } = await import('../supabase.js');
  return {
    connect: async () => {
      const c = await pool.connect();
      return { query: c.query.bind(c) as Queryable['query'], release: () => c.release() };
    },
    storage: makeStorage(supabaseAdmin),
    fetchJson,
    fetchFeed: fetchJsonWithBytes,
    fetchBytes,
    fetchPacket: fetchPacketBytes,
    pdfText: minutesTextFromPdf,
    pdfLayout,
    loadCities: () =>
      parseCityConfigs(JSON.parse(readFileSync(new URL('../../../data/local-record/cities.json', import.meta.url), 'utf8'))),
    loadNames: (city) =>
      JSON.parse(readFileSync(new URL(`../../../data/local-record/${city.slug}/names.json`, import.meta.url), 'utf8')),
    loadTerms: loadCouncilTerms,
    county: {
      fetchListing: (url) => fetchListingPage(url), fetchFile: (url) => fetchSharePointFile(url), pdfText: countyPdfText,
      detectScan, ocrText: (bytes) => ocrPdf(bytes),
    },
    boardDocs: { fetchMeetings: fetchBoardDocsMeetings, fetchMinutes: fetchBoardDocsMinutes, fetchAgenda: fetchBoardDocsAgenda },
    ellettsville: {
      fetchListing: (url, stopBefore) => fetchEllettsvilleListing(url, stopBefore), fetchFile: (url) => fetchEllettsvilleFile(url),
      pdfText: countyPdfText, detectScan, ocrText: (bytes) => ocrPdf(bytes),
    },
  };
}

interface StoredRollCall {
  xid: string;
  billId: string;
  state: string;
  outcome: string;
  yes: number | null;
  no: number | null;
  abstain: number | null;
  confirmedFrom: string | null;
  /** Written from the owner's check by eye (first-load.ts, source owner-check): the reader could not confirm it. */
  ownerChecked: boolean;
  votes: { politicianId: string; position: string }[];
}

const STORED_SQL = `SELECT r.external_vote_id, r.bill_id, r.state, r.outcome, r.yes_count, r.no_count, r.abstain_count,
       r.confirmed_from, COALESCE(bool_or(v.source = 'owner-check'), false) AS owner_checked,
       COALESCE(json_agg(json_build_object('politicianId', v.politician_id, 'position', v.position))
                FILTER (WHERE v.id IS NOT NULL), '[]'::json) AS votes
     FROM essentials.legislative_roll_calls r
     LEFT JOIN essentials.legislative_votes v ON v.roll_call_id = r.id
     WHERE r.city_scope = $1 AND `;

async function storedRollCalls(db: Queryable, where: string, params: unknown[]): Promise<Map<string, StoredRollCall>> {
  const r = await db.query(`${STORED_SQL}${where} GROUP BY r.id`, params);
  return new Map(
    r.rows.map((x: any) => [
      x.external_vote_id as string,
      {
        xid: x.external_vote_id, billId: x.bill_id, state: x.state, outcome: x.outcome, yes: x.yes_count,
        no: x.no_count, abstain: x.abstain_count, confirmedFrom: x.confirmed_from, ownerChecked: x.owner_checked === true,
        votes: Array.isArray(x.votes) ? x.votes : JSON.parse(x.votes ?? '[]'),
      },
    ]),
  );
}

const fmtTally = (y: number | null, n: number | null, a: number | null) => `${y ?? '?'}-${n ?? '?'}-${a ?? '?'}`;

/** How a newly resolved roll call differs from what is stored. Empty when they match. */
function differences(
  stored: StoredRollCall,
  rc: { outcome: string; tally: { yes: number; no: number; abstain: number } },
  votes: ResolvedVote[],
): string[] {
  const out: string[] = [];
  if (stored.outcome !== rc.outcome) out.push(`outcome ${stored.outcome} -> ${rc.outcome}`);
  if (stored.yes !== rc.tally.yes || stored.no !== rc.tally.no || stored.abstain !== rc.tally.abstain) {
    out.push(`tally ${fmtTally(stored.yes, stored.no, stored.abstain)} -> ${fmtTally(rc.tally.yes, rc.tally.no, rc.tally.abstain)}`);
  }
  const before = new Map(stored.votes.map((v) => [v.politicianId, v.position]));
  const after = new Map(votes.map((v) => [v.politicianId, v.position as string]));
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    if (before.get(id) !== after.get(id)) out.push(`${id}: ${before.get(id) ?? 'none'} -> ${after.get(id) ?? 'none'}`);
  }
  return out;
}

/**
 * Feed items whose numbers name one item in two forms ("Ord 21-05" and "Ord 2021-05"). The feed check cannot tell
 * which one a roll call means, so neither is used for it; the run raises each clash for a person.
 */
export function feedNumberClashes(feedItems: FeedItem[]): { key: string; itemNumbers: string[]; feedIds: number[] }[] {
  const byKey = new Map<string, FeedItem[]>();
  for (const i of feedItems) {
    const key = normaliseItemNumber(i.itemNumber);
    byKey.set(key, [...(byKey.get(key) ?? []), i]);
  }
  return [...byKey]
    .filter(([, list]) => list.length > 1)
    .map(([key, list]) => ({
      key,
      itemNumbers: [...new Set(list.map((i) => i.itemNumber))].sort(),
      feedIds: list.map((i) => i.feedId).sort((a, b) => a - b),
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
}

export function buildContext(
  names: NameFile,
  terms: TermSpan[],
  feedItems: FeedItem[],
  date: string,
  extraKnown: Iterable<string> = [],
): CheckContext {
  const seated = new Set(terms.filter((t) => t.start <= date && (t.end === null || date <= t.end)).map((t) => t.politicianId));
  return {
    names, terms, seatedCount: seated.size,
    feed: feedByNumber(feedItems),
    knownItems: new Set([...feedItems.map((i) => i.itemNumber), ...extraKnown].map(normaliseItemNumber)),
  };
}

/** Feed items by the four-digit form of their number. A number two feed items share is left out (feedNumberClashes). */
function feedByNumber(feedItems: FeedItem[]): Map<string, FeedItem> {
  const clashed = new Set(feedNumberClashes(feedItems).map((c) => c.key));
  return new Map(
    feedItems.filter((i) => !clashed.has(normaliseItemNumber(i.itemNumber))).map((i) => [normaliseItemNumber(i.itemNumber), i]),
  );
}

/** The session or committee a file covers, from the tag in its file name ("2021.05.05.RS.Web_Memo.pdf" -> RS). */
const sessionTag = (d: VoteDocument): string | null =>
  /(?:^|[._\s-])(RS|SS|OM|DS|COW|LUC)(?=[._\s-]|$)/i.exec(d.fileName ?? '')?.[1].toUpperCase() ?? null;
const COMMITTEE_TAGS = new Set(['COW', 'LUC']);
const isCommittee = (d: VoteDocument) => COMMITTEE_TAGS.has(sessionTag(d) ?? '');

/**
 * A meeting titled with two sessions ("Regular Session and Special Session") whose files each name one of them:
 * each session has its own vote document. File names are not trusted otherwise (they are often mislabelled).
 */
function splitsBySession(list: VoteDocument[]): boolean {
  const title = list[0]?.meetingTitle ?? '';
  return /Regular Session/i.test(title) && /Special Session/i.test(title)
    && list.every((d) => ['RS', 'SS'].includes(sessionTag(d) ?? ''));
}

const newest = (pool: VoteDocument[]) => pool.reduce((a, b) => (b.fileId > a.fileId ? b : a));

/**
 * The documents that govern a meeting: its Minutes if posted, else its Memorandum (the newest file of that kind).
 * A Committee of the Whole file never governs when the meeting has a session file. A meeting of two sessions is
 * governed per session.
 */
export function governingDocuments(docs: VoteDocument[]): VoteDocument[] {
  const byMeeting = new Map<number, VoteDocument[]>();
  for (const d of docs) byMeeting.set(d.meetingId, [...(byMeeting.get(d.meetingId) ?? []), d]);
  const out: VoteDocument[] = [];
  for (const list of byMeeting.values()) {
    const council = list.filter((d) => !isCommittee(d));
    const pool = council.length ? council : list;
    const groups = splitsBySession(pool)
      ? [...new Set(pool.map(sessionTag))].map((t) => pool.filter((d) => sessionTag(d) === t))
      : [pool];
    for (const g of groups) out.push(newest(g.some((d) => d.kind === 'minutes') ? g.filter((d) => d.kind === 'minutes') : g));
  }
  return out;
}

/**
 * What to read instead of Minutes that print another meeting's date: the newest Memorandum of the same meeting (and
 * session). Null for a Memorandum, or when the meeting has none.
 */
export function fallbackDocument(doc: VoteDocument, docs: VoteDocument[]): VoteDocument | null {
  if (doc.kind !== 'minutes') return null;
  const meeting = docs.filter((d) => d.meetingId === doc.meetingId);
  const split = splitsBySession(meeting.filter((d) => !isCommittee(d)));
  const pool = meeting.filter((d) => d.kind === 'memorandum' && !isCommittee(d) && (!split || sessionTag(d) === sessionTag(doc)));
  return pool.length ? newest(pool) : null;
}

/**
 * Why a document is not read for this meeting: it has no text (a scanned image), or it prints another meeting's
 * date. Null when it may be read.
 */
export function documentProblem(text: string, meetingDate: string): { kind: string; printedDate?: string } | null {
  if (!text.trim()) return { kind: 'the document has no text (a scanned image)' };
  const printed = printedMeetingDate(text);
  return printed && printed !== meetingDate ? { kind: 'the document prints another meeting date', printedDate: printed } : null;
}

interface CityRun {
  pendingAdded: number;
  rollCallsConfirmed: number;
  votesWritten: number;
  sponsorshipsWritten: number;
  sponsorshipsKept: number;
  packetsRead: number;
  packetsSkipped: number;
  packetSkips: PacketSkip[];
  packetIgnored: Record<IgnoredSponsorLine['reason'], number>;
  exceptions: Record<ExceptionCause, number>;
  /** Set when the control re-parse disagreed: the city is rolled back and nothing else ran. */
  controlFailed: { subject: string; detail: unknown } | null;
  /** County reader only. */
  meetings?: CountyMeetingReport[];
}

/** A sponsor sentence that cannot be tied to an item or a date: raised as sponsor_unresolved, never written. */
export interface SponsorReadProblem { cause: 'sponsor_unresolved' | 'sponsor_disagrees'; subject: string; detail: unknown }

/**
 * Sponsors named in one document's amendment and condition synopses, each tied to the item it was moved on.
 * A sentence with no provable item becomes a no_item problem. Shared by the weekly job and the first load.
 */
export function documentSponsorFindings(
  text: string, rollCalls: MinutesParse['rollCalls'], doc: Pick<VoteDocument, 'kind' | 'url' | 'fileId'>, date: string, savedId: string | null,
): { findings: SponsorFinding[]; problems: SponsorReadProblem[] } {
  const findings: SponsorFinding[] = [];
  const problems: SponsorReadProblem[] = [];
  for (const s of sponsorSentencesWithItems(stripMargin(text), rollCalls, text)) {
    if (!s.itemNumber) {
      problems.push({ cause: 'sponsor_unresolved', subject: `${date} document ${doc.fileId} / ${s.label ?? 'Council Sponsor'} ${sha256Hex(new TextEncoder().encode(s.sentence)).slice(0, 8)}`, detail: { reason: 'no_item', sentence: s.sentence, url: doc.url } });
      continue;
    }
    findings.push({ itemNumber: s.itemNumber, label: s.label, date, sourceKind: doc.kind, sourceDocumentId: savedId, sourceUrl: doc.url, found: s });
  }
  return { findings, problems };
}

/**
 * Findings with the page of their sentence and an amendment's Synopsis, read from the document's own PDF layout
 * (locate.ts). Without a pdfLayout dep, or when the layout cannot be read, the findings are returned unchanged: the
 * two fields are extras, and a failure here never stops a sponsor being written.
 */
export async function withPages<F extends SponsorFinding>(
  deps: { pdfLayout?(bytes: Uint8Array): Promise<PdfLayout> }, bytes: Uint8Array, text: string, findings: F[],
): Promise<F[]> {
  if (!deps.pdfLayout || findings.length === 0) return findings;
  try {
    return locateFindings(await deps.pdfLayout(bytes), text, findings);
  } catch {
    return findings;
  }
}

/**
 * Sponsors a meeting packet names (forms, agenda lines, the condition table, sponsor sentences), each tied to its
 * item. The packet twin of documentSponsorFindings: a sponsor with no provable item is a no_item problem. Two such
 * entries with the same subject (one label and name the packet ties to two items) give one problem.
 * `ignored` is what the packet reader deliberately did not read; it is counted, never raised.
 */
/** The dates an item (and label) was acted on in the record, oldest first; empty when none is known. */
export type ItemDates = (itemNumber: string, label: string | null) => string[];

/**
 * Item dates from the record: the roll calls on that item and label (labels compared without leading zeros; the item
 * itself is its Final passage), else the feed's first action date for the item. Item numbers in the four-digit form.
 */
export function itemDatesFrom(
  rollCalls: { itemNumber: string; question: string; date: string }[], items: { itemNumber: string; firstActionDate: string | null }[],
): ItemDates {
  const label = (q: string | null) => (q === null ? 'Final passage' : q.replace(/ 0*(\d+)$/, ' $1'));
  const byKey = new Map<string, Set<string>>();
  for (const r of rollCalls) {
    const k = `${normaliseItemNumber(r.itemNumber)}|${label(r.question)}`;
    byKey.set(k, (byKey.get(k) ?? new Set<string>()).add(r.date));
  }
  const firstAction = new Map<string, string>();
  for (const it of items) if (it.firstActionDate) firstAction.set(normaliseItemNumber(it.itemNumber), it.firstActionDate);
  return (itemNumber, lbl) => {
    const got = byKey.get(`${normaliseItemNumber(itemNumber)}|${label(lbl)}`);
    if (got?.size) return [...got].sort();
    const fa = firstAction.get(normaliseItemNumber(itemNumber));
    return fa ? [fa] : [];
  };
}

/**
 * A packet's sponsor entries as findings. A form, agenda line or table row is seated on the packet's meeting date. A
 * sponsor sentence may be reprinted from older minutes, so it is seated on its item's own date (`itemDates`) and must
 * seat the same member on the packet's date too; with no item date known it is sponsor_unresolved, never a row.
 */
export function packetSponsorFindings(
  text: string, doc: Pick<PacketDocument, 'url' | 'fileId'>, date: string, savedId: string | null, itemDates: ItemDates = () => [],
): { findings: SponsorFinding[]; problems: SponsorReadProblem[]; ignored: IgnoredSponsorLine[] } {
  const findings: SponsorFinding[] = [];
  const problems = new Map<string, SponsorReadProblem>();
  const read = packetSponsorSentences(text);
  for (const s of read.found) {
    // Own-proven entries of one bill and label that name different members: one disagreement, no finding.
    if (s.itemNumber && s.held === 'names_differ') {
      const subject = sponsorSubject(s.itemNumber, s.label);
      const prior = problems.get(`disagrees|${subject}`);
      if (prior) (prior.detail as { sentences: string[] }).sentences.push(s.sentence);
      else problems.set(`disagrees|${subject}`, { cause: 'sponsor_disagrees', subject, detail: { reason: 'packet_names_differ', sentences: [s.sentence], url: doc.url } });
      continue;
    }
    if (s.itemNumber && s.origin === 'sentence') {
      const dates = itemDates(s.itemNumber, s.label);
      if (!dates.length) {
        const subject = sponsorSubject(s.itemNumber, s.label);
        if (!problems.has(subject)) {
          problems.set(subject, { cause: 'sponsor_unresolved', subject, detail: { reason: 'seating_date_unknown', sentence: s.sentence, url: doc.url, packetDate: date } });
        }
        continue;
      }
      findings.push({
        itemNumber: s.itemNumber, label: s.label, date: dates[0], alsoSeatedOn: [...dates.slice(1), date].filter((d, i, a) => d !== dates[0] && a.indexOf(d) === i),
        documentDate: date, sourceKind: 'packet', sourceDocumentId: savedId, sourceUrl: doc.url, found: s,
      });
      continue;
    }
    if (!s.itemNumber) {
      const subject = `${date} packet ${doc.fileId} / ${s.label ?? 'Council Sponsor'} ${sha256Hex(new TextEncoder().encode(s.sentence)).slice(0, 8)}`;
      if (!problems.has(subject)) {
        problems.set(subject, { cause: 'sponsor_unresolved', subject, detail: { reason: 'no_item', sentence: s.sentence, url: doc.url, ...(s.held ? { held: s.held } : {}) } });
      }
      continue;
    }
    findings.push({ itemNumber: s.itemNumber, label: s.label, date, documentDate: date, sourceKind: 'packet', sourceDocumentId: savedId, sourceUrl: doc.url, found: s });
  }
  return { findings, problems: [...problems.values()], ignored: read.ignored };
}

/**
 * Of the given meeting dates, those a packet could still add a sponsor to: a roll call on an amendment or reasonable
 * condition whose bill has no sponsor row for that label (labels compared without leading zeros, "Amendment 03" =
 * "Amendment 3"), or a roll call whose bill has no item-level sponsor row. Sub-amendments never get a row, so they
 * are left out.
 */
export async function meetingsWantingPackets(db: Queryable, city: CityScope, dates: string[]): Promise<Set<string>> {
  if (!dates.length) return new Set();
  const r = await db.query(
    `SELECT DISTINCT to_char(r.meeting_date, 'YYYY-MM-DD') AS d
     FROM essentials.legislative_roll_calls r
     WHERE r.city_scope = $1 AND r.meeting_date = ANY($2::date[])
       AND (
         (r.question ~ '^(Amendment|Reasonable Condition) [0-9]+$'
          AND NOT EXISTS (
            SELECT 1 FROM essentials.legislative_sponsorships s
            WHERE s.bill_id = r.bill_id
              AND regexp_replace(s.amendment_label, ' 0*([0-9]+)$', ' \\1')
                = regexp_replace(r.question, ' 0*([0-9]+)$', ' \\1')))
         OR NOT EXISTS (
           SELECT 1 FROM essentials.legislative_sponsorships s
           WHERE s.bill_id = r.bill_id AND s.amendment_label IS NULL))`,
    [city, dates],
  );
  return new Set((r.rows as { d: string }[]).map((x) => x.d));
}

/** Sponsors named in the feed's item synopses, seated on the item's first action date. A synopsis with no date is a no_date problem. */
export function feedSponsorFindings(
  items: FeedItem[], itemYear: Map<number, number>, feedDocumentId: Map<number, string>, feedUrl: Map<number, string> = new Map(),
): { findings: SponsorFinding[]; problems: SponsorReadProblem[] } {
  const findings: SponsorFinding[] = [];
  const problems: SponsorReadProblem[] = [];
  for (const it of items) {
    if (!it.synopsis) continue;
    const year = itemYear.get(it.feedId) ?? -1;
    for (const found of itemSponsorSentencesFromSynopsis(it.synopsis)) {
      if (!it.firstActionDate) {
        problems.push({ cause: 'sponsor_unresolved', subject: sponsorSubject(it.itemNumber, null), detail: { reason: 'no_date', sentence: found.sentence } });
        continue;
      }
      findings.push({
        itemNumber: it.itemNumber, label: null, date: it.firstActionDate, sourceKind: 'legislation_feed',
        sourceDocumentId: feedDocumentId.get(year) ?? null, sourceUrl: feedUrl.get(year) ?? null, found,
      });
    }
  }
  return { findings, problems };
}

/** The legislation and meetings feeds for this year and last, or for the given years (the first load reads them all). */
export async function readFeeds(
  city: CityConfig, now: Date, deps: Pick<RefreshDeps, 'fetchJson' | 'fetchFeed'>, years?: number[],
) {
  const year = now.getUTCFullYear();
  const items = new Map<number, FeedItem>();
  const docs = new Map<number, VoteDocument>();
  const packets = new Map<number, PacketDocument>();
  const feeds: { year: number; url: string; bytes: Uint8Array }[] = [];
  /** The feed year each item was read from. The year read last wins when an item is in two (by default that is last year). */
  const itemYear = new Map<number, number>();
  if (city.committeeId === undefined) throw new Error(`cities.json: ${city.slug} has no committeeId (the onboard reader needs one)`);
  for (const y of years ?? [year, year - 1]) {
    const root = `${city.base}/onboard/committees/${city.committeeId}`;
    const url = `${root}/legislation?year=${y};format=json`;
    const got = deps.fetchFeed ? await deps.fetchFeed(url) : null;
    const json = got ? got.json : await deps.fetchJson(url);
    feeds.push({ year: y, url, bytes: got ? got.bytes : new TextEncoder().encode(JSON.stringify(json)) });
    for (const it of parseLegislationFeed(json, city.base)) {
      items.set(it.feedId, it);
      itemYear.set(it.feedId, y);
    }
    const meetings = await deps.fetchJson(`${root}/meetings?year=${y};format=json`);
    for (const d of listVoteDocuments(meetings)) docs.set(d.fileId, d);
    for (const p of listPacketDocuments(meetings)) packets.set(p.fileId, p);
  }
  return { items: [...items.values()], docs: [...docs.values()], packets: [...packets.values()], feeds, itemYear };
}

export interface ControlMeeting { meeting_date: string; doc_id: string; storage_path: string }

/** The confirmed meetings the control may pick from, in a fixed order. */
export async function controlCandidates(db: Queryable, city: CityConfig): Promise<ControlMeeting[]> {
  const cand = await db.query(
    `SELECT DISTINCT to_char(r.meeting_date, 'YYYY-MM-DD') AS meeting_date, d.id AS doc_id, d.storage_path
     FROM essentials.legislative_roll_calls r
     JOIN essentials.local_record_source_documents d ON d.id = r.confirmed_from
     WHERE r.city_scope = $1 AND r.state = 'confirmed'
     ORDER BY 1, 2`,
    [city.scope],
  );
  return cand.rows as ControlMeeting[];
}

/** Re-parse one confirmed meeting from its saved copy and compare with the stored votes. */
async function control(
  db: Queryable, city: CityConfig, runId: string, deps: RefreshDeps, names: NameFile, terms: TermSpan[], items: FeedItem[],
): Promise<{ subject: string; detail: unknown } | null> {
  const cand = await controlCandidates(db, city);
  if (!cand.length) return null;
  const pick = cand[parseInt(sha256Hex(new TextEncoder().encode(runId)).slice(0, 8), 16) % cand.length];
  return controlMeeting(db, city, pick, deps, names, terms, items);
}

/** The control for one meeting: null when its saved copy still gives every stored roll call, as stored. */
export async function controlMeeting(
  db: Queryable, city: CityConfig, pick: ControlMeeting, deps: Pick<RefreshDeps, 'storage' | 'pdfText'>,
  names: NameFile, terms: TermSpan[], items: FeedItem[],
): Promise<{ subject: string; detail: unknown } | null> {
  const date: string = pick.meeting_date;
  const subject = `control ${date} ${pick.doc_id}`;
  const stored = await storedRollCalls(db, `r.confirmed_from = $2::uuid AND r.state = 'confirmed'`, [city.scope, pick.doc_id]);
  let parse: MinutesParse;
  try {
    parse = parseMinutes(await deps.pdfText(await deps.storage.download(pick.storage_path)), date);
  } catch (e) {
    // A saved copy that cannot be read or parsed is a failed control, not a failed run.
    return { subject, detail: { document: pick.doc_id, error: (e as Error).message } };
  }
  // Known items come from the city's bills, not the feed: the feed is read for two years only, and a confirmed
  // meeting can be older than that (the first load confirms back to 2020).
  const bills = await db.query(
    `SELECT DISTINCT number FROM essentials.legislative_bills WHERE jurisdiction = $1 AND number IS NOT NULL`,
    [city.scope],
  );
  const ctx = { ...buildContext(names, terms, items, date), knownItems: new Set<string>(bills.rows.map((b: any) => normaliseItemNumber(String(b.number)))) };
  const problems: string[] = [];
  for (const s of stored.values()) {
    // An owner-checked roll call is stored because the reader could not read it (a tally-only amendment, a vote the
    // minutes misnumber): re-reading the copy cannot reproduce it, so it is no measure of the reader.
    if (s.ownerChecked) continue;
    const rc = parse.rollCalls.find((r) => externalVoteId(city.scope, date, r.itemNumber, r.question) === s.xid);
    if (!rc) { problems.push(`${s.xid}: not found in the saved copy`); continue; }
    const res = checkRollCall(rc, parse, ctx);
    if (!res.ok) { problems.push(`${s.xid}: ${res.cause}: ${res.detail}`); continue; }
    for (const d of differences(s, rc, res.votes)) problems.push(`${s.xid}: ${d}`);
  }
  return problems.length ? { subject, detail: { document: pick.doc_id, problems } } : null;
}

async function runCity(
  db: Queryable, city: CityConfig, runId: string, now: Date, deps: RefreshDeps,
): Promise<CityRun> {
  const run: CityRun = {
    pendingAdded: 0, rollCallsConfirmed: 0, votesWritten: 0, sponsorshipsWritten: 0, sponsorshipsKept: 0,
    packetsRead: 0, packetsSkipped: 0, packetSkips: [], packetIgnored: { nested: 0, no_title: 0, withdrawn: 0, not_applicable: 0 },
    exceptions: zeroCounts(), controlFailed: null,
  };
  /** Record an exception; count it only when it is new (not logged before with the same detail). */
  const raise = async (cause: ExceptionCause, subject: string, detail: unknown) => {
    const seen = await db.query(
      `SELECT detail FROM essentials.local_record_exceptions WHERE city_scope = $1 AND cause = $2 AND subject = $3`,
      [city.scope, cause, subject],
    );
    const known = seen.rows.length > 0 && canon(seen.rows[0].detail) === canon(detail ?? {});
    await recordException(db, city.scope, runId, cause, subject, detail);
    if (!known) run.exceptions[cause]++;
  };

  const { items, docs, packets, feeds, itemYear } = await readFeeds(city, now, deps);
  const names = deps.loadNames(city);
  // A variant naming two members cannot be seated by date: refuse the city before anything is written.
  const sharedNames = sharedVariantsError(names);
  if (sharedNames) throw new Error(sharedNames);
  const terms = await deps.loadTerms(db, city);

  // Control first: a bad control means the reader or the names changed under us, so write nothing.
  run.controlFailed = await control(db, city, runId, deps, names, terms, items);
  if (run.controlFailed) return run;

  // Each feed year's raw JSON is kept as a source document: it is what a feed-read sponsor is proved from.
  const feedDocumentId = new Map<number, string>();
  for (const f of feeds) {
    const saved = await saveDocument(db, deps.storage, {
      city: city.scope, kind: 'legislation_feed', url: f.url, cityFileId: null,
      bytes: f.bytes,
    });
    feedDocumentId.set(f.year, saved.id);
  }
  /** Sponsor sentences read this run, from the feed and from every document read. */
  const findings: SponsorFinding[] = [];

  const count = async () =>
    Number((await db.query(
      `SELECT count(*)::int AS n FROM essentials.legislative_roll_calls WHERE city_scope = $1 AND state = 'pending_minutes'`,
      [city.scope],
    )).rows[0]?.n ?? 0);
  const before = await count();
  await writeFeed(db, city.scope, items);
  run.pendingAdded = (await count()) - before;

  for (const c of feedNumberClashes(items)) {
    await raise('unknown_item', `feed ${c.key} two items`, { reason: 'feed_duplicate_number', itemNumbers: c.itemNumbers, feedIds: c.feedIds });
  }

  // Bill rows made from city headings, for items the feed does not list (read once, after writeFeed). A row is made
  // only for an item with a vote or sponsor this run stores, and never retitled after the run that made it.
  // `feedKnown` holds feed rows; `billItems` every onboard row (an item with a row is one check 4 accepts).
  const billRows = (await db.query(
    `SELECT number, external_id FROM essentials.legislative_bills
     WHERE jurisdiction = $1 AND source = 'onboard' AND number IS NOT NULL`,
    [city.scope],
  )).rows.filter((r: any) => typeof r.number === 'string') as { number: string; external_id: string | null }[];
  const feedKnown: string[] = [
    ...items.map((i) => i.itemNumber),
    ...billRows.filter((r) => !String(r.external_id ?? '').startsWith('onboard-record:')).map((r) => String(r.number)),
  ];
  const billItems: string[] = [...items.map((i) => i.itemNumber), ...billRows.map((r) => String(r.number))];
  const hasBill = (n: string) => billItems.some((b) => sameItem(b, n));
  /** Every heading read this run (vote documents and packets). */
  const seenAll: HeadingSeen[] = [];
  /** Items a stored vote or sponsor needed a row for, by four-digit form: checked for no_title at the end. */
  const neededAll = new Map<string, string>();
  /** Rows this run inserted (stored form): the only record rows the end of the run may retitle. */
  const madeThisRun = new Set<string>();
  /** Insert rows for needed items with no row yet; an existing row is never touched here. */
  const insertRecordBills = async (seen: HeadingSeen[], needed: string[]) => {
    const missing = needed.filter((n) => !hasBill(n));
    for (const n of missing) if (!neededAll.has(normaliseItemNumber(n))) neededAll.set(normaliseItemNumber(n), n);
    if (!missing.length) return;
    for (const bill of pickRecordBills(seen, missing, billItems).bills) {
      const wrote = await writeRecordBills(db, city.scope, [bill]);
      if (wrote.made > 0) madeThisRun.add(bill.itemNumber);
      billItems.push(bill.itemNumber);
    }
  };

  const cutoff = new Date(now.getTime() - REFETCH_DAYS * 86_400_000).toISOString().slice(0, 10);
  const states = await db.query(
    `SELECT DISTINCT to_char(meeting_date, 'YYYY-MM-DD') AS d, state FROM essentials.legislative_roll_calls
     WHERE city_scope = $1 AND (state = 'pending_minutes' OR meeting_date >= $2::date)`,
    [city.scope, cutoff],
  );
  const pendingDates = new Set<string>(states.rows.filter((r: any) => r.state === 'pending_minutes').map((r: any) => r.d));
  const recentConfirmed = new Set<string>(states.rows.filter((r: any) => r.state === 'confirmed').map((r: any) => r.d));
  const known = new Set<string>(
    (await db.query(`SELECT DISTINCT source_url FROM essentials.local_record_source_documents WHERE city_scope = $1`, [city.scope]))
      .rows.map((r: any) => r.source_url),
  );

  // A replaced file stays blocked until a person resolves its file_changed exception: the new copy is current
  // after one run, so without this the next run would read and write it unreviewed.
  const blocked = (
    await db.query(
      `SELECT subject FROM essentials.local_record_exceptions WHERE city_scope = $1 AND cause = 'file_changed' AND status = 'open'`,
      [city.scope],
    )
  ).rows.map((r: any) => String(r.subject));

  const governing = governingDocuments(docs);
  const parsedByDate = new Map<string, MinutesParse[]>();
  /** Dates whose read documents were all formal Minutes (D14 recheck). */
  const minutesDates = new Map<string, string>();
  for (let gi = 0; gi < governing.length; gi++) {
    const doc = governing[gi];
    const d = doc.meetingDate;
    if (blocked.some((subj) => subj.startsWith(`${d} `))) continue;
    const isKnown = known.has(doc.url);
    // New files always; known files while the meeting still has pending votes (a fixed names file can now pass)
    // and for recent confirmed meetings (re-fetch to notice a replaced file).
    if (isKnown && !pendingDates.has(d) && !recentConfirmed.has(d)) continue;

    const bytes = await deps.fetchBytes(doc.url);
    const saved = await saveDocument(db, deps.storage, {
      city: city.scope, kind: doc.kind, url: doc.url, cityFileId: String(doc.fileId), bytes,
    });
    if (isKnown && saved.isNew) {
      await raise('file_changed', `${d} ${doc.url}`, { url: doc.url, kind: doc.kind, newSha256: saved.sha256 });
      continue;
    }
    if (isKnown && !pendingDates.has(d)) continue; // re-fetched, unchanged, nothing waiting

    let parse: MinutesParse;
    let text: string;
    try {
      text = await deps.pdfText(bytes);
      parse = parseMinutes(text, d);
    } catch (e) {
      await raise('unparsed_roll_call', `${d} document ${doc.fileId}`, { url: doc.url, error: (e as Error).message });
      continue;
    }
    // Minutes with no text, or that print another meeting's date, are not read for this date. The meeting's
    // Memorandum is read in their place.
    const problem = documentProblem(text, d);
    if (problem) {
      await raise('unparsed_roll_call', `${d} document ${doc.fileId}`, { ...problem, url: doc.url });
      const fb = fallbackDocument(doc, docs);
      if (fb) {
        governing.splice(gi, 1, fb);
        gi--;
      }
      continue;
    }
    parsedByDate.set(d, [...(parsedByDate.get(d) ?? []), parse]);
    if (doc.kind === 'minutes') minutesDates.set(d, saved.id);
    for (const s of parse.unparsed) {
      await raise('unparsed_roll_call', `${d} ${sha256Hex(new TextEncoder().encode(s)).slice(0, 12)}`, { sentence: s });
    }

    // Sponsors named in this document's amendment and condition synopses, each tied to the item it was moved on.
    const docSponsors = documentSponsorFindings(text, parse.rollCalls, doc, d, saved.id);
    for (const p of docSponsors.problems) await raise(p.cause, p.subject, p.detail);
    findings.push(...(await withPages(deps, bytes, text, docSponsors.findings)));

    // A roll call on an item the feed does not list: when it passes every check with the item proven by a heading
    // here (titled or not), its bill row is made from this document's titled heading before the roll calls are
    // written. A roll call that fails a check makes no row.
    const seen: HeadingSeen[] = minutesHeadings(text).map((heading) => ({ heading, meetingDate: d, documentUrl: doc.url }));
    seenAll.push(...seen);
    const probe = buildContext(names, terms, items, d, [...billItems, ...seen.map((s) => s.heading.itemNumber)]);
    await insertRecordBills(seen, parse.rollCalls.filter((rc) => checkRollCall(rc, parse, probe).ok).map((rc) => rc.itemNumber));

    const ctx = buildContext(names, terms, items, d, billItems);
    const stored = await storedRollCalls(db, `r.meeting_date = $2::date`, [city.scope, d]);
    // One document giving one roll call twice (the 2026-10-14 minutes print "Ordinance 2026-22 be adopted" under
    // Resolution 2026-22 too) cannot say which copy is right: write neither, as the first load does (flagDuplicates).
    const xidCount = new Map<string, number>();
    for (const rc of parse.rollCalls) {
      const k = externalVoteId(city.scope, d, rc.itemNumber, rc.question);
      xidCount.set(k, (xidCount.get(k) ?? 0) + 1);
    }
    const raisedDup = new Set<string>();
    for (const rc of parse.rollCalls) {
      const xid = externalVoteId(city.scope, d, rc.itemNumber, rc.question);
      const subject = `${d} ${rc.itemNumber} ${rc.question}`;
      if ((xidCount.get(xid) ?? 0) > 1) {
        if (!raisedDup.has(xid)) {
          raisedDup.add(xid);
          await raise('unparsed_roll_call', subject, {
            kind: 'duplicate roll call', count: xidCount.get(xid), url: doc.url,
            sentences: parse.rollCalls.filter((r) => externalVoteId(city.scope, d, r.itemNumber, r.question) === xid).map((r) => r.sentence),
          });
        }
        continue;
      }
      const prior = stored.get(xid);
      if (prior?.state === 'confirmed' && prior.confirmedFrom === saved.id) continue;

      const res: CheckResult = checkRollCall(rc, parse, ctx);
      if (!res.ok) {
        // A failed check never replaces a confirmed vote: the stored version stays.
        await raise(res.cause, subject, { detail: res.detail, url: doc.url });
        continue;
      }
      const bill = await findBill(db, city.scope, rc.itemNumber);
      if (bill === 'ambiguous') {
        await raise('unknown_item', subject, { reason: 'ambiguous_bill', detail: `${rc.itemNumber} matches two bill rows`, url: doc.url });
        continue;
      }
      if (!bill) {
        await raise('unknown_item', subject, { detail: `${rc.itemNumber} has no bill row`, url: doc.url });
        continue;
      }
      await writeConfirmed(db, city.scope, rc, res, bill.id, d, saved.id);
      run.rollCallsConfirmed++;
      run.votesWritten += res.votes.length;
      if (prior?.state === 'confirmed') {
        // Confirmed from another document (the Memorandum): this one governs, but say so when it differs.
        const diff = differences(prior, rc, res.votes);
        if (diff.length) {
          await raise('minutes_disagree', subject, { differences: diff, storedFrom: prior.confirmedFrom, newDocument: saved.id });
        }
      }
    }
  }

  // A feed Final the governing document does not hold. Only judged when every governing document of that date was read.
  for (const [d, parses] of parsedByDate) {
    const governingThatDate = governing.filter((g) => g.meetingDate === d).length;
    if (parses.length !== governingThatDate) continue;
    for (const it of items) {
      if (it.final?.date !== d) continue;
      const held = parses.some((p) => p.rollCalls.some((r) => sameItem(r.itemNumber, it.itemNumber) && r.question === 'Final passage'));
      if (!held) {
        await raise('feed_missing_final', `${d} ${it.itemNumber}`, { detail: `the feed has a Final on ${d}; the vote document has no roll call for it` });
      }
    }
  }

  // D14: once the Minutes of a date are read, a roll call on that date still confirmed from a Memorandum is one the
  // Minutes do not contain. Judged only when every governing document of the date is Minutes and all were read.
  for (const [d, parses] of parsedByDate) {
    const governingThatDate = governing.filter((g) => g.meetingDate === d);
    if (parses.length !== governingThatDate.length || !governingThatDate.every((g) => g.kind === 'minutes')) continue;
    const inMinutes = new Set(parses.flatMap((p) => p.rollCalls.map((r) => externalVoteId(city.scope, d, r.itemNumber, r.question))));
    const left = await db.query(
      `SELECT r.external_vote_id, r.question, b.number AS item_number, r.confirmed_from
       FROM essentials.legislative_roll_calls r
       JOIN essentials.legislative_bills b ON b.id = r.bill_id
       JOIN essentials.local_record_source_documents d ON d.id = r.confirmed_from
       WHERE r.city_scope = $1 AND r.meeting_date = $2::date AND r.state = 'confirmed' AND d.kind = 'memorandum'`,
      [city.scope, d],
    );
    for (const r of left.rows as any[]) {
      // One the Minutes do contain stays on the Memorandum only because its check failed; that cause is logged.
      if (inMinutes.has(r.external_vote_id)) continue;
      await raise('minutes_disagree', `${d} ${r.item_number} ${r.question}`, {
        differences: ['missing from the Minutes'], storedFrom: r.confirmed_from, newDocument: minutesDates.get(d) ?? null,
      });
    }
  }

  // A pending Final passage whose date differs from the confirmed Final passage of the same bill: the feed's Final
  // date and the vote document disagree, so the pending row is never promoted. A person must look.
  const stale = await db.query(
    `SELECT b.number, to_char(p.meeting_date, 'YYYY-MM-DD') AS pending_date,
            string_agg(DISTINCT to_char(c.meeting_date, 'YYYY-MM-DD'), ', ') AS confirmed_date
     FROM essentials.legislative_roll_calls p
     JOIN essentials.legislative_roll_calls c
       ON c.city_scope = p.city_scope AND c.bill_id = p.bill_id AND c.question = 'Final passage'
      AND c.state = 'confirmed' AND c.meeting_date <> p.meeting_date
     JOIN essentials.legislative_bills b ON b.id = p.bill_id
     WHERE p.city_scope = $1 AND p.state = 'pending_minutes' AND p.question = 'Final passage'
     GROUP BY b.number, p.meeting_date
     ORDER BY 1, 2`,
    [city.scope],
  );
  for (const r of stale.rows as any[]) {
    await raise('feed_missing_final', `${r.number} Final passage ${r.pending_date}`, {
      detail: `the feed has a Final on ${r.pending_date}; the confirmed Final passage is on ${r.confirmed_date}`,
      feedDate: r.pending_date, confirmedDate: r.confirmed_date,
    });
  }

  // Meeting packets: read only for meetings that still have an amendment, condition or bill with no sponsor, and only
  // when the packet is new or the city updated it since it was saved. They add sponsor findings and nothing else.
  if (deps.fetchPacket && packets.length) {
    const wanted = await meetingsWantingPackets(db, city.scope, [...new Set(packets.map((p) => p.meetingDate))].sort());
    const fetchedAt = new Map<string, Date>(
      ((await db.query(
        `SELECT source_url, max(fetched_at) AS fetched_at FROM essentials.local_record_source_documents
         WHERE city_scope = $1 AND kind = 'packet' GROUP BY source_url`,
        [city.scope],
      )).rows as { source_url: string; fetched_at: Date | string }[]).map((r) => [r.source_url, new Date(r.fetched_at)]),
    );
    // The record's dates for each item and label, read once when the first packet is: packet sentences seat on them.
    let itemDates: ItemDates | null = null;
    const loadItemDates = async (): Promise<ItemDates> => {
      const r = await db.query(
        `SELECT b.number AS item_number, r.question, to_char(r.meeting_date, 'YYYY-MM-DD') AS d
         FROM essentials.legislative_roll_calls r JOIN essentials.legislative_bills b ON b.id = r.bill_id
         WHERE r.city_scope = $1`,
        [city.scope],
      );
      const rows = (r.rows as { item_number?: unknown; question?: unknown; d?: unknown }[])
        .filter((x) => typeof x.item_number === 'string' && typeof x.question === 'string' && typeof x.d === 'string')
        .map((x) => ({ itemNumber: x.item_number as string, question: x.question as string, date: x.d as string }));
      return itemDatesFrom(rows, items);
    };
    const skip = (p: PacketDocument, reason: PacketSkip['reason'], detail: string) => {
      run.packetsSkipped++;
      run.packetSkips.push({ url: p.url, reason, detail });
    };
    for (const p of [...packets].sort((a, b) => a.meetingDate.localeCompare(b.meetingDate) || a.fileId - b.fileId)) {
      const d = p.meetingDate;
      if (!wanted.has(d)) continue;
      if (blocked.some((subj) => subj.startsWith(`${d} `))) continue;
      const saved = fetchedAt.get(p.url);
      if (saved) {
        const updated = cityUpdatedAt(p.updated);
        // An unreadable `updated`, or a saved time that is not a time, never re-downloads a known file.
        if (!updated || Number.isNaN(saved.getTime()) || updated.getTime() <= saved.getTime()) continue;
      }
      let got: PacketFetchResult;
      try {
        got = await deps.fetchPacket(p.url);
      } catch (e) {
        skip(p, 'http', `GET ${p.url} failed: ${(e as Error).message}`);
        continue;
      }
      if (!(got instanceof Uint8Array)) {
        skip(p, got.skipped, got.detail);
        continue;
      }
      let text: string;
      try {
        text = await deps.pdfText(got);
      } catch (e) {
        skip(p, 'no_text', `text extraction failed: ${(e as Error).message}`);
        continue;
      }
      if (!text.trim()) {
        skip(p, 'no_text', 'the packet has no text (a scanned image)');
        continue;
      }
      const doc = await saveDocument(db, deps.storage, {
        city: city.scope, kind: 'packet', url: p.url, cityFileId: String(p.fileId),
        bytes: new TextEncoder().encode(text), contentType: 'text/plain',
      });
      // An unchanged text keeps its saved row; mark it fetched now, or the city's later `updated` would have it
      // downloaded again every week.
      await db.query(`UPDATE essentials.local_record_source_documents SET fetched_at = now() WHERE id = $1::uuid`, [doc.id]);
      run.packetsRead++;
      seenAll.push(...agendaHeadings(text).map((heading) => ({ heading, meetingDate: d, documentUrl: p.url })));
      itemDates ??= await loadItemDates();
      const read = packetSponsorFindings(text, p, d, doc.id, itemDates);
      for (const x of read.ignored) run.packetIgnored[x.reason]++;
      for (const pr of read.problems) await raise(pr.cause, pr.subject, pr.detail);
      findings.push(...(await withPages(deps, got, text, read.findings)));
    }
  }

  // Sponsors named in the feed's item synopses, seated on the item's first action date.
  const feedSponsors = feedSponsorFindings(items, itemYear, feedDocumentId);
  for (const p of feedSponsors.problems) await raise(p.cause, p.subject, p.detail);
  findings.push(...feedSponsors.findings);

  const { sponsorships, problems } = resolveSponsorships(findings, names, terms);
  for (const p of problems) await raise(p.cause, p.subject, p.detail);
  // Sponsored items the feed does not list: titled from every heading read this run, before the sponsors are written.
  await insertRecordBills(seenAll, sponsorships.map((s) => s.itemNumber));
  // Rows made this run take the title of the latest meeting read this run (documents are not read in date order).
  if (madeThisRun.size) {
    const latest = pickRecordBills(seenAll, [...madeThisRun], feedKnown).bills.filter((b) => madeThisRun.has(b.itemNumber));
    if (latest.length) await writeRecordBills(db, city.scope, latest);
  }
  // A needed item still without a row: its headings had no clean title. One steady subject per item.
  for (const [key, n] of [...neededAll].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    if (hasBill(n)) continue;
    const headings = seenAll.filter((s) => sameItem(s.heading.itemNumber, n));
    if (!headings.length || headings.some((s) => s.heading.title)) continue;
    const itemNumber = storedForm(key);
    await raise('unknown_item', `${itemNumber} no title`, {
      reason: 'no_title', itemNumber, urls: [...new Set(headings.map((s) => s.documentUrl))].sort(),
    });
  }
  // A stored sponsor is flagged missing only for a subject read now, and not for one already raised above (its read is unknown).
  const raised = new Set(problems.map((p) => p.subject));
  const subjectsRead = new Set(findings.map((f) => sponsorSubject(f.itemNumber, f.label)).filter((x) => !raised.has(x)));
  // writeSponsorships records its own exceptions; count the ones that are new, as raise() does.
  const SPONSOR_CAUSES = ['sponsor_unresolved', 'sponsor_disagrees', 'unknown_item'];
  const openNow = async () => {
    const r = await db.query(
      `SELECT cause, subject, detail FROM essentials.local_record_exceptions WHERE city_scope = $1 AND cause = ANY($2::text[])`,
      [city.scope, SPONSOR_CAUSES],
    );
    return new Map<string, string>(
      (r.rows as any[]).map((x) => [`${x.cause}\u0000${x.subject}`, canon(x.detail)]),
    );
  };
  const beforeWrite = await openNow();
  const wrote = await writeSponsorships(db, city.scope, runId, sponsorships, { subjectsRead });
  run.sponsorshipsWritten = wrote.written;
  run.sponsorshipsKept = wrote.keptStored;
  for (const [key, detail] of await openNow()) {
    if (beforeWrite.get(key) !== detail) run.exceptions[key.split('\u0000')[0] as ExceptionCause]++;
  }
  return run;
}

/** The Monroe County Council reader (monroeCounty/run.ts) in the job's per-city shape. */
async function runCountyCity(db: Queryable, city: CityConfig, runId: string, now: Date, deps: RefreshDeps): Promise<CityRun> {
  if (!deps.county) throw new Error(`${city.scope}: the ${COUNTY_READER} reader has no download functions`);
  const names = deps.loadNames(city);
  const terms = await deps.loadTerms(db, city);
  const r = await runCounty(
    sqlCountyStore(db, deps.storage, city.scope, runId),
    { scope: city.scope, slug: city.slug, listUrl: city.listUrl, holdFrom: city.holdFrom, holdReason: city.holdReason },
    runId,
    now,
    { ...deps.county, names, terms },
    { only: deps.county.only, rereadScans: deps.county.rereadScans },
  );
  const exceptions = zeroCounts();
  for (const [cause, n] of Object.entries(r.exceptions)) exceptions[cause as ExceptionCause] += n ?? 0;
  return {
    pendingAdded: 0, rollCallsConfirmed: r.rollCallsConfirmed, votesWritten: r.votesWritten, sponsorshipsWritten: 0,
    sponsorshipsKept: 0, packetsRead: 0, packetsSkipped: 0, packetSkips: [],
    packetIgnored: { nested: 0, no_title: 0, withdrawn: 0, not_applicable: 0 }, exceptions, controlFailed: r.controlFailed,
    meetings: r.meetings,
  };
}

/** A board on BoardDocs (boardDocs/run.ts), through the county reader's store and per-meeting report. */
async function runBoardDocsCity(db: Queryable, city: CityConfig, runId: string, now: Date, deps: RefreshDeps): Promise<CityRun> {
  if (!deps.boardDocs) throw new Error(`${city.scope}: the ${BOARDDOCS_READER} reader has no download functions`);
  const bd = city.boardDocs;
  if (!bd) throw new Error(`cities.json: ${city.slug} has no boardDocs block (the ${BOARDDOCS_READER} reader needs one)`);
  const names = deps.loadNames(city);
  const terms = await deps.loadTerms(db, city);
  const r = await runBoardDocs(
    sqlCountyStore(db, deps.storage, city.scope, runId, { sessionPrefix: bd.idPrefix, sessionName: bd.sessionName, source: BOARDDOCS_READER }),
    { scope: city.scope, slug: city.slug, site: bd.site, committeeId: bd.committeeId, fromDate: bd.fromDate, idPrefix: bd.idPrefix, holdFrom: city.holdFrom, holdReason: city.holdReason },
    runId,
    now,
    { ...deps.boardDocs, names, terms },
    { only: deps.boardDocs.only },
  );
  const exceptions = zeroCounts();
  for (const [cause, n] of Object.entries(r.exceptions)) exceptions[cause as ExceptionCause] += n ?? 0;
  return {
    pendingAdded: 0, rollCallsConfirmed: r.rollCallsConfirmed, votesWritten: r.votesWritten, sponsorshipsWritten: 0,
    sponsorshipsKept: 0, packetsRead: 0, packetsSkipped: 0, packetSkips: [],
    packetIgnored: { nested: 0, no_title: 0, withdrawn: 0, not_applicable: 0 }, exceptions, controlFailed: r.controlFailed,
    meetings: r.meetings,
  };
}

/** The Ellettsville IN town council (ellettsville/run.ts), through the county reader's store and per-meeting report. */
async function runEllettsvilleCity(db: Queryable, city: CityConfig, runId: string, now: Date, deps: RefreshDeps): Promise<CityRun> {
  if (!deps.ellettsville) throw new Error(`${city.scope}: the ${ELLETTSVILLE_READER} reader has no download functions`);
  const e = city.ellettsville;
  if (!e || !city.listUrl) throw new Error(`cities.json: ${city.slug} needs listUrl and an ellettsville block (the ${ELLETTSVILLE_READER} reader)`);
  const names = deps.loadNames(city);
  const terms = await deps.loadTerms(db, city);
  const r = await runEllettsville(
    sqlCountyStore(db, deps.storage, city.scope, runId, { sessionPrefix: e.idPrefix, sessionName: e.sessionName, source: ELLETTSVILLE_READER }),
    { scope: city.scope, slug: city.slug, listUrl: city.listUrl, fromDate: e.fromDate, idPrefix: e.idPrefix, holdFrom: city.holdFrom, holdReason: city.holdReason },
    runId,
    now,
    { ...deps.ellettsville, names, terms },
    { only: deps.ellettsville.only, rereadScans: deps.ellettsville.rereadScans },
  );
  const exceptions = zeroCounts();
  for (const [cause, n] of Object.entries(r.exceptions)) exceptions[cause as ExceptionCause] += n ?? 0;
  return {
    pendingAdded: 0, rollCallsConfirmed: r.rollCallsConfirmed, votesWritten: r.votesWritten, sponsorshipsWritten: 0,
    sponsorshipsKept: 0, packetsRead: 0, packetsSkipped: 0, packetSkips: [],
    packetIgnored: { nested: 0, no_title: 0, withdrawn: 0, not_applicable: 0 }, exceptions, controlFailed: r.controlFailed,
    meetings: r.meetings,
  };
}

/** One function per `reader` value in cities.json. A new reader is a new entry here, not a copy of runCity. */
const READERS: Record<string, (db: Queryable, city: CityConfig, runId: string, now: Date, deps: RefreshDeps) => Promise<CityRun>> = {
  onboard: runCity,
  [COUNTY_READER]: runCountyCity,
  [BOARDDOCS_READER]: runBoardDocsCity,
  [ELLETTSVILLE_READER]: runEllettsvilleCity,
};

export async function runLocalRecordRefresh(
  opts: { dryRun: boolean; now?: Date; rereadScans?: boolean },
  deps?: RefreshDeps,
): Promise<RunSummary> {
  const real = deps ?? (await productionDeps());
  // A dry run writes nothing anywhere, the private bucket included; downloads still work.
  let d: RefreshDeps = opts.dryRun ? { ...real, storage: { ...real.storage, upload: async () => undefined, download: (p) => real.storage.download(p) } } : real;
  if (opts.rereadScans && d.county) d = { ...d, county: { ...d.county, rereadScans: true } };
  if (opts.rereadScans && d.ellettsville) d = { ...d, ellettsville: { ...d.ellettsville, rereadScans: true } };
  const now = opts.now ?? new Date();
  const runId = `local-record-${now.toISOString()}`;
  const summary: RunSummary = { runId, cities: [] };
  const failures: string[] = [];

  for (const city of d.loadCities()) {
    if (!city.enabled) continue;
    const reader = READERS[city.reader];
    if (!reader) { failures.push(`${city.scope}: unknown reader "${city.reader}"`); continue; }
    if (city.unverified?.length) { failures.push(`${city.scope}: cities.json lists unverified fields: ${city.unverified.join(', ')}`); continue; }
    let conn: Connection | undefined;
    try {
      conn = await d.connect();
      await conn.query('BEGIN');
      const run = await reader(conn, city, runId, now, d);
      if (run.controlFailed) {
        await conn.query('ROLLBACK');
        // Always new: the rolled-back city wrote nothing, so a control failure must fail the job every time it happens.
        run.exceptions.control_failed++;
        if (!opts.dryRun) {
          // The exception must survive the rollback of the city's work.
          await conn.query('BEGIN');
          await recordException(conn, city.scope, runId, 'control_failed', run.controlFailed.subject, run.controlFailed.detail);
          await conn.query('COMMIT');
        }
      } else {
        await conn.query(opts.dryRun ? 'ROLLBACK' : 'COMMIT');
      }
      summary.cities.push({
        scope: city.scope, pendingAdded: run.pendingAdded, rollCallsConfirmed: run.rollCallsConfirmed,
        votesWritten: run.votesWritten, sponsorshipsWritten: run.sponsorshipsWritten, sponsorshipsKept: run.sponsorshipsKept,
        packetsRead: run.packetsRead, packetsSkipped: run.packetsSkipped, packetSkips: run.packetSkips,
        packetIgnored: run.packetIgnored, exceptions: run.exceptions,
        ...(run.meetings ? { meetings: run.meetings } : {}),
      });
    } catch (e) {
      await conn?.query('ROLLBACK').catch(() => undefined);
      failures.push(`${city.scope}: ${(e as Error).message}`);
    } finally {
      conn?.release();
    }
  }
  if (failures.length) throw new Error(`local-record failed for ${failures.join('; ')}`);
  return summary;
}

/**
 * The scheduled job: fails (non-zero exit) when the run recorded any new exception. `rereadScans` is the
 * local-record-reread-scans job, run by hand after an OCR or reader change: the same run, except that every Monroe
 * County scan already OCR'd is read again whatever its date (monroeCounty/run.ts runCounty).
 */
export async function runLocalRecordJob(deps?: RefreshDeps, opts: { rereadScans?: boolean } = {}): Promise<RunSummary> {
  const dryRun = ['1', 'true', 'yes'].includes((process.env.LOCAL_RECORD_DRY_RUN ?? '').toLowerCase());
  const summary = await runLocalRecordRefresh({ dryRun, rereadScans: opts.rereadScans }, deps);
  const fresh = summary.cities.flatMap((c) =>
    Object.entries(c.exceptions).filter(([, n]) => n > 0).map(([cause, n]) => `${c.scope} ${cause} x${n}`),
  );
  console.info(`[local-record] ${JSON.stringify(summary)}${dryRun ? ' (dry run)' : ''}`);
  if (fresh.length) throw new Error(`local-record recorded new exceptions: ${fresh.join(', ')}`);
  return summary;
}
