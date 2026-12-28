/**
 * source-store.ts — CLI for the season-topic-prep source store.
 *
 * Usage:
 *   npx tsx scripts/source-store.ts validate [--root <dir>]
 *   npx tsx scripts/source-store.ts merge --from <abs staging dir> [--root <dir>] [--people <abs file of politician ids>]
 *   npx tsx scripts/source-store.ts topic-list-hash --season open|draft|<uuid>
 *
 * `validate` checks every file in the store against its schema. Exits 1 and prints each problem if any
 * file is broken, so a bad hand edit is caught before it is committed. Exits 1 too when the folder is missing or holds no
 * file of the store (it said OK for such a folder, 2026-12-24), and prints how many files it read.
 * `merge` folds a staging store (written with `--root` by a run that could not commit) into the repo
 * store by the usual merge rules. It validates the staging store first and refuses a broken one. A finding that the
 * store's git history holds and the store no longer does was removed on purpose: it stays out, and is printed.
 * `--people` merges the findings of those people only; every other findings file is left alone and counted.
 * `topic-list-hash` prints the `topic_list_hash` for a season's served topic list (read-only; it opens
 * its own pg Pool from DATABASE_URL, loaded by lib/cliEnv.ts, and never prints it).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { flag, loadBackendEnv } from './lib/cliEnv.js';
import { resolveSeasonTarget, seasonSpecFromArgv } from './lib/seasonTarget.js';
import { mergeStore, removedOnPurpose, storeFileCount, toolFetchedBacklog, topicListHash, validateStore } from './lib/sourceStore.js';

const here = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const cmd = argv[0];
const USAGE = 'Usage: source-store.ts validate [--root <dir>] | merge --from <abs dir> [--root <dir>] [--people <abs file>] | topic-list-hash --season open|draft|<uuid>';
let rootArg: string | undefined;
let fromArg: string | undefined;
let peopleArg: string | undefined;
try {
  peopleArg = flag(argv, '--people');
  rootArg = flag(argv, '--root');
  fromArg = flag(argv, '--from');
} catch (e) {
  console.error(`ERROR: ${(e as Error).message}`);
  process.exit(2);
}
const root = rootArg ? resolve(rootArg) : join(here, '..', 'data', 'source-store');

function report(problems: { file: string; error: string }[], where: string): boolean {
  if (!storeFileCount(where)) problems = [{ file: where, error: existsSync(where) ? 'holds no files of a source store: nothing was checked' : 'does not exist: nothing was checked' }];
  for (const p of problems) console.error(`${p.file}: ${p.error}`);
  if (problems.length) console.error(`${problems.length} problem(s) in ${where}`);
  return problems.length === 0;
}

async function main(): Promise<number> {
  if (cmd === 'validate') {
    if (!report(validateStore(root), root)) return 1;
    for (const b of toolFetchedBacklog(root)) console.log(`note: ${b.findings} finding(s) of ${b.people} people on ${b.host} were taken by a tool before ${b.from.slice(0, 10)}, though the site bars Claude by name; they stay valid, and a page a person saves replaces them`);
    console.log(`source store OK: ${storeFileCount(root)} file(s) read (${root})`);
    return 0;
  }
  if (cmd === 'merge') {
    if (!fromArg || !isAbsolute(fromArg)) {
      console.error('merge needs --from <absolute staging dir> (npm runs this from backend/)');
      return 2;
    }
    if (!report(validateStore(fromArg), fromArg)) return 1;
    const people = peopleArg ? new Set(readFileSync(peopleArg, 'utf8').split(/\s+/).filter(Boolean)) : undefined;
    if (people && !people.size) { console.error(`${peopleArg}: no politician ids; nothing merged`); return 2; }
    const removed = removedOnPurpose(fromArg, root);
    if (!removed.history) console.log(`${root} is in no git folder: a finding removed on purpose cannot be told from a new one`);
    const n = mergeStore(fromArg, root, { removed: removed.ids, people });
    const back = [...removed.ids].filter(([pid]) => !people || people.has(pid)).flatMap(([pid, ids]) => [...ids].map((id) => `${pid} ${id.slice(0, 12)}`));
    if (back.length) console.log(`${back.length} finding(s) stay removed (the store held them once and somebody took them out):\n  ${back.join('\n  ')}`);
    if (people) {
      const others = readdirSync(join(fromArg, 'findings')).filter((f) => f.endsWith('.json') && !people.has(f.slice(0, -5))).length;
      console.log(others === 1 ? "1 other person's findings file left alone" : `${others} other people's findings files left alone`);
    }
    console.log(`merged ${n.instruments} instrument(s), ${n.people} person file(s), ${n.jurisdictions} jurisdiction(s), ${n.findings} findings file(s), ${n.laws} law file(s), ${n.deadEnds} new dead end(s) into ${root}`);
    return report(validateStore(root), root) ? 0 : 1;
  }
  if (cmd === 'topic-list-hash') {
    loadBackendEnv(join(here, '..'));
    if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set (expected in backend/.env)');
    const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
    const q = (sql: string, params?: unknown[]) => pool.query(sql, params as any[]);
    try {
      const season = await resolveSeasonTarget(seasonSpecFromArgv(process.argv), q);
      const { rows } = await q(
        `SELECT t.topic_key FROM inform.season_questions sq JOIN inform.compass_topics t ON t.id = sq.topic_id
          WHERE sq.season_id = $1`,
        [season.id],
      );
      console.log(`${topicListHash(rows.map((r: { topic_key: string }) => r.topic_key))}  season ${season.number} (${season.status}), ${rows.length} topics`);
      return 0;
    } finally {
      await pool.end();
    }
  }
  console.error(USAGE);
  return 2;
}

main()
  .then((code) => { process.exitCode = code; })
  .catch((e) => {
    console.error(`ERROR: ${(e as Error).message}`);
    process.exitCode = 1;
  });
