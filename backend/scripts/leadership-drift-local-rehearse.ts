/**
 * leadership-drift-local-rehearse — run the LOCAL half of leadership-drift (localBodies.ts: LA County Board of
 * Supervisors, Bloomington Common Council) against production data, inside transactions that are ALWAYS rolled back.
 *
 *   cd backend && npx tsx scripts/leadership-drift-local-rehearse.ts
 *
 * Reads the live sources once, then runs, each in its own transaction on one connection:
 *   A. as is              — expects nothing planned and nothing held (both bodies agree with our rows today).
 *   B. two planted faults — the LA Chair row pointed at Kathryn Barger, the Bloomington President row ended, and a
 *                           synthetic week-ago Bloomington reading equal to today's. Expects exactly those two roles
 *                           planned back, written, and the post-check passed; the LA membership roles unchanged.
 *   C. membership sync    — fault B's LA half plus Janice Hahn's membership role set to 'chair' (two chairs on the
 *                           committee). Expects the write to set Hahn back to 'member' and pass its post-check.
 *   D. post-check control — fault B's LA half; between planning and writing, a second, foreign-sourced current Chair
 *                           row is planted. The post-check must fail on "has 2 current holders" and roll back.
 *   E. ownership control  — the Bloomington Vice President row pointed at Matt Flaherty under a foreign source.
 *                           Expects it held ("not this job's to end"), nothing written for it.
 * Then it re-reads every local row, both committees' membership roles and the federal row count, and fails unless
 * all are exactly as they were. Exit 0 only when every scenario behaved as expected. Writes nothing that survives.
 */
import 'dotenv/config';
import type { PoolClient } from 'pg';
import { pool } from '../src/lib/db.js';
import { readLocalSources } from '../src/lib/leadershipDrift/index.js';
import { LOCAL_BODIES, type BodyKey } from '../src/lib/leadershipDrift/localBodies.js';
import { executeLocalChanges, readBodyHolders, readLocalRows, readPriorReading } from '../src/lib/leadershipDrift/localExecute.js';
import { decideLocalPeople, planLocal, type PriorReading } from '../src/lib/leadershipDrift/localPlan.js';

const log = (l: string) => console.log(l);
let failures = 0;
const check = (ok: boolean, what: string) => {
  log(`${ok ? '  ok  ' : '  FAIL'} ${what}`);
  if (!ok) failures++;
};

const BARGER = '122f1897-2dae-4f21-bee0-1c02c95e9e3a';
const HAHN = '6640a2dd-0f1d-4f3e-a794-23e3cc716ae6';
const FLAHERTY = '7dc7e4a1-9e52-4287-a100-6e1d715b5085';
const LA_COMMITTEE = LOCAL_BODIES[0].committeeId;

async function snapshot(client: PoolClient): Promise<string> {
  const rows = await readLocalRows(client);
  const m = await client.query(
    `SELECT committee_id, politician_id, role FROM essentials.legislative_committee_memberships
      WHERE committee_id = ANY($1::uuid[]) AND is_current ORDER BY 1, 2`,
    [LOCAL_BODIES.map((b) => b.committeeId)],
  );
  const fed = await client.query(`SELECT count(*)::int AS n FROM essentials.legislative_leadership_roles WHERE is_current AND chamber IN ('house','senate')`);
  return JSON.stringify({ rows, members: m.rows, federal: fed.rows[0].n });
}

async function main() {
  const readings = await readLocalSources();
  for (const r of readings) {
    log(`source ${r.body}: ${r.blind ? `NO VERDICT (${r.blind})` : r.docs.map((d) => `${d.what}: ${JSON.stringify(d.officers)}`).join(' | ')}`);
    check(!r.blind, `${r.body} source gave a verdict`);
  }
  if (readings.some((r) => r.blind)) throw new Error('a local source is blind; nothing to rehearse against');
  const bloomNow = readings.find((r) => r.body === 'bloomington-council')!.docs[0].officers;
  const weekAgo: PriorReading = { finishedAt: new Date(Date.now() - 7 * 86_400_000).toISOString(), officers: bloomNow };

  const client = await pool.connect();
  try {
    const before = await snapshot(client);
    const scenario = async (
      name: string,
      tamper: () => Promise<void>,
      priors: Partial<Record<BodyKey, PriorReading | null>>,
      between: () => Promise<void> = async () => undefined,
    ) => {
      log(`\n=== ${name}`);
      await client.query('BEGIN');
      try {
        await tamper();
        const ours = await readLocalRows(client);
        const plan = planLocal(LOCAL_BODIES, readings, ours, priors, new Date());
        const decided = decideLocalPeople(plan, await readBodyHolders(client));
        const held = [...plan.holds, ...decided.holds].map((h) => `${h.title}: ${h.reason}`);
        for (const h of held) log(`  held: ${h}`);
        for (const c of decided.changes) log(`  planned: ${c.title} → ${c.dbName} — ${c.evidence}`);
        let written: string[] = [];
        let error: string | undefined;
        if (decided.changes.length) {
          await between();
          try {
            written = await executeLocalChanges(client, decided.changes);
            for (const w of written) log(`  wrote (will roll back): ${w}`);
          } catch (e) {
            error = (e as Error).message;
            log(`  write path threw: ${error}`);
          }
        }
        return { planned: decided.changes.map((c) => c.title), held, written, error };
      } finally {
        await client.query('ROLLBACK');
      }
    };

    // Bloomington's real prior, as the job would read it (none until the local half has run once).
    const realPrior = await readPriorReading(client, 'bloomington-council', new Date());
    log(`\nBloomington reading from a run six or more days ago: ${realPrior ? JSON.stringify(realPrior) : 'none yet'}`);

    const a = await scenario('A. as is', async () => undefined, { 'bloomington-council': realPrior });
    check(a.planned.length === 0 && a.held.length === 0, 'A: nothing planned, nothing held');

    const faultB = async () => {
      const r1 = await client.query(`UPDATE essentials.legislative_leadership_roles SET politician_id = $1 WHERE is_current AND chamber IS NULL AND title = 'Board of Supervisors Chair' RETURNING id`, [BARGER]);
      const r2 = await client.query(`UPDATE essentials.legislative_leadership_roles SET is_current = false WHERE is_current AND chamber IS NULL AND title = 'Common Council President' RETURNING id`);
      if (r1.rowCount !== 1 || r2.rowCount !== 1) throw new Error(`fault B did not apply (${r1.rowCount}, ${r2.rowCount})`);
    };
    const b = await scenario('B. two planted faults', faultB, { 'bloomington-council': weekAgo });
    check(JSON.stringify(b.planned) === JSON.stringify(['Board of Supervisors Chair', 'Common Council President']), `B: planned exactly the two roles (${b.planned.join(', ')})`);
    check(!b.error && b.written.some((w) => /ENDED {2}Board of Supervisors Chair: Kathryn Barger/.test(w)) && b.written.some((w) => /ADDED {2}Common Council President: Isak Asare/.test(w)), 'B: wrote them and passed the post-check');
    check(!b.written.some((w) => w.startsWith('ROLE')), 'B: membership roles already right, none changed');

    const c = await scenario('C. membership sync', async () => {
      await faultB();
      const r = await client.query(`UPDATE essentials.legislative_committee_memberships SET role = 'chair' WHERE committee_id = $1 AND politician_id = $2 AND is_current RETURNING id`, [LA_COMMITTEE, HAHN]);
      if (r.rowCount !== 1) throw new Error('fault C did not apply');
    }, { 'bloomington-council': weekAgo });
    check(!c.error && c.written.some((w) => new RegExp(`ROLE .*${HAHN}: chair → member`).test(w)), 'C: Hahn set back to member, post-check passed');

    const d = await scenario('D. post-check control', faultB, { 'bloomington-council': weekAgo }, async () => {
      await client.query(
        `INSERT INTO essentials.legislative_leadership_roles (politician_id, chamber, title, role_kind, is_current, source)
         VALUES ($1, NULL, 'Board of Supervisors Chair', 'chamber_office', true, 'rehearsal plant')`,
        [HAHN],
      );
    });
    check(!!d.error && /Board of Supervisors Chair has 2 current holders/.test(d.error), 'D: post-check failed on two current Chairs');

    const e = await scenario('E. ownership control', async () => {
      const r = await client.query(`UPDATE essentials.legislative_leadership_roles SET politician_id = $1, source = 'hand edit (rehearsal)' WHERE is_current AND chamber IS NULL AND title = 'Common Council Vice President' RETURNING id`, [FLAHERTY]);
      if (r.rowCount !== 1) throw new Error('fault E did not apply');
    }, { 'bloomington-council': weekAgo });
    check(e.planned.length === 0 && e.held.length === 1 && /not this job's to end/.test(e.held[0]), 'E: held, nothing planned');

    const after = await snapshot(client);
    check(after === before, 'every local row, membership role and the federal count are exactly as before');
  } finally {
    client.release();
    await pool.end();
  }
  log(failures ? `\n${failures} FAILED` : '\nall scenarios behaved as expected; nothing written');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
