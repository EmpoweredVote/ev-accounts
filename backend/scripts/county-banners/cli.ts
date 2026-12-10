/**
 * CLI: build the candidate set for one state.
 *
 *   npm run banners:candidates --prefix backend -- NE [outDir] [--only 31047,31121]
 *
 * Resumable. Re-running picks up only counties left unswept by an earlier run.
 *
 * `--only` narrows that further to the geoids given. Use it to re-run a county without
 * dragging an expensive neighbour along — never by hand-editing `swept`, which is the
 * field that keeps "found nothing" honest about being different from "never looked".
 */
import 'dotenv/config';
import path from 'node:path';
import pg from 'pg';
import { buildStateCandidates } from './build-state-candidates.js';

const argv = process.argv.slice(2);
const onlyIdx = argv.findIndex((a) => a === '--only');
const only = onlyIdx >= 0
  ? (argv[onlyIdx + 1] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  : undefined;
if (onlyIdx >= 0 && (!only || only.length === 0)) {
  process.stderr.write('--only needs a comma-separated list of geoids, e.g. --only 06001,06059\n');
  process.exit(2);
}
const positional = onlyIdx >= 0 ? [...argv.slice(0, onlyIdx), ...argv.slice(onlyIdx + 2)] : argv;
const [stateArg, outArg] = positional;
if (!stateArg) {
  process.stderr.write('usage: banners:candidates <STATE_USPS> [outDir] [--only <geoid,geoid>]\n');
  process.exit(2);
}
const outDir = outArg ?? path.join('data', 'county-banners', stateArg.toUpperCase());

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  if (only) process.stdout.write(`restricted to ${only.length} county/counties: ${only.join(', ')}\n`);
  const rows = await buildStateCandidates(stateArg, outDir, {
    query: async (sql, params) => (await pool.query(sql, params as unknown[])).rows,
    only,
  });
  const swept = rows.filter((r) => r.swept).length;
  const withCandidates = rows.filter((r) => r.candidates.length > 0).length;
  const rejected = rows.reduce((acc, r) => {
    for (const [k, v] of Object.entries(r.rejected)) acc[k] = (acc[k] ?? 0) + v;
    return acc;
  }, {} as Record<string, number>);
  // Read these numbers. A green exit code is not evidence the run did anything.
  process.stdout.write(`\n${stateArg.toUpperCase()}: ${rows.length} counties, ${swept} swept, ${withCandidates} with at least one candidate\n`);
  process.stdout.write(`rejected: ${JSON.stringify(rejected)}\n`);
  process.stdout.write(`unswept: ${rows.filter((r) => !r.swept).map((r) => r.geoid).join(', ') || 'none'}\n`);
  process.stdout.write(`-> ${outDir}\n`);
} finally {
  await pool.end();
}
