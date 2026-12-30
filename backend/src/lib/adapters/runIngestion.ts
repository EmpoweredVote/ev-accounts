/**
 * runIngestion — orchestrator for the Fetch → Normalize → Upsert adapter pipeline.
 *
 * Ported from:
 *   EV-Backend/internal/campaign_finance/adapter/run.go
 *
 * Creates an ingestion_runs row at start, runs the three-phase pipeline,
 * and finalizes the row with counters and status at completion.
 * Every adapter execution produces exactly one ingestion_runs audit record.
 */

import { pool } from '../db.js';
import type { SourceAdapter, ETagProvider, StreamingAdapter, NormalizeResult } from './adapterInterface.js';
import type { PoliticianSource } from '../campaignFinanceService.js';
import { refreshSummaryAggForSource, summaryAggIsFresh } from '../campaignFinanceService.js';

// ---------------------------------------------------------------------------
// runIngestion — main orchestrator
// ---------------------------------------------------------------------------

/**
 * runIngestion executes the full Fetch → Normalize → Upsert pipeline for one
 * politician/cycle pair. It creates an ingestion_runs row at start and finalizes
 * it with all counters at completion.
 *
 * If TotalFetched < 95% of TotalExpected the run is marked completed_with_warning
 * rather than completed — this signals a potential truncation in the FEC data feed.
 *
 * CRITICAL: pg returns numeric IDs as strings from INSERT RETURNING — Number() them.
 * RecordsSkipped is additive: normalizer defects + deliberate exclusions + rows refreshed
 * on conflict + duplicate keys dropped. A REFRESHED row is a success, not a defect — see the
 * comment at the recordsSkipped assignment and UpsertResult.updated.
 */
export async function runIngestion(
  adapter: SourceAdapter,
  ps: PoliticianSource,
  cycle = '',
  signal?: AbortSignal
): Promise<void> {
  const startedAt = new Date();

  // Create ingestion_runs row with status='running'
  const insertResult = await pool.query<{ id: string }>(
    `INSERT INTO transparent_motivations.ingestion_runs
       (adapter_name, politician_source_id, election_cycle, started_at, status)
     VALUES ($1, $2, $3, $4, 'running')
     RETURNING id`,
    [adapter.name(), ps.id, cycle, startedAt.toISOString()]
  );

  // CRITICAL: pg returns numeric ID as string — Number() it
  const runId = Number(insertResult.rows[0].id);

  // Rows inserted, refreshed or removed so far. Outside the try, because a run that fails after saving
  // some rows has changed the totals too.
  let changedRows = 0;
  // An upsert that throws reports no counts, though part of its work may be saved.
  let upsertUnfinished = false;
  const refreshSummary = async () => {
    try {
      await refreshSummaryAggForSource(ps.id);
    } catch (aggErr) {
      console.warn(
        `[runIngestion] summary agg refresh skipped for source=${ps.id}: ${aggErr instanceof Error ? aggErr.message : String(aggErr)}`
      );
    }
  };

  try {
    // Counters shared by both execution paths and fed into the completeness check.
    let totalFetched = 0;
    let totalExpected = 0;
    let normalizeSkipped = 0;
    let normalizeExcluded = 0;
    let normalizeTotalParsed = 0;
    let upsertInserted = 0;
    let upsertUpdated = 0;
    let upsertSkipped = 0;
    let upsertUnresolved = 0;
    let upsertErrors = 0;

    if (isStreamingAdapter(adapter)) {
      // Streaming path (FEC mega-committees): normalize + upsert each batch as it is
      // fetched, so a mid-pair restart preserves already-persisted windows rather than
      // losing the whole pull. Because upsert is idempotent (ON CONFLICT DO UPDATE),
      // re-processing a batch is safe. Counters accumulate across all batches.
      const fetchResult = await adapter.fetchStream(ps, async (records) => {
        if (records.length === 0) return;
        const norm: NormalizeResult = await adapter.normalize(
          { records, totalExpected: 0, totalFetched: records.length },
          ps
        );
        upsertUnfinished = true;
        const up = await adapter.upsert(norm);
        upsertUnfinished = false;
        normalizeSkipped += norm.skipped;
        normalizeExcluded += norm.excluded ?? 0;
        normalizeTotalParsed += norm.totalParsed;
        upsertInserted += up.inserted;
        upsertUpdated += up.updated;
        upsertSkipped += up.skipped;
        upsertUnresolved += up.unresolved;
        upsertErrors += up.errors;
        changedRows += up.inserted + up.updated + (up.removed ?? 0);
      }, signal);
      totalFetched = fetchResult.totalFetched;
      totalExpected = fetchResult.totalExpected;

      // 🔴 A fetch that stopped because its time limit fired is NOT a success, however many rows
      // it read. The FEC adapter stops cooperatively at a page boundary and returns normally, so
      // without this check the run fell through to 'completed' / 'completed_with_warning' — and
      // a success moves the FEC load-date cursor, so every row the cut-off run never reached was
      // skipped by every later run. Measured 2026-11-22: 37 runs since 2026-11-15 (31 sources),
      // ~100 since the 10-minute limit arrived on 2026-08-18. FEC returns the largest gifts first,
      // so what was lost was the small ones. The rows already streamed stay (upserts are
      // idempotent); the FEC adapter saves its place so the next run continues from it.
      if (signal?.aborted) {
        throw new Error(
          `cut off by the time limit after ${totalFetched} of ${totalExpected} row(s); ` +
          'the rows read are saved, but the run is not a success'
        );
      }
    } else {
      // Buffered path (all other adapters): fetch everything, then normalize, then
      // upsert once — unchanged behavior.
      const fetchResult = await adapter.fetch(ps);
      const normalizeResult = await adapter.normalize(fetchResult, ps);
      upsertUnfinished = true;
      const upsertResult = await adapter.upsert(normalizeResult);
      upsertUnfinished = false;
      totalFetched = fetchResult.totalFetched;
      totalExpected = fetchResult.totalExpected;
      normalizeSkipped = normalizeResult.skipped;
      normalizeExcluded = normalizeResult.excluded ?? 0;
      normalizeTotalParsed = normalizeResult.totalParsed;
      upsertInserted = upsertResult.inserted;
      upsertUpdated = upsertResult.updated;
      upsertSkipped = upsertResult.skipped;
      upsertUnresolved = upsertResult.unresolved;
      upsertErrors = upsertResult.errors;
      changedRows = upsertResult.inserted + upsertResult.updated + (upsertResult.removed ?? 0);
    }

    // Compute duration
    const completedAt = new Date();
    const durationMs = completedAt.getTime() - startedAt.getTime();

    // RecordsSkipped is additive and keeps its historical meaning — "fetched but not
    // inserted" — so it stays continuous: normalizer DEFECTS + deliberate EXCLUSIONS
    // (e.g. FEC memo items) + rows REFRESHED on conflict + rows dropped as duplicate keys.
    //
    // 🔴 upsertUpdated is counted here to keep this column's VALUE unchanged, but it is a
    // fundamentally different event from the other three and must not be read as a defect:
    // a refreshed row is a SUCCESS. ocpf and netfile rewrite amount / contribution_date /
    // raw_record on conflict, which is the mechanism that repaired a $15.6M amount defect
    // on 2026-08-18 — and that repair reported "89,557 skipped", i.e. the exact opposite of
    // what it did. That is why it now has its own counter and its own note below.
    const recordsSkipped = normalizeSkipped + normalizeExcluded + upsertSkipped + upsertUpdated;

    // Determine initial status
    let status = 'completed';
    let notes = '';

    // Completeness check: warn if fetched < 95% of expected
    if (
      totalExpected > 0 &&
      totalFetched < totalExpected * 0.95
    ) {
      status = 'completed_with_warning';
      const pct = Math.round((totalFetched / totalExpected) * 100);
      notes = `fetched ${totalFetched} of expected ${totalExpected} (${pct}%)`;
    }

    // Skip threshold: warn if >1% of examined rows were skipped (Cal-Access locked decision).
    //
    // 🔴 DEFECTS ONLY. `normalizeExcluded` is deliberately NOT counted here. Deliberate,
    // rule-based omissions are not defects, and folding them in made this alarm useless
    // on FEC — 9,636 warnings in 60 days (median 42%, p95 71%, max 100%) purely because
    // FEC excludes memo items, while in the same window NO other adapter tripped it once.
    // The 1% figure is unchanged and still exactly right for what it actually measures:
    // Cal-Access's missing_required_field / amount_parse_error rows.
    if (normalizeTotalParsed > 0 && normalizeSkipped > 0) {
      const skipRate = normalizeSkipped / normalizeTotalParsed;
      if (skipRate > 0.01) {
        status = 'completed_with_warning';
        const skipNote = `skip threshold exceeded: ${normalizeSkipped}/${normalizeTotalParsed} rows skipped (${(skipRate * 100).toFixed(1)}%)`;
        notes = notes ? `${notes}; ${skipNote}` : skipNote;
      }
    }

    // Refreshed rows are worth stating explicitly, because records_skipped cannot express
    // the difference between "declined to write 89,557 rows" and "repaired 89,557 rows".
    // There is no records_updated column, so the note is where this becomes legible.
    if (upsertUpdated > 0) {
      const refreshNote = `refreshed ${upsertUpdated} existing row(s) from source`;
      notes = notes ? `${notes}; ${refreshNote}` : refreshNote;
    }

    // Populate ETag/download metadata if adapter provides it (Cal-Access does).
    // Duck-typed ETagProvider — same pattern as Go's etagProvider inline interface.
    let sourceETag = '';
    let zipDownloadedAt: Date | null = null;
    if (isETagProvider(adapter)) {
      sourceETag = adapter.getETag() ?? '';
      zipDownloadedAt = adapter.getZIPDownloadedAt();
    }

    // Finalize run row with all counters
    await pool.query(
      `UPDATE transparent_motivations.ingestion_runs SET
         completed_at      = $1,
         duration_ms       = $2,
         status            = $3,
         records_fetched   = $4,
         records_inserted  = $5,
         records_skipped   = $6,
         records_unresolved= $7,
         errors            = $8,
         notes             = $9,
         source_e_tag       = $10,
         z_ip_downloaded_at = $11
       WHERE id = $12`,
      [
        completedAt.toISOString(),
        durationMs,
        status,
        totalFetched,
        upsertInserted,
        recordsSkipped,
        upsertUnresolved,
        upsertErrors,
        notes,
        sourceETag,
        zipDownloadedAt ? zipDownloadedAt.toISOString() : null,
        runId,
      ]
    );

    // Refresh the pre-aggregated summary for this source so the public read path stays
    // fast as the contributions table grows (quick-030 Task 4). Non-fatal: an agg refresh
    // failure must never fail an otherwise-successful ingest.
    //
    // Only when something changed. 7,439 of 8,210 runs in the three days to 2026-12-30 changed no row,
    // and recomputing the same totals for them read about 14 GiB a day (ev-cto decision 0038). Errors
    // count as a change: a failed batch may have written part of its work. An old summary is refreshed
    // anyway, and so is one whose last refresh failed (summaryAggIsFresh).
    if (changedRows > 0 || upsertErrors > 0 || !(await summaryAggIsFresh(ps.id))) {
      await refreshSummary();
    }
  } catch (err) {
    // On any error: mark run as failed, write error to notes, re-throw
    const completedAt = new Date();
    const durationMs = completedAt.getTime() - startedAt.getTime();
    const errMessage = err instanceof Error ? err.message : String(err);

    await pool.query(
      `UPDATE transparent_motivations.ingestion_runs SET
         completed_at = $1,
         duration_ms  = $2,
         status       = 'failed',
         notes        = $3
       WHERE id = $4`,
      [completedAt.toISOString(), durationMs, errMessage, runId]
    );

    // The next run sees the rows saved here as already present, so it would find nothing changed.
    if (changedRows > 0 || upsertUnfinished) await refreshSummary();

    throw err;
  }
}

// ---------------------------------------------------------------------------
// Duck-type guard for ETagProvider
// ---------------------------------------------------------------------------

function isETagProvider(adapter: unknown): adapter is ETagProvider {
  return (
    typeof adapter === 'object' &&
    adapter !== null &&
    typeof (adapter as ETagProvider).getETag === 'function' &&
    typeof (adapter as ETagProvider).getZIPDownloadedAt === 'function'
  );
}

// ---------------------------------------------------------------------------
// Duck-type guard for StreamingAdapter
// ---------------------------------------------------------------------------

function isStreamingAdapter(adapter: unknown): adapter is SourceAdapter & StreamingAdapter {
  return (
    typeof adapter === 'object' &&
    adapter !== null &&
    typeof (adapter as StreamingAdapter).fetchStream === 'function'
  );
}
