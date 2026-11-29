// Where a sponsor sentence sits in its PDF, and the amendment's own Synopsis paragraph.
//
// Two facts the voter-facing sponsorship list shows beside each row, both read from the city's own document:
//   - documentPage: the 1-based PDF page the sponsor sentence is printed on, so a link can open the PDF at #page=N.
//   - synopsis: for an amendment or a reasonable condition, the paragraph the city printed as its Synopsis, verbatim
//     (wrapped lines joined, nothing else changed). It may open "This amendment, sponsored by Councilmember X, ...":
//     it is stored as printed.
// Both are null whenever the document does not say so unambiguously. A wrong page or another amendment's synopsis
// would be shown to voters as fact, so an empty field is always preferred to a guess.
import { extractPdfItems } from '../../pdfText.js';
import { layoutPages, stripMargin } from './minutes.js';

/** A PDF's layout text kept per page (see layoutPages). Joining every page's lines gives minutesTextFromPdf. */
export interface PdfLayout {
  pages: { page: number; lines: string[] }[];
}

export async function pdfLayout(bytes: Uint8Array): Promise<PdfLayout> {
  return { pages: layoutPages(await extractPdfItems(bytes)) };
}

/** The layout text, exactly as minutesTextFromPdf gives it. */
export const layoutText = (layout: PdfLayout): string => layout.pages.flatMap((p) => p.lines).join('\n');

/** The 1-based PDF page of line `line` of layoutText (an index into its split('\n')); null when out of range. */
export function pageOfLine(layout: PdfLayout, line: number): number | null {
  if (!Number.isInteger(line) || line < 0) return null;
  let start = 0;
  for (const p of layout.pages) {
    if (line < start + p.lines.length) return p.page;
    start += p.lines.length;
  }
  return null;
}

/** Text with every whitespace character removed: a sentence and its page compare whatever the line wrapping was. */
const squash = (s: string): string => s.replace(/[\s\u200b\u00ad]+/g, '');

/**
 * Every page on which `sentence` starts, read two ways (the page as laid out, and with the right margin column and
 * page footers dropped, which is the text the minutes reader quotes from). Sorted, without repeats.
 */
export function sentencePages(layout: PdfLayout, sentence: string): number[] {
  const target = squash(sentence);
  const found = new Set<number>();
  if (!target) return [];
  for (const variant of ['raw', 'stripped'] as const) {
    let flat = '';
    const starts: { page: number; at: number }[] = [];
    for (const p of layout.pages) {
      starts.push({ page: p.page, at: flat.length });
      const text = p.lines.join('\n');
      flat += squash(variant === 'raw' ? text : stripMargin(text));
    }
    for (let i = flat.indexOf(target); i >= 0; i = flat.indexOf(target, i + 1)) {
      let page = starts[0].page;
      for (const s of starts) if (s.at <= i) page = s.page;
      found.add(page);
    }
  }
  return [...found].sort((a, b) => a - b);
}

/**
 * The page of a sponsor sentence. With `line` (a packet form's names line, an index into layoutText), that line's
 * page. Otherwise the one page the sentence is printed on; null when it is printed on none or on more than one.
 */
export function documentPage(layout: PdfLayout, at: { sentence: string; line?: number | null }): number | null {
  if (at.line != null) {
    const page = pageOfLine(layout, at.line);
    // The line must hold the start of the sentence, or the index belongs to some other text.
    const lines = layout.pages.flatMap((p) => p.lines);
    const here = squash(lines.slice(at.line, at.line + 3).join(' '));
    return page !== null && here.startsWith(squash(at.sentence).slice(0, Math.min(40, squash(at.sentence).length))) ? page : null;
  }
  const pages = sentencePages(layout, at.sentence);
  return pages.length === 1 ? pages[0] : null;
}

// ---- the Synopsis paragraph --------------------------------------------------------------------------------------

/** "Amendment 01" / "Reasonable Condition 5" / "RC 05" to one key ("Amendment 1", "Reasonable Condition 5"). */
function labelKey(kind: string, number: string): string {
  const n = Number(number.replace(/[Oo]/g, '0'));
  return /^amendment$/i.test(kind) ? `Amendment ${n}` : `Reasonable Condition ${n}`;
}

/**
 * A synopsis heading at the start of a line: "Amendment 02 Synopsis:", "Amendment #3 (revised) Synopsis:",
 * "Reasonable Condition #5: This ..." (no "Synopsis", text must follow the colon). A sub-amendment heading ("Amendment
 * A to Amendment 01 Synopsis:") does not match: its synopsis is not the amendment's.
 */
const LABEL_HEADING =
  /^(Amendment|Reasonable Condition|RC)\s+#?\s*([0-9Oo]+)(?:\s+\(?revised\)?)?\s*(?:Synopsis\s*:?|:(?=\s*\S))\s*/i;
/** A packet form's "Synopsis" / "Synopsis:" / "Synopsis and Intent" heading line, with the paragraph on the same line or the lines below. */
const FORM_HEADING = /^Synopsis(?:\s+and\s+Intent)?\s*(?::.*)?$/i;
const FORM_SYNOPSIS = /^Synopsis(?:\s+and\s+Intent)?\s*:?\s*/i;
/** Where a packet form ends: the next form's "Amendment #:" or names line. */
const NEXT_FORM = /^(?:[●•▪◦]\s*)?(?:Amendment\s*(?:#|No\.?)?\s*:|(?:Submitted\s+by|Sponsors?)\s*:)/i;
/** How far below a form's names line its Synopsis may be (the form's own text, about two pages). */
const FORM_REACH = 160;
/** A motion or a vote glued onto the paragraph: the paragraph did not end where the synopsis did. */
const MOTION = /\b[A-Z][A-Za-z'’-]+\s+moved\b|\bseconded\b|\bIt\s+was\s+moved\b|\bRoll\s+call\b/;
const MAX_LENGTH = 3000;

/** Join wrapped lines: a line ending in a hyphen after a letter joins with no space ("pre-" "submittal"). */
function joinWrapped(lines: string[]): string {
  let s = '';
  for (const l of lines.map((x) => x.replace(/\s+/g, ' ').trim())) {
    if (!l) continue;
    if (!s) s = l;
    else if (/[A-Za-z]-$/.test(s)) s += l;
    else s += ` ${l}`;
  }
  return s;
}

interface Line {
  text: string;
  page: number;
}

/**
 * The paragraph that starts with `first` (the heading line's text after the heading) and runs on through the lines
 * from `from` up to the first blank line. null when it runs off its page (a paragraph split by a page break holds the
 * page's footer and header), does not end a sentence, holds a motion, or is empty.
 */
function paragraph(lines: Line[], headingAt: number, first: string): string | null {
  const page = lines[headingAt].page;
  const parts = [first];
  let k = headingAt + 1;
  // A heading alone on its line ("Synopsis and Intent") may have a blank line or two before its paragraph.
  if (!first.trim()) {
    let skipped = 0;
    while (k < lines.length && !lines[k].text.trim() && skipped < 2) {
      k++;
      skipped++;
    }
    if (k < lines.length && lines[k].page !== page) return null;
  }
  for (; k < lines.length; k++) {
    if (!lines[k].text.trim()) break;
    if (lines[k].page !== page) return null;
    parts.push(lines[k].text);
  }
  const text = joinWrapped(parts);
  if (!text || text.length > MAX_LENGTH) return null;
  if (!/[.!?]["”’)]?$/.test(text)) return null;
  if (MOTION.test(text)) return null;
  return text;
}

/** Lines of the layout, each with its page; `strip` drops the right margin column and footers, page by page. */
function linesOf(layout: PdfLayout, strip: boolean): Line[] {
  return layout.pages.flatMap((p) => {
    const text = strip ? stripMargin(p.lines.join('\n')) : p.lines.join('\n');
    return text.split('\n').map((t) => ({ text: t, page: p.page }));
  });
}

/**
 * The Synopsis paragraph of an amendment or a reasonable condition, verbatim, or null.
 *   - With `line` (a packet form's names line): the one "Synopsis" heading in that form, below the names line and
 *     before the next form.
 *   - Otherwise: the one paragraph headed "<label> Synopsis:" (or "<label>:") whose text holds the sponsor sentence.
 * Two different paragraphs, none, or one that fails the paragraph checks: null.
 */
export function amendmentSynopsis(
  layout: PdfLayout,
  at: { label: string | null; sentence: string; line?: number | null },
): string | null {
  if (!at.label) return null;
  const want = /^(Amendment|Reasonable Condition)\s+(\d+)$/.exec(at.label);
  if (!want) return null;
  const key = labelKey(want[1], want[2]);

  if (at.line != null) {
    const lines = linesOf(layout, false);
    if (at.line < 0 || at.line >= lines.length) return null;
    const heads: number[] = [];
    for (let k = at.line + 1; k < Math.min(lines.length, at.line + FORM_REACH); k++) {
      const t = lines[k].text.trim();
      if (NEXT_FORM.test(t)) break;
      if (FORM_HEADING.test(t)) heads.push(k);
    }
    if (heads.length !== 1) return null;
    const t = lines[heads[0]].text.trim();
    return paragraph(lines, heads[0], t.replace(FORM_SYNOPSIS, ''));
  }

  const target = squash(at.sentence);
  const found = new Set<string>();
  for (const strip of [true, false]) {
    const lines = linesOf(layout, strip);
    lines.forEach((l, k) => {
      const t = l.text.trim();
      const h = LABEL_HEADING.exec(t);
      if (!h || labelKey(h[1], h[2]) !== key) return;
      const text = paragraph(lines, k, t.slice(h[0].length));
      if (text && target && squash(text).includes(target)) found.add(text);
    });
    if (found.size) break; // the margin-stripped reading is the one the minutes reader quotes; use it when it answers
  }
  return found.size === 1 ? [...found][0] : null;
}

/** Page and synopsis for one sponsor finding read from this document. */
export function locateSponsor(
  layout: PdfLayout,
  at: { label: string | null; sentence: string; line?: number | null },
): { documentPage: number | null; synopsis: string | null } {
  return { documentPage: documentPage(layout, at), synopsis: amendmentSynopsis(layout, at) };
}

/**
 * Each finding with its page and synopsis set from this document's layout. `text` is the text the findings were read
 * from: a finding's `line` is trusted only when that text is exactly this layout's text (else the line could index
 * other text), and the sentence is searched for instead.
 */
export function locateFindings<
  F extends { label: string | null; found: { sentence: string; line?: number }; documentPage?: number | null; synopsis?: string | null },
>(layout: PdfLayout, text: string, findings: F[]): F[] {
  const sameText = layoutText(layout) === text;
  return findings.map((f) => ({
    ...f,
    ...locateSponsor(layout, { label: f.label, sentence: f.found.sentence, line: sameText ? f.found.line ?? null : null }),
  }));
}
