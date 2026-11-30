/**
 * Backfill the two CA_0441 fields on sponsorship rows already stored: document_page (the PDF page the sponsor
 * sentence is printed on) and synopsis (an amendment's or condition's own Synopsis paragraph, verbatim). New rows get
 * both from the loaders (src/lib/localRecord/onboard/locate.ts); this covers the rows written before that.
 *
 *   npx tsx scripts/local-record/sponsorship-locate-backfill.ts --out <abs dir> [--cache <abs dir>] [--apply]
 *
 * A dry run (the default) reads the stored rows, downloads each row's source document from the city (the URL the
 * row already cites), and writes `located.json` and `coverage.md` to --out. It never writes to the database. It
 * also compares every item row's bill summary with the legislation feed's `synopsis` for 2020-2026, read only: the
 * feed loader (writeFeed) already stores that synopsis as legislative_bills.summary, so nothing is backfilled there.
 *
 * A document is used only when it is the very document saved for the row: the PDF's sha256 for a memorandum or
 * minutes, the sha256 of its layout text for a packet (packets are saved as text). Otherwise its rows stay empty.
 *
 * --apply (needs CA_0441 applied, and the owner's go-ahead) writes only the fields that are empty, on rows whose
 * source document is still the one read: `WHERE id = $1 AND source_document_id = $2 AND document_page IS NULL AND
 * synopsis IS NULL`. It never overwrites a value, so nothing is lost.
 */
import 'dotenv/config';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { fetchJson, parseLegislationFeed } from '../../src/lib/localRecord/onboard/feed.js';
import { layoutText, locateSponsor, pdfLayout, type PdfLayout } from '../../src/lib/localRecord/onboard/locate.js';
import { packetSponsorSentences } from '../../src/lib/localRecord/onboard/packets.js';
import { fetchBytes, fetchPacketBytes } from '../../src/lib/localRecord/refresh.js';
import { normaliseItemNumber } from '../../src/lib/localRecord/sponsorships.js';
import { sha256Hex } from '../../src/lib/localRecord/store.js';
import { withDownloadCache } from './first-load.js';

export interface StoredRow {
  id: string;
  number: string;
  label: string | null;
  sentence: string;
  sourceKind: 'legislation_feed' | 'memorandum' | 'minutes' | 'packet';
  documentId: string;
  sourceUrl: string;
  sha256: string;
}

export type LocateStatus = 'located' | 'not_pdf' | 'fetch_failed' | 'document_changed';

export interface LocatedRow {
  id: string;
  number: string;
  label: string | null;
  sourceKind: StoredRow['sourceKind'];
  documentId: string;
  /** The URL without its fragment (what the API returns as document_url). */
  documentUrl: string;
  status: LocateStatus;
  documentPage: number | null;
  synopsis: string | null;
  /** Packet forms: the names line the packet reader finds for this row, when exactly one. */
  line?: number | null;
  detail?: string;
}

export interface LocateDeps {
  /** The document's bytes, or null when it cannot be downloaded. */
  fetchDocument(url: string, kind: StoredRow['sourceKind']): Promise<Uint8Array | null>;
  pdfLayout(bytes: Uint8Array): Promise<PdfLayout>;
}

const collapse = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * The names line of a packet form for this row: the reader's form entries with the same label, sentence and (when
 * the entry has one) bill. Exactly one line, or null: a sentence such as "Submitted by: Cm. Asare" is printed on many
 * forms of one packet, and only the reader's own label and bill tell them apart.
 */
export function packetFormLine(text: string, row: Pick<StoredRow, 'label' | 'sentence' | 'number'>): number | null {
  const lines = new Set<number>();
  for (const e of packetSponsorSentences(text).found) {
    if (e.origin !== 'form' || e.line == null || e.label !== row.label) continue;
    if (collapse(e.sentence) !== collapse(row.sentence)) continue;
    if (e.itemNumber && normaliseItemNumber(e.itemNumber) !== normaliseItemNumber(row.number)) continue;
    lines.add(e.line);
  }
  return lines.size === 1 ? [...lines][0] : null;
}

/** Page and synopsis for every stored row, one download and one layout per source document. */
export async function locateRows(rows: StoredRow[], deps: LocateDeps): Promise<LocatedRow[]> {
  const out: LocatedRow[] = [];
  const byDoc = new Map<string, StoredRow[]>();
  for (const r of rows) byDoc.set(r.documentId, [...(byDoc.get(r.documentId) ?? []), r]);
  for (const group of byDoc.values()) {
    const first = group[0];
    const base = (r: StoredRow, status: LocateStatus, detail?: string): LocatedRow => ({
      id: r.id, number: r.number, label: r.label, sourceKind: r.sourceKind, documentId: r.documentId,
      documentUrl: r.sourceUrl.split('#')[0], status, documentPage: null, synopsis: null, ...(detail ? { detail } : {}),
    });
    if (first.sourceKind === 'legislation_feed') {
      out.push(...group.map((r) => base(r, 'not_pdf')));
      continue;
    }
    let bytes: Uint8Array | null = null;
    let layout: PdfLayout | null = null;
    try {
      bytes = await deps.fetchDocument(first.sourceUrl.split('#')[0], first.sourceKind);
      if (bytes) layout = await deps.pdfLayout(bytes);
    } catch (e) {
      out.push(...group.map((r) => base(r, 'fetch_failed', (e as Error).message)));
      continue;
    }
    if (!bytes || !layout) {
      out.push(...group.map((r) => base(r, 'fetch_failed', 'not downloaded')));
      continue;
    }
    const text = layoutText(layout);
    const got = first.sourceKind === 'packet' ? sha256Hex(new TextEncoder().encode(text)) : sha256Hex(bytes);
    if (got !== first.sha256) {
      out.push(...group.map((r) => base(r, 'document_changed', `stored sha256 ${first.sha256}, served ${got}`)));
      continue;
    }
    for (const r of group) {
      const line = r.sourceKind === 'packet' ? packetFormLine(text, r) : null;
      const at = locateSponsor(layout, { label: r.label, sentence: r.sentence, line });
      out.push({ ...base(r, 'located'), ...at, ...(r.sourceKind === 'packet' ? { line } : {}) });
    }
  }
  return out;
}

export interface Coverage {
  rows: number;
  byKind: Record<string, { rows: number; page: number; amendments: number; synopsis: number }>;
  status: Record<LocateStatus, number>;
  page: number;
  amendments: number;
  synopsis: number;
}

export function coverage(located: LocatedRow[]): Coverage {
  const c: Coverage = {
    rows: located.length, byKind: {}, status: { located: 0, not_pdf: 0, fetch_failed: 0, document_changed: 0 },
    page: 0, amendments: 0, synopsis: 0,
  };
  for (const r of located) {
    const k = (c.byKind[r.sourceKind] ??= { rows: 0, page: 0, amendments: 0, synopsis: 0 });
    k.rows++;
    c.status[r.status]++;
    if (r.documentPage !== null) { k.page++; c.page++; }
    if (r.label) { k.amendments++; c.amendments++; }
    if (r.synopsis !== null) { k.synopsis++; c.synopsis++; }
  }
  return c;
}

export interface BillSummaryCheck {
  items: number;
  same: number;
  /** Stored summary differs from the feed's synopsis (the next feed load rewrites it). */
  differs: { number: string; externalId: string }[];
  /** No feed entry: a bill made from a city heading (onboard-record:...), or a year not read. */
  notInFeed: { number: string; externalId: string }[];
  emptyBoth: number;
}

/** Item rows' bill summaries against the feed's synopses (whitespace compared collapsed). Read only. */
export function checkBillSummaries(
  bills: { number: string; externalId: string; summary: string }[], feed: { feedId: number; synopsis: string | null }[],
): BillSummaryCheck {
  const byId = new Map(feed.map((f) => [`onboard-${f.feedId}`, f.synopsis ?? '']));
  const out: BillSummaryCheck = { items: bills.length, same: 0, differs: [], notInFeed: [], emptyBoth: 0 };
  for (const b of bills) {
    const f = byId.get(b.externalId);
    if (f === undefined) out.notInFeed.push({ number: b.number, externalId: b.externalId });
    else if (collapse(f) === collapse(b.summary)) {
      if (collapse(f) === '') out.emptyBoth++;
      else out.same++;
    } else out.differs.push({ number: b.number, externalId: b.externalId });
  }
  return out;
}

function coverageMd(c: Coverage, bills: BillSummaryCheck, itemRows: { rows: number; withSummary: number }): string {
  const kinds = Object.entries(c.byKind).sort(([a], [b]) => a.localeCompare(b));
  return [
    '# Sponsorship page and synopsis: dry-run coverage',
    '',
    `Rows read: ${c.rows}. Status: ${Object.entries(c.status).map(([k, v]) => `${k} ${v}`).join(', ')}.`,
    '',
    '| Source | Rows | With a page | Amendment rows | With a synopsis |',
    '| --- | ---: | ---: | ---: | ---: |',
    ...kinds.map(([k, v]) => `| ${k} | ${v.rows} | ${v.page} | ${v.amendments} | ${v.synopsis} |`),
    `| **all** | ${c.rows} | ${c.page} | ${c.amendments} | ${c.synopsis} |`,
    '',
    '`legislation_feed` rows cite the feed, not a PDF: they never get a page.',
    '',
    '## Item rows (amendment_label NULL): summary from the bill',
    '',
    `Item rows: ${itemRows.rows}; with a non-empty bill summary today: ${itemRows.withSummary}.`,
    `Their ${bills.items} bills against the 2020-2026 legislation feeds: ${bills.same} match the feed's synopsis, `
      + `${bills.emptyBoth} are empty in both, ${bills.differs.length} differ, ${bills.notInFeed.length} are not in the feed.`,
    ...(bills.differs.length ? ['', 'Differ:', ...bills.differs.map((b) => `- ${b.number} (${b.externalId})`)] : []),
    ...(bills.notInFeed.length ? ['', 'Not in the feed:', ...bills.notInFeed.map((b) => `- ${b.number} (${b.externalId})`)] : []),
    '',
  ].join('\n');
}

const FEED = (year: number) => `https://bloomington.in.gov/onboard/committees/1/legislation?year=${year};format=json`;

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { out: { type: 'string' }, cache: { type: 'string' }, apply: { type: 'boolean', default: false } },
  });
  if (!values.out || !path.isAbsolute(values.out)) throw new Error('Needs --out <abs dir>');
  if (values.cache && !path.isAbsolute(values.cache)) throw new Error('--cache must be an absolute path');
  mkdirSync(values.out, { recursive: true });
  const { pool } = await import('../../src/lib/db.js');
  try {
    const stored = (await pool.query(
      `SELECT s.id, b.number, s.amendment_label AS label, s.sentence, s.source_kind AS "sourceKind",
              sd.id AS "documentId", sd.source_url AS "sourceUrl", sd.sha256
       FROM essentials.legislative_sponsorships s
       JOIN essentials.legislative_bills b ON b.id = s.bill_id
       JOIN essentials.local_record_source_documents sd ON sd.id = s.source_document_id
       ORDER BY sd.id, s.id`,
    )).rows as StoredRow[];

    const raw = { fetchJson, fetchBytes, fetchPacket: (url: string) => fetchPacketBytes(url) };
    const net = values.cache ? withDownloadCache(raw, values.cache) : raw;
    const located = await locateRows(stored, {
      fetchDocument: async (url, kind) => {
        if (kind !== 'packet') return net.fetchBytes(url);
        const got = await net.fetchPacket(url);
        return got instanceof Uint8Array ? got : null;
      },
      pdfLayout,
    });

    const itemBills = (await pool.query(
      `SELECT DISTINCT b.number, b.external_id AS "externalId", coalesce(b.summary, '') AS summary
       FROM essentials.legislative_sponsorships s JOIN essentials.legislative_bills b ON b.id = s.bill_id
       WHERE s.amendment_label IS NULL`,
    )).rows as { number: string; externalId: string; summary: string }[];
    const feed = [];
    for (let year = 2020; year <= 2026; year++) feed.push(...parseLegislationFeed(await net.fetchJson(FEED(year)), 'https://bloomington.in.gov'));
    const bills = checkBillSummaries(itemBills, feed);
    const itemRows = (await pool.query(
      `SELECT count(*)::int AS rows, count(*) FILTER (WHERE btrim(coalesce(b.summary, '')) <> '')::int AS "withSummary"
       FROM essentials.legislative_sponsorships s JOIN essentials.legislative_bills b ON b.id = s.bill_id
       WHERE s.amendment_label IS NULL`,
    )).rows[0] as { rows: number; withSummary: number };

    const cov = coverage(located);
    writeFileSync(path.join(values.out, 'located.json'), JSON.stringify({ coverage: cov, bills, rows: located }, null, 1));
    writeFileSync(path.join(values.out, 'coverage.md'), coverageMd(cov, bills, itemRows));
    console.info(coverageMd(cov, bills, itemRows));

    if (!values.apply) {
      console.info(`Dry run done. Nothing was written to the database. See ${values.out}`);
      return;
    }
    let written = 0;
    for (const r of located) {
      if (r.status !== 'located' || (r.documentPage === null && r.synopsis === null)) continue;
      const res = await pool.query(
        `UPDATE essentials.legislative_sponsorships
         SET document_page = $3, synopsis = $4, updated_at = now()
         WHERE id = $1 AND source_document_id = $2 AND document_page IS NULL AND synopsis IS NULL`,
        [r.id, r.documentId, r.documentPage, r.label ? r.synopsis : null],
      );
      written += res.rowCount ?? 0;
    }
    console.info(`Applied: ${written} row(s) updated.`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
