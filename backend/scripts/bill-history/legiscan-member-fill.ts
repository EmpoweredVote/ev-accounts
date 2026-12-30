/**
 * legiscan-member-fill.ts — load one LegiScan session's votes and sponsorships for NAMED, newly linked people
 * (bill-history task 3.5). Dry run by default.
 *
 *   npx tsx --env-file=.env scripts/bill-history/legiscan-member-fill.ts --state WA --sessions 2037,2166 \
 *     --people 20641,3523 --cache <abs dir> [--apply]
 *
 * Each person must already have a trusted LegiScan row in essentials.legislative_politician_id_map ('seat',
 * 'id_crosswalk' or 'manual'; written by a reviewed migration), or a row for the session in
 * backend/data/bill-history/legiscan-session-person-routes.tsv, which overrides the id map in its session (task 87).
 * Each session must be a LegiScan session we hold (legislative_sessions.source = 'legiscan') that the session crosswalk
 * has not handed to Open States.
 *
 * --from-disk <datasets root> (task 4.IN-b): read each session from its LegiScan dataset FOLDER on disk
 * (.planning/research/legiscan-cache/datasets/<ST>-<id>/) instead of a ZIP. No LegiScan query, no archive upload. The
 * folder's LegiScan hash must equal the hash the weekly job loaded (legiscan_dataset_state), so the rows are those of
 * the dataset the session holds; --cache is then not needed.
 *
 * LegiScan: through the counted gate only (client.ts, research share). The dataset list and each dataset ZIP are
 * saved in --cache and read from there on the next run, so a dry run then --apply costs 1 + one per session queries
 * once. With --apply the ZIP is also archived to the legiscan-datasets bucket, as the weekly job does.
 *
 * Plans with scripts/lib/legiscanMemberFill.ts (the importer's own vote rows; cosponsors; a primary sponsor only
 * where the bill has none; never creates a bill, never overwrites a sponsor). --apply writes each session in one
 * transaction and reads the person's rows back by politician_id before COMMIT.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { legiscanQuery } from '../../src/lib/legiscan/client.js';
import { getDatasetZip } from '../../src/lib/legiscan/datasetSource.js';
import { saveOrHold } from '../../src/lib/legiscan/archive.js';
import { heldVotesFilter, readDatasetZip } from '../../src/lib/legiscan/importer.js';
import { CARRY_OVER_STATES } from '../../src/lib/openstates/billHistory.js';
import { archiveDataset } from '../../src/lib/legiscan/archive.js';
import { jurisdictionFor, type DatasetListEntry } from '../../src/lib/legiscan/helpers.js';
import { legiscanSessionsHandedToOpenStates, loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { planMemberFill, type DbBill } from '../lib/legiscanMemberFill.js';
import { WeeklyGuard, loadLegiscanCorrections } from '../../src/lib/legiscan/weeklyGuard.js';
import { loadCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { diskDatasetReader, openDiskDataset } from '../../src/lib/legiscan/diskHistory.js';
import { applySessionPersonRoutes, loadSessionPersonRoutes } from '../../src/lib/legiscan/sessionPersonRoutes.js';

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const STATE = opt('--state')?.toUpperCase();
const SESSIONS = (opt('--sessions') ?? '').split(',').filter(Boolean).map(Number);
const PEOPLE = (opt('--people') ?? '').split(',').filter(Boolean).map(Number);
const CACHE = opt('--cache');
const APPLY = args.includes('--apply');
const FROM_DISK = opt('--from-disk');
if (!STATE || !SESSIONS.length || !PEOPLE.length || (!FROM_DISK && (!CACHE || !path.isAbsolute(CACHE)))) {
  console.error('usage: legiscan-member-fill.ts --state XX --sessions 2037,2166 --people 1,2 (--cache <abs dir> | --from-disk <datasets root>) [--apply]');
  process.exit(2);
}
const apiKey = process.env.LEGISCAN_API_KEY ?? '';
if (CACHE) fs.mkdirSync(CACHE, { recursive: true });
const jurisdiction = jurisdictionFor(STATE);
const BATCH = 5000;

async function datasetList(): Promise<DatasetListEntry[]> {
  const file = path.join(CACHE!, `${STATE}-datasetlist.json`);
  if (!fs.existsSync(file)) {
    if (!apiKey) throw new Error('LEGISCAN_API_KEY is not set');
    const list = await legiscanQuery(apiKey, 'getDatasetList', { state: STATE! });
    fs.writeFileSync(file, JSON.stringify(list?.datasetlist ?? [], null, 1));
    console.log(`LegiScan: dataset list fetched (1 query), saved ${file}`);
  }
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  return Array.isArray(raw) ? raw : Object.values(raw);
}

async function datasetZip(ds: DatasetListEntry): Promise<Buffer> {
  const file = path.join(CACHE!, `${STATE}-${ds.session_id}-${ds.dataset_hash}.zip`);
  if (!fs.existsSync(file)) {
    if (!apiKey) throw new Error('LEGISCAN_API_KEY is not set');
    // Our copy first; LegiScan only for a version it never sent us (datasetSource.ts, CA_0753).
    const { zip, from } = await getDatasetZip(apiKey, STATE!, ds, { caller: 'legiscan-member-fill' });
    // A ZIP from LegiScan goes to the bucket too, so no one downloads it again (archive.ts).
    if (from === 'legiscan') console.log(`LegiScan: dataset ${ds.session_id} bucket copy: ${await saveOrHold(STATE!, ds, zip)}`);
    fs.writeFileSync(file, zip);
    console.log(`dataset ${ds.session_id} read from ${from}${from === 'legiscan' ? ' (1 query)' : ''}, saved ${file}`);
  }
  return fs.readFileSync(file);
}

async function main(): Promise<number> {
  const client = await pool.connect();
  try {
    const map = await client.query(
      `SELECT id_value, politician_id::text AS pid, match_method FROM essentials.legislative_politician_id_map
        WHERE id_type = 'legiscan' AND id_value = ANY($1::text[])`, [PEOPLE.map(String)]);
    const mapped = new Map<number, string>();
    for (const r of map.rows) if (['seat', 'id_crosswalk', 'manual'].includes(r.match_method)) mapped.set(Number(r.id_value), r.pid);
    // A reviewed session route (legiscan-session-person-routes.tsv, task 87) overrides the id map's row in its session.
    const routes = loadSessionPersonRoutes();
    for (const sid of SESSIONS) {
      const routed = new Set(routes.filter((r) => r.legiscanSessionId === sid).map((r) => r.peopleId));
      const missing = PEOPLE.filter((p) => !mapped.has(p) && !routed.has(p));
      if (missing.length) { console.error(`refused: no trusted id-map row or session ${sid} route for LegiScan people ${missing.join(', ')}`); return 1; }
    }

    const handed = legiscanSessionsHandedToOpenStates(loadCrosswalk());
    const list = FROM_DISK ? [] : await datasetList();
    let failed = false;
    for (const sid of SESSIONS) {
      if (handed.has(sid)) {
        console.error(`refused: session ${sid} is handed to Open States (crosswalk). If it is merged (openstates+legiscan), ` +
          'fill newly linked people with openstates-merge.ts --add-only (ADR 0010 § 3a item 5)');
        return 1;
      }
      const s = await client.query(
        `SELECT id::text AS id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 AND source = 'legiscan'`,
        [jurisdiction, String(sid)]);
      if (s.rows.length !== 1) { console.error(`refused: no LegiScan session ${sid} for ${jurisdiction}`); return 1; }
      const sessionId: string = s.rows[0].id;
      const people = new Map<number, string>([...mapped].filter(([lid]) => PEOPLE.includes(lid)));
      for (const r of applySessionPersonRoutes(people, routes.filter((x) => PEOPLE.includes(x.peopleId)), sid)) {
        console.log(`  session ${sid}: LegiScan ${r.peopleId} (${r.legiscanRecord}) routed to ${r.toName} ${r.toPoliticianId}`);
      }
      let ds: DatasetListEntry | undefined;
      let zip: Buffer | null = null;
      let reader: Pick<Awaited<ReturnType<typeof readDatasetZip>>, 'billIds' | 'readBills' | 'readRollCall'>;
      if (FROM_DISK) {
        const disk = openDiskDataset(FROM_DISK, STATE!, sid);
        const st = await client.query('SELECT dataset_hash FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = $1', [sid]);
        if (st.rows[0]?.dataset_hash !== disk.hash) {
          console.error(`refused: folder hash ${disk.hash} is not the hash the weekly job loaded for ${sid} (${st.rows[0]?.dataset_hash ?? 'none'})`);
          return 1;
        }
        ds = { session_id: sid, year_start: 0, dataset_hash: disk.hash, access_key: '' };
        reader = diskDatasetReader(disk);
      } else {
        ds = list.find((d) => d.session_id === sid);
        if (!ds) { console.error(`refused: session ${sid} not in LegiScan's dataset list`); return 1; }
        zip = await datasetZip(ds);
        reader = await readDatasetZip(zip);
      }

      const b = await client.query(
        `SELECT external_id, id::text AS id, sponsor_id::text AS sponsor_id FROM essentials.legislative_bills WHERE session_id = $1`, [sessionId]);
      const dbBills = new Map<string, DbBill>(b.rows.map((r) => [r.external_id, { id: r.id, sponsor_id: r.sponsor_id }]));
      function* bills() {
        const ids = [...reader.billIds].sort((x, y) => x - y);
        for (let i = 0; i < ids.length; i += 400) yield* reader.readBills(ids.slice(i, i + 400));
      }
      // A carry-over state's second-year session repeats the first year's roll calls (task 46): leave out what the
      // previous session (named "<year - 1> … Regular Session", any source) holds for these people.
      let carry: Awaited<ReturnType<typeof heldVotesFilter>> | undefined;
      if (CARRY_OVER_STATES.has(STATE!)) {
        const year = Number(String((await client.query(`SELECT name FROM essentials.legislative_sessions WHERE id = $1`, [sessionId])).rows[0]?.name).slice(0, 4));
        const prev = await client.query(
          `SELECT id::text AS id, name FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND name LIKE $2`,
          [jurisdiction, `${year - 1} % Regular Session`]);
        if (!(year > 2000) || prev.rows.length > 1) { console.error(`refused: cannot tell the session before ${sid} (year ${year}, ${prev.rows.length} candidates)`); return 1; }
        if (prev.rows.length) {
          carry = await heldVotesFilter(prev.rows[0].id, year);
          console.log(`  carry-over: checked against ${prev.rows[0].name} (${carry.heldRows} member votes held)`);
        }
      }
      // The weekly job's reading of legiscan-corrections.tsv and roll-call-copies.tsv (weeklyGuard.ts): no wrong_bill roll call or
      // listed copy, and a corrected member, tally or date as the record has it.
      const guard = new WeeklyGuard(STATE!, sid, loadLegiscanCorrections(), loadCopies());
      const plan = planMemberFill(bills(), (id) => reader.readRollCall(id), people, dbBills, sessionId, carry, guard);
      console.log(`  corrections/copies: left out ${guard.tally.wrongBill} wrong-bill and ${guard.tally.listedCopy} copied roll calls; ${guard.tally.membersCorrected} member rows corrected; stale ${guard.tally.stale.length}${guard.tally.stale.length ? `: ${guard.tally.stale.join(' | ')}` : ''}`);
      if (carry) console.log(`  carry-over repeats left out: ${plan.carryRepeatsSkipped}`);
      console.log(`session ${sid} (dataset ${ds.dataset_hash}): ${reader.billIds.length} bills in dataset, ${dbBills.size} in the database`);
      for (const [lid, pid] of people) {
        const t = plan.perPerson.get(pid) ?? { votes: 0, cosponsors: 0, sponsors: 0 };
        console.log(`  ${lid} ${pid}: ${t.votes} votes, ${t.cosponsors} cosponsorships, ${t.sponsors} primary sponsorships filled`);
      }
      console.log(`  bills naming them but not in the database (not created): ${plan.billsNotInDb}`);
      console.log(`  sponsor conflicts (bill holds another sponsor; left alone): ${plan.sponsorConflicts.length}`);
      for (const c of plan.sponsorConflicts) console.log(`    ${c.bill}: LegiScan ${c.legiscan}, held ${c.held}`);
      if (!APPLY) continue;

      const pids = [...new Set(people.values())];
      const before = await client.query(
        `SELECT count(*)::int AS n FROM essentials.legislative_votes WHERE politician_id = ANY($1::uuid[]) AND session_id = $2`, [pids, sessionId]);
      await client.query('BEGIN');
      try {
        for (let i = 0; i < plan.votes.length; i += BATCH) {
          const part = plan.votes.slice(i, i + BATCH);
          const params: unknown[] = [];
          const tuples = part.map((r, k) => {
            params.push(...r);
            return `(gen_random_uuid(), ${Array.from({ length: 10 }, (_, c) => `$${k * 10 + c + 1}`).join(', ')}, 'legiscan')`;
          });
          await client.query(
            `INSERT INTO essentials.legislative_votes
               (id, politician_id, bill_id, session_id, external_vote_id, vote_question, position,
                vote_date, result, yea_count, nay_count, source)
             VALUES ${tuples.join(', ')}
             ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO UPDATE SET
               position = EXCLUDED.position, vote_question = EXCLUDED.vote_question, result = EXCLUDED.result`,
            params);
        }
        for (let i = 0; i < plan.cosponsors.length; i += 1000) {
          const part = plan.cosponsors.slice(i, i + 1000);
          await client.query(
            `INSERT INTO essentials.legislative_bill_cosponsors (id, bill_id, politician_id)
             SELECT gen_random_uuid(), v.b::uuid, v.p::uuid FROM unnest($1::text[], $2::text[]) AS v(b, p)
             ON CONFLICT (bill_id, politician_id) DO NOTHING`,
            [part.map((x) => x[0]), part.map((x) => x[1])]);
        }
        let filled = 0;
        if (plan.sponsorFills.length) {
          const r = await client.query(
            `UPDATE essentials.legislative_bills b SET sponsor_id = v.p::uuid
               FROM unnest($1::text[], $2::text[]) AS v(b, p)
              WHERE b.id = v.b::uuid AND b.sponsor_id IS NULL`,
            [plan.sponsorFills.map((x) => x[0]), plan.sponsorFills.map((x) => x[1])]);
          filled = r.rowCount ?? 0;
        }
        const after = await client.query(
          `SELECT politician_id::text AS pid, count(*)::int AS n FROM essentials.legislative_votes
            WHERE politician_id = ANY($1::uuid[]) AND session_id = $2 GROUP BY 1`, [pids, sessionId]);
        const got = new Map(after.rows.map((r) => [r.pid, r.n]));
        const short = pids.filter((p) => (got.get(p) ?? 0) < (plan.perPerson.get(p)?.votes ?? 0));
        if (short.length || filled !== plan.sponsorFills.length) {
          throw new Error(`read-back failed: votes short for ${short.join(', ') || 'none'}; sponsors filled ${filled} of ${plan.sponsorFills.length}`);
        }
        await client.query('COMMIT');
        const total = [...got.values()].reduce((a, n) => a + n, 0);
        console.log(`  APPLIED: votes ${before.rows[0].n} -> ${total}; cosponsor rows offered ${plan.cosponsors.length}; sponsors filled ${filled}`);
        if (zip) await archiveDataset(STATE!, ds, zip, { dryRun: false });
      } catch (e) {
        await client.query('ROLLBACK');
        console.error(`  session ${sid} ROLLED BACK: ${(e as Error).message}`);
        failed = true;
      }
    }
    if (!APPLY) console.log('dry run: nothing written');
    return failed ? 1 : 0;
  } finally {
    client.release();
    await pool.end();
  }
}

process.exitCode = await main();
