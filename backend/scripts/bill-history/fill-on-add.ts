/**
 * fill-on-add.ts — load the past votes of people a migration (or the weekly seat sync) has just linked, from the list of
 * votes the loaders skipped (data/bill-history/skipped-people.tsv; src/lib/billHistory/skippedPeople.ts has the rule).
 * Bill-history follow-ups run 2, decision 1 ("auto-fill on add"). Dry run by default.
 *
 *   npx tsx scripts/bill-history/fill-on-add.ts [--ids legiscan:18506,openstates:ocd-person/…] [--print] [--apply] \
 *     [--datasets <dir>] [--extracts <dir>] [--out-dir <dir>]
 *
 *   (no --ids)  every list row whose person now has a trusted id-map row and whose session holds none of their votes
 *               (the same rows the weekly check counts as `skipped_votes_not_loaded`).
 *   --ids       only these people (`<id_type>:<id_value>`, comma-separated), every session of theirs, loaded or not:
 *               the loaders are add-only, so a re-run writes only what is missing. Give the ids the migration added.
 *   --print     print the commands and stop.
 *   --apply     run each loader with --apply. Without it each loader runs its own DRY RUN: read every one first.
 *   --datasets  LegiScan dataset folders (default ~/Documents/GitHub/.planning/research/legiscan-cache/datasets).
 *   --extracts  Open States extracts (default …/legiscan-cache/openstates/extracts/2026-11; one folder per state).
 *   --out-dir   where supplement reports go (default …/research/bill-history/fill-on-add/<date>); each is also the rollback.
 *
 * Per session the order is Open States first (the base of every session, ADR 0010 § 3a), then the LegiScan step:
 * legiscan-supplement.ts on an `openstates+legiscan` session (add-only; one run covers every linked person) or
 * legiscan-disk-import.ts --only-people on a disk-loaded session, each with the flags its own load used. An Open States
 * fill for a person the session already holds from LegiScan gets --no-votes. Refused (printed, never run): Open States
 * loads on MD 2020-2024 (old dates) and SD (needs the routes file). A failed session (each is one transaction, rolled
 * back) skips that session's later step; the others go on.
 *
 * Reads: the id map by id_value; votes by politician_id; bills and cosponsors by sponsor / politician (all indexed).
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pool } from '../../src/lib/db.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';
import { loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { planFills } from '../../src/lib/billHistory/skippedPeople.js';
import { loadSkippedList, measureSkippedVotes } from '../../src/lib/billHistory/skippedVotesCheck.js';

const HOME = process.env.HOME ?? '';
const CACHE = path.join(HOME, 'Documents/GitHub/.planning/research/legiscan-cache');

async function main(argv: string[]): Promise<number> {
  const idsArg = flagValue(argv, '--ids');
  const apply = argv.includes('--apply');
  const datasets = flagValue(argv, '--datasets') ?? path.join(CACHE, 'datasets');
  const extracts = flagValue(argv, '--extracts') ?? path.join(CACHE, 'openstates/extracts/2026-11');
  const outDir = flagValue(argv, '--out-dir') ?? path.join(HOME, 'Documents/GitHub/.planning/research/bill-history/fill-on-add', new Date().toISOString().slice(0, 10));
  const only = idsArg ? new Set(idsArg.split(',').map((s) => s.trim()).filter(Boolean)) : undefined;
  for (const k of only ?? []) if (!/^(openstates|legiscan):\S+$/.test(k)) { console.error(`--ids: ${k} is not openstates:<id> or legiscan:<id>`); return 2; }

  const rows = loadSkippedList();
  const m = await measureSkippedVotes(pool, rows, only);
  await pool.end();
  console.log(`skipped-people.tsv: ${rows.length} rows · ${only ? `rows of the ${only.size} named people` : 'linked, not loaded'}: ${m.pending.length} (${m.count} people) · waiting for a link: ${m.waiting} rows`);
  if (only) {
    const found = new Set(m.pending.map((p) => `${p.row.source}:${p.row.personId}`));
    for (const k of only) if (!found.has(k)) console.log(`  ${k}: no list row with a trusted id-map link (not in the list, or not linked yet)`);
  }
  for (const p of m.pending) console.log(`  ${p.row.state} ${p.row.session} ${p.row.loader}: ${p.row.name} (${p.row.source}:${p.row.personId} → ${p.politicianId}) ${p.row.votes} votes, ${p.row.sponsorships} sponsorships`);
  const crosswalk = loadCrosswalk().map((c) => ({ state: c.state, identifier: c.identifier, startYear: c.startYear }));
  const { commands, refused } = planFills(m.pending, { datasets, extracts, outDir, apply, crosswalk });
  for (const r of refused) console.log(`REFUSED ${r}`);
  if (!commands.length) { console.log('nothing to run'); return refused.length ? 1 : 0; }
  console.log(`\n${commands.length} loader run(s), ${apply ? 'APPLY' : 'dry run'}:`);
  for (const c of commands) console.log(`  npx tsx ${c.args.join(' ')}`);
  if (argv.includes('--print')) return 0;
  fs.mkdirSync(outDir, { recursive: true });
  // Each loader run is its own transaction. A failed session skips that session's later step (the LegiScan step after
  // Open States), and the other sessions go on; the exit code is 1 if anything failed or was refused.
  const failed = new Set<string>();
  for (const c of commands) {
    const key = `${c.state}|${c.session}`;
    if (failed.has(key)) { console.log(`\n=== ${c.state} ${c.session} ${c.loader}: SKIPPED (an earlier step of this session failed)`); continue; }
    console.log(`\n=== ${c.state} ${c.session} ${c.loader}`);
    const r = spawnSync('npx', ['tsx', ...c.args], { stdio: 'inherit', cwd: path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..') });
    if (r.status !== 0) { console.error(`FAILED: ${c.loader} ${c.state} ${c.session} exited ${r.status}`); failed.add(key); }
  }
  if (failed.size) console.error(`\n${failed.size} session(s) failed: ${[...failed].join(', ')}`);
  return refused.length || failed.size ? 1 : 0;
}

main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e); process.exit(1); });
