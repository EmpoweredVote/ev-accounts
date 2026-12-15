#!/usr/bin/env node
/**
 * Apply a PUBLIC-DATA migration from Chris's Mac without asking him; refuse anything that touches member data.
 *
 *   npm run db:apply-public -- migrations/CA_0737_example.sql
 *
 * Steps (stops at the first failure; nothing is applied unless every step passes):
 *   1. text gate     — the migration and its read-back query (scripts/verify/<name>.verify.sql, if present) must
 *                      not name member data or a construct the router cannot clear (lib/mac-apply.mjs).
 *   2. dry run       — scripts/dry-run-migration.mjs --touched: runs it against production and ROLLS BACK.
 *   3. measured gate — no table the dry run touched may be member data.
 *   4. apply         — scripts/apply-migration-file.mjs.
 * Exit 0 applied; 2 usage; 3 refused for member data (Chris's yes needed: run the dry run and the apply by hand
 * after he says yes); 4 the dry run or the apply failed.
 *
 * 🔴 Member data never goes through this script. A Claude settings rule allows THIS command without asking, so the
 * refusal in steps 1 and 3 is what keeps member data behind Chris's yes. Do not add a flag that skips them.
 */
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { textGate, measuredGate } from './lib/mac-apply.mjs';

const backend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length !== 1 || !/^migrations\/[^/]+\.sql$/.test(args[0])) {
  console.error('usage: npm run db:apply-public -- migrations/<file>.sql   (one migration, path from backend/)');
  process.exit(2);
}
const rel = args[0];
const file = path.join(backend, rel);
if (!existsSync(file)) { console.error(`no such file: ${rel}`); process.exit(2); }
const sql = readFileSync(file, 'utf8');
const verifyRel = `scripts/verify/${path.basename(rel, '.sql')}.verify.sql`;
const verify = existsSync(path.join(backend, verifyRel)) ? readFileSync(path.join(backend, verifyRel), 'utf8') : null;
console.log(`migration ${rel}  sha256 ${createHash('sha256').update(sql).digest('hex')}${verify ? `  read-back ${verifyRel}` : ''}`);

const refuse = (step, reasons) => {
  console.error(`\nREFUSED at ${step}: this touches member data, so it needs Chris's yes. Nothing was applied.`);
  for (const r of reasons) console.error(`  - ${r}`);
  process.exit(3);
};

const t = textGate({ sql, verify });
if (!t.ok) refuse('the text check', t.reasons);

const run = (script, extra) => spawnSync(process.execPath, [script, rel, ...extra], { cwd: backend, encoding: 'utf8' });
const dry = run('scripts/dry-run-migration.mjs', [...(verify ? ['--verify', verifyRel] : []), '--touched']);
const dryOutput = `${dry.stdout ?? ''}${dry.stderr ?? ''}`;
const m = measuredGate({ sql, verify, dryStatus: dry.status ?? 1, dryOutput });
if (!m.ok && dry.status === 0) refuse('the measured check (tables the dry run touched)', m.reasons);
// Print the dry run only once it is known to be public: a member-data dry run's output may quote member rows.
if (dry.status !== 0) {
  process.stdout.write(dryOutput);
  console.error(`\nThe dry run failed (exit ${dry.status}). Nothing was applied.`);
  process.exit(4);
}
process.stdout.write(dryOutput);

console.log('\nDry run passed and touched no member data. Applying.');
const apply = run('scripts/apply-migration-file.mjs', []);
process.stdout.write(`${apply.stdout ?? ''}${apply.stderr ?? ''}`);
if (apply.status !== 0) { console.error(`\nThe apply failed (exit ${apply.status}).`); process.exit(4); }
console.log(`\nAPPLIED ${rel}`);
