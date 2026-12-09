/**
 * skipped-people.ts — build backend/data/bill-history/skipped-people.tsv, the list of past votes the bill-history loaders
 * skipped and whose they are ("auto-fill on add", src/lib/billHistory/skippedPeople.ts has the rule). Writes only the file.
 *
 *   npx tsx scripts/bill-history/skipped-people.ts --manifest <manifest.tsv> [--merge] [--out <file>]
 *
 *   --manifest  one report per line, tab-separated: `<kind>\t<report path>\t<extra>`.
 *                 supplement  a legiscan-supplement.ts --out report (its flags and session are in it); extra empty.
 *                 openstates  an openstates-import.ts --json report; extra `<ST>\t<extract dir>` (the dir gives each
 *                             person's seats from membership.tsv + post.tsv only: never person.tsv, which holds party).
 *                 disk        a legiscan-disk-import.ts --json report; extra = the flags the session was loaded with
 *                             (e.g. `--chamber lower`), or empty.
 *               A later line for the same loader and session replaces an earlier one.
 *   --merge     keep the rows of sessions the manifest does not cover (default: the list is the manifest alone).
 *   --out       default data/bill-history/skipped-people.tsv.
 *
 * After a loader run that skips people, add its report here with --merge, so a later link fills them.
 * Reads the database only for session ids (essentials.legislative_sessions, small). Never reads party.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';
import { formatSkippedList, mergeLists, parseSkippedList, rowsFromDiskImportReport, rowsFromOpenStatesPlans, rowsFromSupplementReport,
  type SkippedRow } from '../../src/lib/billHistory/skippedPeople.js';
import { SKIPPED_PEOPLE_PATH } from '../../src/lib/billHistory/skippedVotesCheck.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';

const RESEARCH = path.resolve(process.env.HOME ?? '', 'Documents/GitHub/.planning/research/bill-history');
const rel = (f: string) => (path.resolve(f).startsWith(RESEARCH) ? path.relative(RESEARCH, path.resolve(f)) : path.basename(f));

function tsv(file: string): Record<string, string>[] {
  const [head, ...lines] = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const cols = head.split('\t');
  return lines.map((l) => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], v])));
}

/** Each person's seats from the extract: membership rows with a post (party memberships carry none). */
function seatsFromExtract(dir: string): Map<string, { role: string; district: string }> {
  const posts = new Map(tsv(path.join(dir, 'post.tsv')).map((p) => [p.id, p]));
  const by = new Map<string, { start: string; role: string; district: string }[]>();
  for (const m of tsv(path.join(dir, 'membership.tsv'))) {
    const p = m.post_id && posts.get(m.post_id);
    if (!p) continue;
    by.set(m.person_id, [...(by.get(m.person_id) ?? []), { start: m.start_date ?? '', role: p.role ?? '', district: p.label ?? '' }]);
  }
  const out = new Map<string, { role: string; district: string }>();
  for (const [id, ms] of by) {
    ms.sort((a, b) => (a.start < b.start ? -1 : 1));
    const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))];
    out.set(id, { role: uniq(ms.map((m) => m.role)).join('; '), district: uniq(ms.map((m) => `${m.role ? m.role[0] : ''}${m.district}`)).join('; ') });
  }
  return out;
}

async function sessionIds(state: string, source: 'openstates' | 'legiscan', key: 'external_id'): Promise<Map<string, string>> {
  const { rows } = await pool.query(`SELECT ${key} AS k, id::text AS id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND source = $2`,
    [jurisdictionFor(state), source]);
  return new Map(rows.map((r) => [String(r.k), String(r.id)]));
}

async function main(argv: string[]): Promise<number> {
  const manifest = flagValue(argv, '--manifest');
  const out = flagValue(argv, '--out') ?? SKIPPED_PEOPLE_PATH;
  if (!manifest) { console.error('usage: --manifest <file> [--merge] [--out <file>]'); return 2; }
  let rows: SkippedRow[] = [];
  for (const line of fs.readFileSync(manifest, 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#'))) {
    const [kind, file, ...extra] = line.split('\t');
    const j = JSON.parse(fs.readFileSync(file, 'utf8'));
    let got: SkippedRow[];
    if (kind === 'supplement') {
      // Reports before 2026-12-09 do not record --carry-over; the run's own log line does ("carry-over (--carry-over): …").
      const log = file.replace(/\.json$/, '.log');
      if (j.carryOver === undefined && fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes('carry-over (--carry-over)')) j.carryOver = true;
      got = rowsFromSupplementReport(j, rel(file));
    } else if (kind === 'openstates') {
      const [state, extract] = extra;
      const ids = await sessionIds(state, 'openstates', 'external_id');
      // The report names Open States sessions by identifier; their stored row by the dump's session id.
      const byIdent = new Map<string, string>();
      const unloaded: string[] = [];
      for (const p of j) {
        const sid = p.session?.externalId ? ids.get(String(p.session.externalId)) : undefined;
        if (sid) byIdent.set(p.identifier, sid); else if (p.status === 'load') unloaded.push(p.identifier);
      }
      if (unloaded.length) console.log(`  ${state}: not loaded, left out: ${unloaded.join(', ')}`);
      got = rowsFromOpenStatesPlans(state, j.filter((p: { identifier: string }) => byIdent.has(p.identifier)), byIdent, seatsFromExtract(extract), rel(file));
    } else if (kind === 'disk') {
      got = rowsFromDiskImportReport(j, await sessionIds(j.state, 'legiscan', 'external_id'), (extra[0] ?? '').trim(), rel(file));
    } else {
      throw new Error(`manifest: unknown kind ${kind}`);
    }
    console.log(`${kind} ${rel(file)}: ${got.length} rows`);
    rows = mergeLists(rows, got);
  }
  if (argv.includes('--merge') && fs.existsSync(out)) rows = mergeLists(parseSkippedList(fs.readFileSync(out, 'utf8')), rows);
  fs.writeFileSync(out, formatSkippedList(rows));
  const people = new Set(rows.map((r) => `${r.source}:${r.personId}`));
  console.log(`wrote ${out}: ${rows.length} rows, ${people.size} people, ${rows.reduce((s, r) => s + r.votes, 0).toLocaleString('en-US')} votes`);
  return 0;
}

main(process.argv.slice(2)).then(async (c) => { await pool.end(); process.exit(c); }, async (e) => { console.error(e); await pool.end(); process.exit(1); });
