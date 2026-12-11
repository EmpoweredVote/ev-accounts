import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectTextLayer } from './textLayer.js';

const load = (name: string): string =>
  readFileSync(new URL(`./__fixtures__/${name}.txt`, import.meta.url), 'utf8');

describe('detectTextLayer', () => {
  it('a digital 11-page minutes file (last page blank) has a text layer', () => {
    const r = detectTextLayer(load('2026-07-14'));
    expect(r.status).toBe('text');
    expect(r.pages).toBe(11);
    expect(r.blankPages).toBe(1);
  });

  it('the 15-page copier scan of 2026-08-25 (pdftotext gives only form feeds) needs OCR, not "no votes"', () => {
    const text = load('2026-08-25-scanned');
    expect(text).toBe('\f'.repeat(15));
    const r = detectTextLayer(text);
    expect(r).toEqual({ status: 'needs_ocr', pages: 15, blankPages: 15, leadingTextPages: 0, printableChars: 0 });
  });

  it('a scan with one typed cover page still needs OCR (varies the "all pages blank" property)', () => {
    const cover = load('2026-07-14').split('\f')[0];
    const r = detectTextLayer(cover + '\f' + '\f'.repeat(9));
    expect(r.pages).toBe(10);
    expect(r.blankPages).toBe(9);
    expect(r.status).toBe('needs_ocr');
  });

  it('pdfinfo page count wins when the text has fewer form feeds than pages', () => {
    expect(detectTextLayer('', 59).status).toBe('needs_ocr');
    expect(detectTextLayer('', 59).pages).toBe(59);
  });

  it('empty output with no page count is "empty", never "text"', () => {
    expect(detectTextLayer('').status).toBe('empty');
  });

  // 2025-04-22 (SIGNED, 33 pages): 14 pages of digital minutes end with the signature block, then a 19-page slide
  // deck whose fonts carry no usable text (pdfjs reads nothing; pdftotext reads glyph soup). Measured with
  // countyPdfText 2026-12-10: [1602, 2012, 2499, ..., 680, 969, 0 x 19]. The PDF is 6.5 MB, so the test rebuilds that
  // shape from the minutes text fixture: its first 14 pages, then 19 empty ones.
  const april22 = load('2025-04-22').split('\f').slice(0, 14).join('\f') + '\f'.repeat(20);

  it('digital minutes followed by pages with no text (an attachment): text_then_blank, not a scan', () => {
    const r = detectTextLayer(april22, 33);
    expect(r).toMatchObject({ status: 'text_then_blank', pages: 33, blankPages: 19, leadingTextPages: 14 });
  });

  it('two typed pages before a scan are still a scan (the text run must be at least 3 pages)', () => {
    const two = load('2026-07-14').split('\f').slice(0, 2).join('\f') + '\f'.repeat(14);
    expect(detectTextLayer(two, 15)).toMatchObject({ status: 'needs_ocr', leadingTextPages: 2 });
  });

  it('blank pages between text pages are not a trailing attachment: still a scan when most pages are blank', () => {
    const pages = load('2026-07-14').split('\f');
    const middle = [...pages.slice(0, 3), ...Array(10).fill(''), pages[3]].join('\f') + '\f';
    expect(detectTextLayer(middle).status).toBe('needs_ocr');
  });
});

