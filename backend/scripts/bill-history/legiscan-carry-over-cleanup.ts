/**
 * legiscan-carry-over-cleanup.ts — delete the stored LegiScan repeats of a carry-over state's second-year session
 * (bill-history task 46). Dry run by default. Never calls LegiScan.
 *
 *   npx tsx scripts/bill-history/legiscan-carry-over-cleanup.ts --state HI --session 2245 --previous 2175 \
 *     [--out <plan.json>] [--apply --expect <member votes> --rollback <file.jsonl>]
 *
 * Hawaii's LegiScan 2026 session lists each bill carried over from 2025 again, with its 2025 roll calls under new ids, so
 * those member votes count twice. A stored LegiScan member vote of --session is deleted only when it is dated the year
 * before the session's first year AND --previous holds the same member's vote on a roll call of the same bill number,
 * date, chamber and yea/nay totals, from any source (src/lib/legiscan/carryOver.ts planCarryCleanup). Every other row
 * stays. The weekly job leaves the same votes out from now on (importer.ts, carryOverFilterFor), so a delete stays done.
 *
 *   --session, --previous  LegiScan session ids (legislative_sessions.external_id) of one state; their names' years must be
 *               one apart, and the state must be in CARRY_OVER_STATES.
 *   --apply     needs --expect (the dry run's delete count, reviewed) and --rollback: every row to delete is saved there,
 *               whole, before anything is written (the file must not exist). One transaction: the session is read back by
 *               session_id before COMMIT (count down by exactly the deletes, the plan re-run finds nothing left to delete)
 *               and after it.
 *
 * Reads: both sessions' votes by session_id (idx_leg_votes_session), joined to their bills by primary key. Each read is
 * EXPLAINed first and the run stops on a sequential scan of a big table. Never an unfiltered aggregate.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import { CARRY_OVER_STATES } from '../../src/lib/openstates/billHistory.js';
import { heldKeys, planCarryCleanup, type HeldVote, type StoredVote } from '../../src/lib/legiscan/carryOver.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';

const argv = process.argv.slice(2);
const arg = (n: string) => flagValue(argv, n);
const state = arg('--state')?.toUpperCase();
const sessionExt = arg('--session');
const previousExt = arg('--previous');
const out = arg('--out');
const rollback = arg('--rollback');
const expect = arg('--expect');
const apply = argv.includes('--apply');
if (!state || !sessionExt || !previousExt) {
  console.error('usage: --state XX --session <legiscan id> --previous <legiscan id> [--out <file>] [--apply --expect <n> --rollback <file.jsonl>]');
  process.exit(2);
}
if (apply && (!rollback || !expect)) { console.error('--apply needs --expect <n> and --rollback <file.jsonl>'); process.exit(2); }

type Q = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
async function explained(q: Q, sql: string, params: unknown[]) {
  const plan = (await q('EXPLAIN ' + sql, params)).rows.map((r) => String(r['QUERY PLAN'])).join('\n');
  if (/Seq Scan on (legislative_votes|legislative_bills)\b/.test(plan)) throw new Error(`refused: sequential scan\n${plan}`);
  return q(sql, params);
}

const ROWS_SQL = `SELECT v.id::text, v.external_vote_id, v.politician_id::text, b.number, to_char(v.vote_date, 'YYYY-MM-DD') AS date,
       v.vote_question AS question, v.yea_count AS yea, v.nay_count AS nay, v.source
  FROM essentials.legislative_votes v JOIN essentials.legislative_bills b ON b.id = v.bill_id
 WHERE v.session_id = $1`;
const COUNT_SQL = `SELECT source, count(*)::int AS n FROM essentials.legislative_votes WHERE session_id = $1 GROUP BY source`;
const bySource = (rows: Record<string, unknown>[]) => Object.fromEntries(rows.map((r) => [String(r.source), Number(r.n)])) as Record<string, number>;

async function plan(q: Q, sessionId: string, previousId: string, startYear: number) {
  const rows = (await explained(q, ROWS_SQL, [sessionId])).rows as unknown as StoredVote[];
  const prev = (await explained(q, ROWS_SQL, [previousId])).rows as unknown as HeldVote[];
  return { rows, prev, plan: planCarryCleanup(rows, startYear, heldKeys(prev)) };
}

async function main(): Promise<number> {
  if (!CARRY_OVER_STATES.has(state!)) { console.error(`refused: ${state} is not in CARRY_OVER_STATES`); return 1; }
  const q: Q = (sql, params) => pool.query(sql, params);
  const jurisdiction = jurisdictionFor(state!);
  const sess = (await q(`SELECT id::text, external_id, name, source FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = ANY($2::text[])`,
    [jurisdiction, [sessionExt, previousExt]])).rows;
  const s = sess.find((r) => r.external_id === sessionExt);
  const p = sess.find((r) => r.external_id === previousExt);
  if (!s || !p) { console.error(`refused: session ${sessionExt} or ${previousExt} not found for ${jurisdiction}`); return 1; }
  const year = (r: Record<string, unknown>) => Number(String(r.name).slice(0, 4));
  const startYear = year(s);
  if (!(startYear > 2000) || year(p) !== startYear - 1) { console.error(`refused: "${s.name}" and "${p.name}" are not one year apart`); return 1; }
  const sessionId = String(s.id), previousId = String(p.id);

  const before = bySource((await explained(q, COUNT_SQL, [sessionId])).rows);
  const { rows, prev, plan: pl } = await plan(q, sessionId, previousId, startYear);
  const dated = rows.filter((r) => Number(r.date.slice(0, 4)) === startYear - 1);
  console.log(`${state} ${s.name} (${sessionExt}) against ${p.name} (${previousExt})`);
  console.log(`  member votes now: ${JSON.stringify(before)} (read ${rows.length}); previous session holds ${prev.length}`);
  console.log(`  dated ${startYear - 1}: ${dated.length} member votes on ${new Set(dated.map((r) => r.external_vote_id)).size} roll calls`);
  console.log(`  repeats to delete: ${pl.deletes.length} member votes · roll calls wholly repeats ${pl.repeatRollCalls}, partly ${pl.partRollCalls}`);
  console.log(`  kept: ${pl.keptVotes} member votes dated ${startYear - 1} (roll calls with no repeat: ${pl.keptRollCalls.join(', ') || 'none'}) · before the term ${pl.beforeTerm} · other sources ${pl.otherSource}`);
  if (out) fs.writeFileSync(out, JSON.stringify({ state, session: sessionExt, previous: previousExt, before, ...pl, deletes: pl.deletes.length, deleteIds: pl.deletes }, null, 2));
  if (!apply) { console.log('  dry run: nothing written'); return 0; }

  if (pl.deletes.length !== Number(expect)) { console.error(`refused: the plan deletes ${pl.deletes.length}, --expect says ${expect}`); return 1; }
  if (!pl.deletes.length) { console.log('  nothing to delete'); return 0; }

  // --- Rollback file first: every row to delete, whole (read by primary key).
  const rb = fs.openSync(rollback!, 'wx'); // refuses to overwrite an earlier run's file
  for (let i = 0; i < pl.deletes.length; i += 5000) {
    const part = pl.deletes.slice(i, i + 5000);
    const got = (await explained(q, 'SELECT * FROM essentials.legislative_votes WHERE id = ANY($1::uuid[])', [part])).rows;
    if (got.length !== part.length) throw new Error(`rollback read ${got.length} of ${part.length}`);
    if (got.some((r) => r.source !== 'legiscan' || r.session_id !== sessionId)) throw new Error('rollback read a row that is not a LegiScan row of the session');
    fs.writeSync(rb, got.map((r) => JSON.stringify(r)).join('\n') + '\n');
  }
  fs.closeSync(rb);
  console.log(`  rollback: ${pl.deletes.length} rows saved to ${rollback}`);

  const expectAfter = { ...before, legiscan: (before.legiscan ?? 0) - pl.deletes.length };
  const same = (a: Record<string, number>, b: Record<string, number>) =>
    [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] ?? 0) === (b[k] ?? 0));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cq: Q = (sql, params) => client.query(sql, params);
    const d = await cq(`DELETE FROM essentials.legislative_votes WHERE id = ANY($1::uuid[]) AND session_id = $2 AND source = 'legiscan'`, [pl.deletes, sessionId]);
    if (d.rowCount !== pl.deletes.length) throw new Error(`deleted ${d.rowCount}, planned ${pl.deletes.length}`);
    const v = bySource((await explained(cq, COUNT_SQL, [sessionId])).rows);
    const again = (await plan(cq, sessionId, previousId, startYear)).plan;
    if (!same(v, expectAfter) || again.deletes.length) {
      throw new Error(`read-back before COMMIT: votes ${JSON.stringify(v)} expected ${JSON.stringify(expectAfter)}; repeats left ${again.deletes.length}`);
    }
    await client.query('COMMIT');
    console.log(`  read back before COMMIT: votes ${JSON.stringify(v)}, repeats left 0`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  const v2 = bySource((await explained(q, COUNT_SQL, [sessionId])).rows);
  if (!same(v2, expectAfter)) throw new Error(`read-back after COMMIT differs: ${JSON.stringify(v2)}`);
  console.log(`  read back after COMMIT: votes ${JSON.stringify(v2)}`);
  return 0;
}

main().then((code) => pool.end().then(() => process.exit(code))).catch((e) => { console.error(e); pool.end().then(() => process.exit(1)); });
