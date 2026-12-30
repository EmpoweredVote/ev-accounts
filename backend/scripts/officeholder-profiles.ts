/**
 * officeholder-profiles.ts — the worklist of people who took office and still lack a photo or contact details.
 * Read-only. The process: .claude/skills/complete-officeholder-profile/SKILL.md
 *
 *   npm run officeholder-profiles --prefix backend                      # took office in the last 60 days
 *   npm run officeholder-profiles --prefix backend -- --state ca --since 2026-11-01
 *   npm run officeholder-profiles --prefix backend -- --json
 *
 * Unlike the Monday reminder there is no 7-day grace period here.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { flag, hasFlag, loadBackendEnv } from './lib/cliEnv.js';
import { daysBefore, loadFollowUps, missingParts, PROFILE_WINDOW_DAYS, readNewOfficeholders } from '../src/lib/officeholderProfiles.js';

loadBackendEnv(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
const argv = process.argv;
const now = new Date();
const today = daysBefore(now, 0);
const since = flag(argv, '--since') ?? daysBefore(now, PROFILE_WINDOW_DAYS);
const state = flag(argv, '--state')?.toLowerCase();

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
try {
  const followUps = loadFollowUps();
  const people = (await readNewOfficeholders(pool, since, today)).filter((p) => !state || p.state === state);
  const gaps = people.map((p) => ({ ...p, missing: missingParts(p, followUps, today) })).filter((p) => p.missing.length > 0);
  if (hasFlag(argv, '--json')) {
    console.log(JSON.stringify(gaps, null, 2));
  } else {
    for (const g of gaps) console.log(`${g.state}  ${g.district_type.padEnd(14)} ${g.since}  ${g.missing.join('+').padEnd(13)} ${g.full_name} — ${g.office}  [${g.politician_id}]`);
    // The number examined, so an empty list from a broken query cannot pass for "all done".
    console.log(`\n${gaps.length} incomplete of ${people.length} people who took office since ${since}${state ? ` in ${state}` : ''}.`);
  }
} finally {
  await pool.end();
}
