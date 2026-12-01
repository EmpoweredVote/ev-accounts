/**
 * record-bills-load.ts — the `--record-bills` mode of first-load.ts: store the votes and sponsors that were dropped
 * because their item had no bill row.
 *
 * The council feed lists almost only adopted items, so the first load could not attach a roll call or a sponsor on a
 * failed or pending item. This mode reads what the first load reads (feeds, vote documents, the packets a sponsor can
 * still come from, owner checks) and keeps only:
 *   - the feed number fixes (a feed item whose printed number carried a status, stored as "App Ord 23-23 (Vetoed)");
 *   - the bill rows made from item headings in the city's documents, for items the feed does not list;
 *   - the confirmed roll calls, owner-checked roll calls and sponsorships on those items (made bill or fixed number).
 * Packet agenda headings prove items to the item check, as vote-document headings do: the city is read once to pick
 * the packets, then again with their headings. A dry run opens no database: it writes record-bills.json (with a
 * hash) and record-bills-report.md.
 *
 * `--apply --record-bills` refuses unless record-bills.json holds the hash of a fresh read. It then writes, in one
 * transaction, only those rows. A roll call already confirmed or a sponsor subject already stored is never rewritten.
 * It marks resolved only the open unknown_item exceptions whose roll call or sponsor subject it wrote.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { NameFile } from '../../src/lib/localRecord/names.js';
import type { PacketDocument } from '../../src/lib/localRecord/onboard/feed.js';
import { agendaHeadings } from '../../src/lib/localRecord/onboard/headings.js';
import { itemDatesFrom, packetSponsorFindings, withPages, type CityConfig, type PacketSkip } from '../../src/lib/localRecord/refresh.js';
import { itemNumberForms, sameItem, storedForm } from '../../src/lib/localRecord/itemNumber.js';
import { pickRecordBills, type HeadingSeen, type RecordBill } from '../../src/lib/localRecord/recordBills.js';
import { normaliseItemNumber, resolveSponsorships, sponsorSubject, type SponsorFinding, type Sponsorship } from '../../src/lib/localRecord/sponsorships.js';
import { externalVoteId, saveDocument, sha256Hex } from '../../src/lib/localRecord/store.js';
import { findBill, groupFeedByNumber, recordException, writeConfirmed, writeRecordBills, writeSponsorships } from '../../src/lib/localRecord/write.js';
import type { PrintedTally, ResolvedVote } from '../../src/lib/localRecord/types.js';
import {
  WINDOW_START, applyOwnerChecks, compareWithInventory, readCity, readJson, sponsorKey, sponsorRowOut, termsFromRoster,
  type CheckedOwnerCheck, type FirstLoadDeps, type FirstLoadResult, type InventoryItem, type InventoryRoster,
  type OwnerCheckedRollCall, type Read, type ReaderRollCall, type SponsorRowOut,
} from './first-load.js';
import { packetMeetings } from './packets-load.js';

export interface RecordBillsRunContext {
  out: string; apply: boolean; now: Date;
  city: CityConfig; names: NameFile; roster: InventoryRoster; ownerChecks: CheckedOwnerCheck[]; inventory: InventoryItem[];
}

export interface RecordBillRollCall {
  date: string; itemNumber: string; question: string; outcome: string; tally: PrintedTally;
  votes: { politicianId: string; position: string; nameAsPrinted: string }[];
  documentUrl: string; source: 'reader' | 'owner-check';
}

/**
 * A feed number that loses its printed status. `pendingFrom` / `pendingTo`: the pending Final passage id writeFeed
 * built from the old number, and the id built from the new one (computed, not looked up; null when the feed lists no
 * Final). --apply re-keys that pending roll call, so the item does not show a stale pending Final next to the new one.
 */
export interface NumberFix { externalId: string; from: string; to: string; pendingFrom: string | null; pendingTo: string | null }

export interface RecordBillsFile {
  city: string; hash: string;
  /** Feed items whose printed number carried a status: `from` is the number stored today, `to` the number without it. */
  numberFixes: NumberFix[];
  bills: RecordBill[];
  rollCalls: RecordBillRollCall[];
  sponsorships: SponsorRowOut[];
}

/** A fingerprint of the rows to write, so --apply writes the rows that were reviewed in the dry run. */
export const recordBillsHash = (f: Pick<RecordBillsFile, 'numberFixes' | 'bills' | 'rollCalls' | 'sponsorships'>): string =>
  sha256Hex(new TextEncoder().encode(JSON.stringify({
    numberFixes: f.numberFixes, bills: f.bills, rollCalls: f.rollCalls, sponsorships: f.sponsorships,
  })));

const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** Items compared in one form ("Ord 21-05" = "Ord 2021-05"), so the order does not depend on the printed form. */
const byItem = (a: string, b: string): number => cmp(normaliseItemNumber(a), normaliseItemNumber(b)) || cmp(a, b);
/** The subject the first load and the weekly job give a roll call's exceptions. */
const subjectOf = (x: { date: string; itemNumber: string; question: string }) => `${x.date} ${x.itemNumber} ${x.question}`;
/** One form for comparing sponsor subjects: four-digit item years, labels without leading zeros (as --packets). */
const subjectKeyOf = (subject: string): string => {
  const at = subject.indexOf(' / ');
  const item = normaliseItemNumber(at < 0 ? subject : subject.slice(0, at));
  return at < 0 ? item : `${item} / ${subject.slice(at + 3).replace(/ 0*(\d+)$/, ' $1')}`;
};

/** An item headed only without a title: the report lists it so a person can find a title by hand. */
interface NoTitleItem { itemNumber: string; urls: string[]; billMade: boolean }

interface Plan {
  read: Read;
  file: RecordBillsFile;
  /** The same rows as the file, with what writeConfirmed and writeSponsorships need. */
  reader: ReaderRollCall[];
  owner: OwnerCheckedRollCall[];
  sponsorships: Sponsorship[];
  texts: Map<string, { doc: PacketDocument; text: string }>;
  noTitle: NoTitleItem[];
  ownerSkipped: string[];
  packetSkips: (PacketSkip & { date: string })[];
  disputed: string[];
}

/** Everything the dry run and --apply share: one read of the city and the packets, and the rows that follow. */
async function plan(ctx: RecordBillsRunContext, deps: FirstLoadDeps): Promise<Plan> {
  const { city, names, roster, now } = ctx;
  if (!deps.fetchPacket) throw new Error('--record-bills needs a packet downloader (fetchPacket)');
  // A first read tells which packets to read: the meetings --packets reads (the same rule, the same cache), plus the
  // meetings with a roll call that failed only on an unknown item (a packet agenda heading may prove it).
  const first = await readCity(city, names, roster, now, deps);
  const { terms } = termsFromRoster(roster, names);
  const before = resolveSponsorships(first.sponsorFindings, names, terms);
  const today = now.toISOString().slice(0, 10);
  const wanted = packetMeetings(first.reader, before.sponsorships, ctx.ownerChecks.filter((c) => c.about === 'sponsors').map((c) => c.date));
  for (const r of first.reader) if (r.status === 'failed' && r.cause === 'unknown_item') wanted.add(r.date);
  const inWindow = first.packets.filter((p) => p.meetingDate >= WINDOW_START && p.meetingDate <= today && wanted.has(p.meetingDate))
    .sort((a, b) => a.meetingDate.localeCompare(b.meetingDate) || a.fileId - b.fileId);
  const texts = new Map<string, { doc: PacketDocument; text: string }>();
  /** Each packet's bytes, to lay the PDF out per page for its sponsors' pages and synopses. */
  const packetBytes = new Map<string, Uint8Array>();
  const packetHeadings: HeadingSeen[] = [];
  const packetSkips: (PacketSkip & { date: string })[] = [];
  for (const p of inWindow) {
    const skip = (reason: PacketSkip['reason'], detail: string) => packetSkips.push({ url: p.url, reason, detail, date: p.meetingDate });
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
    texts.set(p.url, { doc: p, text });
    packetBytes.set(p.url, got);
    packetHeadings.push(...agendaHeadings(text).map((heading) => ({ heading, meetingDate: p.meetingDate, documentUrl: p.url })));
  }
  // The read used for every row: packet agenda headings prove items to the item check, as vote-document headings do
  // (spec section 3). Read again only when a packet heads an item; the cache makes the second read cheap.
  const read = packetHeadings.length ? await readCity(city, names, roster, now, deps, packetHeadings) : first;
  const itemDates = itemDatesFrom(read.reader, read.items);
  const packetFindings: SponsorFinding[] = [];
  const disputedSet = new Set<string>();
  for (const { doc, text } of texts.values()) {
    const got2 = packetSponsorFindings(text, doc, doc.meetingDate, null, itemDates);
    packetFindings.push(...(await withPages(deps, packetBytes.get(doc.url)!, text, got2.findings)));
    for (const pr of got2.problems) if (pr.cause === 'sponsor_disagrees') disputedSet.add(subjectKeyOf(pr.subject));
  }
  const after = resolveSponsorships([...read.sponsorFindings, ...packetFindings], names, terms);
  // A subject a packet disputes (two own-proven forms naming different members) gets no row, as in --packets.
  const sponsorsAll = after.sponsorships.filter((sp) => !disputedSet.has(subjectKeyOf(sponsorSubject(sp.itemNumber, sp.label))));

  // Owner-checked roll calls, saved with a vote document the feed lists (as the first load's apply needs).
  const comparison = compareWithInventory(read.reader, ctx.inventory, roster, names);
  const owner = applyOwnerChecks(comparison, ctx.ownerChecks, roster, names, read.items, ctx.inventory, read.reader);
  const feedUrls = new Set(read.feedDocs.map((d) => d.url));
  const ownerOk = owner.ownerChecked.filter((o) => feedUrls.has(o.documentUrl));
  const ownerSkipped = owner.ownerChecked.filter((o) => !feedUrls.has(o.documentUrl)).map((o) => `${subjectOf(o)}: ${o.documentUrl}`);

  // Bill rows: one for each item the feed does not list (in either form) that a row of this mode needs.
  const confirmed = read.reader.filter((r) => r.status === 'confirmed');
  const feedNumbers = read.items.map((i) => i.itemNumber);
  const needed = [...confirmed, ...ownerOk, ...sponsorsAll].map((x) => x.itemNumber).filter((n) => !feedNumbers.some((f) => sameItem(f, n)));
  const picked = pickRecordBills([...read.headings, ...packetHeadings], needed, feedNumbers);

  // Feed items whose printed number carried a status: the stored number is the one writeFeed built from it.
  // Only entries writeFeed keeps: one listed twice under a number (Ord 22-05) writes no row of its own.
  const keptIds = new Set(groupFeedByNumber(read.items).map((g) => g.kept.feedId));
  const numberFixes: NumberFix[] = read.items.filter((i) => i.printedNumber !== undefined && keptIds.has(i.feedId)).map((i) => {
    const from = `${i.itemNumber.slice(0, i.itemNumber.length - i.number.length)}${i.printedNumber as string}`;
    return {
      externalId: `onboard-${i.feedId}`, from, to: i.itemNumber,
      pendingFrom: i.final ? externalVoteId(city.scope, i.final.date, from, 'Final passage') : null,
      pendingTo: i.final ? externalVoteId(city.scope, i.final.date, i.itemNumber, 'Final passage') : null,
    };
  }).sort((a, b) => byItem(a.to, b.to) || cmp(a.externalId, b.externalId));

  const onRow = (n: string) => picked.bills.some((b) => sameItem(b.itemNumber, n)) || numberFixes.some((f) => sameItem(f.to, n));
  const rcOrder = (a: { itemNumber: string; date: string; question: string; documentUrl: string }, b: typeof a) =>
    byItem(a.itemNumber, b.itemNumber) || cmp(a.date, b.date) || cmp(a.question, b.question) || cmp(a.documentUrl, b.documentUrl);
  const reader = confirmed.filter((r) => onRow(r.itemNumber)).sort(rcOrder);
  const ownerRows = ownerOk.filter((o) => onRow(o.itemNumber)).sort(rcOrder);
  const sponsorships = sponsorsAll.filter((sp) => onRow(sp.itemNumber));
  const votesOut = (vs: ResolvedVote[]) => vs.map((v) => ({ politicianId: v.politicianId, position: v.position, nameAsPrinted: v.nameAsPrinted }));
  const rollCalls: RecordBillRollCall[] = [
    ...reader.map((r) => ({
      date: r.date, itemNumber: r.itemNumber, question: r.question, outcome: r.outcome, tally: r.tally,
      votes: votesOut(r.votes ?? []), documentUrl: r.documentUrl, source: 'reader' as const,
    })),
    ...ownerRows.map((o) => ({
      date: o.date, itemNumber: o.itemNumber, question: o.question, outcome: o.outcome, tally: o.tally,
      votes: votesOut(o.votes), documentUrl: o.documentUrl, source: 'owner-check' as const,
    })),
  ].sort((a, b) => rcOrder(a, b) || cmp(a.source, b.source));
  const sponsorOut = sponsorships.map(sponsorRowOut)
    .sort((a, b) => byItem(a.itemNumber, b.itemNumber) || cmp(sponsorKey(a), sponsorKey(b)) || cmp(a.documentUrl, b.documentUrl));
  const bills = [...picked.bills].sort((a, b) => byItem(a.itemNumber, b.itemNumber) || cmp(a.meetingDate, b.meetingDate) || cmp(a.documentUrl, b.documentUrl));
  const body = { numberFixes, bills, rollCalls, sponsorships: sponsorOut };
  const file: RecordBillsFile = { city: city.scope, hash: recordBillsHash(body), ...body };

  // Items headed only without a title: the read's no_title exceptions and the ones pickRecordBills found, once each.
  const noTitleMap = new Map<string, NoTitleItem>();
  const addNoTitle = (itemNumber: string, urls: string[]) => {
    const key = normaliseItemNumber(itemNumber);
    const prior = noTitleMap.get(key);
    const all = [...new Set([...(prior?.urls ?? []), ...urls])].sort();
    noTitleMap.set(key, { itemNumber: prior?.itemNumber ?? storedForm(itemNumber), urls: all, billMade: picked.bills.some((b) => sameItem(b.itemNumber, itemNumber)) });
  };
  for (const e of read.exceptions) {
    const d = e.detail as { reason?: string; itemNumber?: string; urls?: string[] } | null;
    if (e.cause === 'unknown_item' && d?.reason === 'no_title' && d.itemNumber) addNoTitle(d.itemNumber, d.urls ?? []);
  }
  for (const n of picked.noTitle) addNoTitle(n.itemNumber, [n.documentUrl]);
  const noTitle = [...noTitleMap.values()].sort((a, b) => byItem(a.itemNumber, b.itemNumber));

  return {
    read, file, reader, owner: ownerRows, sponsorships, texts, noTitle, ownerSkipped, packetSkips,
    disputed: [...disputedSet].sort(),
  };
}

export async function runRecordBills(ctx: RecordBillsRunContext, deps: FirstLoadDeps): Promise<FirstLoadResult> {
  const rowsPath = path.join(ctx.out, 'record-bills.json');
  if (ctx.apply && !existsSync(rowsPath)) {
    return { refused: ['record-bills.json is missing: run a dry run with --record-bills and review the rows first.'] };
  }
  const p = await plan(ctx, deps);
  if (!ctx.apply) {
    mkdirSync(ctx.out, { recursive: true });
    writeFileSync(rowsPath, JSON.stringify(p.file, null, 1));
    const reportPath = path.join(ctx.out, 'record-bills-report.md');
    writeFileSync(reportPath, reportMd(p, ctx.names));
    return { summaryPath: reportPath };
  }
  const saved = (readJson(rowsPath) as { hash?: string }).hash ?? null;
  if (saved !== p.file.hash) {
    return { refused: ['record-bills.json changed since the dry run (the rows to write are not the ones reviewed): run a dry run with --record-bills again.'] };
  }
  if (!deps.connect || !deps.storage) throw new Error('--apply --record-bills needs a database connection and storage');
  return { recordBillsApplied: await applyRecordBills(ctx.city, p, deps, ctx.now) };
}

// ---- --apply --record-bills ---------------------------------------------------------------------------------------

/** The part of a reader roll call that writeConfirmed reads. */
const rollCallOf = (r: ReaderRollCall) => ({
  index: r.index, itemNumber: r.itemNumber, question: r.question, tally: r.tally, named: [], inlineNotes: [],
  outcome: r.outcome, sentence: r.sentence,
});

async function applyRecordBills(
  city: CityConfig, p: Plan, deps: FirstLoadDeps, now: Date,
): Promise<NonNullable<FirstLoadResult['recordBillsApplied']>> {
  const runId = `local-record-first-load-record-bills-${now.toISOString()}`;
  const storage = deps.storage as NonNullable<FirstLoadDeps['storage']>;
  const db = await (deps.connect as NonNullable<FirstLoadDeps['connect']>)();
  const { read, file } = p;
  const done = {
    numbersFixed: 0, pendingRekeyed: 0, pendingDeleted: 0, billsMade: 0, billsRetitled: 0, billsSkipped: 0, documentsSaved: 0,
    rollCallsConfirmed: 0, votesWritten: 0, rollCallsSkippedStored: 0, rollCallsNoBill: 0,
    sponsorshipsWritten: 0, sponsorSubjectsSkippedStored: 0, sponsorUnknownItems: 0, exceptionsResolved: 0,
  };
  try {
    await db.query('BEGIN');
    // 1. Number fixes first, so the bill lookups below find the corrected feed row.
    for (const f of file.numberFixes) {
      const up = await db.query(
        `UPDATE essentials.legislative_bills SET number = $1 WHERE external_id = $2 AND jurisdiction = $3 AND number = $4`,
        [f.to, f.externalId, city.scope, f.from],
      );
      done.numbersFixed += up.rowCount ?? 0;
      // The pending Final writeFeed stored under the old number's id: re-keyed to the new id, so writeConfirmed
      // upserts onto it. Guarded by bill, old id and pending state, so it runs safely for every fix (also one whose
      // number was already fixed elsewhere) and does nothing on a repeat. When the new id is already taken, the old
      // pending row is deleted, only if no vote row points at it.
      if (!f.pendingFrom || !f.pendingTo || f.pendingFrom === f.pendingTo) continue;
      const bill = await db.query(
        `SELECT id FROM essentials.legislative_bills WHERE external_id = $1 AND jurisdiction = $2 LIMIT 1`, [f.externalId, city.scope],
      );
      const billId = (bill.rows[0] as { id: string } | undefined)?.id;
      if (!billId) continue;
      const stale = await db.query(
        `SELECT id FROM essentials.legislative_roll_calls WHERE city_scope = $1 AND bill_id = $2 AND external_vote_id = $3 AND state = 'pending_minutes'`,
        [city.scope, billId, f.pendingFrom],
      );
      if (!stale.rows.length) continue;
      const taken = await db.query(
        `SELECT 1 FROM essentials.legislative_roll_calls WHERE city_scope = $1 AND external_vote_id = $2 LIMIT 1`, [city.scope, f.pendingTo],
      );
      if (!taken.rows.length) {
        const up2 = await db.query(
          `UPDATE essentials.legislative_roll_calls SET external_vote_id = $4, updated_at = now()
           WHERE city_scope = $1 AND bill_id = $2 AND external_vote_id = $3 AND state = 'pending_minutes'`,
          [city.scope, billId, f.pendingFrom, f.pendingTo],
        );
        done.pendingRekeyed += up2.rowCount ?? 0;
      } else {
        const del = await db.query(
          `DELETE FROM essentials.legislative_roll_calls r
           WHERE r.city_scope = $1 AND r.bill_id = $2 AND r.external_vote_id = $3 AND r.state = 'pending_minutes'
             AND NOT EXISTS (SELECT 1 FROM essentials.legislative_votes v WHERE v.roll_call_id = r.id)`,
          [city.scope, billId, f.pendingFrom],
        );
        done.pendingDeleted += del.rowCount ?? 0;
      }
    }
    // 2. Record-made bill rows (never a feed row; an existing record row takes the latest title).
    /** Items (four-digit form) whose bill this apply made, or that got a roll call or sponsor row written. */
    const touched = new Set<string>();
    // One bill at a time, so the bills made here are known by name (writeRecordBills only counts).
    for (const b of file.bills) {
      const made = await writeRecordBills(db, city.scope, [b]);
      done.billsMade += made.made;
      done.billsRetitled += made.retitled;
      done.billsSkipped += made.skipped;
      if (made.made > 0) touched.add(normaliseItemNumber(b.itemNumber));
    }

    // 3. Source documents, saved once each when a row written needs them (as --packets saves them).
    const docId = new Map<string, string>();
    const saveSource = async (url: string, kind: Sponsorship['sourceKind']): Promise<string | null> => {
      if (docId.has(url)) return docId.get(url) as string;
      let saved: { id: string } | null = null;
      if (kind === 'packet') {
        const t = p.texts.get(url);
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

    /** Subjects of open unknown_item exceptions this apply fixed. */
    const fixed: string[] = [];
    /** The bill row, or the unknown_item detail when there is none or two (never a guess between two). */
    const billFor = async (itemNumber: string): Promise<{ id: string } | { missing: Record<string, unknown> }> => {
      const bill = await findBill(db, city.scope, itemNumber);
      if (bill === 'ambiguous') return { missing: { reason: 'ambiguous_bill', detail: `${itemNumber} matches two bill rows` } };
      if (bill) return { id: bill.id };
      return { missing: { reason: 'no_bill', detail: `${itemNumber} has no bill row` } };
    };
    const isConfirmed = async (date: string, itemNumber: string, question: string): Promise<boolean> => {
      const r = await db.query(
        `SELECT 1 FROM essentials.legislative_roll_calls WHERE city_scope = $1 AND external_vote_id = $2 AND state = 'confirmed' LIMIT 1`,
        [city.scope, externalVoteId(city.scope, date, itemNumber, question)],
      );
      return r.rows.length > 0;
    };

    // 4. Roll calls: the reader's, then the owner-checked ones. A confirmed roll call is never rewritten.
    for (const r of p.reader) {
      if (await isConfirmed(r.date, r.itemNumber, r.question)) { done.rollCallsSkippedStored++; continue; }
      const bill = await billFor(r.itemNumber);
      if ('missing' in bill) {
        done.rollCallsNoBill++;
        await recordException(db, city.scope, runId, 'unknown_item', subjectOf(r), { ...bill.missing, url: r.documentUrl });
        continue;
      }
      const voteDoc = await saveSource(r.documentUrl, 'minutes');
      if (!voteDoc) throw new Error(`${r.documentUrl} is not a vote document the run read`);
      await writeConfirmed(
        db, city.scope, rollCallOf(r), { ok: true, votes: r.votes as ResolvedVote[], feedDisagreement: r.feedDisagreement ?? null },
        bill.id, r.date, voteDoc,
      );
      done.rollCallsConfirmed++;
      done.votesWritten += r.votes?.length ?? 0;
      fixed.push(subjectOf(r));
      touched.add(normaliseItemNumber(r.itemNumber));
    }
    for (const o of p.owner) {
      if (await isConfirmed(o.date, o.itemNumber, o.question)) { done.rollCallsSkippedStored++; continue; }
      const bill = await billFor(o.itemNumber);
      if ('missing' in bill) {
        done.rollCallsNoBill++;
        await recordException(db, city.scope, runId, 'unknown_item', subjectOf(o), { ...bill.missing, inventoryId: o.inventoryId });
        continue;
      }
      const voteDoc = await saveSource(o.documentUrl, 'minutes');
      if (!voteDoc) throw new Error(`${o.documentUrl} is not a vote document in the feed`);
      await writeConfirmed(
        db, city.scope,
        { index: 0, itemNumber: o.itemNumber, question: o.question, tally: o.tally, named: [], inlineNotes: [], outcome: o.outcome, sentence: o.sentence },
        { ok: true, votes: o.votes, feedDisagreement: null }, bill.id, o.date, voteDoc, 'owner-check',
      );
      done.rollCallsConfirmed++;
      done.votesWritten += o.votes.length;
      fixed.push(subjectOf(o));
      touched.add(normaliseItemNumber(o.itemNumber));
    }

    // 5. Sponsorships, one subject at a time, only for subjects with nothing stored (any label padding, either form).
    const bySubject = new Map<string, Sponsorship[]>();
    for (const sp of p.sponsorships) {
      const s = sponsorSubject(sp.itemNumber, sp.label);
      bySubject.set(s, [...(bySubject.get(s) ?? []), sp]);
    }
    for (const [subject, group] of [...bySubject].sort(([a], [b]) => cmp(a, b))) {
      const { itemNumber, label } = group[0];
      const held = await db.query(
        `SELECT 1 FROM essentials.legislative_sponsorships s JOIN essentials.legislative_bills b ON b.id = s.bill_id
         WHERE b.jurisdiction = $1 AND b.number = ANY($2::text[])
           AND regexp_replace(coalesce(s.amendment_label, ''), ' 0*([0-9]+)$', ' \\1') = regexp_replace(coalesce($3, ''), ' 0*([0-9]+)$', ' \\1')
         LIMIT 1`,
        [city.scope, itemNumberForms(itemNumber), label],
      );
      if (held.rows.length) { done.sponsorSubjectsSkippedStored++; continue; }
      const rows: Sponsorship[] = [];
      for (const sp of group) rows.push({ ...sp, sourceDocumentId: sp.sourceUrl ? await saveSource(sp.sourceUrl, sp.sourceKind) : null });
      // writeSponsorships finds the bill itself: none or two is an unknown_item it records, and nothing is written.
      const w = await writeSponsorships(db, city.scope, runId, rows, { subjectsRead: new Set([subject]) });
      done.sponsorshipsWritten += w.written;
      done.sponsorUnknownItems += w.unknownItems;
      if (w.written > 0) {
        fixed.push(subject);
        touched.add(normaliseItemNumber(itemNumber));
      }
    }

    // 6. The "<item> no title" exception of an item that has a bill row now.
    //    Only when this apply made that bill or wrote a row on it.
    for (const key of [...touched].sort()) {
      const bill = await findBill(db, city.scope, key);
      if (bill && bill !== 'ambiguous') fixed.push(`${storedForm(key)} no title`);
    }

    // 7. Resolve only the open unknown_item exceptions on what was written.
    const subjects = [...new Set(fixed)];
    if (subjects.length) {
      const up = await db.query(
        `UPDATE essentials.local_record_exceptions
         SET status = 'resolved', resolved_by = 'record-bills', resolution = 'bill row made from city records', updated_at = now()
         WHERE city_scope = $1 AND cause = 'unknown_item' AND status = 'open' AND subject = ANY($2::text[])`,
        [city.scope, subjects],
      );
      done.exceptionsResolved = up.rowCount ?? 0;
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

// ---- the report ---------------------------------------------------------------------------------------------------

const POSITION_WORD: Record<string, string> = { yea: 'yes', nay: 'no', present: 'abstain', absent: 'absent', not_voting: 'not voting' };

function reportMd(p: Plan, names: NameFile): string {
  const f = p.file;
  /** The member's name from the names file (its first variant), never anything else about them. */
  const nameOf = (id: string): string => names.members.find((m) => m.politicianId === id)?.variants[0] ?? id;
  const tally = (t: PrintedTally) => `${t.yes}-${t.no}-${t.abstain}`;
  const noTitleLine = (x: NoTitleItem) =>
    `- ${x.itemNumber}${x.billMade ? ' (another heading gives a title, so a bill row is made)' : ''}: ${x.urls.length ? x.urls.join(' ') : 'no document listed'}`;
  return [
    '# Council record: bill rows made from city records', '',
    `Rows to write: ${f.numberFixes.length} number fixes, ${f.bills.length} bill rows, ${f.rollCalls.length} roll calls, `
    + `${f.sponsorships.length} sponsor rows. Hash ${f.hash}. Nothing was written to the database or storage.`, '',
    'At --apply, a roll call already confirmed or a sponsor subject already stored is skipped, never rewritten.', '',
    `## Number fixes (${f.numberFixes.length})`, '',
    'The feed printed a status after the number. The stored number loses it.', '',
    'Its pending Final passage, stored under the old number, is re-keyed to the new id (or deleted when the new id is taken and no vote points at it).', '',
    ...(f.numberFixes.length
      ? f.numberFixes.flatMap((x) => [
        `- ${x.from} → ${x.to} (${x.externalId})`,
        `  - Pending Final: ${x.pendingFrom && x.pendingTo ? `${x.pendingFrom} → ${x.pendingTo}` : 'none (the feed lists no Final)'}`,
      ])
      : ['- none']), '',
    `## Bills (${f.bills.length})`, '',
    ...(f.bills.length
      ? f.bills.flatMap((b) => [`- **${b.itemNumber}**: ${b.title}`, `  - Heading (${b.meetingDate}): "${b.line}"`, `  - Document: ${b.documentUrl}`])
      : ['- none']), '',
    `## Roll calls (${f.rollCalls.length})`, '',
    ...(f.rollCalls.length
      ? f.rollCalls.flatMap((r) => [
        `- ${r.date} ${r.itemNumber} ${r.question}: ${r.outcome}, ${tally(r.tally)} (${r.source}) ${r.documentUrl}`,
        `  - ${r.votes.map((v) => {
          const known = nameOf(v.politicianId);
          return `${v.nameAsPrinted}${known !== v.nameAsPrinted ? ` (${known})` : ''}: ${POSITION_WORD[v.position] ?? v.position}`;
        }).join('; ') || 'no member votes'}`,
      ])
      : ['- none']), '',
    `## Sponsors (${f.sponsorships.length})`, '',
    ...(f.sponsorships.length
      ? f.sponsorships.map((s) => `- ${s.subject}: ${s.nameAsPrinted} (${s.role}, ${s.sourceKind}) "${s.sentence}" ${s.documentUrl}`)
      : ['- none']), '',
    `## Items headed without a title (${p.noTitle.length})`, '',
    'No bill row is made from an untitled heading. These stay open unknown_item exceptions (reason no_title).', '',
    ...(p.noTitle.length ? p.noTitle.map(noTitleLine) : ['- none']), '',
    `## Not written`, '',
    `### Owner-checked rows whose document is not a vote document in the feed (${p.ownerSkipped.length})`, '',
    ...(p.ownerSkipped.length ? p.ownerSkipped.map((x) => `- ${x}`) : ['- none']), '',
    `### Sponsor subjects a packet disputes (${p.disputed.length})`, '',
    ...(p.disputed.length ? p.disputed.map((x) => `- ${x}`) : ['- none']), '',
    `### Packets skipped (${p.packetSkips.length})`, '',
    ...(p.packetSkips.length ? p.packetSkips.map((s) => `- ${s.date} ${s.url}: ${s.reason} (${s.detail})`) : ['- none']), '',
    '## Counts', '',
    '| What | Count |', '| --- | --- |',
    `| Number fixes | ${f.numberFixes.length} |`,
    `| Bill rows | ${f.bills.length} |`,
    `| Roll calls from the reader | ${f.rollCalls.filter((r) => r.source === 'reader').length} |`,
    `| Owner-checked roll calls | ${f.rollCalls.filter((r) => r.source === 'owner-check').length} |`,
    `| Member votes | ${f.rollCalls.reduce((n, r) => n + r.votes.length, 0)} |`,
    `| Sponsor rows | ${f.sponsorships.length} |`,
    `| Sponsor subjects | ${new Set(f.sponsorships.map((s) => s.subject)).size} |`,
    `| Items headed without a title | ${p.noTitle.length} |`,
    `| Packets read | ${p.texts.size} |`,
    '',
  ].join('\n');
}
