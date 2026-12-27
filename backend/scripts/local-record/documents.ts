/**
 * documents.ts — find and read the council, county and school-board documents we already hold. No web request to the
 * place's site, no model call, no write.
 *
 *   npm run local-record:documents --prefix backend -- --scopes
 *   npm run local-record:documents --prefix backend -- --scope place:1805860 --date 2025-03-05
 *   npm run local-record:documents --prefix backend -- --scope place:1805860 --from 2024-01-01 --to 2024-12-31 \
 *       [--kind minutes|memorandum|packet|item_text] [--search "rent control"] [--out <abs dir>]
 *
 * --scopes lists the places we hold documents for. --search prints each document that prints the phrase, with the
 * words around it. --out saves the text of each document in the result (with --search: only the ones that matched),
 * with a first `#` line giving the official address to cite.
 *
 * 🔴 Finding nothing means our copies do not show it, never that it did not happen. A document with no known date is
 * searched whatever the dates asked for, and marked; a scan with no text is listed as NOT READ, and a PDF with some
 * pages without text as PARTLY READ with the page numbers.
 *
 * Database: one read of local_record_source_documents (hundreds of rows) and legislative_roll_calls (about a thousand)
 * for one place, inside BEGIN READ ONLY with a 15 s limit. It never touches legislative_votes. Read text is kept in the
 * temporary folder by sha256, so a second search downloads nothing.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { flag, hasFlag, loadBackendEnv } from '../lib/cliEnv.js';
import {
  byDate, fileName, groupDocuments, parseMeetingList, printable, readBoardDocs, searchParts, selectDocuments, textVariants, withReadDate,
  type LocalDocument, type StoredRow, type TextPart,
} from '../lib/localDocuments.js';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FLAGS = ['--scope', '--scopes', '--date', '--from', '--to', '--kind', '--search', '--out'];
const KINDS = ['minutes', 'memorandum', 'packet', 'item_text', 'legislation_feed'];
const AT_ONCE = 6;
/** Kinds that belong to one meeting and print its date. An item's text prints other dates, so none is read from it. */
const MEETING_KINDS = ['minutes', 'memorandum', 'packet'];

/** What reading one stored copy gives. `emptyPages`: PDF pages with no text, a scan or a blank page. */
interface ReadCopy { parts: TextPart[]; date: string | null; emptyPages: number[] }
interface Result { d: LocalDocument; read: ReadCopy; error?: string }

async function read<T extends pg.QueryResultRow>(sql: string, params: unknown[]): Promise<T[]> {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout = '15s'");
    return (await client.query<T>(sql, params)).rows;
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    await client.end();
  }
}

const listScopes = () => read<{ city_scope: string; kind: string; n: string }>(
  `SELECT city_scope, kind, count(*) AS n FROM essentials.local_record_source_documents
    WHERE superseded_by IS NULL GROUP BY 1, 2 ORDER BY 1, 2`, []);

function meetingListFor(scope: string): Map<string, string> {
  const root = join(backendDir, 'data/local-record');
  const cities = JSON.parse(readFileSync(join(root, 'cities.json'), 'utf8')) as { scope: string; slug: string }[];
  const slug = cities.find((c) => c.scope === scope)?.slug;
  const file = slug && join(root, slug, 'meeting-documents.tsv');
  return file && existsSync(file) ? parseMeetingList(readFileSync(file, 'utf8')) : new Map();
}

async function main(): Promise<number> {
  const argv = process.argv.slice(2);
  const unknown = argv.filter((a) => a.startsWith('--') && !FLAGS.includes(a));
  if (unknown.length) throw new Error(`unknown flag ${unknown.join(', ')}; known: ${FLAGS.join(' ')}`);
  const scope = flag(argv, '--scope'); const date = flag(argv, '--date'); const kind = flag(argv, '--kind');
  const from = date ?? flag(argv, '--from'); const to = date ?? flag(argv, '--to');
  const search = flag(argv, '--search'); const out = flag(argv, '--out');
  for (const d of [from, to]) if (d && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`dates are YYYY-MM-DD, not ${d}`);
  if (kind && !KINDS.includes(kind)) throw new Error(`--kind is one of ${KINDS.join(', ')}`);
  if (out && !isAbsolute(out)) throw new Error('--out must be an absolute path (npm runs this from backend/)');
  if (!scope && !hasFlag(argv, '--scopes')) throw new Error('give --scope <place>, or --scopes to list the places we hold');
  loadBackendEnv(backendDir);
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (expected in backend/.env)');

  if (!scope) {
    for (const r of await listScopes()) console.log(`${r.city_scope}\t${r.kind}\t${r.n}`);
    return 0;
  }
  const rows = await read<StoredRow>(
    `SELECT d.kind, d.source_url, d.sha256, d.storage_path, to_char(r.meeting_date, 'YYYY-MM-DD') AS vote_date,
            d.superseded_by IS NULL AS current, to_char(d.fetched_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') AS fetched_at
       FROM essentials.local_record_source_documents d
       LEFT JOIN (SELECT confirmed_from, min(meeting_date) AS meeting_date FROM essentials.legislative_roll_calls
                   WHERE city_scope = $1 AND confirmed_from IS NOT NULL GROUP BY 1) r ON r.confirmed_from = d.id
      WHERE d.city_scope = $1`, [scope]);
  if (!rows.length) {
    const held = [...new Set((await listScopes()).map((r) => r.city_scope))];
    throw new Error(`we hold no documents for ${scope}. Places we hold: ${held.join(', ')}`);
  }
  const reader = await makeReader();
  let docs = groupDocuments(rows, meetingListFor(scope));
  if (from || to) {
    // A date range must not lose a meeting document only because no vote or list dates it: read the date it prints.
    const noDate = docs.filter((d) => !d.date && MEETING_KINDS.includes(d.kind) && (!kind || d.kind === kind));
    const dates = new Map((await reader(noDate)).map((r) => [r.d, r.read.date]));
    docs = docs.map((d) => withReadDate(d, dates.get(d) ?? null)).sort(byDate);
  }
  const { dated, undated } = selectDocuments(docs, { from, to, kind });
  console.log(`${scope}: ${dated.length} document(s)${from || to ? ` from ${from ?? 'the start'} to ${to ?? 'now'}` : ''}; ${undated.length} more with no known date`);
  const line = (d: LocalDocument) => `${d.date ?? 'NO DATE   '}  ${d.kind.padEnd(11)} ${d.url}${d.dateFrom === 'document text' ? '  (date as printed in the document)' : ''}`;
  if (!search) {
    if (!out) for (const d of dated) console.log(line(d));
    const meetings = undated.filter((d) => MEETING_KINDS.includes(d.kind));
    for (const d of meetings) console.log(`NOT PLACED ${line(d)}`);
    if (undated.length > meetings.length) console.log(`${undated.length - meetings.length} item texts and lists carry no meeting date; --search reads them whatever the dates.`);
    if (!out) return 0;
  }

  const results = await reader(search ? [...dated, ...undated] : dated);
  const words = (r: Result) => r.read.parts.some((p) => p.text.trim());
  const unread = results.filter((r) => !words(r));
  const kept = results.filter(words)
    .map((r) => ({ ...r, hit: search ? searchParts(r.read.parts, search) : null }))
    .filter((r) => !r.hit || r.hit.count > 0);
  for (const { d, hit } of kept) {
    console.log(line(d));
    for (const p of hit?.passages ?? []) console.log(`    … ${p} …`);
    if (hit && hit.count > hit.passages.length) console.log(`    (${hit.count - hit.passages.length} more in this document)`);
  }
  if (search) console.log(`"${search}": in ${kept.length} of ${results.length - unread.length} document(s) read.${kept.length ? '' : ' Our copies do not show it; that is not proof it did not happen.'}`);
  for (const r of results) if (words(r) && r.read.emptyPages.length) console.log(`PARTLY READ ${line(r.d)} (no text on page ${r.read.emptyPages.join(', ')}: a scan or a blank page)`);
  for (const r of unread) console.log(`NOT READ ${line(r.d)} (${r.error ?? 'no text: a scan'})`);
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const { d, read: r } of kept) {
      const text = printable(r.parts.map((p) => (p.label ? `[${p.label.toUpperCase()}]\n${p.text}` : p.text)).join('\n\n'));
      const gaps = r.emptyPages.length ? ` | NO TEXT on page ${r.emptyPages.join(', ')}` : '';
      writeFileSync(join(out, fileName(d)),
        `# ${d.kind} | meeting ${d.date ?? 'NOT KNOWN'}${d.dateFrom ? ` (from the ${d.dateFrom})` : ''} | cite ${d.url} | sha256 ${d.sha256}${gaps}\n${text}\n`);
    }
    console.log(`wrote ${kept.length} file(s) to ${out}`);
  }
  return unread.some((r) => r.error) ? 1 : 0;
}

/** Reads stored copies, a few at a time, keeping what it read by sha256. A failed read is a result with `error`. */
async function makeReader() {
  const { makeStorage } = await import('../../src/lib/localRecord/refresh.js');
  const { supabaseAdmin } = await import('../../src/lib/supabase.js');
  const { extractPdfItems, extractPdfPages } = await import('../../src/lib/pdfText.js');
  const { layoutLines, printedMeetingDate } = await import('../../src/lib/localRecord/onboard/minutes.js');
  const { decodeBundle } = await import('../../src/lib/localRecord/boardDocs/run.js');
  const storage = makeStorage(supabaseAdmin);
  const cache = join(tmpdir(), 'ev-local-record-read-v2');
  mkdirSync(cache, { recursive: true });

  const readCopy = async (d: LocalDocument): Promise<ReadCopy> => {
    const file = join(cache, `${d.sha256}.json`);
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as ReadCopy;
    const bytes = await storage.download(d.readPath);
    let out: ReadCopy;
    if (d.readPath.endsWith('.pdf')) {
      const pages = await extractPdfPages(bytes);
      const text = layoutLines(await extractPdfItems(bytes)).join('\n');
      const plain = pages.filter(Boolean).join('\n');
      out = { parts: [{ label: null, text: text.trim() ? text : plain, variants: [...textVariants(text), plain] }],
        date: printedMeetingDate(text), emptyPages: pages.flatMap((p, i) => (p ? [] : [i + 1])) };
    } else {
      const text = new TextDecoder().decode(bytes);
      out = /^\s*\{\s*"kind"\s*:\s*"boarddocs-meeting"/.test(text)
        ? { ...readBoardDocs(decodeBundle(bytes)), emptyPages: [] }
        : { parts: [{ label: null, text, variants: textVariants(text) }], date: printedMeetingDate(text), emptyPages: [] };
    }
    // Write beside, then rename: a cut-off file would later be read as the whole document.
    const part = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}`;
    writeFileSync(part, JSON.stringify(out));
    renameSync(part, file);
    return out;
  };

  return async (docs: LocalDocument[]): Promise<Result[]> => {
    const results: Result[] = new Array(docs.length);
    let next = 0;
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (next < docs.length) {
        const i = next++;
        try { results[i] = { d: docs[i], read: await readCopy(docs[i]) }; }
        catch (e) { results[i] = { d: docs[i], read: { parts: [], date: null, emptyPages: [] }, error: e instanceof Error ? e.message : String(e) }; }
      }
    }));
    return results;
  };
}

// exitCode, not exit(): a forced exit can cut off long output that is still being written to a pipe.
main().then((code) => { process.exitCode = code; }).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
