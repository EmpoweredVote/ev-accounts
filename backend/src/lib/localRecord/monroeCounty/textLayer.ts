// Tells a scanned PDF from a digital one, given its `pdftotext` output.
//
// Half of the 2026 Monroe County minutes (08-11, 08-25) are copier scans with no text layer: pdftotext returns
// nothing but one form feed per page. Read naively, that is a meeting with "no votes". This reports `needs_ocr`
// instead, so the gap is visible. It does not do OCR.
import type { TextLayerReport } from './types.js';

/** A page with fewer printable characters than this counts as blank (a typed page number alone stays under it). */
const MIN_CHARS_PER_PAGE = 20;
/** A leading text run shorter than this, before a blank tail, is a typed cover on a scan, not minutes. */
const MIN_LEADING_TEXT_PAGES = 3;

/**
 * @param text pdftotext output (it ends every page with a form feed).
 * @param pageCount the page count from `pdfinfo`, when known. It wins over the form-feed count when larger, so
 *   output that lost its form feeds cannot pass as a short document.
 */
export function detectTextLayer(text: string, pageCount?: number): TextLayerReport {
  const segments = text.split('\f');
  if (segments.length > 1 && segments.at(-1)!.trim() === '') segments.pop();
  const textPages = segments.length === 1 && segments[0].trim() === '' && !text.includes('\f') ? 0 : segments.length;
  const printable = textPages ? segments.map((s) => s.replace(/\s/g, '').length) : [];
  const pages = Math.max(textPages, pageCount ?? 0);
  // Pages pdfinfo counts but pdftotext never emitted are blank too.
  const blankPages = printable.filter((n) => n < MIN_CHARS_PER_PAGE).length + (pages - textPages);
  const printableChars = printable.reduce((a, b) => a + b, 0);
  const firstBlank = printable.findIndex((n) => n < MIN_CHARS_PER_PAGE);
  const leadingTextPages = firstBlank < 0 ? printable.length : firstBlank;
  // Every page after the leading run is blank (pages pdfinfo counts but the text never reached are blank too).
  const blankTail = leadingTextPages + blankPages === pages;

  let status: TextLayerReport['status'];
  if (pages === 0) status = 'empty';
  // Most pages blank: a scan, possibly with a typed cover page. One blank page in a digital file is normal.
  else if (blankPages * 2 > pages) status = blankTail && leadingTextPages >= MIN_LEADING_TEXT_PAGES ? 'text_then_blank' : 'needs_ocr';
  else status = 'text';
  return { status, pages, blankPages, leadingTextPages, printableChars };
}
