/**
 * id-health-control.ts — print the id map's health report (src/lib/memberIdHealth.ts, ADR 0009 § 7) and prove that
 * each count can move, on production data, without writing anything.
 *
 *   npx tsx scripts/member-ids/id-health-control.ts
 *
 * Everything runs in ONE transaction that is always rolled back. The tampers touch only TEMP copies of the id map
 * and of politicians (id, full_name); the real tables are only read.
 *
 *   1. Measures the real tables and prints the report.
 *   2. Measures the temp copies and requires the same counts (the copies are faithful), and requires the state
 *      legislator count to equal count(*) of the view essentials.legislator_member_id_gaps (the SQL in
 *      memberIdHealth.ts is that view's definition, written out).
 *   3. Applies one tamper at a time (each undone by ROLLBACK TO SAVEPOINT) and requires that the counts move by
 *      exactly the expected amounts and no other count moves; then that job-health rule (j) raises one problem per
 *      risen count. One tamper varies the property the exemption depends on: two ids of an exempt type (va-) must
 *      move nothing.
 *
 * Exit 0: every control passed. Exit 1: a control failed (each failure is printed).
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadBackendEnv } from '../lib/cliEnv.js';
import { formatMemberIdHealth, measureMemberIdHealth, type MemberIdHealth } from '../../src/lib/memberIdHealth.js';
import { evaluate } from '../../src/lib/jobHealthRules.js';

loadBackendEnv(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'));

const COPY = { map: 'idh_map', politicians: 'idh_pol' };

interface Tamper {
  name: string;
  sql: string;
  /** Expected change per count; every other count must not move. */
  delta: Record<string, number>;
}

/**
 * Each tamper picks its target with a subquery and changes ONE thing. The targets are chosen so that the change
 * moves only the named counts: e.g. the second openstates id goes to a member of Congress, who holds no openstates
 * id, so "two ids of one type" does not move with "an id on two people".
 */
const TAMPERS: Tamper[] = [
  {
    name: 'an Open States id copied onto a second person (a member of Congress)',
    sql: `INSERT INTO idh_map (politician_id, id_type, id_value, match_method)
          SELECT (SELECT m.politician_id FROM idh_map m WHERE m.id_type = 'bioguide' AND m.match_method = 'seat'
                    AND NOT EXISTS (SELECT 1 FROM idh_map x WHERE x.politician_id = m.politician_id AND x.id_type = 'openstates')
                  ORDER BY m.politician_id LIMIT 1),
                 'openstates', (SELECT id_value FROM idh_map WHERE id_type = 'openstates' AND match_method = 'seat' ORDER BY id_value LIMIT 1),
                 'manual'`,
    delta: { ids_on_two_people: 1 },
  },
  {
    name: 'a second LegiScan id, made by a sync, for a person who holds one',
    sql: `INSERT INTO idh_map (politician_id, id_type, id_value, match_method)
          SELECT (SELECT politician_id FROM idh_map WHERE id_type = 'legiscan' AND match_method = 'id_crosswalk'
                    AND politician_id NOT IN (SELECT politician_id FROM idh_map WHERE id_type = 'legiscan' GROUP BY 1 HAVING count(*) > 1)
                  ORDER BY politician_id LIMIT 1),
                 'legiscan', '8999999', 'seat'`,
    delta: { people_two_ids_one_type: 1 },
  },
  {
    // The same person and the same new id as the tamper above; only match_method differs.
    name: "the same second LegiScan id, added by hand ('manual'): a checked decision, moves nothing",
    sql: `INSERT INTO idh_map (politician_id, id_type, id_value, match_method)
          SELECT (SELECT politician_id FROM idh_map WHERE id_type = 'legiscan' AND match_method = 'id_crosswalk'
                    AND politician_id NOT IN (SELECT politician_id FROM idh_map WHERE id_type = 'legiscan' GROUP BY 1 HAVING count(*) > 1)
                  ORDER BY politician_id LIMIT 1),
                 'legiscan', '8999999', 'manual'`,
    delta: {},
  },
  {
    name: 'two ids of an exempt type (va-member, new id on a chamber move) for one person: moves nothing',
    sql: `INSERT INTO idh_map (politician_id, id_type, id_value, match_method)
          SELECT p, 'va-member', v, 'manual'
            FROM (SELECT politician_id AS p FROM idh_map WHERE id_type = 'openstates' AND match_method = 'seat' ORDER BY politician_id LIMIT 1) t,
                 unnest(ARRAY['H9001', 'S9001']) v`,
    delta: {},
  },
  {
    name: "a sitting state legislator's trusted Open States id removed",
    sql: `DELETE FROM idh_map WHERE id_type = 'openstates' AND match_method = 'seat' AND politician_id = (
            SELECT m.politician_id FROM idh_map m
              JOIN essentials.office_current_holder och ON och.politician_id = m.politician_id
              JOIN essentials.offices o ON o.id = och.office_id
              JOIN essentials.districts d ON d.id = o.district_id
             WHERE d.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND m.id_type = 'openstates' AND m.match_method = 'seat'
               AND (SELECT count(*) FROM idh_map x WHERE x.politician_id = m.politician_id AND x.id_type = 'openstates') = 1
             ORDER BY m.politician_id LIMIT 1)`,
    delta: { state_legislators_no_openstates: 1 },
  },
  {
    name: "a sitting senator's bioguide id removed from the map",
    sql: `DELETE FROM idh_map WHERE id_type = 'bioguide' AND match_method = 'seat' AND politician_id = (
            SELECT m.politician_id FROM idh_map m
              JOIN essentials.current_office_holders coh ON coh.politician_id = m.politician_id
              JOIN essentials.offices o ON o.id = coh.office_id
              JOIN essentials.districts d ON d.id = o.district_id
             WHERE d.district_type = 'NATIONAL_UPPER' AND o.title NOT ILIKE 'Candidate for%'
               AND m.id_type = 'bioguide' AND m.match_method = 'seat'
             ORDER BY m.politician_id LIMIT 1)`,
    delta: { congress_no_bioguide: 1 },
  },
  {
    name: 'one trusted LegiScan row marked as made by name',
    sql: `UPDATE idh_map SET match_method = 'name' WHERE id = (
            SELECT id FROM idh_map WHERE id_type = 'legiscan' AND match_method = 'id_crosswalk' ORDER BY id LIMIT 1)`,
    delta: { 'name_rows:legiscan': 1 },
  },
];

function diff(before: MemberIdHealth, after: MemberIdHealth): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of new Set([...Object.keys(before.counts), ...Object.keys(after.counts)])) {
    const d = (after.counts[k] ?? 0) - (before.counts[k] ?? 0);
    if (d !== 0) out[k] = d;
  }
  return out;
}

const same = (a: Record<string, number>, b: Record<string, number>) =>
  JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b).sort());

async function main(): Promise<number> {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 1 });
  const client = await pool.connect();
  const failures: string[] = [];
  try {
    await client.query('BEGIN');
    await client.query(`SET LOCAL statement_timeout = '60s'`); // no query here should take more than a second or two
    const started = Date.now();
    const real = await measureMemberIdHealth(client);
    console.log(`Id map health, now (measured in ${Date.now() - started} ms):`);
    for (const line of formatMemberIdHealth(real)) console.log(`  ${line}`);

    await client.query(`CREATE TEMP TABLE idh_map ON COMMIT DROP AS SELECT * FROM essentials.legislative_politician_id_map`);
    await client.query(`CREATE TEMP TABLE idh_pol ON COMMIT DROP AS SELECT id, full_name FROM essentials.politicians`);
    // The real tables have these indexes; without them the copies' lookups run once per politician unindexed.
    await client.query(`CREATE INDEX ON idh_map (politician_id, id_type)`);
    await client.query(`CREATE INDEX ON idh_pol (id)`);
    await client.query(`ANALYZE idh_map`);
    await client.query(`ANALYZE idh_pol`);
    const { rows: [n] } = await client.query(
      `SELECT (SELECT count(*) FROM idh_map)::int AS map_rows, (SELECT count(*) FROM idh_pol)::int AS pol_rows,
              (SELECT count(*) FROM essentials.legislator_member_id_gaps)::int AS gaps_view`);
    console.log(`\nCopies: ${n.map_rows} id map rows, ${n.pol_rows} politicians.`);
    const base = await measureMemberIdHealth(client, COPY);
    if (!same(base.counts, real.counts)) failures.push(`the copies measure differently: ${JSON.stringify(diff(real, base))}`);
    if (base.counts.state_legislators_no_openstates !== n.gaps_view) {
      failures.push(`state legislator count ${base.counts.state_legislators_no_openstates} ≠ legislator_member_id_gaps ${n.gaps_view}`);
    }

    const t0 = new Date('2026-12-06T14:05:00Z');
    const t1 = new Date('2026-12-13T14:05:00Z');
    for (const t of TAMPERS) {
      await client.query('SAVEPOINT tamper');
      const res = await client.query(t.sql);
      const after = await measureMemberIdHealth(client, COPY);
      await client.query('ROLLBACK TO SAVEPOINT tamper');
      const got = diff(base, after);
      // A tamper that touched no row proves nothing, and would look like a pass for the exempt case.
      const applied = (res.rowCount ?? 0) > 0;
      const problems = evaluate({
        now: t1, pgCron: [], proofs: [], http: [], stranded: [],
        memberIdHealthRuns: [
          { finishedAt: t1, counts: after.counts, examples: after.examples },
          { finishedAt: t0, counts: base.counts, examples: base.examples },
        ],
      });
      const risen = Object.keys(t.delta).filter((k) => t.delta[k] > 0).length;
      const ok = applied && same(got, t.delta) && problems.length === risen;
      console.log(`\n${ok ? 'PASS' : 'FAIL'}  ${t.name}`);
      console.log(`      rows changed ${res.rowCount}; expected ${JSON.stringify(t.delta)}, measured ${JSON.stringify(got)}; rule (j) problems ${problems.length}`);
      for (const p of problems) console.log(`      ${p.what}`);
      if (!ok) failures.push(t.name);
    }
    const back = await measureMemberIdHealth(client, COPY);
    if (!same(back.counts, base.counts)) failures.push('the copies did not return to the baseline after the tampers');
  } finally {
    await client.query('ROLLBACK').catch(() => undefined);
    client.release();
    await pool.end();
  }
  console.log(failures.length ? `\nFAILED (${failures.length}):\n  ${failures.join('\n  ')}` : '\nAll controls passed. Rolled back.');
  return failures.length ? 1 : 0;
}

main().then((code) => process.exit(code), (err) => { console.error(err); process.exit(1); });
