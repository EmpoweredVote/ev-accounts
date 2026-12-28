#!/usr/bin/env node
/**
 * Apply a migration FROM THE FILE, in one transaction, committing only if every guard inside it
 * passes.
 *
 * 🔑 WHY THIS EXISTS. Migrations 1710 and 1711 were applied by pasting their bodies through a
 * separate channel and then proved equal to the file afterwards. That works, but it puts a
 * hand-copied 14k-character string between the reviewed file and production — and 1712 is 32k.
 * Reading the file is strictly safer: there is no transcription step to get wrong.
 *
 * The migration manages its own BEGIN/COMMIT; this strips them and owns the transaction, so a guard
 * that RAISEs rolls the whole thing back exactly as it would in production.
 *
 * ⚠ Verify AFTER anyway. A clean exit means the SQL ran, not that the data is what you meant.
 *
 *   node scripts/apply-migration-file.mjs migrations/1712_....sql
 *
 * 🔴 READ GUARD (2026-12-10, after CA_0704 full-scanned legislative_votes four times, ~22 GB): every statement is
 * EXPLAINed (never ANALYZEd) before it runs, and the apply is REFUSED, and rolled back, if a plan reads a whole big
 * table. The connection also carries a 30 s statement_timeout. Flags, both optional:
 *   --allow-big-table-read "<reason>"   run a refused statement anyway (printed and recorded in the output)
 *   --statement-timeout 10min           change the timeout (30s default; 0 = none)
 * What the plan check cannot see (DO blocks, reads inside functions): scripts/lib/big-table-plan-guard.mjs.
 *
 * After the COMMIT, a migration that writes people, seats or terms gets the live checks CI runs on master only. They
 * report and never change the exit code: the data is already in. See scripts/lib/post-apply-checks.mjs.
 */
// dotenv, not a hardcoded path. This script previously read the connection string from
// 'C:/EV-Accounts/backend/.env', which exists on exactly one machine and throws ENOENT on every
// other — so the safe applier was unusable precisely where someone would reach for the unsafe
// hand-pasted alternative. Same loading as scripts/dry-run-migration.mjs, so a migration is
// rehearsed and applied against the same database by the same rule.
import 'dotenv/config';
import fs from 'node:fs';
import pg from 'pg';

import { assertSingleTransaction, stripOwnTransaction, unsafeDropTargets } from './lib/migration-file-guards.mjs';
import {
  guardSummary, loadIndexLeads, parseGuardArgs, runGuardedSql, setStatementTimeout, timeoutHint,
} from './lib/big-table-plan-guard.mjs';
import { postApplyReport } from './lib/post-apply-checks.mjs';

let guard;
try {
  guard = parseGuardArgs(process.argv.slice(2));
} catch (err) {
  console.error(err.message);
  process.exit(2);
}
const file = guard.rest[0];
if (!file || guard.rest.length > 1) {
  console.error('usage: node scripts/apply-migration-file.mjs <migration.sql> [--allow-big-table-read "<reason>"] [--statement-timeout 30s]');
  process.exit(2);
}

const raw = fs.readFileSync(file, 'utf8');
// 🔴 One migration per file — a second COMMIT; would commit mid-run. See assertSingleTransaction.
try {
  assertSingleTransaction(raw, file);
} catch (err) {
  console.error(`REFUSED — ${file}`);
  console.error(`  ${err.message}`);
  process.exit(2);
}
const sql = stripOwnTransaction(raw);

// 🔴 THE DROP GUARD USED TO REFUSE THE HOUSE STYLE, AND THAT SENT PEOPLE BACK TO HAND-PASTING.
//
// It was /DROP\s+(TABLE|SCHEMA|DATABASE)/ over the whole file. A post-verify gate takes its
// before-snapshot in a CREATE TEMP TABLE and drops it at the end, so the guard refused 15 of this
// repo's migrations — 13 of them wrongly, including CC_0081..CC_0084. This script exists so nobody
// pastes a migration body through another channel; refusing a correct file is the same failure with
// extra steps, and it is what happened on 2026-09-09.
//
// The line it now draws is TEMP vs REAL: a DROP TABLE is allowed only when every name is
// unqualified and the file creates it as a TEMP table. DROP SCHEMA/DATABASE is never allowed.
// Measured against the corpus, that refuses exactly 1818 and 1819 — the two that drop
// app_auth.sessions and app_auth.users. See scripts/lib/migration-file-guards.mjs.
const unsafe = unsafeDropTargets(raw);
if (unsafe.length) {
  console.error(`refusing: ${file} drops ${unsafe.length} object(s) that are not its own temp tables`);
  for (const u of unsafe) console.error(`  DROP ${u.kind} ${u.target} — ${u.reason}`);
  process.exit(2);
}

const url = process.env.DATABASE_URL;
if (!url) { console.error('refusing: DATABASE_URL is not set (backend/.env)'); process.exit(2); }
const pool = new pg.Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });
const client = await pool.connect();

let notices = [];
let applied = false;
client.on('notice', (n) => notices.push(n.message));
try {
  // Session-level, on this connection only — never ALTER ROLE (Supabase internals run as postgres).
  await setStatementTimeout(client, guard.statementTimeout);
  const indexLeads = await loadIndexLeads(client);
  await client.query('BEGIN');
  const run = await runGuardedSql(client, sql, { indexLeads, allowReason: guard.allowReason });
  const counts = run.results
    .map((r, i) => (r.rowCount != null ? `stmt${i}:${r.command}=${r.rowCount}` : null))
    .filter(Boolean).join('  ');
  await client.query('COMMIT');
  applied = true;
  console.log(`APPLIED — ${file}`);
  console.log(`  ${counts}`);
  for (const n of notices) console.log(`  NOTICE: ${n}`);
  console.log(guardSummary(run, guard.statementTimeout, guard.allowReason));
} catch (e) {
  await client.query('ROLLBACK').catch(() => {});
  const hint = timeoutHint(e, guard.statementTimeout);
  console.error(`FAILED — ${file}\n  ${e.message}${hint ? `\n  ${hint}` : ''}\n  ROLLED BACK, prod unchanged.`);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}

// Outside the try: nothing here may reach the catch above, which says ROLLED BACK.
if (applied) for (const line of await postApplyReport(raw)) console.log(line);
