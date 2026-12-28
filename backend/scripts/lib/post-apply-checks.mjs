/**
 * The live checks a migration can turn red, run by apply-migration-file.mjs straight after the COMMIT.
 *
 * WHY. check:duplicate-people and check:body-completeness read live data, so CI runs them only on master. CC_0533 and
 * CA_0819 (both 2026-12-28) each broke one at the moment they were applied, and it showed only on later merges, most of
 * them other people's: 7 and 4 red runs. The person applying is the one who can fix it, so they are told first.
 *
 * 🔴 IT REPORTS AND NEVER FAILS THE APPLY. The data is already committed: a non-zero exit would read as "not applied"
 * (the db-migration workflow and db:apply-public both treat it so) and invite a second apply.
 *
 * It reads the migration's TEXT for writes to the tables below. ⚠ It cannot see a write inside a function that is not
 * named here, or a table name built at run time.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TIMEOUT_MS = 200_000; // above the 180 s statement_timeout check-duplicate-people.mjs gives its one read

export const CHECKS = [
  { name: 'check:duplicate-people', script: 'scripts/check-duplicate-people.mjs' },
  { name: 'check:body-completeness', script: 'scripts/check-body-completeness.mjs' },
];

const TABLES = '(?:politicians|offices|office_terms|chambers|districts|races|race_candidates|politician_sources)';
const WRITE = new RegExp(
  '\\b(?:INSERT\\s+INTO|MERGE\\s+INTO|DELETE\\s+FROM|UPDATE)\\s+(?:ONLY\\s+)?' +
  `(?:"?(?:essentials|transparent_motivations)"?\\.)?"?${TABLES}"?(?![\\w"])`, 'i');
const HELPER = /\bessentials\.(?:seat_officeholder|vacate_office)\s*\(/i;

/** Does this migration write people, seats or terms? Comments are ignored. */
export function touchesPeopleOrSeats(sql) {
  const code = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ');
  return WRITE.test(code) || HELPER.test(code);
}

function runScript(script) {
  return new Promise((resolve) => {
    let output = '';
    const child = spawn(process.execPath, [script], { cwd: BACKEND, timeout: TIMEOUT_MS });
    child.stdout.on('data', (d) => { output += d; });
    child.stderr.on('data', (d) => { output += d; });
    child.on('error', (err) => resolve({ code: null, output: `${output}\n${err.message}` }));
    child.on('close', (code) => resolve({ code, output }));
  });
}

/** The lines to print after an apply. Never throws. */
export async function postApplyReport(sql, { run = runScript, checks = CHECKS } = {}) {
  if (!touchesPeopleOrSeats(sql)) return ['  live checks: not needed (no write to people, seats or terms found)'];
  const results = await Promise.all(checks.map(async (c) => {
    try {
      return { ...c, ...(await run(c.script)) };
    } catch (err) {
      return { ...c, code: null, output: err.message };
    }
  }));
  const bad = results.filter((r) => r.code !== 0);
  const lines = results.filter((r) => r.code === 0).map((r) => `  live check OK: ${r.name}`);
  if (!bad.length) return lines;
  lines.push('', '🔴 THE MIGRATION IS APPLIED. Do not apply it again. But a live check is red now:');
  for (const r of bad) {
    lines.push('', `--- ${r.name} (${r.code === null ? 'did not finish' : `exit ${r.code}`})`, r.output.trim());
  }
  lines.push(
    '',
    'CI runs these on master only, so every merge shows this failure until it is settled. Settle it now, in the PR that',
    'carries this migration. If the finding is not from this migration, check that your branch has the latest master:',
    'the reviewed lists are read from this checkout.',
  );
  return lines;
}
