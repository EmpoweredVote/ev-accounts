#!/usr/bin/env node
/**
 * Fail if a migration seats someone without saying what happens to their profile.
 *
 * WHY. Seating a person and filling in their profile are separate jobs, and nothing connected them. CA_0759 seated
 * three San Diego council members with a name and a seat and nothing else, every gate green. On 2026-12-22, 428
 * of the 469 people new to a seat since November had an incomplete profile, 376 of them with no photo.
 *
 * It asks for one line, and never blocks a correction on a photograph: showing the wrong official is worse than a
 * missing portrait, so `follow-up` is a normal answer. The Monday job-health line is what brings those people back.
 *
 *   -- @profile-decision: complete — <what was filled in>
 *   -- @profile-decision: follow-up — <who still needs a profile>
 *   -- @profile-decision: no-newcomer — <why nobody new is seated>
 *
 * It reads text, not the database: it proves the question was asked, not that the answer is true.
 * Binds on files added on this branch whatever their number (slots are reserved long before they are written), and on
 * numbers above the floors. 🔴 Do not raise a floor to clear a red.
 *
 * Usage: node scripts/check-profile-decisions.mjs [--selftest]
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const FLOORS = { '': 1961, CA: 761, CC: 620 };
const DIR = 'backend/migrations';
const SEATS = [/\bessentials\.seat_officeholder\s*\(/i, /INSERT\s+INTO\s+essentials\.office_terms\b/i];
const DECISION = /^--\s*@profile-decision:\s*(complete|follow-up|no-newcomer)\s*[—-]\s*\S.+$/im;

export const seatsSomeone = (sql) => SEATS.some((re) => re.test(sql.replace(/--[^\n]*/g, '')));
export const hasDecision = (sql) => DECISION.test(sql);
const slotOf = (name) => {
  const m = /^(?:([A-Z]+)_)?(\d+)_/.exec(name);
  return m ? { ns: m[1] ?? '', n: Number(m[2]) } : null;
};

function selftest() {
  const seat = "SELECT essentials.seat_officeholder(a, b, DATE '2026-12-10', 's');";
  const cases = [
    ['a seating is seen', seatsSomeone(seat), true],
    ['a plain insert is seen', seatsSomeone('INSERT INTO essentials.office_terms (a) VALUES (1)'), true],
    ['a seating quoted in a comment is not', seatsSomeone(`-- ${seat}\nSELECT 1;`), false],
    ['closing a term is not', seatsSomeone("SELECT essentials.vacate_office(a, DATE '2026-12-10', 's', 'resigned');"), false],
    ['a decision is read', hasDecision('-- @profile-decision: follow-up — Abraham, Martinez'), true],
    ['a decision with no reason is refused', hasDecision('-- @profile-decision: complete —'), false],
    ['an unknown answer is refused', hasDecision('-- @profile-decision: later — soon'), false],
  ];
  const bad = cases.filter(([, got, want]) => got !== want);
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

let bound = 0;
const failing = [];
for (const name of readdirSync(path.join(root, DIR)).sort()) {
  const slot = name.endsWith('.sql') ? slotOf(name) : null;
  if (!slot || !(added.has(name) || slot.n >= (FLOORS[slot.ns] ?? 1))) continue;
  const sql = readFileSync(path.join(root, DIR, name), 'utf8');
  if (!seatsSomeone(sql)) continue;
  bound += 1;
  if (!hasDecision(sql)) failing.push(name);
}

if (failing.length) {
  console.error('Migration seats someone without saying what happens to their profile:\n');
  for (const f of failing) console.error(`  ${f}`);
  console.error(
    '\nAdd ONE of these lines to the header. `follow-up` is a normal answer: never hold a correction for a photo.\n\n' +
    '  -- @profile-decision: complete — <what was filled in>\n' +
    '  -- @profile-decision: follow-up — <who still needs a profile>\n' +
    '  -- @profile-decision: no-newcomer — <why nobody new is seated>\n\n' +
    'The process is the skill .claude/skills/complete-officeholder-profile.',
  );
  process.exit(1);
}
console.log(`Profile decisions OK — ${bound} seating migration(s) in scope, all decided (${controls} self-test cases passed).`);
