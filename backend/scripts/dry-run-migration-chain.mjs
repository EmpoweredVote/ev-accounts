#!/usr/bin/env node
/**
 * Rehearse SEVERAL dependent migrations in ONE transaction that is ALWAYS rolled back.
 *
 * Why: dry-run-migration.mjs takes one file, but the sign-up redesign migrations (CA_0449..0454) each
 * need the one before. Applying them for real before their read-path code merges is forbidden, so
 * this loads them in order inside one transaction, runs a scenario file, and throws it all away.
 * It cannot commit: every file is checked for a second transaction first (same guard as
 * dry-run-migration.mjs), and the last statement is an unconditional ROLLBACK.
 *
 * Usage (from backend/):
 *   node scripts/dry-run-migration-chain.mjs migrations/A.sql migrations/B.sql --verify scenarios.sql
 * The scenario file may use DO blocks that catch expected errors and RAISE on a wrong outcome.
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { Pool } from 'pg';
import { assertSingleTransaction, stripOwnTransaction } from './lib/migration-file-guards.mjs';

const argv = process.argv.slice(2);
const vi = argv.indexOf('--verify');
const verifyPath = vi === -1 ? null : argv[vi + 1];
const files = argv.filter((a, i) => a !== '--verify' && (vi === -1 || i !== vi + 1));
if (!files.length) { console.error('usage: dry-run-migration-chain.mjs <a.sql> [<b.sql> ...] [--verify scenarios.sql]'); process.exit(2); }
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL not set'); process.exit(2); }

const parts = files.map((f) => {
  const raw = readFileSync(f, 'utf8');
  try { assertSingleTransaction(raw, f); } catch (e) { console.error(`REFUSED — ${f}: ${e.message}`); process.exit(2); }
  return [f, stripOwnTransaction(raw)];
});
const verifySql = verifyPath ? readFileSync(verifyPath, 'utf8') : null;

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const client = await pool.connect();
client.on('notice', (n) => console.log(`  NOTICE: ${String(n.message).trim()}`));
let failed = false;
try {
  await client.query('BEGIN');
  // Never queue behind (and therefore block) live writers on prod: give up fast if a lock is busy.
  await client.query("SET LOCAL lock_timeout = '3s'");
  await client.query("SET LOCAL statement_timeout = '60s'");
  for (const [f, sql] of parts) {
    await client.query(sql);
    console.log(`  loaded ${f}`);
  }
  if (verifySql) {
    const v = await client.query(verifySql);
    for (const r of Array.isArray(v) ? v : [v]) {
      if (!r.rows || !r.rows.length) continue;
      console.log('  VERIFY:');
      console.table(r.rows);
    }
  }
  console.log('CHAIN DRY RUN OK');
} catch (e) {
  failed = true;
  console.error(`CHAIN DRY RUN FAILED: ${e.message}`);
} finally {
  await client.query('ROLLBACK');
  console.log('  ROLLED BACK — prod is unchanged.');
  client.release();
  await pool.end();
}
process.exit(failed ? 1 : 0);
