/**
 * season:ready: the one page Chris reads before he opens the draft season (spec
 * docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md §9).
 *
 *   npm run season:ready --prefix backend -- --season draft|<uuid> [--research-root <dir>] [--out <dir>]
 *       [--repo-root <rulings dir>] [--local-root <dir>] [--write-record]
 *
 * Reads the draft season's pins and counts (db.ts readinessSnapshot: three filtered reads, plus the one-row season
 * lookup), the list (waiting.ts) and the files under the research root (topics.ts), and writes
 * `<out>/SEASON.md` and `<out>/topics/<key>.md` (default out `<research root>/season-<n>-ready/`; local only, the
 * topic pages name people). Prints one line per topic and every reason a topic or the season is not ready, never a
 * name. --write-record, only when the season is ready, inserts the readiness record (season id, sha256 of SEASON.md,
 * the snapshot, the checks) into Task 10's table; it is never run before that table exists.
 * The research root's scorecard.tsv (scorecard.py's default) gives the season's numbers. The own-words ruling is read
 * from the rulings store (`--repo-root`, default the repo's .claude/skills/season-topic-prep/rulings).
 *
 * Exit 0: ready. 1: not ready (each reason printed). 2: usage, or no season to read.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collect, defaultResearchRoot } from '../rulings/waiting.js';
import { flag, repoGitRoot, REPO_ROOT } from '../rulings/store.js';
import { resolveSeasonTarget, SeasonTargetError } from '../lib/seasonTarget.js';
import { readinessSnapshot, writeReadinessRecord, type Query } from './db.js';
import { writePages } from './page.js';
import { evaluateSeason } from './topics.js';

export const USAGE = 'usage: npm run season:ready --prefix backend -- --season draft|<uuid> [--research-root <dir>] [--out <dir>] [--repo-root <rulings dir>] [--local-root <dir>] [--write-record]';
const VALUED = ['--season', '--research-root', '--out', '--repo-root', '--local-root'];
const BARE = ['--write-record'];

class Usage extends Error {}

function checkArgs(args: string[]) {
  for (let i = 0; i < args.length; i++) {
    if (VALUED.includes(args[i])) { i++; continue; }
    if (!BARE.includes(args[i])) throw new Usage(`unknown argument ${JSON.stringify(args[i])}`);
  }
}

export async function runSeasonReady(args: string[], deps: { query: Query; write?: (s: string) => void }): Promise<number> {
  const write = deps.write ?? ((s: string) => process.stdout.write(s));
  let spec: string | undefined, researchRoot: string, repoRoot: string, outArg: string | undefined, localRoot: string | undefined;
  try {
    checkArgs(args);
    spec = flag(args, '--season');
    if (!spec) throw new Usage('--season is required (draft, or a season uuid)');
    researchRoot = resolve(flag(args, '--research-root') ?? defaultResearchRoot());
    repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
    outArg = flag(args, '--out');
    localRoot = flag(args, '--local-root');
  } catch (e) {
    write(`${(e as Error).message}\n${USAGE}\n`);
    return 2;
  }
  let season;
  try {
    season = await resolveSeasonTarget(spec, deps.query);
  } catch (e) {
    if (e instanceof SeasonTargetError) { write(`${e.message}\n${USAGE}\n`); return 2; }
    throw e;
  }
  if (season.status !== 'draft') { write(`season ${season.number} is ${season.status}: season:ready reads the draft season only\n`); return 2; }
  const snapshot = await readinessSnapshot({ query: deps.query }, season.id);
  const list = collect({ researchRoot, repoRoot, localRoot });
  const result = evaluateSeason({
    researchRoot, season: { id: season.id, number: season.number }, items: list.items, problems: list.problems,
    ownWordsRuling: join(repoRoot, 'stage5.own-words-hold.md'), snapshot, scorecard: join(researchRoot, 'scorecard.tsv'),
  });
  const out = resolve(outArg ?? join(researchRoot, `season-${season.number}-ready`));
  const pages = writePages(result, out);

  write(`Season ${season.number} (${season.id}): ${result.ready ? 'READY' : 'NOT READY'}\n`);
  for (const t of result.topics) {
    write(`${t.key}: ${t.ready ? 'ready' : 'not ready'}${t.decision ? ` (${t.decision.decision})` : ''}\n`);
    for (const r of t.reasons) write(`  - ${r}\n`);
  }
  for (const r of result.retired) write(`${r.key}: retired, not in the season\n`);
  for (const o of result.outside) write(`${o.key}: a ${o.decision.decision} decision, no pin in the draft season\n`);
  for (const r of result.reasons) write(`season: ${r}\n`);
  write(`page: ${pages.season} (and ${pages.topics.length} topic page(s) in ${join(out, 'topics')})\n`);

  if (args.includes('--write-record')) {
    if (!result.ready) { write('--write-record: the season is not ready; no record written\n'); return 1; }
    const sha = createHash('sha256').update(readFileSync(pages.season)).digest('hex');
    await writeReadinessRecord({ query: deps.query }, {
      season_id: season.id, created_by: 'season:ready', season_md_sha256: sha, snapshot,
      checks: { topics: result.topics.map((t) => ({ key: t.key, decision: t.decision?.decision ?? null, units: t.facts.units, reader_bills: t.facts.readerBills.length })), scorecard_rows: result.scorecard?.rows ?? 0 },
    });
    write(`readiness record written (SEASON.md sha256 ${sha})\n`);
  }
  return result.ready ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { loadBackendEnv } = await import('../lib/cliEnv.js');
  const pg = (await import('pg')).default;
  loadBackendEnv(resolve(fileURLToPath(import.meta.url), '../../..'));
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set (expected in backend/.env)'); process.exit(2); }
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const client = await pool.connect();
  // Without --write-record every read runs inside one READ ONLY transaction that is rolled back: Postgres refuses any
  // write. With it, the reads and the one insert commit together.
  const writing = process.argv.includes('--write-record');
  await client.query(writing ? 'BEGIN' : 'BEGIN READ ONLY');
  let code = 2;
  try {
    code = await runSeasonReady(process.argv.slice(2), { query: (sql, params) => client.query(sql, params as unknown[]) });
    await client.query(writing && code === 0 ? 'COMMIT' : 'ROLLBACK');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => undefined);
    console.error((e as Error).message);
  } finally {
    client.release();
    await pool.end();
  }
  process.exit(code);
}
