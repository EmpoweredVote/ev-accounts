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
 *   LEGISCAN_ADD_ONLY=0     skip merged sessions instead of loading them in add-only mode (the behaviour before task 49)
 *
 * One failing state does not stop the others. The job throws at the end if any state had
 * errors, so Render marks the run failed. ev-cto decision 0031.
 *
 * A LegiScan session the session crosswalk (backend/data/bill-history/session-crosswalk.tsv) marks
 * `openstates` is never loaded: it has moved to Open States, and loading it would re-create the rows the
 * swap migration deleted (ADR 0010 § 3).
 *
 * A session it marks `openstates+legiscan` (merged: Open States base, LegiScan supplement, ADR 0010 § 3a) is loaded in
 * add-only mode (addOnly.ts, importer.ts importAddOnly; bill-history task 49): only the member votes of LegiScan roll calls
 * Open States holds no pair for, insert-only; no bill, status, subject or summary is written. The row's `add_only_*`
 * fields count what it wrote and what it refused, and list the refusals worth a look.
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
 *
 * Every session is loaded through backend/data/bill-history/legiscan-corrections.tsv and roll-call-copies.tsv (weeklyGuard.ts):
 * a roll call the record shows is another bill's vote (`wrong_bill`) or a listed copy is never written, and a corrected
 * member, tally or date is written as the record has it, so a refresh does not undo a correction or a clean-up. The row's
 * `guard_*` fields count them; `guard_stale` lists a correction row the dataset no longer matches (still refused; read it).
 */
import { pool } from '../db.js';
import { DatasetRefused, MONTHLY_QUERY_CAP, readQueriesThisMonth, useProductionShare } from './client.js';
import { STATE_NAMES, type SessionLabel } from './helpers.js';
import { archiveMetrics, drainHeld, newArchiveTally } from './archive.js';
import { emptyResult, importState, statesWithLegislators, type AddOnlyTally } from './importer.js';
import { addGuardTally, loadLegiscanCorrections } from './weeklyGuard.js';
import { loadCopies } from '../openstates/rollCallCopies.js';
import { legiscanSessionsHandedToOpenStates, legiscanSessionsMerged, legiscanSessionsMovedWhole, loadCrosswalk } from '../openstates/crosswalk.js';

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
  // Merged sessions are loaded add-only unless LEGISCAN_ADD_ONLY=0, which skips them as before task 49.
  const addOnly = process.env.LEGISCAN_ADD_ONLY === undefined || truthy(process.env.LEGISCAN_ADD_ONLY);
  const handedToOpenStates = addOnly ? legiscanSessionsMovedWhole(crosswalk) : legiscanSessionsHandedToOpenStates(crosswalk);
  const mergedSessions = addOnly ? legiscanSessionsMerged(crosswalk) : new Set<number>();
  // Special sessions are loaded from Open States, not here; the run lists any the crosswalk does not name yet.
  // The corrections and copies files, read once. One that will not parse stops the run before any state, like the crosswalk:
  // loading without them would write back values the record contradicts.
  const corrections = loadLegiscanCorrections();
  const copies = loadCopies();
  const crosswalkLegiscanIds = new Set(crosswalk.filter((r) => r.legiscanSessionId !== null).map((r) => r.legiscanSessionId!));

  const states = process.env.LEGISCAN_STATES
    ? process.env.LEGISCAN_STATES.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean)
    : await statesWithLegislators();
  const unknown = states.filter((s) => !STATE_NAMES[s]);
  if (unknown.length) throw new Error(`unknown state codes: ${unknown.join(', ')}`);

  console.info(`[legiscan] ${states.length} states${dryRun ? ' (dry run)' : ''}: ${states.join(' ')}`);
  const total = emptyResult();
  const failed: string[] = [];
  const datasetRefusals: string[] = [];
  let loaded = 0;
  // Shared by every state, so a state that throws after its save failed still has the failure counted.
  const archiveTally = newArchiveTally();
  // First, save any dataset a past run downloaded but the bucket refused (held in ops.legiscan_archive_hold, CA_0576).
  // From our database, never from LegiScan.
  const held = dryRun ? { saved: [], stillHeld: [] } : await drainHeld();

  for (const state of states) {
    try {
      const r = await importState(apiKey, state, { dryRun, force, sessions, handedToOpenStates, mergedSessions, archiveTally, crosswalkLegiscanIds, corrections, copies });
      total.bridgeRows += r.bridgeRows; total.bills += r.bills; total.votes += r.votes;
      total.cosponsors += r.cosponsors; total.committees += r.committees;
      total.sessionsSkipped += r.sessionsSkipped;
      total.carryRepeatsSkipped += r.carryRepeatsSkipped;
      total.specialsNotInCrosswalk.push(...r.specialsNotInCrosswalk);
      addAddOnly(total.addOnly, r.addOnly);
      addGuardTally(total.guard, r.guard);
      if (r.errors.length) {
        failed.push(state);
        console.error(`[legiscan] ${state}: ${r.errors.length} errors, first: ${r.errors.slice(0, 3).join(' | ')}`);
      } else {
        loaded++;
      }
    } catch (err) {
      failed.push(state);
      console.error(`[legiscan] ${state} failed: ${(err as Error).message}`);
      // A refused dataset download (CA_0753) is the one failure a person must act on: job-health rule (m) emails it.
      if (err instanceof DatasetRefused) datasetRefusals.push(`${state} ${err.sessionId} ${err.kind}`);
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
      queries_this_month: used, ...archiveMetrics(archiveTally), dataset_refusals: datasetRefusals,
      held_saved: held.saved, held_still: held.stillHeld,
      specials_not_in_crosswalk: total.specialsNotInCrosswalk,
      add_only_sessions: total.addOnly.sessions, add_only_roll_calls: total.addOnly.rollCallsWritten,
      add_only_votes: total.addOnly.votes, add_only_refused: total.addOnly.refused,
      add_only_refused_list: total.addOnly.refusedList, add_only_written_list: total.addOnly.writtenList,
      guard_wrong_bill: total.guard.wrongBill, guard_listed_copy: total.guard.listedCopy,
      guard_members_corrected: total.guard.membersCorrected, guard_members_left_out: total.guard.membersLeftOut,
      guard_tallies: total.guard.talliesApplied, guard_dates: total.guard.datesApplied, guard_results: total.guard.resultsApplied, guard_not_a_bill: total.guard.notABill,
      guard_stale: total.guard.stale.slice(0, 50),
    });
  }
  console.info(
    `[legiscan] done: ${total.bills} bills, ${total.votes} vote rows, ${total.cosponsors} cosponsors, ` +
    `${total.sessionsSkipped} sessions unchanged, ${total.carryRepeatsSkipped} carry-over repeats left out. ` +
    `Merged sessions loaded add-only: ${total.addOnly.sessions} (${total.addOnly.rollCallsWritten} roll calls, ${total.addOnly.votes} vote rows; refused ${JSON.stringify(total.addOnly.refused)}). ` +
    `Corrections/copies files: left out ${total.guard.wrongBill} wrong-bill and ${total.guard.listedCopy} copied roll calls; ` +
    `${total.guard.membersCorrected} member rows, ${total.guard.talliesApplied} tallies and ${total.guard.resultsApplied} results written as the record has them; ` +
    `${total.guard.stale.length} stale rows${total.guard.stale.length ? ` (${total.guard.stale.slice(0, 5).join(' | ')})` : ''}. ` +
    `Queries this month: ${used}/${MONTHLY_QUERY_CAP}. ` +
    `Problem states: ${failed.length ? failed.join(' ') : 'none'}. ` +
    `Special sessions in no crosswalk row (load from Open States): ${total.specialsNotInCrosswalk.length ? total.specialsNotInCrosswalk.join(', ') : 'none'}`,
  );
  if (failed.length) throw new Error(`legiscan refresh had problems in: ${failed.join(', ')}`);
  return total;
}

/** Adds one state's add-only counts to the run's (a state result from an older shape may carry none). */
function addAddOnly(into: AddOnlyTally, from: AddOnlyTally | undefined): void {
  if (!from) return;
  into.sessions += from.sessions; into.rollCallsWritten += from.rollCallsWritten; into.votes += from.votes;
  for (const [k, n] of Object.entries(from.refused)) into.refused[k] = (into.refused[k] ?? 0) + n;
  into.refusedList.push(...from.refusedList); into.writtenList.push(...from.writtenList);
}

/** One row per run for job-health. A failed write is logged, never thrown: it must not hide the run's own result. */
async function recordRun(ok: boolean, metrics: Record<string, unknown>): Promise<void> {
  try {
    await pool.query(`INSERT INTO ops.job_run_log (job, ok, metrics) VALUES ('legiscan', $1, $2::jsonb)`, [ok, JSON.stringify(metrics)]);
  } catch (err) {
    console.error(`[legiscan] could not write ops.job_run_log: ${(err as Error).message}`);
  }
}
