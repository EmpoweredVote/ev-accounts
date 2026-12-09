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
  /** Superseded options removed from the review table, so the page shows one shortlist. */
  pruned?: string[];
  /** Set when the prune was refused — the county then shows BOTH pages until it is fixed. */
  pruneError?: string;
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
 * 🔴🔴 A RE-CHOICE THAT ONLY INSERTS LEAVES THE OLD PAGE IN PLACE.
 *
 * `county_banner_candidates` is keyed (geoid, commons_title) and the importer upserts, so it has
 * no idea an option can LEAVE a shortlist. Measured 2026-12-09, straight after the first real
 * re-choice: Arapahoe and Jefferson, Colorado each ended up with TEN rows and TWO candidates at
 * every rank_position — the demolition photograph and its replacement both sitting at 0. The
 * review page reads every row for the county with no limit, so the operator would have been
 * handed both pages at once, interleaved.
 *
 * 🔴 TWO GUARDS, BECAUSE THIS DELETES FROM PRODUCTION:
 *   1. the county's status must not be a keep or an exhausted — the caller already selects on
 *      that, and this re-checks it inside the same statement rather than trusting the caller;
 *   2. a row whose title is the county's own `chosen_title` is never deleted, whatever its
 *      status. A decision must survive a tool that was not thinking about it.
 */
const PRUNE_SQL = `
  DELETE FROM essentials.county_banner_candidates c
   USING essentials.county_banner_review r
   WHERE r.geoid = c.geoid
     AND c.geoid = $1
     AND c.commons_title <> ALL($2::text[])
     AND r.status NOT IN ('keep', 'exhausted')
     AND (r.chosen_title IS NULL OR c.commons_title <> r.chosen_title)
  RETURNING c.commons_title`;

/** Remove a county's superseded options. Returns the titles it took away. */
export async function pruneSupersededCandidates(
  query: QueryFn,
  geoid: string,
  keepTitles: string[],
): Promise<string[]> {
  // An empty keep list would delete the whole county. There is no case for it.
  if (keepTitles.length === 0) return [];
  const rows = await query(PRUNE_SQL, [geoid, keepTitles]);
  return rows.map((r) => String(r.commons_title));
}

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
    // 🔴 ONLY AFTER A REAL WRITE. A dry run must not touch production, and an unchanged
    // county has nothing superseded to take away.
    if (r.changed && !(opts.dryRun ?? false)) {
      // 🔴 A FAILED PRUNE MUST NOT COST THE REST OF THE STATE. The selection is already
      // written and its frames rendered by this point; the prune is cleanup. Measured
      // 2026-12-09: `ev_api` holds INSERT, SELECT and UPDATE on county_banner_candidates
      // and NOT DELETE, so the first real multi-county run died on a 42501 after one
      // county and never reported what it had done to the other nine.
      //
      // ⚠ IT IS REPORTED, NEVER SWALLOWED. A county whose prune failed still shows the
      // old page beside the new one, and the caller has to be able to see that.
      try {
        r.pruned = await pruneSupersededCandidates(deps.query, r.geoid, r.after);
      } catch (e) {
        r.pruneError = (e as Error).message;
      }
    }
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
