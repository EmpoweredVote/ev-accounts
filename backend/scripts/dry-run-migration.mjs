#!/usr/bin/env node
/**
 * Run a migration against prod inside a transaction and ALWAYS roll back.
 *
 * The stance retirements were each "dry-run against prod with the rollback confirmed before applying",
 * but that was done by hand each time. Doing it by hand is how a COMMIT eventually slips through, so
 * it is a script: this file cannot commit. It strips the migration's own BEGIN/COMMIT, wraps the rest
 * in a transaction it controls, reports what changed, and rolls back unconditionally -- including on
 * success, and including if the migration's own assertions pass.
 *
 * A migration that RAISEs inside its DO block fails here exactly as it would in production, which is
 * the point: the assertions are tested against real data before anything is written.
 *
 * 🔴 A CLEAN RUN MEANS THE SQL EXECUTED, NOT THAT THE DATA IS WHAT YOU MEANT. The counts and the
 * migration's own assertions can all pass while the rows say something you did not intend. Pass
 * --verify with a read-back query to see the end state from inside the transaction, before it is
 * thrown away. That is the whole value of rehearsing against real data.
 *
 * NOTICEs raised by the migration are forwarded, so a post-verify gate that ends in
 * `RAISE NOTICE '... % rows'` reports here too.
 *
 * Usage (from backend/):
 *   node scripts/dry-run-migration.mjs migrations/1512_repoint_primary_site_citations.sql
 *   node scripts/dry-run-migration.mjs migrations/1842_foo.sql --verify scripts/1842-verify.sql
 *   node scripts/dry-run-migration.mjs migrations/1842_foo.sql --verify - <<'SQL'
 *     SELECT result, count(*) FROM essentials.race_candidates GROUP BY 1;
 *   SQL
 *
 * 🔴 READ GUARD (2026-12-10, after CA_0704 full-scanned legislative_votes four times, ~22 GB): every statement is
 * EXPLAINed (never ANALYZEd) before it runs, and the run is REFUSED if a plan reads a whole big table. The connection
 * also carries a 30 s statement_timeout. Flags, both optional:
 *   --allow-big-table-read "<reason>"   run a refused statement anyway (printed and recorded in the output)
 *   --statement-timeout 10min           change the timeout (30s default; 0 = none)
 * What the plan check cannot see (DO blocks, reads inside functions): scripts/lib/big-table-plan-guard.mjs.
 *
 * --touched (2026-12-12, for the db-migration workflow's member-data route): after the migration and the read-back,
 * still inside the transaction, print one line naming every table the run read or wrote, from the transaction's own
 * statistics (pg_stat_xact_user_tables), with counts:
 *   touched: essentials.offices(seq=1 idx=0 ins=0 upd=3 del=0), inform.compass_topics(...)
 * It names tables and counts only, never a row value. It sees what text search cannot: a write or read built by
 * dynamic SQL, a trigger's side effect, a function's body. It does not see DDL or GRANTs (no rows move), so the
 * workflow reads the SQL text for those. A failed query prints `touched: unknown (...)`, which the workflow treats
 * as member data.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';

import { assertSingleTransaction, stripOwnTransaction } from './lib/migration-file-guards.mjs';
import {
  guardSummary, loadIndexLeads, parseGuardArgs, runGuardedSql, setStatementTimeout, timeoutHint,
} from './lib/big-table-plan-guard.mjs';

let guard;
try {
  guard = parseGuardArgs(process.argv.slice(2));
} catch (err) {
  console.error(err.message);
  process.exit(2);
}
const touchedFlag = guard.rest.includes('--touched');
const argv = guard.rest.filter((a) => a !== '--touched');
const vi = argv.indexOf('--verify');
const verifyArg = vi === -1 ? null : argv[vi + 1];
// Guard the vi === -1 case: without it, `vi + 1` is 0 and the migration path itself is filtered out.
const file = argv.filter((a, i) => a !== '--verify' && (vi === -1 || i !== vi + 1))[0];
if (!file) { console.error('usage: node scripts/dry-run-migration.mjs <migration.sql> [--verify <query.sql>|-]'); process.exit(2); }
if (vi !== -1 && !verifyArg) { console.error('--verify needs a path, or - to read the query from stdin'); process.exit(2); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL not set'); process.exit(2); }

const verifySql = verifyArg === '-' ? readFileSync(0, 'utf8') : verifyArg ? readFileSync(verifyArg, 'utf8') : null;

// The migration manages its own transaction; we need to manage it instead so the rollback is ours.
// Shared with apply-migration-file.mjs so a file is rehearsed and applied by the same rule — the
// two had this regex pair duplicated inline until 2026-09-09.
const raw = readFileSync(file, 'utf8');
// 🔴 Refuse a file carrying more than one transaction BEFORE touching the database: this tool
// strips only the first BEGIN;/COMMIT;, so a later COMMIT; would commit for real while the run
// still printed "ROLLED BACK". See assertSingleTransaction.
try {
  assertSingleTransaction(raw, file);
} catch (err) {
  console.error(`REFUSED — ${file}`);
  console.error(`  ${err.message}`);
  process.exit(2);
}
const sql = stripOwnTransaction(raw);

/** Every table this transaction read or wrote, with counts. See --touched above. */
async function touchedLine(c) {
  try {
    await c.query('SAVEPOINT touched');
    const { rows } = await c.query(`
      SELECT schemaname, relname, seq_scan, coalesce(idx_scan, 0) AS idx_scan, n_tup_ins, n_tup_upd, n_tup_del
        FROM pg_stat_xact_user_tables
       WHERE schemaname NOT LIKE 'pg\\_temp%' ESCAPE '\\'
         AND (seq_scan > 0 OR coalesce(idx_scan, 0) > 0 OR n_tup_ins > 0 OR n_tup_upd > 0 OR n_tup_del > 0)
       ORDER BY 1, 2`);
    await c.query('RELEASE SAVEPOINT touched');
    if (!rows.length) return '  touched: none';
    return `  touched: ${rows.map((r) => `${r.schemaname}.${r.relname}(seq=${r.seq_scan} idx=${r.idx_scan} ` +
      `ins=${r.n_tup_ins} upd=${r.n_tup_upd} del=${r.n_tup_del})`).join(', ')}`;
  } catch (e) {
    await c.query('ROLLBACK TO SAVEPOINT touched').catch(() => {});
    return `  touched: unknown (${e.code ?? 'error'})`;
  }
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const client = await pool.connect();
client.on('notice', (n) => console.log(`  NOTICE: ${String(n.message).trim()}`));
let failed = false;
try {
  // Session-level, on this connection only — never ALTER ROLE (Supabase internals run as postgres).
  await setStatementTimeout(client, guard.statementTimeout);
  const indexLeads = await loadIndexLeads(client);
  await client.query('BEGIN');
  const run = await runGuardedSql(client, sql, { indexLeads, allowReason: guard.allowReason });
  const counts = run.results
    .map((r, i) => (r.rowCount == null ? null : `stmt${i}:${r.command ?? '?'}=${r.rowCount}`))
    .filter(Boolean);
  console.log(`DRY RUN OK — ${file}`);
  if (counts.length) console.log(`  ${counts.join('  ')}`);
  console.log('  all assertions inside the migration passed against real data');
  if (verifySql) {
    // The read-back goes through the same plan check: a verify query can full-scan a big table as easily.
    const v = await runGuardedSql(client, verifySql, { indexLeads, allowReason: guard.allowReason, label: 'verify' });
    for (const r of v.results) {
      if (!r.rows || !r.rows.length) continue;
      console.log('  VERIFY:');
      console.table(r.rows);
    }
    console.log(guardSummary(v, guard.statementTimeout, guard.allowReason).replace('read guard:', 'read guard (verify):'));
  }
  if (touchedFlag) console.log(await touchedLine(client));
  console.log(guardSummary(run, guard.statementTimeout, guard.allowReason));
} catch (e) {
  failed = true;
  console.error(`DRY RUN FAILED — ${file}`);
  console.error(`  ${e.message}`);
  const hint = timeoutHint(e, guard.statementTimeout);
  if (hint) console.error(`  ${hint}`);
} finally {
  await client.query('ROLLBACK');
  console.log('  ROLLED BACK — prod is unchanged.');
  client.release();
  await pool.end();
}
process.exit(failed ? 1 : 0);
