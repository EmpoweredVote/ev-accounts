import { describe, it, expect, vi } from 'vitest';
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./emailService.js', () => ({ sendEmail: vi.fn() }));
import { pool } from './db.js';
import { ASSERT_RESULT_TABLES, readPgCron, RENDER_PROOFS, RUN_PLAUSIBILITY } from './jobHealth.js';
import { evaluate, type ProofRow, type RunPlausibilityRow } from './jobHealthRules.js';

// The declared proofs (jobHealth.ts) run through the rules (jobHealthRules.ts), for the two crons that log to
// ops.job_run_log from ev-cto task 2026-11-30-geo-overlap-warm-proof: ev-jobs-geo-overlap-warm (hourly) and
// ev-jobs-reach-report (monthly).

const now = new Date('2026-12-15T13:00:00Z');
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);
const base = { now, pgCron: [], http: [], stranded: [] };

/** Every declared proof for `job`, as job-health builds it, with `newest` as the database would return it. */
function proofs(job: string, newest: Date | null): ProofRow[] {
  const ps = RENDER_PROOFS.filter((p) => p.job === job);
  expect(ps).toHaveLength(1);
  return ps.map((p) => ({ job: p.job, newest, maxAgeMinutes: p.maxAgeMinutes, suspendedSince: p.suspendedSince, proofLiveSince: p.proofLiveSince }));
}

/** Every declared plausibility rule for `job`, fed from one logged run's metrics. */
function plausibility(job: string, finishedAt: Date, metrics: Record<string, number>): RunPlausibilityRow[] {
  const rules = RUN_PLAUSIBILITY.filter((r) => r.job === job);
  return rules.map((r) => {
    const key = /metrics->>'(\w+)'/.exec(r.sql)![1];
    return { job: r.job, metric: r.metric, min: r.min, max: r.max, finishedAt, value: metrics[key] ?? null };
  });
}

describe('job-health — ev-jobs-geo-overlap-warm', () => {
  const job = 'ev-jobs-geo-overlap-warm';
  const healthy = { seeds: 53, computed: 0, alreadyCurrent: 53, swept: 0, failed: 0 };

  it('reads its proof from ops.job_run_log', () => {
    expect(RENDER_PROOFS.find((p) => p.job === job)!.sql).toMatch(/ops\.job_run_log WHERE job = 'geo-overlap-warm'/);
  });

  it('is silent on a healthy run 40 minutes ago', () => {
    const at = ago(40);
    expect(evaluate({ ...base, proofs: proofs(job, at), plausibility: plausibility(job, at, healthy) })).toEqual([]);
  });

  it('reports it when the newest row is over 3 hours old', () => {
    const at = ago(3 * 60 + 1);
    const got = evaluate({ ...base, proofs: proofs(job, at), plausibility: plausibility(job, at, healthy) });
    expect(got).toHaveLength(1);
    expect(got[0].job).toBe(job);
    expect(got[0].what).toMatch(/no proof it ran since .* \(expected within 3h/);
  });

  it('reports it when it has never logged a row', () => {
    const got = evaluate({ ...base, proofs: proofs(job, null) });
    expect(got.map((p) => [p.job, p.what])).toEqual([[job, 'no proof it has ever run']]);
  });

  it('reports a run in which a seed failed', () => {
    const at = ago(40);
    const got = evaluate({ ...base, proofs: proofs(job, at), plausibility: plausibility(job, at, { ...healthy, computed: 1, alreadyCurrent: 52, failed: 1 }) });
    expect(got).toHaveLength(1);
    expect(got[0].job).toBe(job);
    expect(got[0].what).toMatch(/read 1 failed seeds; a healthy run reads 0-0/);
  });

  it('reports a run that listed fewer than 53 seeds (0: no geofence version was readable)', () => {
    const at = ago(40);
    const got = evaluate({ ...base, proofs: proofs(job, at), plausibility: plausibility(job, at, { ...healthy, seeds: 0, alreadyCurrent: 0 }) });
    expect(got.map((p) => p.what)).toEqual([expect.stringMatching(/read 0 state seeds; a healthy run reads 53-53/)]);
  });
});

describe('job-health — ev-jobs-reach-report', () => {
  const job = 'ev-jobs-reach-report';

  it('reads its proof from ops.job_run_log with a 40-day window', () => {
    const p = RENDER_PROOFS.find((x) => x.job === job)!;
    expect(p.sql).toMatch(/ops\.job_run_log WHERE job = 'reach-report'/);
    expect(p.maxAgeMinutes).toBe(40 * 24 * 60);
  });

  it('is silent before its first run (2027-01-01) while no row exists', () => {
    expect(evaluate({ ...base, proofs: proofs(job, null) })).toEqual([]);
    expect(evaluate({ ...base, now: new Date('2027-01-20T13:00:00Z'), proofs: proofs(job, null) })).toEqual([]);
  });

  it('reports it when the first run left no row by 40 days after the proof went live', () => {
    const got = evaluate({ ...base, now: new Date('2027-01-24T13:00:00Z'), proofs: proofs(job, null) });
    expect(got.map((p) => p.job)).toEqual([job]);
    expect(got[0].what).toMatch(/no proof it has ever run since its proof went live/);
  });

  it('is silent 31 days after a run and reports it after 40', () => {
    const run = new Date('2027-01-01T14:00:30Z');
    expect(evaluate({ ...base, now: new Date('2027-02-01T13:00:00Z'), proofs: proofs(job, run) })).toEqual([]);
    const got = evaluate({ ...base, now: new Date('2027-02-10T15:00:00Z'), proofs: proofs(job, run) });
    expect(got.map((p) => p.job)).toEqual([job]);
    expect(got[0].what).toMatch(/no proof it ran since 2027-01-01/);
  });
});

describe('job-health — rotating designation jobs', () => {
  const failedAt = new Date('2026-12-14T01:45:00Z'); // 35 h before `now`: outside the 24 h window
  const cronRow = (jobname: string, schedule: string) => ({ jobname, schedule, active: true, last_start: failedAt });

  /** readPgCron against a database whose newest run of `jobname` failed at `failedAt`. Records the SQL it sent. */
  async function readFailed(jobname: string, schedule: string, results: { ran_at: Date; ok: boolean }[] = []) {
    const sent: string[] = [];
    vi.mocked(pool.query).mockImplementation((async (sql: string) => {
      sent.push(sql);
      if (sql.includes('35 days')) {
        return { rows: [{ jobname, last_start: failedAt, newest_fail_at: failedAt, newest_fail_message: 'it raised' }] };
      }
      if (sql.includes('pg_cron_health')) {
        return { rows: [{ ...cronRow(jobname, schedule), fails: 0, first_fail_at: null, newest_fail_at: null, newest_fail_message: null }] };
      }
      return { rows: results };
    }) as never);
    return { rows: await readPgCron(), sent };
  }

  it('maps the designation sweep assert to its results table', () => {
    expect(ASSERT_RESULT_TABLES['ev-designation-sweep-assert']).toBe('essentials.office_designation_sweeps');
  });

  it('names a schema-qualified results table for every assert job', () => {
    for (const table of Object.values(ASSERT_RESULT_TABLES)) expect(table).toMatch(/^[a-z_]+\.[a-z_]+$/);
  });

  it('clears a failed sweep assert once a passing sweep is recorded by hand', async () => {
    const { rows, sent } = await readFailed('ev-designation-sweep-assert', '35 1 * * *', [{ ran_at: now, ok: true }]);
    expect(sent.some((s) => s.includes('FROM essentials.office_designation_sweeps'))).toBe(true);
    expect(evaluate({ ...base, proofs: [], pgCron: rows })).toEqual([]);
  });

  it('says the weekly review is owed once a week, not in every daily email until the next run', async () => {
    const { rows } = await readFailed('ev-designation-review-weekly', '45 1 * * 1');
    expect(evaluate({ ...base, proofs: [], pgCron: rows })).toEqual([]);
  });

  it('still reports the weekly review in the 24 h after it raises', () => {
    const got = evaluate({ ...base, proofs: [], pgCron: [{
      ...cronRow('ev-designation-review-weekly', '45 1 * * 1'), last_start: ago(675), fails: 1,
      first_fail_at: ago(675), newest_fail_at: ago(675), newest_fail_message: 'REVIEW OWED (not a job failure)',
    }] });
    expect(got.map((p) => p.what).join()).toMatch(/REVIEW OWED/);
  });

  it('keeps reporting any other weekly job until it passes', async () => {
    const { rows } = await readFailed('some-weekly-job', '45 1 * * 1');
    expect(evaluate({ ...base, proofs: [], pgCron: rows }).map((p) => p.job)).toEqual(['some-weekly-job']);
  });
});
