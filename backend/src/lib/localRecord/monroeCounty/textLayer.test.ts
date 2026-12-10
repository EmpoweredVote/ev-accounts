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
    expect(r).toEqual({ status: 'needs_ocr', pages: 15, blankPages: 15, printableChars: 0 });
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
});
