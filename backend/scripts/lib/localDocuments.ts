/**
 * localDocuments — the pure half of scripts/local-record/documents.ts: which saved council, county and school-board
 * documents answer "what do we hold for this place and these dates".
 *
 * `essentials.local_record_source_documents` holds no meeting date. A date comes from the roll calls the document
 * confirmed, else from the place's meeting list (backend/data/local-record/<slug>/meeting-documents.tsv). A document
 * with neither is reported as undated, never left out: a hidden gap would read as "we hold nothing".
 */
import { createHash } from 'node:crypto';
import { decodeEntities } from '../../src/lib/htmlEntities.js';
import type { MeetingBundle } from '../../src/lib/localRecord/boardDocs/run.js';
import { marginText, stripMargin } from '../../src/lib/localRecord/onboard/minutes.js';

/** One stored copy, current or superseded: an old copy can still hold the meeting date. */
export interface StoredRow {
  kind: string; source_url: string; sha256: string; storage_path: string;
  /** Meeting date (YYYY-MM-DD) of the roll calls this copy confirmed, or null. */
  vote_date: string | null;
  current: boolean;
  /** Any form that sorts by time. */
  fetched_at: string;
}

export interface LocalDocument {
  kind: string; url: string; date: string | null; dateFrom: 'vote' | 'meeting list' | 'document text' | null;
  /** The copy to read: the text copy when it belongs to the current PDF, else the PDF. */
  readPath: string; sha256: string;
}

/** One separately printed piece of a document. `variants` are the readings of it a search tries. */
export interface TextPart { label: string | null; text: string; variants: string[] }

/** A text copy of a PDF is stored under the PDF's address plus a marker (`#ocr-text`, `#inventory-text`). */
export const baseUrl = (url: string): string => url.replace(/#(ocr|inventory)-text$/, '');

const isPdf = (r: StoredRow) => r.storage_path.endsWith('.pdf');

export function groupDocuments(rows: StoredRow[], listDates: Map<string, string>): LocalDocument[] {
  const groups = new Map<string, StoredRow[]>();
  for (const r of rows) {
    const key = `${r.kind}\n${baseUrl(r.source_url)}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].filter((copies) => copies.some((c) => c.current)).map((copies) => {
    const url = baseUrl(copies[0].source_url);
    const current = copies.filter((c) => c.current);
    const pdf = current.find(isPdf); const text = current.find((c) => !isPdf(c));
    // The text copy has its own address, so it stays current when the PDF it was made from is replaced.
    const stale = !!pdf && !!text && copies.some((c) => !c.current && isPdf(c)) && text.fetched_at < pdf.fetched_at;
    const read = (stale ? pdf : text ?? pdf)!;
    const vote = [...current, ...copies].find((c) => c.vote_date)?.vote_date ?? null;
    const listed = listDates.get(url) ?? null;
    return {
      kind: read.kind, url, readPath: read.storage_path, sha256: read.sha256,
      date: vote ?? listed, dateFrom: vote ? 'vote' as const : listed ? 'meeting list' as const : null,
    };
  }).sort(byDate);
}

export const byDate = (a: LocalDocument, b: LocalDocument): number =>
  (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.kind.localeCompare(b.kind) || a.url.localeCompare(b.url);

/** Use the date a document prints only when nothing better is known. */
export const withReadDate = (d: LocalDocument, date: string | null): LocalDocument =>
  d.date || !date ? d : { ...d, date, dateFrom: 'document text' };

/** The address is part of the name: a place may post the same bytes at two addresses. */
export const fileName = (d: LocalDocument): string =>
  `${d.date ?? 'no-date'}.${d.kind}.${d.sha256.slice(0, 8)}-${createHash('sha256').update(d.url).digest('hex').slice(0, 6)}.txt`;

/** Layout text as printed, without its margin column, and the margin alone: a wrapped phrase is whole in one of them. */
export const textVariants = (text: string): string[] => [...new Set([stripMargin(text), marginText(text), text])].filter((v) => v.trim());

const htmlText = (html: string): string => decodeEntities(html
  .replace(/<(script|style)[\s\S]*?<\/\1>|<!--[\s\S]*?-->/gi, ' ')
  .replace(/<\/?(b|i|u|em|strong|span|font|a|sup|sub)\b[^>]*>/gi, '')
  .replace(/<[^>]+>/g, '\n')).replace(/\n\s*\n+/g, '\n').trim();

/** A saved BoardDocs meeting: the minutes and the agenda are one file, and only the minutes can prove a vote. */
export function readBoardDocs(b: Pick<MeetingBundle, 'date' | 'minutesHtml' | 'agendaHtml'>): { date: string; parts: TextPart[] } {
  const part = (label: string, html: string): TextPart => { const text = htmlText(html); return { label, text, variants: [text] }; };
  return { date: b.date, parts: [part('minutes', b.minutesHtml), part('agenda, written before the meeting', b.agendaHtml)].filter((p) => p.text) };
}

export function selectDocuments(
  docs: LocalDocument[], f: { from?: string; to?: string; kind?: string },
): { dated: LocalDocument[]; undated: LocalDocument[] } {
  const ofKind = docs.filter((d) => !f.kind || d.kind === f.kind);
  return {
    dated: ofKind.filter((d) => d.date && (!f.from || d.date >= f.from) && (!f.to || d.date <= f.to)),
    undated: ofKind.filter((d) => !d.date),
  };
}

/** Control characters some PDFs print. One of them makes grep treat the whole output as binary and show nothing. */
// eslint-disable-next-line no-control-regex
export const printable = (s: string): string => s.replace(/[\u0000-\u0008\u000b\u000e-\u001f\u007f]/g, ' ');

/** One line, with one form of quotation mark and dash. */
const flat = (s: string): string => printable(s).replace(/\u00ad/g, '').replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\u201c\u201d]/g, '"')
  .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();

/**
 * The text in lower case with each hyphen inside or ending a word replaced by `by`, and where each character came
 * from. A hyphen may belong to the name (Piedmont-Smith), to a line end (stabili- zation) or be lost in the PDF.
 */
function form(t: string, by: '' | ' '): { s: string; at: number[] } {
  let s = ''; const at: number[] = [];
  const re = /(?<=\w)- ?(?=\w)/g;
  let from = 0;
  const add = (piece: string, start: number) => { for (let k = 0; k < piece.length; k++) { const c = piece[k].toLowerCase(); s += c; for (let n = 0; n < c.length; n++) at.push(start + k); } };
  for (const m of t.matchAll(re)) { add(t.slice(from, m.index), from); if (by) { s += by; at.push(m.index); } from = m.index + m[0].length; }
  add(t.slice(from), from);
  return { s, at };
}

/** Every place the phrase is printed, any case. `count` is all of them; `passages` holds the first `max`. */
export function findPassages(text: string, phrase: string, around = 160, max = 3): { count: number; passages: string[] } {
  const t = flat(text); const p = flat(phrase);
  if (!p) throw new Error('the search phrase is empty');
  const hits = new Map<number, number>(); // start → end, in t
  for (const by of ['', ' '] as const) {
    const { s, at } = form(t, by); const q = form(p, by).s;
    for (let i = s.indexOf(q); i !== -1; i = s.indexOf(q, i + q.length)) hits.set(at[i], at[i + q.length - 1] + 1);
  }
  const all = [...hits].sort((a, b) => a[0] - b[0]);
  return { count: all.length, passages: all.slice(0, max).map(([i, end]) => t.slice(Math.max(0, i - around), end + around).trim()) };
}

/** Search each part in the reading that shows the phrase most often; a labelled part labels its passages. */
export function searchParts(parts: TextPart[], phrase: string): { count: number; passages: string[] } {
  const found = parts.map((p) => {
    const best = p.variants.map((v) => findPassages(v, phrase)).reduce((a, b) => (b.count > a.count ? b : a), { count: 0, passages: [] as string[] });
    return { count: best.count, passages: best.passages.map((x) => (p.label ? `[${p.label}] ${x}` : x)) };
  });
  return { count: found.reduce((n, f) => n + f.count, 0), passages: found.flatMap((f) => f.passages) };
}

/** meeting-documents.tsv → meeting date by address. A malformed row throws: a dropped one would look like a gap. */
export function parseMeetingList(tsv: string): Map<string, string> {
  const out = new Map<string, string>();
  tsv.split('\n').forEach((line, i) => {
    if (!line.trim() || line.startsWith('#') || line.startsWith('date\t')) return;
    const [date, , , url] = line.split('\t');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^https?:\/\//.test(url ?? '')) throw new Error(`meeting-documents.tsv line ${i + 1} is malformed`);
    out.set(url, date);
  });
  return out;
}
