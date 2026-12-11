// Tells a scanned PDF from a born-digital one by what each page draws, not by its text.
//
// Two kinds of copier scan carry a text layer: Adobe Paper Capture draws the copier's OCR as invisible text (render
// mode 3) over the page image (2025-07-08, 2025-07-22), and the Toshiba converter draws it as ordinary text behind
// the page image (2025-09-23 to 2025-11-18). Read as text, both look digital, but the words are the copier's OCR
// ("Jennife r Cross ley"), and roll calls in them were dropped or read wrongly. What every scan has, and no
// born-digital minutes file has, is an image covering the whole of page 1 (the masthead page). A born-digital file
// draws only the small seal there. So a file is a scan when page 1, and at least half of all pages, draw an image
// covering most of the page. A digital file with a scanned attachment (2025-04-22: 14 typed pages, then 19 slide
// images) is not a scan, because page 1 is typed.
import type { PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api.js';

/** An image counts as the page when it covers at least this share of the page's width and height. */
const FULL_PAGE = 0.8;

export interface ScanReport {
  scan: boolean;
  pages: number;
  /** 1-based pages that draw a full-page image. */
  imagePages: number[];
}

type Matrix = [number, number, number, number, number, number];
const mul = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** True when the page paints an image whose unit square, under the current transform, covers most of the page. */
async function drawsFullPageImage(doc: PDFDocumentProxy, n: number, OPS: Record<string, number>): Promise<boolean> {
  const page = await doc.getPage(n);
  const [x0, y0, x1, y1] = page.view;
  const w = Math.abs(x1 - x0);
  const h = Math.abs(y1 - y0);
  const ops = await page.getOperatorList();
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  const stack: Matrix[] = [];
  let found = false;
  ops.fnArray.forEach((fn, i) => {
    const args = ops.argsArray[i];
    if (fn === OPS.save) stack.push(ctm);
    else if (fn === OPS.restore) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = mul(ctm, args as Matrix);
    else if (fn === OPS.paintFormXObjectBegin) {
      stack.push(ctm);
      if (Array.isArray(args?.[0]) && args[0].length === 6) ctm = mul(ctm, args[0] as Matrix);
    } else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() ?? [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject) {
      // The image fills the unit square; its drawn size is the length of the transformed axes.
      const iw = Math.hypot(ctm[0], ctm[1]);
      const ih = Math.hypot(ctm[2], ctm[3]);
      const big = (a: number, b: number) => a >= FULL_PAGE * b;
      if ((big(iw, w) && big(ih, h)) || (big(iw, h) && big(ih, w))) found = true;
    }
  });
  page.cleanup();
  return found;
}

export async function detectScan(bytes: Uint8Array): Promise<ScanReport> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  try {
    const doc = await task.promise;
    const imagePages: number[] = [];
    for (let n = 1; n <= doc.numPages; n++) if (await drawsFullPageImage(doc, n, pdfjs.OPS as unknown as Record<string, number>)) imagePages.push(n);
    const scan = imagePages.includes(1) && imagePages.length * 2 >= doc.numPages;
    return { scan, pages: doc.numPages, imagePages };
  } finally {
    await task.destroy();
  }
}
