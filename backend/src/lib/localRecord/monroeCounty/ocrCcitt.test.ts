// A 1-bit CCITT Group 4 scan (the encoding of five 2024 Ellettsville minutes: Epson Scan 2, "CCITTFaxDecode"). pdfjs
// decodes it with a WebAssembly module; without `wasmUrl` it logs "JBig2 failed to initialize" and renders every page
// WHITE, so OCR reads zero words and the file looks like a blank scan. The fixture is one page made with ImageMagick
// (`convert ... -monochrome -compress Group4`, 2.7 KB) holding two known lines.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ocrPdf, pdfjsWasmDir } from './ocr.js';

describe('ocrPdf on a CCITT Group 4 page', () => {
  it('renders it and reads its words', async () => {
    const bytes = new Uint8Array(readFileSync(new URL('./__fixtures__/ccitt-group4-1page.pdf', import.meta.url)));
    const r = await ocrPdf(bytes);
    expect(r.pages[0].words).toBeGreaterThan(5);
    expect(r.text).toMatch(/Roll call vote/);
    expect(r.text).toMatch(/Oldham/);
  }, 120_000);
  it('the wasm directory is a plain path ending in / and holds the decoder', () => {
    const d = pdfjsWasmDir();
    expect(d.endsWith('/')).toBe(true);
    expect(d.startsWith('file:')).toBe(false);
    expect(readFileSync(`${d}jbig2.wasm`).length).toBeGreaterThan(1000);
  });
});
