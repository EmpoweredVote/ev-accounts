#!/usr/bin/env node
/**
 * Fail if a migration switches off the duplicate-name guard without recording the pair it makes.
 *
 * WHY. `essentials.allow_duplicate_name = 'on'` is how a migration inserts a second person with an existing name.
 * check:duplicate-people then finds that pair in live data and wants a verdict in data/duplicate-people-baseline.json,
 * but it runs only after merge. CA_0819 split two Mallory Cooks correctly, recorded no verdict, and turned master red
 * for that merge and the unrelated ones after it (2026-12-28). This is the half that can run on a pull request.
 *
 * It asks for one line per pair, ids in either order:
 *
 *   -- @duplicate-pair: <uuid>|<uuid>     and the pair must have a reviewed verdict in the baseline
 *   -- @duplicate-pair: none — <why check:duplicate-people will not pair these rows, e.g. different states>
 *
 * It reads text, not the database: it cannot see a pair the author did not name.
 * Binds on files added on this branch whatever their number, and on numbers at or above the floors.
 * 🔴 Do not raise a floor to clear a red.
 *
 * Usage: node scripts/check-duplicate-pair-decisions.mjs [--selftest]
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const FLOORS = { '': 1969, CA: 820, CC: 624 };
const DIR = 'backend/migrations';
const BASELINE = 'backend/data/duplicate-people-baseline.json';
const BYPASS = /\bessentials\.allow_duplicate_name'?\s*(?:=|,|\bTO\b)\s*'?(?:on|true|1)\b/i;
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const PAIR = new RegExp(`^(${UUID})\\s*\\|\\s*(${UUID})\\b`, 'i');
const REVIEWED = new Set(['different_people', 'same_person']);

/** Problems with one migration; empty when it is fine or never lowers the guard. */
export function problems(sql, pairs) {
  if (!BYPASS.test(sql.replace(/--[^\n]*/g, ''))) return [];
  const lines = [...sql.matchAll(/^--\s*@duplicate-pair:[ \t]*(.*)$/gim)].map((m) => m[1].trim());
  if (!lines.length) return ['no @duplicate-pair line'];
  return lines.flatMap((line) => {
    if (/^none\s*[—-]\s*\S/i.test(line)) return [];
    const m = PAIR.exec(line);
    if (!m) return [`cannot read "@duplicate-pair: ${line}"`];
    const key = [m[1].toLowerCase(), m[2].toLowerCase()].sort().join('|');
    return REVIEWED.has(pairs[key]?.verdict) ? [] : [`${key} has no reviewed verdict in ${BASELINE}`];
  });
}

function selftest() {
  const a = '26931a0b-1fef-4e37-9d6a-ea5a1dfeb279';
  const b = 'b7d0f3a2-5c41-4e8e-9a63-1f0c2d7e8a11';
  const on = "SET LOCAL essentials.allow_duplicate_name = 'on';";
  const known = { [`${a}|${b}`]: { verdict: 'different_people' } };
  const unruled = { [`${a}|${b}`]: { verdict: 'unreviewed' } };
  const cases = [
    ['the CA_0819 shape is refused', on, known, 1],
    ['set_config is seen', "PERFORM set_config('essentials.allow_duplicate_name', 'on', true);", known, 1],
    ['a bypass quoted in a comment is not one', `-- ${on}\nSELECT 1;`, {}, 0],
    ['switching the guard back on is not one', "SET LOCAL essentials.allow_duplicate_name = 'off';", {}, 0],
    ['a recorded pair passes', `-- @duplicate-pair: ${a}|${b}\n${on}`, known, 0],
    ['ids in the other order pass', `-- @duplicate-pair: ${b}|${a}\n${on}`, known, 0],
    ['a pair missing from the baseline is refused', `-- @duplicate-pair: ${a}|${b}\n${on}`, {}, 1],
    ['an unreviewed pair is refused', `-- @duplicate-pair: ${a}|${b}\n${on}`, unruled, 1],
    ['one good pair does not cover a bad one', `-- @duplicate-pair: ${a}|${b}\n-- @duplicate-pair: ${a}|${a}\n${on}`, known, 1],
    ['none with a reason passes', `-- @duplicate-pair: none — Ohio and Maine\n${on}`, {}, 0],
    ['none with no reason is refused', `-- @duplicate-pair: none —\n${on}`, {}, 1],
  ];
  const bad = cases.filter(([, sql, pairs, want]) => problems(sql, pairs).length !== want);
  for (const [name] of bad) console.error(`self-test failed: ${name}`);
  if (bad.length) process.exit(1);
  return cases.length;
}

const controls = selftest();
if (process.argv.includes('--selftest')) {
  console.log(`self-test OK (${controls} cases)`);
  process.exit(0);
}

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const git = (...args) => {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }).split('\n');
  } catch {
    return []; // no base ref (shallow clone): the floors still bind
  }
};
const added = new Set([
  ...git('diff', '--name-only', '--diff-filter=A', `${process.env.BASE_REF || 'origin/master'}...HEAD`, '--', DIR),
  ...git('status', '--porcelain', '--', DIR).filter((l) => /^(\?\?|A)/.test(l)).map((l) => l.slice(3).replace(/^"|"$/g, '')),
].map((f) => path.basename(f.trim())));

const { pairs } = JSON.parse(readFileSync(path.join(root, BASELINE), 'utf8'));
let bound = 0;
const failing = [];
for (const name of readdirSync(path.join(root, DIR)).sort()) {
  const m = name.endsWith('.sql') ? /^(?:([A-Z]+)_)?(\d+)_/.exec(name) : null;
  if (!m || !(added.has(name) || Number(m[2]) >= (FLOORS[m[1] ?? ''] ?? 1))) continue;
  bound += 1;
  for (const p of problems(readFileSync(path.join(root, DIR, name), 'utf8'), pairs)) failing.push(`${name}: ${p}`);
}

if (failing.length) {
  console.error('Migration switches off the duplicate-name guard without recording the pair:\n');
  for (const f of failing) console.error(`  ${f}`);
  console.error(
    '\nAdd one line per pair to the header, and the verdict with its source to ' + BASELINE + ':\n\n' +
    '  -- @duplicate-pair: <uuid>|<uuid>\n' +
    '  -- @duplicate-pair: none — <why check:duplicate-people will not pair these rows>\n\n' +
    'Baseline keys are the two ids in sorted order. Without the verdict, master goes red after the merge.',
  );
  process.exit(1);
}
console.log(`Duplicate-pair decisions OK — ${bound} migration(s) in scope (${controls} self-test cases passed).`);
