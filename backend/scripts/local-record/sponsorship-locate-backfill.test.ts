import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { PdfLayout } from '../../src/lib/localRecord/onboard/locate.js';
import { sha256Hex } from '../../src/lib/localRecord/store.js';
import { checkBillSummaries, coverage, locateRows, packetFormLine, type StoredRow } from './sponsorship-locate-backfill.js';

const fixture = (p: string) => readFileSync(new URL(`../../src/lib/localRecord/onboard/__fixtures__/${p}`, import.meta.url), 'utf8');
const layoutOf = (t: string, per = 1000): PdfLayout => {
  const lines = t.split('\n');
  const pages: PdfLayout['pages'] = [];
  for (let i = 0; i < lines.length; i += per) pages.push({ page: pages.length + 1, lines: lines.slice(i, i + per) });
  return { pages };
};
const enc = (s: string) => new TextEncoder().encode(s);

const row = (o: Partial<StoredRow>): StoredRow => ({
  id: 'r1', number: 'Res 2026-23', label: 'Amendment 01', sentence: 'Sponsor: CM Piedmont-Smith', sourceKind: 'packet',
  documentId: 'd1', sourceUrl: 'https://city/meetingFiles/17675/download', sha256: '', ...o,
});

describe('packetFormLine', () => {
  const two = [
    'Ordinance #: 2026-21', 'Amendment #: 01', 'Submitted by: Cm. Asare', '', 'Synopsis', 'This amendment does A.', '',
    'Ordinance #: 2026-21', 'Amendment #: 02', 'Submitted by: Cm. Asare', '', 'Synopsis', 'This amendment does B.',
  ].join('\n');
  it('tells two forms with the same names line apart by label', () => {
    expect(packetFormLine(two, { label: 'Amendment 01', sentence: 'Submitted by: Cm. Asare', number: 'Ord 2026-21' })).toBe(2);
    expect(packetFormLine(two, { label: 'Amendment 02', sentence: 'Submitted by: Cm. Asare', number: 'Ord 2026-21' })).toBe(9);
  });
  it('is null for another bill, or a sentence no form prints', () => {
    expect(packetFormLine(two, { label: 'Amendment 01', sentence: 'Submitted by: Cm. Asare', number: 'Ord 2026-22' })).toBeNull();
    expect(packetFormLine(two, { label: 'Amendment 01', sentence: 'Submitted by: Cm. Rollo', number: 'Ord 2026-21' })).toBeNull();
  });
});

describe('locateRows', () => {
  const packetText = fixture('packets/17675.txt');
  const layout = layoutOf(packetText);
  const deps = (bytes: Uint8Array | null) => ({ fetchDocument: async () => bytes, pdfLayout: async () => layout });
  const form = () => {
    const line = packetText.split('\n').findIndex((l) => /^Sponsor:/i.test(l.trim()));
    return packetText.split('\n')[line].trim();
  };

  it('locates a packet row when the served text is the one saved (sha256 of the layout text)', async () => {
    const r = row({ sentence: form(), sha256: sha256Hex(enc(packetText)) });
    const [got] = await locateRows([r], deps(enc('pdf bytes')));
    expect(got.status).toBe('located');
    expect(got.documentPage).toBe(1);
    expect(got.synopsis).toMatch(/^This amendment, sponsored by Councilmember Piedmont-Smith, corrects a rounding error/);
    expect(got.documentUrl).toBe('https://city/meetingFiles/17675/download');
  });

  it('leaves a row empty when the city now serves a different document', async () => {
    const [got] = await locateRows([row({ sentence: form(), sha256: 'deadbeef' })], deps(enc('pdf')));
    expect(got).toMatchObject({ status: 'document_changed', documentPage: null, synopsis: null });
  });

  it('compares a memorandum by the PDF bytes, not the text', async () => {
    const bytes = enc('the pdf');
    const ok = await locateRows([row({ sourceKind: 'memorandum', sentence: 'nothing here', sha256: sha256Hex(bytes) })], deps(bytes));
    expect(ok[0].status).toBe('located');
    const bad = await locateRows([row({ sourceKind: 'memorandum', sentence: 'nothing here', sha256: sha256Hex(enc(packetText)) })], deps(bytes));
    expect(bad[0].status).toBe('document_changed');
  });

  it('never downloads for a feed row, and reports a failed download', async () => {
    const [feed] = await locateRows([row({ sourceKind: 'legislation_feed', label: null })], deps(null));
    expect(feed.status).toBe('not_pdf');
    const [fail] = await locateRows([row({})], deps(null));
    expect(fail.status).toBe('fetch_failed');
  });

  it('counts coverage by source', async () => {
    const located = await locateRows(
      [row({ sentence: form(), sha256: sha256Hex(enc(packetText)) }), row({ id: 'r2', documentId: 'd2', sourceKind: 'legislation_feed', label: null })],
      deps(enc('pdf')),
    );
    const c = coverage(located);
    expect(c).toMatchObject({ rows: 2, page: 1, amendments: 1, synopsis: 1 });
    expect(c.byKind.packet).toEqual({ rows: 1, page: 1, amendments: 1, synopsis: 1 });
    expect(c.status).toEqual({ located: 1, not_pdf: 1, fetch_failed: 0, document_changed: 0 });
  });
});

describe('checkBillSummaries', () => {
  it('compares a bill summary with the feed synopsis by external id, whitespace collapsed', () => {
    const out = checkBillSummaries(
      [
        { number: 'Res 21-26', externalId: 'onboard-1', summary: 'It recognizes\r\nthe danger.' },
        { number: 'Res 2026-18', externalId: 'onboard-2', summary: '' },
        { number: 'Ord 2026-09', externalId: 'onboard-3', summary: 'Old text.' },
        { number: 'Ord 2026-40', externalId: 'onboard-record:Ord 2026-40', summary: '' },
      ],
      [{ feedId: 1, synopsis: 'It recognizes the danger.' }, { feedId: 2, synopsis: null }, { feedId: 3, synopsis: 'New text.' }],
    );
    expect(out).toMatchObject({ items: 4, same: 1, emptyBoth: 1 });
    expect(out.differs.map((d) => d.number)).toEqual(['Ord 2026-09']);
    expect(out.notInFeed.map((d) => d.number)).toEqual(['Ord 2026-40']);
  });
});
