import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countyPdfText } from './pdf.js';
import { parseCountyMinutes } from './minutes.js';
import { detectTextLayer } from './textLayer.js';

/** A valid PDF of `n` pages with no text at all: what a copier scan looks like to a text extractor. */
export function blankPdf(n: number): Uint8Array {
  const objs: string[] = [];
  objs.push('<< /Type /Catalog /Pages 2 0 R >>');
  const kids = Array.from({ length: n }, (_, i) => `${3 + i} 0 R`).join(' ');
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`);
  for (let i = 0; i < n; i++) objs.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>');
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(out);
}

describe('countyPdfText', () => {
  it('a PDF whose pages carry no text: page count kept, so the text layer check says needs_ocr, never "empty"', async () => {
    const r = await countyPdfText(blankPdf(3));
    expect(r.pageCount).toBe(3);
    expect(detectTextLayer(r.text, r.pageCount).status).toBe('needs_ocr');
    // Control on the page count: the same text without it is "empty", the state this function exists to avoid.
    expect(detectTextLayer('', undefined).status).toBe('empty');
  });

  it('the real 2026-05-26 minutes (11 pages): one form feed per page, and the reader finds its 11 roll calls', async () => {
    const r = await countyPdfText(new Uint8Array(readFileSync(new URL('./__fixtures__/2026-05-26.pdf', import.meta.url))));
    expect(r.pageCount).toBe(11);
    expect(r.text.split('\f')).toHaveLength(12);
    expect(detectTextLayer(r.text, r.pageCount).status).toBe('text');
    const p = parseCountyMinutes(r.text);
    expect(p.meetingDate).toBe('2026-05-26');
    expect(p.rollCalls).toHaveLength(11);
    expect(p.unparsed).toEqual([]);
  });
});
