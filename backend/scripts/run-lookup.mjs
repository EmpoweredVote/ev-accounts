#!/usr/bin/env node
/**
 * run-lookup — run a PR's read-only lookup files against production as `ev_ci_read`, and write the PR comment.
 *
 * Called by .github/workflows/db-lookup.yml (label `db:lookup`, or workflow_dispatch naming a PR). Why it exists: a
 * cloud session cannot reach Postgres (the sandbox passes HTTPS only), so every "what does production say?" used to
 * wait for Chris's Mac. A lookup is committed under backend/lookups/, run here, and its rows posted on the PR.
 *
 * WHAT KEEPS IT READ-ONLY, from the outside in:
 *   1. The login. The workflow runs check-ci-login-readonly.mjs first, and this script refuses unless
 *      current_user is `ev_ci_read`: no write privilege anywhere, no member data, an allowlist of 34 relations
 *      (CA_0735). That is the fence; everything below is a seatbelt.
 *   2. The transaction: BEGIN READ ONLY, SET LOCAL statement_timeout, rolled back at the end.
 *   3. The text (lib/lookup.mjs, checked before connecting): plain reads only, no set_config(), no member data.
 *   4. The plan: every statement is EXPLAINed (never ANALYZEd) and refused if it reads a whole big table
 *      (CLAUDE.md "Never aggregate the big tables in production"; lib/big-table-plan-guard.mjs). No override here:
 *      a deliberate whole-table read is not a lookup.
 *   5. The row cap: each statement is wrapped in `SELECT * FROM (…) LIMIT 201`.
 *
 * 🔴 THE RESULTS ARE PUBLISHED. This repo is public; the comment and the run's summary page are readable by anyone.
 * ev_ci_read can read only public-record tables, which is why that is acceptable. Never point this at another login.
 * 🔴 NEVER PRINTS THE CONNECTION STRING.
 *
 * Usage (from backend/):
 *   node scripts/run-lookup.mjs --root <dir holding the files> --pr <n> --head <sha> --run-url <url> \
 *     --out <comment.md> [--summary <uncut.md>] [--json <results.json>] backend/lookups/a.sql [more...]
 * Files are named by their repo path and read from <root>/<repo path>.
 *
 * Exit 0 = every statement ran. Exit 1 = something was refused or failed (the comment says what). Exit 2 = usage.
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

import { loadIndexLeads, planWholeTableReads } from './lib/big-table-plan-guard.mjs';
import {
  checkLookupFile, renderComment, statementTitle, wrapWithCap, MAX_FILES, ROW_CAP,
} from './lib/lookup.mjs';

const EXPECTED_ROLE = 'ev_ci_read';
const TIMEOUT = '30s';

const argv = process.argv.slice(2);
const opt = (k) => { const i = argv.indexOf(k); return i === -1 ? null : argv[i + 1]; };
const valued = new Set(['--root', '--pr', '--head', '--run-url', '--out', '--json', '--summary']);
const files = argv.filter((a, i) => !valued.has(a) && !valued.has(argv[i - 1]));
const root = opt('--root') ?? process.cwd();
const outPath = opt('--out');
const jsonPath = opt('--json');
const summaryPath = opt('--summary');
const meta = { prNumber: opt('--pr') ?? '?', headSha: opt('--head') ?? '?', runUrl: opt('--run-url') ?? '', timeout: TIMEOUT };

if (!outPath) { console.error('usage: run-lookup.mjs --out <comment.md> [--json <results.json>] --root <dir> <files...>'); process.exit(2); }

const results = [];
let failed = false;

function finish(login) {
  const body = renderComment({ files: results, login, ...meta });
  writeFileSync(outPath, body);
  // The run's summary page takes up to 1 MiB, so it gets the uncut results when the comment had to be cut.
  if (summaryPath) writeFileSync(summaryPath, renderComment({ files: results, login, ...meta, cap: 1_000_000 }));
  if (jsonPath) writeFileSync(jsonPath, JSON.stringify({ ...meta, login, files: results }, null, 2));
  // Only the verdict lines reach the log; the rows go to the comment and the summary page.
  for (const f of results) {
    if (f.refusals?.length) console.log(`REFUSED ${f.name}: ${f.refusals.length} reason(s)`);
    else for (const [i, s] of f.statements.entries()) {
      console.log(`${s.error ? 'FAILED ' : 'OK     '} ${f.name} #${i + 1}: ${s.error ?? `${s.rows.length}${s.capped ? '+' : ''} row(s)`}`);
    }
  }
  process.exit(failed ? 1 : 0);
}

// ── 1. The text, every file, before any connection. ─────────────────────────────────
if (!files.length) {
  results.push({ name: '(none)', refusals: ['The PR adds or changes no .sql file under backend/lookups/.'] });
  failed = true;
  finish(EXPECTED_ROLE);
}
if (files.length > MAX_FILES) {
  results.push({ name: '(all files)', refusals: [`The PR changes ${files.length} lookup files; the limit is ${MAX_FILES} per run.`] });
  failed = true;
  finish(EXPECTED_ROLE);
}
const checked = files.map((name) => {
  const sql = readFileSync(path.join(root, name), 'utf8');
  const sha256 = createHash('sha256').update(sql).digest('hex');
  return { name, sha256, sql, ...checkLookupFile(name, sql) };
});
if (checked.some((c) => c.refusals.length)) {
  failed = true;
  for (const c of checked) {
    results.push({
      name: c.name, sha256: c.sha256,
      refusals: c.refusals.length ? c.refusals : ['Not run, because another file in this PR was refused. Fix that one first.'],
    });
  }
  finish(EXPECTED_ROLE);
}

if (!process.env.DATABASE_URL) {
  results.push({ name: '(all files)', refusals: ['DATABASE_URL is not set: the workflow has no database secret (a fork, or the secret is missing).'] });
  failed = true;
  finish(EXPECTED_ROLE);
}

// ── 2. The login. ───────────────────────────────────────────────────────────────────
const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
let login = EXPECTED_ROLE;
try {
  await client.connect();
  login = (await client.query('SELECT current_user AS u')).rows[0].u;
  if (login !== EXPECTED_ROLE) {
    results.push({ name: '(all files)', refusals: [`Connected as "${login}", not "${EXPECTED_ROLE}". Lookups run only as the read-only login; nothing was run.`] });
    failed = true;
    await client.end();
    finish(login);
  }
  const indexLeads = await loadIndexLeads(client);

  // ── 3. Each file in its own READ ONLY transaction; each statement under a savepoint. ──
  for (const c of checked) {
    const file = { name: c.name, sha256: c.sha256, statements: [] };
    results.push(file);
    await client.query('BEGIN READ ONLY');
    await client.query(`SET LOCAL statement_timeout = '${TIMEOUT}'`);
    try {
      for (const stmt of c.statements) {
        const s = { title: statementTitle(stmt), fields: [], rows: [], capped: false, error: null, plan: null };
        file.statements.push(s);
        await client.query('SAVEPOINT lookup');
        try {
          const plan = (await client.query(`EXPLAIN (FORMAT JSON, VERBOSE) ${stmt}`)).rows[0]['QUERY PLAN'];
          const hits = planWholeTableReads(plan, indexLeads);
          if (hits.length) {
            s.error = `REFUSED before running: the plan reads a whole big table — ${hits.map((h) => `${h.table}: ${h.reason}`).join('; ')}. ` +
              'Filter on a column an index LEADS with (CLAUDE.md "Never aggregate the big tables in production").';
            failed = true;
            await client.query('ROLLBACK TO SAVEPOINT lookup');
            continue;
          }
          const r = await client.query({ text: wrapWithCap(stmt, ROW_CAP), rowMode: 'array' });
          s.fields = r.fields.map((f) => f.name);
          s.capped = r.rows.length > ROW_CAP;
          s.rows = r.rows.slice(0, ROW_CAP);
          await client.query('RELEASE SAVEPOINT lookup');
        } catch (err) {
          s.error = `${err.code ? `${err.code} ` : ''}${String(err.message).split('\n')[0]}`;
          if (err.code === '42501') {
            s.error += ' — ev_ci_read is not granted this. A lookup reads only what CA_0735 (and later grants) allow; ' +
              'a new grant is a migration.';
          }
          failed = true;
          await client.query('ROLLBACK TO SAVEPOINT lookup');
        }
      }
    } finally {
      await client.query('ROLLBACK');
    }
  }
} catch (err) {
  results.push({ name: '(connection)', refusals: [`could not run: ${err.code ?? ''} ${String(err.message).split('\n')[0]}`] });
  failed = true;
} finally {
  try { await client.end(); } catch { /* already closed */ }
}
finish(login);
