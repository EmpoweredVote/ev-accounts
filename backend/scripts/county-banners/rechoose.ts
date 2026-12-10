/**
 * Re-choose a county's shortlist from the pool already on disk, without going back to Commons.
 *
 * 🔴 WHY THIS EXISTS. The sweep is the expensive half — minutes per county, thousands of API
 * calls — and the choosing is the cheap half. When the SELECTION changes, as it did on
 * 2026-12-09 when subject demotion and photographer diversity arrived, every county already
 * swept is holding a pool that is still perfectly good and a shortlist that is not. Re-running
 * the sweep to fix the shortlist would spend hours re-fetching files we already have.
 *
 * So this reads `allCandidates`, applies the CURRENT rules, and rewrites `candidates`. The only
 * network traffic is re-rendering the review frames for options that changed.
 *
 * 🔴 IDEMPOTENT ON PURPOSE. A county whose new shortlist equals its old one is left completely
 * alone — no frames fetched, no file written. That matters because the batch runner is still
 * sweeping, and counties swept after the rules changed already hold the right answer.
 *
 * ⚠ IT WILL NOT TOUCH A COUNTY THE OPERATOR HAS DECIDED. `--pending-only` is the default, and
 * it reads the live review status. A re-choice cannot erase a decision — the importer's SET
 * list protects that — but it CAN move a decided county's chosen photograph out of the page
 * the operator is looking at, which is its own kind of damage.
 *
 * ⚠ IT SKIPS A FILE WRITTEN IN THE LAST FEW MINUTES, because the sweep may be mid-write on it.
 *
 *   npm run banners:rechoose --prefix backend -- <ST> [--all] [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { CandidateFile } from './types.js';
import type { QueryFn } from './locate.js';
import { rankCandidates, selectDiverse, PAGE_SIZE } from './rank.js';
import { isUsableSubject, demotionReason } from './subject.js';
import { renderSourceFrame } from './render.js';
import { USER_AGENT, fetchWithDeadline } from './commonsClient.js';

/** A county is left alone if its file was written this recently — the sweep may still hold it. */
export const FRESH_FILE_MS = 3 * 60 * 1000;

export interface RechoiceOutcome {
  geoid: string;
  changed: boolean;
  skipped: 'decided' | 'being-written' | 'no-pool' | null;
  dropped: number;
  before: string[];
  after: string[];
}

/** The selection, as the pipeline would make it today. Pure, so it can be tested. */
export function choose(pool: CandidateFile[]): { chosen: CandidateFile[]; kept: CandidateFile[]; dropped: number } {
  const kept = pool.filter((f) => isUsableSubject(f.title));
  const ranked = rankCandidates(kept);
  return { chosen: selectDiverse(ranked, PAGE_SIZE), kept: ranked, dropped: pool.length - kept.length };
}

async function renderFrame(file: CandidateFile, outPath: string): Promise<void> {
  const res = await fetchWithDeadline(file.url, { headers: { 'User-Agent': USER_AGENT } }, 90_000);
  if (!res.ok) throw new Error(`fetch ${file.title}: HTTP ${res.status}`);
  await renderSourceFrame(Buffer.from(await res.arrayBuffer()), outPath);
}

export async function rechooseCounty(
  dir: string,
  geoid: string,
  opts: { decided: Set<string>; all: boolean; dryRun: boolean; now?: number },
): Promise<RechoiceOutcome> {
  const file = path.join(dir, `${geoid}.json`);
  const out: RechoiceOutcome = { geoid, changed: false, skipped: null, dropped: 0, before: [], after: [] };

  if (!opts.all && opts.decided.has(geoid)) { out.skipped = 'decided'; return out; }
  const stat = fs.statSync(file);
  if ((opts.now ?? Date.now()) - stat.mtimeMs < FRESH_FILE_MS) { out.skipped = 'being-written'; return out; }

  const row = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    allCandidates?: CandidateFile[]; candidates?: CandidateFile[];
  };
  const pool = row.allCandidates ?? [];
  if (pool.length === 0) { out.skipped = 'no-pool'; return out; }

  const { chosen, kept, dropped } = choose(pool);
  out.dropped = dropped;
  out.before = (row.candidates ?? []).map((c) => c.title);
  out.after = chosen.map((c) => c.title);
  if (out.before.length === out.after.length && out.before.every((t, i) => t === out.after[i])) return out;

  out.changed = true;
  if (opts.dryRun) return out;

  // 🔴 FRAMES ARE POSITIONAL ON DISK (`img/<geoid>-<i>.jpg`) and the importer reads them by
  // position, so EVERY slot of a changed page is re-rendered. Reusing a frame whose option
  // moved from slot 1 to slot 3 is exactly the bug `frameKey` was introduced to kill: the
  // review page rendering one photograph under another's title.
  const imgDir = path.join(dir, 'img');
  fs.mkdirSync(imgDir, { recursive: true });
  for (let i = 0; i < chosen.length; i++) {
    await renderFrame(chosen[i], path.join(imgDir, `${geoid}-${i}.jpg`));
  }

  row.allCandidates = kept;
  row.candidates = chosen;
  fs.writeFileSync(file, JSON.stringify(row, null, 2));
  return out;
}

/**
 * 🔴 `needs_another_look` IS NOT A DECISION, IT IS A REQUEST FOR THIS. The first version of
 * this query read `status <> 'pending'` and so skipped exactly the counties that most wanted
 * re-choosing: on 2026-12-09 the operator sent back Arapahoe and Jefferson, Colorado — the
 * demolition page and the car-show page — and the run then refused to touch either of them.
 *
 * Only a `keep` and an `exhausted` are settled. A keep names a photograph the operator chose,
 * and moving it off the page is damage; an exhausted county has already been through this.
 */
/**
 * 🔴🔴 THE DELETE THAT USED TO LIVE HERE IS GONE (CC_0607, 2026-12-09), AND ITS JOB BELONGS
 * TO THE IMPORTER.
 *
 * This file briefly held a PRUNE_SQL that DELETEd a county’s superseded options, and CC_0604
 * granted ev_api the DELETE to make it work. Both were written without knowing that master
 * had already solved the same problem the other way on 2026-12-06: import-state.ts moves a
 * superseded option to ARCHIVED_RANK instead, which needs only UPDATE, loses no evidence and
 * is reversible. That design is live — 71 archived rows across 43 counties — and it carries a
 * standing requirement a DELETE cannot: the operator’s own kept photograph is carried onto
 * the new page at CARRIED_CHOICE_RANK rather than removed from it.
 *
 * 🔴 SO A RE-CHOICE IS A DISK OPERATION AND NOTHING ELSE. It writes no row and removes none.
 * The database catches up when `banners:import` runs, which is where the archiving happens.
 * ⚠ Until it does, the county still serves the OLD page — measured 2026-12-09, when nine
 * re-chosen counties all served their old options because nothing had imported them.
 */
const DECIDED_SQL = `SELECT geoid FROM essentials.county_banner_review WHERE status IN ('keep', 'exhausted')`;

export async function rechooseState(
  usps: string,
  dir: string,
  deps: { query: QueryFn },
  opts: { all?: boolean; dryRun?: boolean } = {},
): Promise<RechoiceOutcome[]> {
  const decided = new Set((await deps.query(DECIDED_SQL, [])).map((r) => String(r.geoid)));
  const files = fs.readdirSync(dir).filter((f) => /^\d{5}\.json$/.test(f)).sort();
  const results: RechoiceOutcome[] = [];
  for (const f of files) {
    const r = await rechooseCounty(dir, f.replace('.json', ''), {
      decided, all: opts.all ?? false, dryRun: opts.dryRun ?? false,
    });
    results.push(r);
  }
  return results;
}

// --- CLI ------------------------------------------------------------------------------------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('dotenv/config');
  const args = process.argv.slice(2);
  const usps = (args[0] ?? '').toUpperCase();
  if (!usps) { process.stderr.write('usage: banners:rechoose <ST> [--all] [--dry-run]\n'); process.exit(2); }
  const dir = path.join('data', 'county-banners', usps);
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const query: QueryFn = async (sql, params) => (await pool.query(sql, params as unknown[])).rows;
  try {
    const res = await rechooseState(usps, dir, { query }, {
      all: args.includes('--all'), dryRun: args.includes('--dry-run'),
    });
    for (const r of res) {
      if (r.skipped) { process.stdout.write(`  ${r.geoid} skipped (${r.skipped})\n`); continue; }
      if (!r.changed) { process.stdout.write(`  ${r.geoid} unchanged\n`); continue; }
      process.stdout.write(`  ${r.geoid} CHANGED${r.dropped ? ` (${r.dropped} dropped as not a place)` : ''}\n`);
      for (const t of r.after) {
        const d = demotionReason(t);
        process.stdout.write(`      ${r.before.includes(t) ? ' ' : '+'} ${t.replace(/^File:/, '').slice(0, 86)}${d ? `   [${d}]` : ''}\n`);
      }
    }
    const changed = res.filter((r) => r.changed).length;
    // 🔴 Read these, not the exit code. A run that changed nothing is a real outcome and a
    // run that skipped everything looks exactly like it from outside.
    process.stdout.write(
      `\n${usps}: ${res.length} counties · ${changed} re-chosen · ` +
      `${res.filter((r) => !r.changed && !r.skipped).length} already current · ` +
      `${res.filter((r) => r.skipped === 'decided').length} left alone as decided · ` +
      `${res.filter((r) => r.skipped === 'being-written').length} skipped as mid-sweep\n`,
    );
  } finally {
    await pool.end();
  }
}
