/**
 * packets-load.ts — the `--packets` mode of first-load.ts: read the council's meeting packets for sponsors.
 *
 * A dry run reads every packet from WINDOW_START to today whose meeting can still gain a sponsor, resolves its sponsor
 * lines together with everything the vote documents and the feed say, and keeps only the rows whose subject has
 * nothing stored (asked of the public API, so no database is opened). It writes packet-sponsorships.json (with a
 * hash), packet-spotcheck.json and .html (a small fixed-seed draw, at least one pick per year), and packet-report.md.
 *
 * `--apply --packets` writes only those sponsorships, behind the same hash and a fully "match" spot check. A subject
 * the database holds by then is skipped and counted. Besides those rows it records only the run's sponsor exceptions.
 * It never writes roll calls or votes, and never changes a stored row.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { NameFile } from '../../src/lib/localRecord/names.js';
import type { PacketDocument } from '../../src/lib/localRecord/onboard/feed.js';
import type { IgnoredSponsorLine, PacketSponsorSentence } from '../../src/lib/localRecord/onboard/packets.js';
import { itemDatesFrom, packetSponsorFindings, type CityConfig, type PacketSkip } from '../../src/lib/localRecord/refresh.js';
import { resolveSponsorships, sponsorSubject, type SponsorFinding, type Sponsorship } from '../../src/lib/localRecord/sponsorships.js';
import { saveDocument, sha256Hex } from '../../src/lib/localRecord/store.js';
import { recordException, writeSponsorships } from '../../src/lib/localRecord/write.js';
import type { ExceptionCause } from '../../src/lib/localRecord/types.js';
import {
  WINDOW_START, compareSponsors, normaliseItemNumber, prng, readCity, readJson, sponsorKey, sponsorRowOut, termsFromRoster,
  type CheckedOwnerCheck, type FirstLoadDeps, type FirstLoadResult, type FoundException, type InventoryRoster,
  type InventorySponsorRow, type Read, type ReaderRollCall, type SponsorComparison, type SponsorDiff, type SponsorRowOut,
} from './first-load.js';

export const DEFAULT_API = 'https://accounts-api.empowered.vote';
const PACKET_SPOT_COUNT = 15;

// ---- what is stored ------------------------------------------------------------------------------------------------

/**
 * Every sponsor subject stored for these members, read from the public route
 * `GET /api/essentials/politicians/:id/council-sponsorships` (newest first, at most 200 a page). Read-only.
 * Checked 2026-11-28: `number` prints as the record does ("Ord 2026-22") and `amendment_label` as "Amendment 01".
 */
export async function storedSubjects(
  api: string, politicianIds: string[], fetchJson: FirstLoadDeps['fetchJson'],
): Promise<Set<string>> {
  const out = new Set<string>();
  const root = api.replace(/\/+$/, '');
  for (const id of politicianIds) {
    for (let offset = 0; ;) {
      const url = `${root}/api/essentials/politicians/${encodeURIComponent(id)}/council-sponsorships?limit=200&offset=${offset}`;
      const page = (await fetchJson(url)) as { total?: unknown; items?: unknown } | null;
      if (!page || !Array.isArray(page.items) || typeof page.total !== 'number') throw new Error(`${url} did not answer { total, items }`);
      for (const it of page.items as { number: string; amendment_label: string | null }[]) {
        out.add(sponsorSubject(it.number, it.amendment_label ?? null));
      }
      offset += page.items.length;
      if (!page.items.length || offset >= page.total) break;
    }
  }
  return out;
}

/** One form for comparing subjects: four-digit item years ("Ord 21-03" = "Ord 2021-03"), labels without leading zeros. */
const subjectKey = (subject: string): string => {
  const at = subject.indexOf(' / ');
  const item = normaliseItemNumber(at < 0 ? subject : subject.slice(0, at));
  return at < 0 ? item : `${item} / ${subject.slice(at + 3).replace(/ 0*(\d+)$/, ' $1')}`;
};

/** The item-number forms a bill may be stored under: as read, four-digit year, two-digit year. */
const itemNumberForms = (n: string): string[] =>
  [...new Set([n, normaliseItemNumber(n), n.replace(/^(Ord|Res|App Ord) 20(\d{2})-(\d+)$/, '$1 $2-$3')])];

// ---- which meetings ------------------------------------------------------------------------------------------------

const LABELLED = /^(Amendment|Reasonable Condition) \d+$/;

/**
 * The meetings whose packet can still add a sponsor (the weekly job's rule, worked out from the read instead of the
 * database): a roll call on an amendment or reasonable condition with no resolved sponsor for that label, or a
 * confirmed roll call whose item has no item-level sponsor. Plus the meetings the owner's sponsor checks name.
 */
export function packetMeetings(reader: ReaderRollCall[], sponsorships: Sponsorship[], extraDates: string[]): Set<string> {
  const have = new Set(sponsorships.map((s) => subjectKey(sponsorSubject(s.itemNumber, s.label))));
  const out = new Set(extraDates);
  for (const r of reader) {
    if (LABELLED.test(r.question) && !have.has(subjectKey(sponsorSubject(r.itemNumber, r.question)))) out.add(r.date);
    if (r.status === 'confirmed' && !have.has(subjectKey(r.itemNumber))) out.add(r.date);
  }
  return out;
}

// ---- spot check ------------------------------------------------------------------------------------------------------

/**
 * A row to write, with the meeting date of its governing source document (packet, vote document or feed), the
 * item's vote dates in the record ("" when none is known), and, for a packet row, where in the packet it was read.
 */
export type PacketRowOut = SponsorRowOut & { date: string; voteDate: string; origin: PacketSponsorSentence['origin'] | null };

/**
 * Rows the owner checks by hand besides the spot check: (i) every row read from a sponsor sentence (text a packet may
 * reprint from older minutes); (ii) every row on "Ord N" when "App Ord N" is also in the record (`recordItems`), where
 * the two are easy to confuse.
 */
export function handCheckList(rows: PacketRowOut[], recordItems: Iterable<string>): { sentences: PacketRowOut[]; appOrdTwins: PacketRowOut[] } {
  const items = new Set([...recordItems].map(normaliseItemNumber));
  return {
    sentences: rows.filter((r) => r.sourceKind === 'packet' && r.origin === 'sentence'),
    appOrdTwins: rows.filter((r) => /^Ord /.test(r.itemNumber) && items.has(normaliseItemNumber(`App ${r.itemNumber}`))),
  };
}

/**
 * Up to `n` rows chosen by the seed, with at least one from every year that has rows (so a year can exceed `n` only
 * when there are more years than `n`). `years` maps a row's subject to its year. Input order does not matter.
 */
export function drawPacketSpotCheck(pool: SponsorRowOut[], years: Map<string, string>, seed: number, n = PACKET_SPOT_COUNT): SponsorRowOut[] {
  const byKey = (a: SponsorRowOut, b: SponsorRowOut) => (sponsorKey(a) < sponsorKey(b) ? -1 : sponsorKey(a) > sponsorKey(b) ? 1 : 0);
  const sorted = [...pool].sort(byKey);
  const rand = prng(seed);
  const yearOf = (r: SponsorRowOut) => years.get(r.subject) ?? '';
  const picked = new Set<number>();
  for (const y of [...new Set(sorted.map(yearOf))].sort()) {
    const idx = sorted.map((r, i) => (yearOf(r) === y ? i : -1)).filter((i) => i >= 0);
    picked.add(idx[Math.floor(rand() * idx.length)]);
  }
  const rest = sorted.map((_, i) => i).filter((i) => !picked.has(i));
  for (let i = 0; picked.size < n && i < rest.length; i++) {
    const j = i + Math.floor(rand() * (rest.length - i));
    [rest[i], rest[j]] = [rest[j], rest[i]];
    picked.add(rest[i]);
  }
  return [...picked].map((i) => sorted[i]).sort(byKey);
}

export interface PacketSpotCheckFile {
  seed: number;
  /** verdict: is this member the sponsor the file names? billVerdict: is it the bill (and label) the file names? */
  picks: {
    subject: string; member: string; role: string; sentence: string; documentUrl: string; date: string; voteDate: string;
    verdict: string; billVerdict: string;
  }[];
}
const packetPick = (r: PacketRowOut, verdict = '', billVerdict = ''): PacketSpotCheckFile['picks'][number] => ({
  subject: r.subject, member: r.nameAsPrinted, role: r.role, sentence: r.sentence, documentUrl: r.documentUrl, date: r.date,
  voteDate: r.voteDate, verdict, billVerdict,
});
const packetPickKey = (p: PacketSpotCheckFile['picks'][number]) => `${p.subject}|${p.member}|${p.role}|${p.sentence}|${p.documentUrl}|${p.date}`;

/** A fingerprint of the rows to write, so --apply writes the rows that were reviewed in the dry run. */
export const packetHash = (rows: PacketRowOut[]): string => sha256Hex(new TextEncoder().encode(JSON.stringify(rows)));

// ---- owner checks ----------------------------------------------------------------------------------------------------

/**
 * Wording the owner's sponsor checks (owner-checks.json, about: 'sponsors') use for an item that has no place in the
 * sponsorships table (P3: a nested amendment, a paragraph, a withdrawal or a written commitment). Taken verbatim from
 * those notes on 2026-11-28: "This kind of item (nested amendment, paragraph, withdrawal or written commitment) has no
 * place in the sponsorships table." Matched case-insensitively; either phrase is enough.
 */
export const KEPT_OUT_PHRASES = ['has no place in the sponsorships table', 'nested amendment, paragraph, withdrawal or written commitment'];

export interface OwnerCheckOutcome { inventoryId: string; result: 'closed' | 'kept out (P3)' | 'open'; reason: string }

const describeDiff = (d: SponsorDiff): string =>
  `${d.subject}: ${d.group === 'missed' ? 'no sponsor read' : d.group === 'different' ? `different members (reader ${(d.reader ?? []).join(', ')})` : 'not in the inventory'}`
  + `; inventory ${d.inventory.join(', ') || '(none)'}${d.cause ? `; reader exception: ${d.cause}` : ''}${d.note ? `; ${d.note}` : ''}`;

/**
 * Each owner sponsor check against the comparison without packets (`before`) and with them (`after`): kept out when
 * the owner's note says the item has no place in the table; closed when the inventory row no longer differs; open
 * otherwise, with what still differs. A row that differed in neither comparison stays open: it needs a look by hand.
 */
export function ownerCheckResolution(checks: CheckedOwnerCheck[], before: SponsorComparison, after: SponsorComparison): OwnerCheckOutcome[] {
  const differs = (cmp: SponsorComparison, id: string) => cmp.diffs.filter((d) => d.group !== 'extra' && d.inventoryId === id);
  return checks.filter((c) => c.about === 'sponsors').map((c) => {
    const note = (c.ownerNote ?? '').toLowerCase();
    if (KEPT_OUT_PHRASES.some((p) => note.includes(p))) {
      return { inventoryId: c.inventoryId, result: 'kept out (P3)', reason: 'the owner note says this kind of item (nested amendment, paragraph, withdrawal or written commitment) has no place in the sponsorships table' };
    }
    const was = differs(before, c.inventoryId);
    const now = differs(after, c.inventoryId);
    if (now.length) return { inventoryId: c.inventoryId, result: 'open', reason: now.map(describeDiff).join(' | ') };
    if (!was.length) return { inventoryId: c.inventoryId, result: 'open', reason: 'the inventory row differs neither before nor after the packets; check it by hand' };
    return { inventoryId: c.inventoryId, result: 'closed', reason: `the reader now agrees with the inventory (${was.map((d) => d.subject).join(', ')})` };
  });
}

// ---- the run ---------------------------------------------------------------------------------------------------------

export interface PacketRunContext {
  out: string; apply: boolean; api: string; seed?: number; now: Date;
  city: CityConfig; names: NameFile; roster: InventoryRoster; ownerChecks: CheckedOwnerCheck[]; sponsorRows: InventorySponsorRow[];
}

interface YearStats { listed: number; wanted: number; read: number; skipped: number; lines: number; rows: number; exceptions: number }

export async function runPackets(ctx: PacketRunContext, deps: FirstLoadDeps): Promise<FirstLoadResult> {
  const { out, city, names, roster, now } = ctx;
  const rowsPath = path.join(out, 'packet-sponsorships.json');
  const spotPath = path.join(out, 'packet-spotcheck.json');
  if (ctx.apply) {
    const missing: string[] = [];
    if (!existsSync(rowsPath)) missing.push('packet-sponsorships.json is missing: run a dry run with --packets and review the rows first.');
    if (!existsSync(spotPath)) missing.push('packet-spotcheck.json is missing: run a dry run with --packets and have the picks checked first.');
    if (missing.length) return { refused: missing };
  }
  if (!deps.fetchPacket) throw new Error('--packets needs a packet downloader (fetchPacket)');

  const read = await readCity(city, names, roster, now, deps);
  const { terms } = termsFromRoster(roster, names);
  const before = resolveSponsorships(read.sponsorFindings, names, terms);
  const beforeProblems = [...read.sponsorProblems, ...before.problems.map((p) => ({ cause: p.cause as ExceptionCause, subject: p.subject, detail: p.detail }))];
  const beforeCmp = compareSponsors(before.sponsorships, beforeProblems, ctx.sponsorRows, roster, names);

  // Which packets: every meeting in the window whose packet can still add a sponsor.
  const today = now.toISOString().slice(0, 10);
  const sponsorChecks = ctx.ownerChecks.filter((c) => c.about === 'sponsors');
  const wanted = packetMeetings(read.reader, before.sponsorships, sponsorChecks.map((c) => c.date));
  const inWindow = read.packets.filter((p) => p.meetingDate >= WINDOW_START && p.meetingDate <= today)
    .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate) || a.fileId - b.fileId);
  const stats = new Map<string, YearStats>();
  const yearStats = (date: string) => {
    const y = date.slice(0, 4);
    if (!stats.has(y)) stats.set(y, { listed: 0, wanted: 0, read: 0, skipped: 0, lines: 0, rows: 0, exceptions: 0 });
    return stats.get(y) as YearStats;
  };
  const skips: (PacketSkip & { date: string })[] = [];
  const ignored: Record<IgnoredSponsorLine['reason'], number> = { nested: 0, no_title: 0, withdrawn: 0, not_applicable: 0 };
  const packetFindings: SponsorFinding[] = [];
  const packetProblems: FoundException[] = [];
  // A packet sentence (reprinted minutes) is seated on its item's own date: a roll call of the record, else the feed.
  const itemDates = itemDatesFrom(read.reader, read.items);
  /** The text of every packet read, kept for --apply (saved as text, never as PDF bytes). */
  const texts = new Map<string, { doc: PacketDocument; text: string }>();
  for (const p of inWindow) {
    const ys = yearStats(p.meetingDate);
    ys.listed++;
    if (!wanted.has(p.meetingDate)) continue;
    ys.wanted++;
    const skip = (reason: PacketSkip['reason'], detail: string) => { ys.skipped++; skips.push({ url: p.url, reason, detail, date: p.meetingDate }); };
    let got: Awaited<ReturnType<NonNullable<FirstLoadDeps['fetchPacket']>>>;
    try {
      got = await deps.fetchPacket(p.url);
    } catch (e) {
      skip('http', `GET ${p.url} failed: ${(e as Error).message}`);
      continue;
    }
    if (!(got instanceof Uint8Array)) { skip(got.skipped, got.detail); continue; }
    let text: string;
    try {
      text = await deps.pdfText(got);
    } catch (e) {
      skip('no_text', `text extraction failed: ${(e as Error).message}`);
      continue;
    }
    if (!text.trim()) { skip('no_text', 'the packet has no text (a scanned image)'); continue; }
    ys.read++;
    texts.set(p.url, { doc: p, text });
    const got2 = packetSponsorFindings(text, p, p.meetingDate, null, itemDates);
    for (const x of got2.ignored) ignored[x.reason]++;
    ys.lines += got2.findings.length;
    ys.exceptions += got2.problems.length;
    packetFindings.push(...got2.findings);
    packetProblems.push(...got2.problems);
  }

  // Everything resolved together: a packet never governs when another source names the subject.
  const allFindings = [...read.sponsorFindings, ...packetFindings];
  const after = resolveSponsorships(allFindings, names, terms);
  const afterProblems: FoundException[] = [
    ...read.sponsorProblems, ...packetProblems,
    ...after.problems.map((p) => ({ cause: p.cause as ExceptionCause, subject: p.subject, detail: p.detail })),
  ];
  const afterCmp = compareSponsors(after.sponsorships, afterProblems, ctx.sponsorRows, roster, names);
  // Compared in one form: a disagreement is named as its governing source prints the item ("Ord 21-06"), the packet
  // may print "Ord 2021-06".
  const packetSubjects = new Set(packetFindings.map((f) => subjectKey(sponsorSubject(f.itemNumber, f.label))));
  // Exceptions on subjects a packet names, counted in the packet's meeting year.
  const packetDate = new Map(packetFindings.map((f) => [subjectKey(sponsorSubject(f.itemNumber, f.label)), f.documentDate ?? f.date]));
  const resolveExceptions = after.problems.filter((p) => packetSubjects.has(subjectKey(p.subject)));
  /** The packet run's exceptions: the report lists them, and --apply records them as the weekly job does. */
  const runExceptions: FoundException[] = [
    ...packetProblems, ...resolveExceptions.map((p) => ({ cause: p.cause as ExceptionCause, subject: p.subject, detail: p.detail })),
  ];
  for (const p of resolveExceptions) yearStats(packetDate.get(subjectKey(p.subject)) as string).exceptions++;

  // What is stored: the public API, so the dry run never opens the database.
  const stored = new Set([...await storedSubjects(
    ctx.api, names.members.map((m) => m.politicianId).filter((x): x is string => !!x), deps.fetchApi ?? deps.fetchJson,
  )].map(subjectKey));
  const findingOf = (sp: Sponsorship): SponsorFinding | undefined => allFindings.find((f) =>
    f.itemNumber === sp.itemNumber && f.label === sp.label && f.sourceKind === sp.sourceKind && f.found.sentence === sp.sentence
    && (f.sourceUrl ?? null) === (sp.sourceUrl ?? null));
  /** The governing document's meeting date: for a packet, the packet's (a packet sentence is seated on its item's). */
  const dateOf = (f: SponsorFinding | undefined): string => f?.documentDate ?? f?.date ?? '';
  // A subject a packet disputes (two own-proven forms naming different members) gets no row from any source in this
  // run, in the dry run's rows and so in apply, which writes before it records exceptions.
  const disputed = new Set(packetProblems.filter((p) => p.cause === 'sponsor_disagrees').map((p) => subjectKey(p.subject)));
  const toWrite = after.sponsorships.filter((sp) => {
    const key = subjectKey(sponsorSubject(sp.itemNumber, sp.label));
    return !stored.has(key) && !disputed.has(key);
  });
  const rows: PacketRowOut[] = toWrite.map((sp) => {
    const f = findingOf(sp);
    const origin = sp.sourceKind === 'packet' ? ((f?.found as PacketSponsorSentence | undefined)?.origin ?? null) : null;
    return { ...sponsorRowOut(sp), date: dateOf(f), voteDate: itemDates(sp.itemNumber, sp.label).join(', '), origin };
  })
    .sort((a, b) => (sponsorKey(a) < sponsorKey(b) ? -1 : sponsorKey(a) > sponsorKey(b) ? 1 : 0));
  for (const r of rows) yearStats(r.date).rows++;
  const hash = packetHash(rows);
  const years = new Map(rows.map((r) => [r.subject, r.date.slice(0, 4)]));
  const prior: PacketSpotCheckFile | null = existsSync(spotPath) ? readJson(spotPath) : null;
  const seed = ctx.apply ? (prior as PacketSpotCheckFile).seed : ctx.seed ?? prior?.seed ?? Math.floor(Math.random() * 2 ** 31);
  const fresh: PacketSpotCheckFile = {
    seed, picks: (drawPacketSpotCheck(rows, years, seed) as PacketRowOut[]).map((r) => packetPick(r)),
  };

  if (!ctx.apply) {
    const keep = new Map((prior?.seed === seed ? prior.picks : []).map((p) => [packetPickKey(p), p]));
    const spot: PacketSpotCheckFile = {
      seed, picks: fresh.picks.map((p) => ({ ...p, verdict: keep.get(packetPickKey(p))?.verdict ?? '', billVerdict: keep.get(packetPickKey(p))?.billVerdict ?? '' })),
    };
    mkdirSync(out, { recursive: true });
    writeFileSync(rowsPath, JSON.stringify({ city: city.scope, from: WINDOW_START, hash, sponsorships: rows }, null, 1));
    writeFileSync(spotPath, JSON.stringify(spot, null, 1));
    writeFileSync(path.join(out, 'packet-spotcheck.html'), spotCheckHtml(spot, rows, names));
    const resolution = ownerCheckResolution(sponsorChecks, beforeCmp, afterCmp);
    const reportPath = path.join(out, 'packet-report.md');
    const recordItems = [...read.items.map((i) => i.itemNumber), ...read.reader.map((r) => r.itemNumber)];
    writeFileSync(reportPath, reportMd({
      stats, skips, ignored, resolution, rows, stored: stored.size,
      exceptions: runExceptions, handCheck: handCheckList(rows, recordItems),
    }));
    return { summaryPath: reportPath };
  }

  const refused = packetGateBlockers(prior as PacketSpotCheckFile, fresh, (readJson(rowsPath) as { hash?: string }).hash ?? null, hash);
  if (refused.length) return { refused };
  if (!deps.connect || !deps.storage) throw new Error('--apply --packets needs a database connection and storage');
  // An exception on a subject that is stored by now is not recorded: the owner may have settled it, and recording it
  // again would reopen it. The report above still lists it. A packet-file subject (a no_item line) is never stored.
  const toRecord = runExceptions.filter((e) => !stored.has(subjectKey(e.subject)));
  return { packetsApplied: await applyPackets(city, read, texts, toWrite, toRecord, deps, now) };
}

/** Everything that stops --apply --packets. Same wording style as the sponsor gate in first-load.ts. */
function packetGateBlockers(prior: PacketSpotCheckFile, fresh: PacketSpotCheckFile, savedHash: string | null, hash: string): string[] {
  const out: string[] = [];
  if (savedHash !== hash) out.push('packet-sponsorships.json changed since the dry run (the rows to write are not the ones reviewed): run a dry run with --packets again.');
  const draw = (f: PacketSpotCheckFile) => f.picks.map(packetPickKey).join('\n');
  if (prior.seed !== fresh.seed || draw(prior) !== draw(fresh)) out.push('packet-spotcheck.json does not match a fresh draw from its seed: run a dry run with --packets again.');
  const blank = prior.picks.filter((p) => !(p.verdict ?? '').trim()).length;
  if (blank) out.push(`${blank} packet spot-check verdict(s) are blank.`);
  const bad = prior.picks.filter((p) => (p.verdict ?? '').trim() && (p.verdict ?? '').trim() !== 'match').length;
  if (bad) out.push(`packet spot check: ${bad} verdict(s) are not "match".`);
  const blankBill = prior.picks.filter((p) => !(p.billVerdict ?? '').trim()).length;
  if (blankBill) out.push(`${blankBill} packet spot-check bill verdict(s) are blank.`);
  const badBill = prior.picks.filter((p) => (p.billVerdict ?? '').trim() && (p.billVerdict ?? '').trim() !== 'match').length;
  if (badBill) out.push(`packet spot check: ${badBill} bill verdict(s) are not "match".`);
  return out;
}

// ---- --apply --packets -------------------------------------------------------------------------------------------------

async function applyPackets(
  city: CityConfig, read: Read, texts: Map<string, { doc: PacketDocument; text: string }>, rows: Sponsorship[],
  exceptions: FoundException[], deps: FirstLoadDeps, now: Date,
): Promise<NonNullable<FirstLoadResult['packetsApplied']>> {
  const runId = `local-record-first-load-packets-${now.toISOString()}`;
  const storage = deps.storage as NonNullable<FirstLoadDeps['storage']>;
  const db = await (deps.connect as NonNullable<FirstLoadDeps['connect']>)();
  const done = { sponsorshipsWritten: 0, skippedStored: 0, documentsSaved: 0, unknownItems: 0, dropped: 0, keptStored: 0, exceptions: 0 };
  try {
    await db.query('BEGIN');
    const docId = new Map<string, string>();
    /** Save the document a row was read from, once: the packet as text, the vote document or the feed as served. */
    const saveSource = async (url: string, kind: Sponsorship['sourceKind']): Promise<string | null> => {
      if (docId.has(url)) return docId.get(url) as string;
      let saved: { id: string } | null = null;
      if (kind === 'packet') {
        const t = texts.get(url);
        if (t) saved = await saveDocument(db, storage, { city: city.scope, kind: 'packet', url, cityFileId: String(t.doc.fileId), bytes: new TextEncoder().encode(t.text), contentType: 'text/plain' });
      } else if (kind === 'legislation_feed') {
        const f = read.feeds.find((x) => x.url === url);
        if (f) saved = await saveDocument(db, storage, { city: city.scope, kind: 'legislation_feed', url, cityFileId: null, bytes: f.bytes });
      } else {
        const d = read.documents.find((x) => x.doc.url === url);
        const listed = d?.doc ?? read.feedDocs.find((x) => x.url === url);
        if (listed) {
          saved = await saveDocument(db, storage, { city: city.scope, kind: listed.kind, url, cityFileId: String(listed.fileId), bytes: d?.bytes ?? await deps.fetchBytes(url) });
        }
      }
      if (!saved) return null;
      docId.set(url, saved.id);
      done.documentsSaved++;
      return saved.id;
    };
    const bySubject = new Map<string, Sponsorship[]>();
    for (const r of rows) {
      const s = sponsorSubject(r.itemNumber, r.label);
      bySubject.set(s, [...(bySubject.get(s) ?? []), r]);
    }
    const writeNow: Sponsorship[] = [];
    for (const [, group] of bySubject) {
      const { itemNumber, label } = group[0];
      const held = await db.query(
        `SELECT 1 FROM essentials.legislative_sponsorships s JOIN essentials.legislative_bills b ON b.id = s.bill_id
         WHERE b.jurisdiction = $1 AND b.number = ANY($2::text[])
           AND regexp_replace(coalesce(s.amendment_label, ''), ' 0*([0-9]+)$', ' \\1') = regexp_replace(coalesce($3, ''), ' 0*([0-9]+)$', ' \\1')
         LIMIT 1`,
        [city.scope, itemNumberForms(itemNumber), label],
      );
      // Stored since the dry run: an existing row is never changed.
      if (held.rows.length) { done.skippedStored += group.length; continue; }
      for (const r of group) {
        const id = r.sourceUrl ? await saveSource(r.sourceUrl, r.sourceKind) : null;
        writeNow.push({ ...r, sourceDocumentId: id });
      }
    }
    if (writeNow.length) {
      const subjectsRead = new Set(writeNow.map((r) => sponsorSubject(r.itemNumber, r.label)));
      const w = await writeSponsorships(db, city.scope, runId, writeNow, { subjectsRead });
      done.sponsorshipsWritten = w.written;
      done.unknownItems = w.unknownItems;
      done.dropped = w.dropped;
      done.keptStored = w.keptStored;
    }
    // The sponsor exceptions of this run (no_item lines, disagreements, names that do not resolve), with the same
    // subjects and details packet-report.md lists. unknown_item is recorded by writeSponsorships itself.
    for (const e of exceptions) {
      await recordException(db, city.scope, runId, e.cause, e.subject, e.detail);
      done.exceptions++;
    }
    await db.query('COMMIT');
  } catch (e) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw e;
  } finally {
    db.release();
  }
  return done;
}

// ---- files for the owner -----------------------------------------------------------------------------------------------

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function spotCheckHtml(spot: PacketSpotCheckFile, rows: PacketRowOut[], names: NameFile): string {
  const nameOf = (id: string): string => {
    const m = names.members.find((x) => x.politicianId === id) as (NameFile['members'][number] & { name?: string }) | undefined;
    return m ? (typeof m.name === 'string' ? m.name : m.variants[0]) : id;
  };
  const idOf = new Map(rows.map((r) => [`${r.subject}|${r.nameAsPrinted}|${r.role}`, r.politicianId]));
  const body = spot.picks.map((p, i) => {
    const [item, label] = p.subject.split(' / ');
    return `<tr><td>${i + 1}</td><td>${esc(nameOf(idOf.get(`${p.subject}|${p.member}|${p.role}`) ?? p.member))}</td><td>${esc(item)}</td><td>${esc(label ?? '(the item itself)')}</td>`
      + `<td>${esc(p.date)}</td><td>${esc(p.voteDate || 'not known')}</td><td><q>${esc(p.sentence)}</q></td>`
      + `<td><a href="${esc(p.documentUrl)}">Open the city's file</a></td><td></td><td></td></tr>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Packet spot check</title>
<style>
body { font: 16px/1.5 system-ui, sans-serif; margin: 16px; color: #1a1a1a; background: #fff; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; vertical-align: top; }
th { background: #f2f2f2; }
</style>
</head>
<body>
<h1>Does the linked file say this member sponsored this item?</h1>
<p>Open each file and find the quoted line. Check two things for each pick, in <code>packet-spotcheck.json</code>:</p>
<ul>
<li><strong>Name correct?</strong> Write <strong>match</strong> in <code>verdict</code> when the file says this member sponsored it.</li>
<li><strong>Bill correct?</strong> Write <strong>match</strong> in <code>billVerdict</code> when the line belongs to this item and label
(not another bill printed nearby, and not "App Ord" for "Ord").</li>
</ul>
<p>Write what you found otherwise. "Meeting" is the packet's meeting; "Vote date" is when the record shows the item voted on.
Seed ${spot.seed}, ${spot.picks.length} picks.</p>
<table>
<thead><tr><th>#</th><th>Member</th><th>Item</th><th>Label</th><th>Meeting</th><th>Vote date</th><th>Quoted line</th><th>File</th><th>Name correct?</th><th>Bill correct?</th></tr></thead>
<tbody>
${body}
</tbody>
</table>
</body>
</html>
`;
}

function reportMd(r: {
  stats: Map<string, YearStats>; skips: (PacketSkip & { date: string })[]; ignored: Record<IgnoredSponsorLine['reason'], number>;
  resolution: OwnerCheckOutcome[]; rows: PacketRowOut[]; stored: number; exceptions: FoundException[];
  handCheck: ReturnType<typeof handCheckList>;
}): string {
  const years = [...r.stats.keys()].sort();
  const sum = (k: keyof YearStats) => years.reduce((n, y) => n + (r.stats.get(y) as YearStats)[k], 0);
  const notPacket = r.rows.filter((x) => x.sourceKind !== 'packet');
  const count = (res: OwnerCheckOutcome['result']) => r.resolution.filter((x) => x.result === res).length;
  const line = (x: PacketRowOut) =>
    `- ${x.subject}: ${x.nameAsPrinted} (${x.sourceKind}${x.origin ? ` ${x.origin}` : ''}, packet ${x.date}, vote ${x.voteDate || 'not known'}) "${x.sentence}" ${x.documentUrl}`;
  return [
    '# Council packets: sponsors', '',
    `Packets from ${WINDOW_START} to today. A packet is read only when its meeting can still gain a sponsor. `
    + `Rows to write: ${r.rows.length} (subjects with nothing stored; ${r.stored} subjects are stored now). Nothing was written to the database or storage.`, '',
    '## By meeting year', '',
    '| Year | Listed | For a meeting that can gain a sponsor | Read | Skipped | Sponsor lines | Rows to write | Exceptions |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
    ...years.map((y) => {
      const s = r.stats.get(y) as YearStats;
      return `| ${y} | ${s.listed} | ${s.wanted} | ${s.read} | ${s.skipped} | ${s.lines} | ${s.rows} | ${s.exceptions} |`;
    }),
    `| All | ${sum('listed')} | ${sum('wanted')} | ${sum('read')} | ${sum('skipped')} | ${sum('lines')} | ${sum('rows')} | ${sum('exceptions')} |`, '',
    `### Skipped packets (${r.skips.length})`, '',
    ...(r.skips.length ? r.skips.map((s) => `- ${s.date} ${s.url}: ${s.reason} (${s.detail})`) : ['- none']), '',
    `### Exceptions (${r.exceptions.length})`, '',
    ...(r.exceptions.length ? r.exceptions.map((e) => `- ${e.cause}: ${e.subject}`) : ['- none']), '',
    `## Owner sponsor checks (${r.resolution.length}): closed ${count('closed')}, kept out (P3) ${count('kept out (P3)')}, open ${count('open')}`, '',
    '| Inventory row | Result | Why |', '| --- | --- | --- |',
    ...r.resolution.map((x) => `| ${x.inventoryId} | ${x.result} | ${x.reason.replace(/\|/g, '/')} |`), '',
    '## Sponsor lines the packet reader did not read, by reason', '',
    ...Object.entries(r.ignored).map(([k, n]) => `- ${k}: ${n}`), '',
    '## Hand-check list', '',
    'Check these rows by hand as well as the spot check.', '',
    `### Rows read from a sponsor sentence (text a packet may reprint from older minutes) (${r.handCheck.sentences.length})`, '',
    ...(r.handCheck.sentences.length ? r.handCheck.sentences.map(line) : ['- none']), '',
    `### Rows on "Ord N" where "App Ord N" is also in the record (${r.handCheck.appOrdTwins.length})`, '',
    ...(r.handCheck.appOrdTwins.length ? r.handCheck.appOrdTwins.map(line) : ['- none']), '',
    `## Rows to write whose governing source is not a packet (${notPacket.length})`, '',
    ...(notPacket.length ? notPacket.map((x) => `- ${x.subject}: ${x.nameAsPrinted} (${x.sourceKind}, ${x.date}) "${x.sentence}" ${x.documentUrl}`) : ['- none']), '',
  ].join('\n');
}
