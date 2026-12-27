/**
 * localDocuments — the pure half of scripts/local-record/documents.ts: which saved council, county and school-board
 * documents answer "what do we hold for this place and these dates".
 *
 * `essentials.local_record_source_documents` holds no meeting date. A date comes from the roll calls the document
 * confirmed, else from the place's meeting list (backend/data/local-record/<slug>/meeting-documents.tsv). A document
 * with neither is reported as undated, never left out: a hidden gap would read as "we hold nothing".
 */
export interface StoredRow {
  kind: string; source_url: string; sha256: string; storage_path: string;
  /** Meeting date (YYYY-MM-DD) of the roll calls this copy confirmed, or null. */
  vote_date: string | null;
}

export interface LocalDocument {
  kind: string; url: string; date: string | null; dateFrom: 'vote' | 'meeting list' | null;
  /** The copy to read: the text copy when there is one, else the PDF. */
  readPath: string; sha256: string;
}

/** A text copy of a PDF is stored under the PDF's address plus a marker (`#ocr-text`, `#inventory-text`). */
export const baseUrl = (url: string): string => url.replace(/#(ocr|inventory)-text$/, '');

export function groupDocuments(rows: StoredRow[], listDates: Map<string, string>): LocalDocument[] {
  const groups = new Map<string, StoredRow[]>();
  for (const r of rows) {
    const key = `${r.kind}\n${baseUrl(r.source_url)}`;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.values()].map((copies) => {
    const url = baseUrl(copies[0].source_url);
    const read = copies.find((c) => c.storage_path.endsWith('.txt')) ?? copies[0];
    const vote = copies.find((c) => c.vote_date)?.vote_date ?? null;
    const listed = listDates.get(url) ?? null;
    return {
      kind: read.kind, url, readPath: read.storage_path, sha256: read.sha256,
      date: vote ?? listed, dateFrom: vote ? 'vote' as const : listed ? 'meeting list' as const : null,
    };
  }).sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.kind.localeCompare(b.kind) || a.url.localeCompare(b.url));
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

/** One line of text: runs of white space become one space, and a word split at a hyphen is joined at the hyphen. */
const flat = (s: string): string => s.replace(/\s+/g, ' ').replace(/(\w)- (?=\w)/g, '$1-');

/** Every place the phrase is printed, any case. `count` is all of them; `passages` holds the first `max`. */
export function findPassages(text: string, phrase: string, around = 160, max = 3): { count: number; passages: string[] } {
  const t = flat(text); const low = t.toLowerCase(); const p = flat(phrase).trim().toLowerCase();
  if (!p) throw new Error('the search phrase is empty');
  const passages: string[] = [];
  let count = 0;
  for (let i = low.indexOf(p); i !== -1; i = low.indexOf(p, i + p.length)) {
    count++;
    if (passages.length < max) passages.push(t.slice(Math.max(0, i - around), i + p.length + around).trim());
  }
  return { count, passages };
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
