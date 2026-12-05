/**
 * leadership-drift-rehearse — run the leadership-drift WRITE path against production data, inside transactions that
 * are ALWAYS rolled back. Use it before switching LEADERSHIP_DRIFT_APPLY on, and after changing the write path.
 *
 *   cd backend && npx tsx scripts/leadership-drift-rehearse.ts
 *
 * Reads the live sources once, then runs three scenarios, each in its own transaction on one connection:
 *   A. as is                — expects nothing held, and nothing planned except the House Republican Policy Committee
 *                             Chair if our row still shows Kevin Hern: congress-legislators kept him after Jay Obernolte
 *                             took over, and two official pages (house.gov, clerk.house.gov, republicanpolicy.house.gov)
 *                             agree on Obernolte, so the job writes Obernolte and calls congress-legislators stale.
 *   B. two planted faults   — the Senate Majority Whip row ended (our table missing a role) and the House Majority
 *                             Leader row pointed at another member (a wrong holder). Expects the job to plan exactly
 *                             those two roles back, write them, and pass its post-check.
 *   C. post-check control   — fault B's first half plus a second, foreign-sourced Speaker row. The planner holds the
 *                             Speaker (not its row to end) and writes the whip; the post-check must then fail on
 *                             "Speaker of the House has 2 current holders" and the transaction roll back.
 * Every main source must give a verdict; an office site that gives none is reported and its roles are held.
 * After all four it re-reads the table and fails unless every current row is exactly as it was before.
 *   D. the Hern shape       — our row and congress-legislators say Kevin Hern, three official pages say Jay Obernolte.
 *                             Expects Obernolte written and congress-legislators reported stale.
 * Exit 0 only when all four behaved as expected. Writes nothing that survives.
 */
import 'dotenv/config';
import { pool } from '../src/lib/db.js';
import { TRUSTED_BIOGUIDE_ROWS_SQL } from '../src/lib/memberIds.js';
import { executeChanges, readOurFullRows, resolvePeople } from '../src/lib/leadershipDrift/execute.js';
import { readAllSources } from '../src/lib/leadershipDrift/index.js';
import { decidePeople, MAIN_SOURCES, planChanges } from '../src/lib/leadershipDrift/plan.js';
import { compare, PRIMARY, type SourceReading } from '../src/lib/leadershipDrift/rules.js';
import type { PoolClient } from 'pg';

const log = (l: string) => console.log(l);
let failures = 0;
const check = (ok: boolean, what: string) => {
  log(`${ok ? '  ok  ' : '  FAIL'} ${what}`);
  if (!ok) failures++;
};

const parties = (sources: SourceReading[]) => sources.find((s) => s.source === PRIMARY)?.partyByBioguide ?? new Map();

async function scenario(
  client: PoolClient,
  name: string,
  sources: SourceReading[],
  tamper: (_client: PoolClient) => Promise<void>,
): Promise<{ planned: string[]; held: string[]; written: string[]; stale: string[]; error?: string; findingsAfter?: number }> {
  log(`\n=== ${name}`);
  await client.query('BEGIN');
  try {
    await tamper(client);
    const ours = await readOurFullRows(client);
    const plan = planChanges(ours, sources, new Date());
    if (plan.stop) log(`  STOP: ${plan.stop}`);
    const inserts = plan.changes.flatMap((c) => c.inserts);
    const decided = decidePeople(plan, await resolvePeople(client, inserts), parties(sources));
    const held = [...plan.holds, ...decided.holds].map((h) => `${h.title}: ${h.reason}`);
    for (const h of held) log(`  held: ${h}`);
    const planned = decided.changes.map((c) => c.title);
    for (const c of decided.changes) {
      log(`  planned: ${c.title} — ${c.evidence}`);
      if (c.staleNote) log(`    stale: ${c.staleNote}`);
      for (const i of c.inserts) log(`    insert: ${i.dbName} (${i.politicianId}) as "${i.publicTitle}" — source "${i.source}"`);
    }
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
    return { planned, held, written, stale: decided.changes.flatMap((c) => (c.staleNote ? [c.staleNote] : [])), error, findingsAfter };
  } finally {
    await client.query('ROLLBACK');
    log('  rolled back');
  }
}

async function main() {
  const sources = await readAllSources();
  for (const s of sources) log(`source ${s.source}: ${s.blind ? `NO VERDICT (${s.blind})` : `${s.roles.length} roles`}`);
  if (sources.some((s) => s.blind && MAIN_SOURCES.has(s.source))) throw new Error('a main source gave no verdict; the rehearsal needs all four');

  const client = await pool.connect();
  try {
    const before = await readOurFullRows(client);
    const snapshot = JSON.stringify(before.map((r) => [r.id, r.politicianId, r.title, r.source]).sort());
    log(`ours before: ${before.length} current federal rows`);
    const idOf = async (bioguide: string) =>
      (await client.query(`SELECT politician_id AS id FROM (${TRUSTED_BIOGUIDE_ROWS_SQL}) bm WHERE bm.bioguide = $1`, [bioguide])).rows[0].id as string;
    const hern = await idOf('H001082');
    const johnson = await idOf('J000299');

    const POLICY = 'House Republican Policy Committee Chair';
    const a = await scenario(client, 'A. as is', sources, async () => undefined);
    check(a.held.length === 0, 'A: nothing held');
    check(a.planned.every((t) => t === POLICY), `A: nothing planned but the ${POLICY} (${a.planned.length ? 'planned' : 'already right'})`);
    check(!a.error && a.findingsAfter === 0, 'A: no difference left after the write');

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
    const wantB = [...a.planned, 'House Majority Leader', 'Senate Majority Whip'].sort();
    check(JSON.stringify(b.planned.sort()) === JSON.stringify(wantB), `B: planned exactly the two planted roles${a.planned.length ? ' plus A\'s' : ''}`);
    check(!b.error && b.written.length === 3 + a.written.length, `B: wrote ${3 + a.written.length} rows and passed the post-check${b.error ? ` — ${b.error}` : ''}`);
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

    // D. The Hern shape, planted: our row and congress-legislators both say Kevin Hern; house.gov, clerk.house.gov and
    // republicanpolicy.house.gov say Jay Obernolte. Two agreeing officials outrank congress-legislators.
    const obernolte = await idOf('O000019');
    const staleCl = sources.map((s) =>
      s.source !== PRIMARY ? s : {
        ...s,
        roles: s.roles.map((r) => r.title === POLICY ? { ...r, holder: { ...r.holder, bioguide: 'H001082', name: 'Kevin Hern' } } : r),
      });
    if (!staleCl.find((s) => s.source === PRIMARY)!.roles.some((r) => r.title === POLICY && r.holder.bioguide === 'H001082')) throw new Error('tamper D did not apply');
    const d = await scenario(client, 'D. congress-legislators stale on the Policy Committee chair (Hern)', staleCl, async (cl) => {
      const r = await cl.query(
        `UPDATE essentials.legislative_leadership_roles SET politician_id = $1
          WHERE is_current AND chamber = 'house' AND title = $2`, [hern, POLICY]);
      if (r.rowCount !== 1) throw new Error(`tamper: moved ${r.rowCount} policy-chair rows, not 1`);
    });
    check(JSON.stringify(d.planned) === JSON.stringify([POLICY]) && d.held.length === 0, 'D: the policy chair planned, nothing held');
    check(!d.error && d.written.length === 2, `D: wrote 2 rows (end Hern, add Obernolte)${d.error ? ` — ${d.error}` : ''}`);
    check(d.written.some((w) => /ADDED .*Jay Obernolte \(O000019\)/.test(w)), `D: the row added is Obernolte (${obernolte})`);
    check(d.stale.length === 1 && /congress-legislators/.test(d.stale[0]), 'D: congress-legislators reported stale');

    const after = await readOurFullRows(client);
    const same = JSON.stringify(after.map((r) => [r.id, r.politicianId, r.title, r.source]).sort()) === snapshot;
    check(same, `table unchanged after all four rollbacks (${after.length} current federal rows)`);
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
