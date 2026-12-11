// Text of a Monroe County minutes PDF, in the shape the county reader expects, plus the page count.
//
// The weekly job runs where pdftotext is not installed, so it rebuilds layout lines from pdfjs text runs
// (onboard/minutes.ts layoutPages), as the Bloomington reader does. Two things differ from minutesTextFromPdf:
//   - pages are joined with a form feed, as pdftotext does, so the county reader's running-header removal and the
//     text-layer check see page boundaries;
//   - the page count comes from the PDF itself. A copier scan has no text runs at all, so a count taken from the text
//     would be 0, and detectTextLayer would call the file "empty" instead of "needs_ocr".
import { extractPdfItems } from '../../pdfText.js';
import { layoutPages } from '../onboard/minutes.js';

export async function countyPdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({ data: new Uint8Array(bytes), verbosity: 0 });
  let pageCount: number;
  try {
    pageCount = (await task.promise).numPages;
  } finally {
    await task.destroy();
  }
  const byPage = new Map(layoutPages(await extractPdfItems(bytes)).map((p) => [p.page, p.lines]));
  const pages = Array.from({ length: pageCount }, (_, i) => (byPage.get(i + 1) ?? []).join('\n'));
  return { text: pages.map((p) => `${p}\n\f`).join(''), pageCount };
}
