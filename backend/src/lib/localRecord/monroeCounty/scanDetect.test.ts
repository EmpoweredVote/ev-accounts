import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countyPdfText } from './pdf.js';
import { detectScan } from './scanDetect.js';
import { detectTextLayer } from './textLayer.js';

const fx = (n: string) => new Uint8Array(readFileSync(new URL(`./__fixtures__/${n}`, import.meta.url)));

describe('detectScan', () => {
  it('a born-digital file is not a scan: the seal on page 1 is small, and one scanned attachment page is not enough', async () => {
    const r = await detectScan(fx('2026-05-26.pdf'));
    expect(r.scan).toBe(false);
    // Page 11 is a scanned attachment, a full-page image: the rule keys on page 1 and on half of all pages.
    expect(r.imagePages).toEqual([11]);
    expect(r.pages).toBe(11);
  });

  it('a copier scan with no text layer is a scan: every page is one full-page image', async () => {
    const r = await detectScan(fx('scans/2025-08-26.pdf'));
    expect(r).toEqual({ scan: true, pages: 2, imagePages: [1, 2] });
  });

  it('a copier scan WITH a text layer (Toshiba) is a scan, though the text-layer check calls it digital', async () => {
    const bytes = fx('scans/2025-10-14.pdf');
    // Control: the job's text-layer check alone passes this file as text, which is why detectScan exists.
    const { text, pageCount } = await countyPdfText(bytes);
    expect(detectTextLayer(text, pageCount).status).not.toBe('needs_ocr');
    const r = await detectScan(bytes);
    expect(r.scan).toBe(true);
    expect(r.imagePages.length).toBe(r.pages);
  });
});
