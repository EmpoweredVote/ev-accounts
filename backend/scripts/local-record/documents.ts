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
 * searched whatever the dates asked for, and marked; a scan with no text is counted as NOT READ.
 *
 * Database: one read of local_record_source_documents (hundreds of rows) and legislative_roll_calls (about a thousand)
 * for one place, inside BEGIN READ ONLY with a 15 s limit. It never touches legislative_votes. Read text is kept in the
 * temporary folder by sha256, so a second search downloads nothing.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { flag, hasFlag, loadBackendEnv } from '../lib/cliEnv.js';
import { findPassages, groupDocuments, parseMeetingList, selectDocuments, type LocalDocument, type StoredRow } from '../lib/localDocuments.js';

const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FLAGS = ['--scope', '--scopes', '--date', '--from', '--to', '--kind', '--search', '--out'];
const KINDS = ['minutes', 'memorandum', 'packet', 'item_text', 'legislation_feed'];
const AT_ONCE = 6;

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
    `SELECT d.kind, d.source_url, d.sha256, d.storage_path, to_char(r.meeting_date, 'YYYY-MM-DD') AS vote_date
       FROM essentials.local_record_source_documents d
       LEFT JOIN (SELECT confirmed_from, min(meeting_date) AS meeting_date FROM essentials.legislative_roll_calls
                   WHERE city_scope = $1 AND confirmed_from IS NOT NULL GROUP BY 1) r ON r.confirmed_from = d.id
      WHERE d.city_scope = $1 AND d.superseded_by IS NULL`, [scope]);
  if (!rows.length) {
    const held = [...new Set((await listScopes()).map((r) => r.city_scope))];
    throw new Error(`we hold no documents for ${scope}. Places we hold: ${held.join(', ')}`);
  }
  const { dated, undated } = selectDocuments(groupDocuments(rows, meetingListFor(scope)), { from, to, kind });
  console.log(`${scope}: ${dated.length} document(s)${from || to ? ` from ${from ?? 'the start'} to ${to ?? 'now'}` : ''}; ${undated.length} more with no known date`);
  const line = (d: LocalDocument) => `${d.date ?? 'NO DATE   '}  ${d.kind.padEnd(11)} ${d.url}`;
  if (!search && !out) {
    for (const d of dated) console.log(line(d));
    if (undated.length) console.log(`The ${undated.length} undated are searched by --search whatever the dates.`);
    return 0;
  }

  const { makeStorage } = await import('../../src/lib/localRecord/refresh.js');
  const { supabaseAdmin } = await import('../../src/lib/supabase.js');
  const { extractPdfText } = await import('../../src/lib/pdfText.js');
  const storage = makeStorage(supabaseAdmin as any);
  const cache = join(tmpdir(), 'ev-local-record-text');
  mkdirSync(cache, { recursive: true });
  const textOf = async (d: LocalDocument): Promise<string> => {
    const file = join(cache, `${d.sha256}.txt`);
    if (existsSync(file)) return readFileSync(file, 'utf8');
    const bytes = await storage.download(d.readPath);
    const text = d.readPath.endsWith('.pdf') ? await extractPdfText(bytes) : new TextDecoder().decode(bytes);
    writeFileSync(file, text);
    return text;
  };

  const todo = search ? [...dated, ...undated] : dated;
  const results: { d: LocalDocument; text: string; error?: string }[] = new Array(todo.length);
  let next = 0;
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (next < todo.length) {
      const i = next++;
      try { results[i] = { d: todo[i], text: await textOf(todo[i]) }; }
      catch (e) { results[i] = { d: todo[i], text: '', error: e instanceof Error ? e.message : String(e) }; }
    }
  }));
  const unread = results.filter((r) => !r.text.trim());
  const kept = results.filter((r) => r.text.trim())
    .map((r) => ({ ...r, hit: search ? findPassages(r.text, search) : null }))
    .filter((r) => !r.hit || r.hit.count > 0);
  for (const { d, hit } of kept) {
    console.log(line(d));
    for (const p of hit?.passages ?? []) console.log(`    … ${p} …`);
    if (hit && hit.count > hit.passages.length) console.log(`    (${hit.count - hit.passages.length} more in this document)`);
  }
  if (search) console.log(`"${search}": in ${kept.length} of ${results.length - unread.length} document(s) read.${kept.length ? '' : ' Our copies do not show it; that is not proof it did not happen.'}`);
  for (const r of unread) console.log(`NOT READ ${line(r.d)} (${r.error ?? 'no text: a scan'})`);
  if (out) {
    mkdirSync(out, { recursive: true });
    for (const { d, text } of kept) {
      writeFileSync(join(out, `${d.date ?? 'no-date'}.${d.kind}.${d.sha256.slice(0, 8)}.txt`),
        `# ${d.kind} | meeting ${d.date ?? 'NOT KNOWN'}${d.dateFrom ? ` (from the ${d.dateFrom})` : ''} | cite ${d.url} | sha256 ${d.sha256}\n${text}\n`);
    }
    console.log(`wrote ${kept.length} file(s) to ${out}`);
  }
  return unread.some((r) => r.error) ? 1 : 0;
}

// exitCode, not exit(): a forced exit can cut off long output that is still being written to a pipe.
main().then((code) => { process.exitCode = code; }).catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
});
