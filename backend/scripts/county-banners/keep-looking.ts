/**
 * "Keep looking" — remember the options the operator passed on, and put a NEW page in front
 * of them.
 *
 * ══ WHY THIS EXISTS ═══════════════════════════════════════════════════════════════════════
 *
 * 🔴🔴 "NEEDS ANOTHER LOOK" NEVER CHANGED WHAT THE OPERATOR WAS SHOWN. `choose` in
 * rechoose.ts is a pure function of the stored pool, so a second run over an unchanged pool
 * returns an unchanged page. The only reason a re-choice ever moved anything is that the
 * SELECTION RULES changed underneath it on 2026-12-09. Measured the same day on Polk County
 * FL (12105), the one county then sitting at `needs_another_look`:
 *
 *   pool 1,557 files · re-choose gives 5 of 5 IDENTICAL
 *
 * Sending a county back and re-choosing it was a no-op, and the operator would have opened it
 * the next day to the same police car.
 *
 * ⚠ AND `county_banner_review.rejected` IS NOT THE MEMORY. It is the SWEEP's reject histogram
 * — too_small, author_absent. Nothing recorded an OPERATOR rejection until CC_0607 added
 * `county_banner_candidates.passed_over_at`.
 *
 * ══ WHAT IT DOES, AND THE THREE THINGS IT MUST NOT DO ═════════════════════════════════════
 *
 * Mark the page the operator is looking at as passed over, choose the next page from what is
 * left, render it, write it and import it. Then:
 *
 * 🔴 IT NEVER TOUCHES THE OPERATOR'S CHOSEN PHOTOGRAPH. A county can be a `keep` and still
 * want better options; the kept banner stays live and stays out of `passed_over_at`, so the
 * importer carries it onto the new page at CARRIED_CHOICE_RANK as it always has. That is the
 * operator's own standing requirement, 2026-12-06: "Is there any way to protect the choices
 * I've made as a 6th option, and only remove them if they are an error?" — and it is why this
 * needs NO new status and NO change to the blank ruling. A county with a choice keeps showing
 * it while we look; a county without one stays blank. Both were already true.
 *
 * 🔴 IT NEVER WRITES A STATUS. `exhausted` is a RECORDED HUMAN DECISION (CC_0602). When
 * nothing is left this tool says so and stops; the operator presses the button.
 *
 * 🔴 IT SHIPS A SHORT PAGE RATHER THAN A STALE ONE. selectSpread and selectDiverse both
 * refuse to ship fewer than five, because on a FIRST page a thin page reads as "this county
 * has little", which would be a lie told by a selection rule. On a SECOND page that reasoning
 * inverts: three options is then a true fact about what the county has left, and padding it
 * could only be done by re-offering something the operator has already rejected. Measured
 * across all 350 stored pools: 313 counties (89%) can fill a second page, 37 cannot.
 *
 * ⚠ IT IS DELIBERATELY ONE COUNTY AT A TIME. Marking a page passed over is irreversible
 * without a hand-written UPDATE, and a bulk run that got the wrong county would be expensive
 * to undo. `banners:rechoose` stays the bulk tool; it changes no memory.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import type { CandidateFile } from './types.js';
import type { QueryFn } from './locate.js';
import { rankCandidates, selectDiverse, PAGE_SIZE } from './rank.js';
import { isUsableSubject } from './subject.js';
import { renderSourceFrame } from './render.js';
import { USER_AGENT, fetchWithDeadline } from './commonsClient.js';

/** Options at or above this rank are archived evidence and are not on any page (import-state). */
export const SERVED_RANK_LIMIT = 9000;

export interface NextPagePlan {
  /** Titles this run will mark as passed over. Excludes the chosen one and anything already marked. */
  toMark: string[];
  /** The new page, best first. May be shorter than PAGE_SIZE, and may be empty. */
  nextPage: CandidateFile[];
  /** Usable options the operator has still never seen, after this page is taken. */
  unseenRemaining: number;
  /** True when there is nothing left to offer at all. The county is a candidate for `exhausted`. */
  exhausted: boolean;
}

/**
 * The whole decision, as a pure function, so it can be tested without a database or Commons.
 *
 * 🔴 `served` IS WHAT THE OPERATOR SAW, NOT WHAT THE FILE HOLDS. The two can differ — a
 * re-choice rewrites the file and the database is only updated by an import — and the thing
 * being rejected is what was on the SCREEN. So this reads the served page from the caller,
 * who got it from the database.
 */
export function planNextPage(
  pool: CandidateFile[],
  served: string[],
  alreadyPassedOver: string[],
  chosenTitle: string | null,
): NextPagePlan {
  const already = new Set(alreadyPassedOver);
  // The kept photograph is not a rejection, whatever page it is sitting on.
  const toMark = served.filter((t) => t !== chosenTitle && !already.has(t));

  const seen = new Set([...already, ...toMark]);
  // 🔴 The chosen one is excluded from the PAGE as well, without being marked: the importer
  // puts it back at CARRIED_CHOICE_RANK, and offering it twice would read as two options.
  if (chosenTitle) seen.add(chosenTitle);

  const unseen = pool.filter((f) => isUsableSubject(f.title) && !seen.has(f.title));
  // 🔴 THE REJECTED FILES ARE HANDED TO THE SELECTION, NOT JUST SUBTRACTED FROM IT. Removing
  // them by title is not enough: Polk County's page two offered a food stall inside the same
  // theme park whose photograph had just been refused. `avoid` makes the new page spread away
  // from what was turned down, as well as from itself.
  const rejected = pool.filter((f) => seen.has(f.title));
  const nextPage = selectDiverse(rankCandidates(unseen), PAGE_SIZE, rejected);
  return {
    toMark,
    nextPage,
    unseenRemaining: Math.max(0, unseen.length - nextPage.length),
    exhausted: unseen.length === 0,
  };
}

const SERVED_SQL = `
  SELECT commons_title FROM essentials.county_banner_candidates
   WHERE geoid = $1 AND rank_position < ${SERVED_RANK_LIMIT}
   ORDER BY rank_position`;

const PASSED_OVER_SQL = `
  SELECT commons_title FROM essentials.county_banner_candidates
   WHERE geoid = $1 AND passed_over_at IS NOT NULL`;

const REVIEW_SQL = `
  SELECT status, chosen_title, county_name
    FROM essentials.county_banner_review WHERE geoid = $1`;

/**
 * Record the rejections.
 *
 * 🔴 TWO GUARDS, BECAUSE THIS WRITES A FACT THAT CANNOT BE UNWRITTEN BY ANY TOOL HERE.
 *   1. `passed_over_at IS NULL` — a second run never restamps a rejection, so the date keeps
 *      meaning "when the operator first said no".
 *   2. the chosen title is refused INSIDE the statement, read fresh from the review table,
 *      rather than trusted from the caller. A decision must survive a tool that was not
 *      thinking about it — the same reasoning the prune this replaced used, and the same
 *      reasoning behind the FK's ON DELETE RESTRICT.
 */
const MARK_SQL = `
  UPDATE essentials.county_banner_candidates c
     SET passed_over_at = now()
   WHERE c.geoid = $1
     AND c.commons_title = ANY($2::text[])
     AND c.passed_over_at IS NULL
     AND c.commons_title IS DISTINCT FROM (
           SELECT r.chosen_title FROM essentials.county_banner_review r WHERE r.geoid = c.geoid)
  RETURNING c.commons_title`;

export interface KeepLookingOutcome {
  geoid: string;
  countyName: string;
  status: string;
  chosenTitle: string | null;
  marked: string[];
  nextPage: string[];
  unseenRemaining: number;
  exhausted: boolean;
  /** Null until the import runs. A re-choice that was never imported is not finished. */
  imported: { candidates: number; framesUploaded: number; framesMissing: number } | null;
}

async function renderFrame(file: CandidateFile, outPath: string): Promise<void> {
  const res = await fetchWithDeadline(file.url, { headers: { 'User-Agent': USER_AGENT } }, 90_000);
  if (!res.ok) throw new Error(`fetch ${file.title}: HTTP ${res.status}`);
  await renderSourceFrame(Buffer.from(await res.arrayBuffer()), outPath);
}

/**
 * Render every frame, then move them all into place.
 *
 * 🔴🔴 THIS SHAPE IS NOT TIDINESS. rechoose.ts renders straight into `img/<geoid>-<i>.jpg`
 * one frame at a time and writes the JSON only after all five succeed, so an interruption
 * leaves NEW FRAMES SITTING UNDER OLD TITLES and nothing detects it. Measured 2026-12-09,
 * when Commons rate-limited a live run: Polk County FL was left with frame 0 rewritten at
 * 14:44:42 against a shortlist written at 09:03:56, and only comparing file timestamps found
 * it. Rendering to a scratch directory first means a failure leaves the old page whole.
 */
async function renderPage(
  page: CandidateFile[],
  imgDir: string,
  geoid: string,
  render: (f: CandidateFile, out: string) => Promise<void>,
): Promise<void> {
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), `banner-${geoid}-`));
  try {
    for (let i = 0; i < page.length; i++) {
      await render(page[i], path.join(scratch, `${geoid}-${i}.jpg`));
    }
    fs.mkdirSync(imgDir, { recursive: true });
    // Every frame exists by now, so this loop cannot fail halfway for want of a download.
    for (let i = 0; i < page.length; i++) {
      fs.copyFileSync(path.join(scratch, `${geoid}-${i}.jpg`), path.join(imgDir, `${geoid}-${i}.jpg`));
    }
    // 🔴 A SHORTER PAGE LEAVES STALE FRAMES BEHIND IT. Frames are positional, so frame 4 of
    // the old page would survive a new page of four and be imported as option 4 of it.
    for (let i = page.length; i < PAGE_SIZE + 1; i++) {
      const stale = path.join(imgDir, `${geoid}-${i}.jpg`);
      if (fs.existsSync(stale)) fs.rmSync(stale);
    }
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
  }
}

export interface KeepLookingDeps {
  query: QueryFn;
  /** Injected in tests. */
  render?: (f: CandidateFile, out: string) => Promise<void>;
  /** Injected in tests; runs the single-county import. */
  importOne?: (usps: string, stageDir: string) => Promise<{ candidates: number; framesUploaded: number; framesMissing: number }>;
}

export async function keepLookingCounty(
  usps: string,
  dir: string,
  geoid: string,
  deps: KeepLookingDeps,
  opts: { dryRun?: boolean; rebuild?: boolean } = {},
): Promise<KeepLookingOutcome> {
  const review = (await deps.query(REVIEW_SQL, [geoid]))[0];
  if (!review) throw new Error(`${geoid} has no review row — import the state first`);
  const chosenTitle = (review.chosen_title as string | null) ?? null;

  const file = path.join(dir, `${geoid}.json`);
  const row = JSON.parse(fs.readFileSync(file, 'utf8')) as {
    allCandidates?: CandidateFile[]; candidates?: CandidateFile[];
  };
  const pool = row.allCandidates ?? [];

  // 🔴 `rebuild` REBUILDS THE CURRENT PAGE AND RECORDS NO REJECTION. It is for the case where
  // the SELECTION RULES changed after a page was built — the operator has not seen this page
  // yet, so treating it as rejected would throw away options nobody ever looked at. Passing an
  // empty `served` is the whole of it: planNextPage then has nothing new to mark.
  const served = opts.rebuild
    ? []
    : (await deps.query(SERVED_SQL, [geoid])).map((r) => String(r.commons_title));
  const already = (await deps.query(PASSED_OVER_SQL, [geoid])).map((r) => String(r.commons_title));

  const plan = planNextPage(pool, served, already, chosenTitle);
  const out: KeepLookingOutcome = {
    geoid,
    countyName: String(review.county_name ?? ''),
    status: String(review.status ?? ''),
    chosenTitle,
    marked: plan.toMark,
    nextPage: plan.nextPage.map((c) => c.title),
    unseenRemaining: plan.unseenRemaining,
    exhausted: plan.exhausted,
    imported: null,
  };
  if (opts.dryRun) return out;

  // 🔴 THE MEMORY IS WRITTEN FIRST, AND THAT ORDER IS DELIBERATE. If rendering then fails,
  // the operator sees the SAME page with every option already marked, and simply running this
  // again serves the next one. The other order loses the rejection: the page would move on
  // and the photographs they turned down would be free to come back on a later page.
  const marked = await deps.query(MARK_SQL, [geoid, plan.toMark]);
  out.marked = marked.map((r) => String(r.commons_title));

  if (plan.nextPage.length === 0) return out;

  await renderPage(plan.nextPage, path.join(dir, 'img'), geoid, deps.render ?? renderFrame);
  row.candidates = plan.nextPage;
  fs.writeFileSync(file, JSON.stringify(row, null, 2));

  // 🔴 A RE-CHOICE IS NOT FINISHED UNTIL THE IMPORT RUNS. Measured 2026-12-09: nine counties
  // were re-chosen on disk and every one of them still served the OLD page, because nothing
  // had written the new one to the database. So this imports, here, and reports what it did.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), `banner-stage-${geoid}-`));
  try {
    fs.mkdirSync(path.join(stage, 'img'), { recursive: true });
    fs.copyFileSync(file, path.join(stage, `${geoid}.json`));
    for (let i = 0; i < plan.nextPage.length; i++) {
      const f = path.join(dir, 'img', `${geoid}-${i}.jpg`);
      if (fs.existsSync(f)) fs.copyFileSync(f, path.join(stage, 'img', `${geoid}-${i}.jpg`));
    }
    const runImport = deps.importOne ?? (async (st: string, d: string) => {
      const { importState } = await import('./import-state.js');
      const s = await importState(st, d, { query: deps.query });
      return { candidates: s.candidates, framesUploaded: s.framesUploaded, framesMissing: s.framesMissing };
    });
    out.imported = await runImport(usps, stage);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
  return out;
}

// --- CLI ------------------------------------------------------------------------------------
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('dotenv/config');
  const args = process.argv.slice(2);
  const usps = (args[0] ?? '').toUpperCase();
  const geoid = args[1] ?? '';
  if (!usps || !/^\d{5}$/.test(geoid)) {
    process.stderr.write('usage: banners:keep-looking <ST> <geoid> [--dry-run] [--rebuild]\n');
    process.exit(2);
  }
  const dir = path.join('data', 'county-banners', usps);
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const query: QueryFn = async (sql, params) => (await pool.query(sql, params as unknown[])).rows;
  try {
    const rebuild = args.includes('--rebuild');
    const r = await keepLookingCounty(usps, dir, geoid, { query }, {
      dryRun: args.includes('--dry-run'), rebuild,
    });
    const dry = args.includes('--dry-run') ? ' (dry run — nothing written)' : '';
    if (rebuild) {
      process.stdout.write('\n  --rebuild: the CURRENT page is being rebuilt. Nothing is recorded\n'
        + '  as rejected, because the operator has not seen this page yet.\n');
    }
    process.stdout.write(`\n${r.geoid} ${r.countyName} — status ${r.status}${dry}\n`);
    if (r.chosenTitle) {
      process.stdout.write(`  staying up meanwhile: ${r.chosenTitle.replace(/^File:/, '')}\n`);
    } else {
      process.stdout.write('  nothing is chosen, so this county ships blank while we look\n');
    }
    process.stdout.write(`\n  passed over (${r.marked.length}):\n`);
    for (const t of r.marked) process.stdout.write(`    - ${t.replace(/^File:/, '').slice(0, 86)}\n`);
    if (r.exhausted) {
      process.stdout.write('\n  🔴 NOTHING LEFT TO OFFER. Every usable photograph in this county\n');
      process.stdout.write('     has now been seen. Mark it exhausted on the review page.\n');
    } else {
      const short = r.nextPage.length < PAGE_SIZE ? `  ⚠ SHORT PAGE — this is all that is left` : '';
      process.stdout.write(`\n  the new page (${r.nextPage.length}):${short}\n`);
      for (const t of r.nextPage) process.stdout.write(`    + ${t.replace(/^File:/, '').slice(0, 86)}\n`);
      process.stdout.write(`\n  still unseen after this page: ${r.unseenRemaining}\n`);
    }
    // 🔴 Read this line, not the exit code. A run that wrote the memory and then failed to
    // import has changed production and is NOT finished.
    process.stdout.write(r.imported
      ? `  imported: ${r.imported.candidates} candidates, ${r.imported.framesUploaded} frames uploaded, ${r.imported.framesMissing} missing\n`
      : '  imported: NOTHING WAS IMPORTED\n');
  } finally {
    await pool.end();
  }
}
