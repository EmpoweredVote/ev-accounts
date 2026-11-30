/**
 * leadership-drift-rehearse — run the leadership-drift WRITE path against production data, inside transactions that
 * are ALWAYS rolled back. Use it before switching LEADERSHIP_DRIFT_APPLY on, and after changing the write path.
 *
 *   cd backend && npx tsx scripts/leadership-drift-rehearse.ts
 *
 * Reads the live sources once, then runs three scenarios, each in its own transaction on one connection:
 *   A. as is                — expects no change planned.
 *   B. two planted faults   — the Senate Majority Whip row ended (our table missing a role) and the House Majority
 *                             Leader row pointed at another member (a wrong holder). Expects the job to plan exactly
 *                             those two roles back, write them, and pass its post-check.
 *   C. post-check control   — fault B's first half plus a second, foreign-sourced Speaker row. The planner holds the
 *                             Speaker (not its row to end) and writes the whip; the post-check must then fail on
 *                             "Speaker of the House has 2 current holders" and the transaction roll back.
 * After all three it re-reads the table and fails unless every current row is exactly as it was before.
 * Exit 0 only when all three behaved as expected. Writes nothing that survives.
 */
import 'dotenv/config';
import { pool } from '../src/lib/db.js';
import { executeChanges, readOurFullRows, resolvePeople } from '../src/lib/leadershipDrift/execute.js';
import { readAllSources } from '../src/lib/leadershipDrift/index.js';
import { decidePeople, planChanges } from '../src/lib/leadershipDrift/plan.js';
import { compare, type SourceReading } from '../src/lib/leadershipDrift/rules.js';
import type { PoolClient } from 'pg';

const log = (l: string) => console.log(l);
let failures = 0;
const check = (ok: boolean, what: string) => {
  log(`${ok ? '  ok  ' : '  FAIL'} ${what}`);
  if (!ok) failures++;
};

async function scenario(
  client: PoolClient,
  name: string,
  sources: SourceReading[],
  tamper: (_client: PoolClient) => Promise<void>,
): Promise<{ planned: string[]; held: string[]; written: string[]; error?: string; findingsAfter?: number }> {
  log(`\n=== ${name}`);
  await client.query('BEGIN');
  try {
    await tamper(client);
    const ours = await readOurFullRows(client);
    const plan = planChanges(ours, sources, new Date());
    if (plan.stop) log(`  STOP: ${plan.stop}`);
    const bioguides = [...new Set(plan.changes.flatMap((c) => c.inserts.map((i) => i.holder.bioguide!)))];
    const decided = decidePeople(plan, await resolvePeople(client, bioguides));
    const held = [...plan.holds, ...decided.holds].map((h) => `${h.title}: ${h.reason}`);
    for (const h of held) log(`  held: ${h}`);
    const planned = decided.changes.map((c) => c.title);
    for (const c of decided.changes) log(`  planned: ${c.title} — ${c.evidence}`);
    let written: string[] = [];
    let error: string | undefined;
    if (decided.changes.length) {
      try {
        written = await executeChanges(client, decided.changes);
        for (const w of written) log(`  wrote (will roll back): ${w}`);
      } catch (e) {
        error = (e as Error).message;
        log(`  write path threw: ${error}`);
      }
    }
    let findingsAfter: number | undefined;
    if (!error) {
      const after = await readOurFullRows(client);
      findingsAfter = compare(after.map((r) => ({ chamber: r.chamber, title: r.title, bioguide: r.bioguide, fullName: r.fullName })), sources).findings.length;
      log(`  differences left after the write: ${findingsAfter}`);
    }
    return { planned, held, written, error, findingsAfter };
  } finally {
    await client.query('ROLLBACK');
    log('  rolled back');
  }
}

async function main() {
  const sources = await readAllSources();
  for (const s of sources) log(`source ${s.source}: ${s.blind ? `NO VERDICT (${s.blind})` : `${s.roles.length} roles`}`);
  if (sources.some((s) => s.blind)) throw new Error('a source gave no verdict; the rehearsal needs all four');

  const client = await pool.connect();
  try {
    const before = await readOurFullRows(client);
    const snapshot = JSON.stringify(before.map((r) => [r.id, r.politicianId, r.title, r.source]).sort());
    log(`ours before: ${before.length} current federal rows`);
    const idOf = async (bioguide: string) =>
      (await client.query(`SELECT id FROM essentials.politicians WHERE bioguide_id = $1`, [bioguide])).rows[0].id as string;
    const hern = await idOf('H001082');
    const johnson = await idOf('J000299');

    const a = await scenario(client, 'A. as is', sources, async () => undefined);
    check(a.planned.length === 0 && a.written.length === 0 && a.held.length === 0, 'A: nothing planned, held or written');

    const endWhip = async (c: PoolClient) => {
      const r = await c.query(
        `UPDATE essentials.legislative_leadership_roles SET is_current = false, end_date = now()
          WHERE is_current AND chamber = 'senate' AND title = 'Senate Majority Whip'`);
      if (r.rowCount !== 1) throw new Error(`tamper: ended ${r.rowCount} whip rows, not 1`);
    };
    const b = await scenario(client, 'B. our table missing a role + a wrong holder', sources, async (c) => {
      await endWhip(c);
      const r = await c.query(
        `UPDATE essentials.legislative_leadership_roles SET politician_id = $1
          WHERE is_current AND chamber = 'house' AND title = 'House Majority Leader'`, [hern]);
      if (r.rowCount !== 1) throw new Error(`tamper: moved ${r.rowCount} majority-leader rows, not 1`);
    });
    check(JSON.stringify(b.planned.sort()) === JSON.stringify(['House Majority Leader', 'Senate Majority Whip']), 'B: planned exactly the two planted roles');
    check(!b.error && b.written.length === 3, `B: wrote 3 rows (1 end, 2 inserts) and passed the post-check${b.error ? ` — ${b.error}` : ''}`);
    check(b.findingsAfter === 0, 'B: no difference left after the write');

    const c = await scenario(client, 'C. post-check control: a second Speaker', sources, async (cl) => {
      await endWhip(cl);
      await cl.query(
        `INSERT INTO essentials.legislative_leadership_roles (politician_id, chamber, title, role_kind, start_date, is_current, source)
         VALUES ($1, 'house', 'Speaker of the House', 'chamber_office', now(), true, 'rehearsal control (rolled back)')`,
        [hern === johnson ? null : hern]);
    });
    check(c.held.some((h) => h.startsWith('Speaker of the House:') && /not written by CA_0443\/CA_0444 or this job/.test(h)), 'C: the foreign Speaker row is held, not ended');
    check(!!c.error && /post-check failed: .*Speaker of the House has 2 current holders/.test(c.error), 'C: the post-check failed on the second Speaker');

    const after = await readOurFullRows(client);
    const same = JSON.stringify(after.map((r) => [r.id, r.politicianId, r.title, r.source]).sort()) === snapshot;
    check(same, `table unchanged after all three rollbacks (${after.length} current federal rows)`);
  } finally {
    client.release();
    await pool.end();
  }
  log(failures ? `\n${failures} check(s) FAILED` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
}

main().catch(async (e) => {
  console.error(e);
  process.exit(1);
});
