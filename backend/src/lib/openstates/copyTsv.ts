/**
 * copyTsv.ts — read one table of an Open States extract (`scripts/stage5/openstates/extract.py`).
 *
 * Each file is Postgres COPY text format with a header row first: tab-separated, `\N` for NULL, and
 * backslash escapes for tab, newline, carriage return and backslash inside a value. Rows are streamed,
 * so a large table (WA personvote.tsv is 129 MB) is never held whole.
 */
import fs from 'node:fs';
import readline from 'node:readline';

const ESCAPES: Record<string, string> = { t: '\t', n: '\n', r: '\r', b: '\b', f: '\f', v: '\v', '\\': '\\' };

/** One COPY text field to its value; `\N` is null. */
export function unescapeCopy(field: string): string | null {
  if (field === '\\N') return null;
  if (!field.includes('\\')) return field;
  return field.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g, (_, e: string) => {
    if (/^[0-7]+$/.test(e)) return String.fromCharCode(parseInt(e, 8));
    if (e[0] === 'x' && e.length > 1) return String.fromCharCode(parseInt(e.slice(1), 16));
    return ESCAPES[e] ?? e;
  });
}

export type CopyRow = Record<string, string | null>;

/**
 * Stream a table's rows. Only the named columns are returned, so a column we must not read (party,
 * for one) never leaves this function. A named column missing from the header throws.
 */
export async function* readCopyTsv(file: string, columns: readonly string[]): AsyncGenerator<CopyRow> {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  let idx: number[] | null = null;
  let width = 0;
  for await (const line of rl) {
    if (idx === null) {
      const header = line.split('\t');
      width = header.length;
      idx = columns.map((c) => {
        const at = header.indexOf(c);
        if (at < 0) throw new Error(`${file}: no column "${c}" (header: ${header.join(', ')})`);
        return at;
      });
      continue;
    }
    if (!line) continue;
    const f = line.split('\t');
    if (f.length !== width) throw new Error(`${file}: a row has ${f.length} fields, the header ${width}`);
    const row: CopyRow = {};
    columns.forEach((c, i) => { row[c] = unescapeCopy(f[idx![i]]); });
    yield row;
  }
  if (idx === null) throw new Error(`${file}: empty (no header row)`);
}
