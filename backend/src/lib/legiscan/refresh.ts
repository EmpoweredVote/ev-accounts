/**
 * refresh.ts — the weekly LegiScan refresh as one run-to-completion job.
 *
 *   node dist/jobs/run.js legiscan        (Render cron `ev-jobs-legiscan`, Sundays 14:00 UTC)
 *
 * Optional environment overrides, for manual runs:
 *   LEGISCAN_STATES=CA,IN   only these states (default: every state with a sitting legislator)
 *   LEGISCAN_DRY_RUN=1      read and match, write nothing
 *   LEGISCAN_FORCE=1        ignore the unchanged-hash skip (use after the roster grows)
 *   LEGISCAN_SESSIONS=current   only the newest session (default: current,previous)
 *
 * One failing state does not stop the others. The job throws at the end if any state had
 * errors, so Render marks the run failed. ev-cto decision 0031.
 *
 * A LegiScan session the session crosswalk (backend/data/bill-history/session-crosswalk.tsv) marks
 * `openstates` is never loaded: it has moved to Open States, and loading it would re-create the rows the
 * swap migration deleted (ADR 0010 § 3).
 *
 * Every scheduled run (not a dry run, not a LEGISCAN_STATES pick) writes one row to ops.job_run_log
 * (job = 'legiscan', CA_0446) before it returns or throws: how many states it set out to load, how
 * many finished without an error, and which failed. The bill tables change only when a dataset
 * changed, so they cannot tell a quiet off-season week from a dead one; this row can. job-health
 * reads it: no row in 9 days, or two runs in a row that loaded no state (rule (i)), is an alert.
 * On 2026-11-22 and 2026-11-29 every state failed and only Render's failure email said so.
 * The row also counts the dataset copies saved to the legiscan-datasets bucket (archive.ts): `archive_saved`,
 * `archive_failed` and `archive_failed_datasets` (`<ST> <session_id>`). job-health rule (k) names each failed one.
 * A refused save never fails the run: the ZIP is held in our database, and the next run saves it first (`held_saved`,
 * `held_still`). It is never downloaded from LegiScan again.
 *
 * A carry-over state's second-year session (Hawaii, CARRY_OVER_STATES) lists the first year's roll calls again under new
 * ids; a member's vote the previous session already holds is left out (carryOver.ts, bill-history task 46). The row's
 * `carry_repeats_skipped` counts them.
 */
import { pool } from '../db.js';
import { MONTHLY_QUERY_CAP, readQueriesThisMonth, useProductionShare } from './client.js';
import { STATE_NAMES, type SessionLabel } from './helpers.js';
import { archiveMetrics, drainHeld, newArchiveTally } from './archive.js';
import { emptyResult, importState, statesWithLegislators } from './importer.js';
import { legiscanSessionsHandedToOpenStates, loadCrosswalk } from '../openstates/crosswalk.js';

const truthy = (v: string | undefined) => !!v && !['0', 'false', 'no', ''].includes(v.toLowerCase());

export async function runLegiscanRefresh(): Promise<ReturnType<typeof emptyResult>> {
  const apiKey = process.env.LEGISCAN_API_KEY;
  if (!apiKey) throw new Error('LEGISCAN_API_KEY is not set');
  useProductionShare(); // the weekly job, not research (CA_0459)

  const dryRun = truthy(process.env.LEGISCAN_DRY_RUN);
  const force = truthy(process.env.LEGISCAN_FORCE);
  const sessions = (process.env.LEGISCAN_SESSIONS ?? 'current,previous')
    .split(',').map((s) => s.trim()).filter(Boolean) as SessionLabel[];

  // Sessions that moved to Open States are never loaded again (ADR 0010 § 3). A crosswalk that will not
  // parse stops the run before any state: loading without it could re-create rows a swap deleted.
  const crosswalk = loadCrosswalk();
  const handedToOpenStates = legiscanSessionsHandedToOpenStates(crosswalk);
  // Special sessions are loaded from Open States, not here; the run lists any the crosswalk does not name yet.
  const crosswalkLegiscanIds = new Set(crosswalk.filter((r) => r.legiscanSessionId !== null).map((r) => r.legiscanSessionId!));

  const states = process.env.LEGISCAN_STATES
    ? process.env.LEGISCAN_STATES.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : await statesWithLegislators();
  const unknown = states.filter((s) => !STATE_NAMES[s]);
  if (unknown.length) throw new Error(`unknown state codes: ${unknown.join(', ')}`);

  console.info(`[legiscan] ${states.length} states${dryRun ? ' (dry run)' : ''}: ${states.join(' ')}`);
  const total = emptyResult();
  const failed: string[] = [];
  let loaded = 0;
  // Shared by every state, so a state that throws after its save failed still has the failure counted.
  const archiveTally = newArchiveTally();
  // First, save any dataset a past run downloaded but the bucket refused (held in ops.legiscan_archive_hold, CA_0576).
  // From our database, never from LegiScan.
  const held = dryRun ? { saved: [], stillHeld: [] } : await drainHeld();

  for (const state of states) {
    try {
      const r = await importState(apiKey, state, { dryRun, force, sessions, handedToOpenStates, archiveTally, crosswalkLegiscanIds });
      total.bridgeRows += r.bridgeRows; total.bills += r.bills; total.votes += r.votes;
      total.cosponsors += r.cosponsors; total.committees += r.committees;
      total.sessionsSkipped += r.sessionsSkipped;
      total.carryRepeatsSkipped += r.carryRepeatsSkipped;
      total.specialsNotInCrosswalk.push(...r.specialsNotInCrosswalk);
      if (r.errors.length) {
        failed.push(state);
        console.error(`[legiscan] ${state}: ${r.errors.length} errors, first: ${r.errors.slice(0, 3).join(' | ')}`);
      } else {
        loaded++;
      }
    } catch (err) {
      failed.push(state);
      console.error(`[legiscan] ${state} failed: ${(err as Error).message}`);
      if ((err as Error).message.includes('budget nearly exhausted')) break;
    }
  }

  const used = await readQueriesThisMonth().catch((err) => {
    console.error(`[legiscan] could not read the query counter: ${(err as Error).message}`);
    return null;
  });
  if (!dryRun && !process.env.LEGISCAN_STATES) {
    await recordRun(failed.length === 0, {
      states: states.length, loaded, failed_states: failed,
      sessions_unchanged: total.sessionsSkipped, bills: total.bills, votes: total.votes,
      carry_repeats_skipped: total.carryRepeatsSkipped,
      queries_this_month: used, ...archiveMetrics(archiveTally),
      held_saved: held.saved, held_still: held.stillHeld,
      specials_not_in_crosswalk: total.specialsNotInCrosswalk,
    });
  }
  console.info(
    `[legiscan] done: ${total.bills} bills, ${total.votes} vote rows, ${total.cosponsors} cosponsors, ` +
    `${total.sessionsSkipped} sessions unchanged, ${total.carryRepeatsSkipped} carry-over repeats left out. Queries this month: ${used}/${MONTHLY_QUERY_CAP}. ` +
    `Problem states: ${failed.length ? failed.join(' ') : 'none'}. ` +
    `Special sessions in no crosswalk row (load from Open States): ${total.specialsNotInCrosswalk.length ? total.specialsNotInCrosswalk.join(', ') : 'none'}`,
  );
  if (failed.length) throw new Error(`legiscan refresh had problems in: ${failed.join(', ')}`);
  return total;
}

/** One row per run for job-health. A failed write is logged, never thrown: it must not hide the run's own result. */
async function recordRun(ok: boolean, metrics: Record<string, unknown>): Promise<void> {
  try {
    await pool.query(`INSERT INTO ops.job_run_log (job, ok, metrics) VALUES ('legiscan', $1, $2::jsonb)`, [ok, JSON.stringify(metrics)]);
  } catch (err) {
    console.error(`[legiscan] could not write ops.job_run_log: ${(err as Error).message}`);
  }
}
