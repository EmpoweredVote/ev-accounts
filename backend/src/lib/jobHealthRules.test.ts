import { describe, it, expect } from 'vitest';
import {
  archiveBacklog, clearedLines, evaluate, FEC_COVERAGE_MIN_SHARE, HOLD_CAP_BYTES, type ArchiveGap, type HeldDataset, formatProblemLine, HTTP_CONFLICT_MIN_RESPONSES, scheduleIntervalMinutes, type PgCronRow,
} from './jobHealthRules.js';

const now = new Date('2026-10-26T13:00:00Z');
const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000);

const job = (over: Partial<PgCronRow>): PgCronRow => ({
  jobname: 'j',
  schedule: '0 2 * * *',
  active: true,
  last_start: ago(60),
  fails: 0,
  first_fail_at: null,
  newest_fail_at: null,
  newest_fail_message: null,
  ...over,
});

const base = { now, pgCron: [], proofs: [], http: [], stranded: [] };

describe('scheduleIntervalMinutes', () => {
  it.each([
    ['*/5 * * * *', 5],
    ['0 * * * *', 60],
    ['0 2 * * *', 1440],
    ['17 8 * * *', 1440],
    ['0 3 * * 0', 10080],
    ['0 4 1 * *', 44640],
    ['30 seconds', 1],
    ['* * * * *', 1],
    ['0 */6 * * *', 360],
  ])('%s -> %i', (s, m) => expect(scheduleIntervalMinutes(s)).toBe(m));

  it('returns null for shapes it does not know', () => {
    expect(scheduleIntervalMinutes('0 0 1 1 *')).toBeNull();
    expect(scheduleIntervalMinutes('@daily')).toBeNull();
  });
});

describe('evaluate', () => {
  it('is silent on a healthy day', () => {
    expect(
      evaluate({
        ...base,
        pgCron: [job({}), job({ schedule: '*/5 * * * *', last_start: ago(4) })],
        proofs: [{ job: 'ev-jobs-ocpf', newest: ago(20 * 1440), maxAgeMinutes: 40 * 1440 }],
      }),
    ).toEqual([]);
  });

  it('reports failures with count and newest message, timed from the first failure', () => {
    const [p] = evaluate({
      ...base,
      pgCron: [job({ jobname: 'refresh-donor-names-search', fails: 2, first_fail_at: ago(1500), newest_fail_at: ago(60), newest_fail_message: 'ERROR:  canceling statement\n due to statement timeout' })],
    });
    expect(p.job).toBe('refresh-donor-names-search');
    expect(p.what).toBe('2 failed runs in the last 24h — newest: ERROR: canceling statement due to statement timeout');
    expect(formatProblemLine(p, now)).toMatch(/— for 1d 1h$/);
  });

  it('flags a job whose newest run is older than three intervals — the case failures cannot see', () => {
    const problems = evaluate({ ...base, pgCron: [job({ last_start: ago(3 * 1440 + 1) }), job({ jobname: 'ok', last_start: ago(3 * 1440 - 1) })] });
    expect(problems.map((p) => p.job)).toEqual(['j']);
    expect(problems[0].what).toMatch(/^no run since/);
  });

  it('does not flag a job that has never run (a new job) except under the test override', () => {
    const fresh = job({ jobname: 'anon-execute-sweep-assert', last_start: null });
    expect(evaluate({ ...base, pgCron: [fresh] })).toEqual([]);
    expect(evaluate({ ...base, pgCron: [fresh], staleOverrideMinutes: 1 })[0].what).toMatch(/^has never run/);
  });

  it('ignores staleness on a paused job but still reports its failures', () => {
    const problems = evaluate({ ...base, pgCron: [job({ active: false, last_start: ago(99_999), fails: 1, first_fail_at: ago(10) })] });
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toMatch(/failed run/);
  });

  // frozen-invariant-assert (weekly) failed 2026-12-07 06:33; the 24h window showed it in ONE email, then it
  // vanished for the six days until its next run, still broken.
  it('keeps reporting a job whose latest run failed after the 24h window has passed', () => {
    const weekly = job({
      jobname: 'frozen-invariant-assert', schedule: '33 6 * * 1', last_start: ago(4 * 1440), fails: 0,
      latest_run_failed: true, latest_fail_message: 'ERROR:  frozen invariant NOT OK\n ROWS NOT REGISTERED',
    });
    const [p, ...rest] = evaluate({ ...base, pgCron: [weekly] });
    expect(rest).toEqual([]);
    expect(p.job).toBe('frozen-invariant-assert');
    expect(p.what).toBe(`its latest run (${ago(4 * 1440).toISOString()}) failed and none has passed since — ERROR: frozen invariant NOT OK ROWS NOT REGISTERED`);
    expect(p.since).toEqual(ago(4 * 1440));
  });

  // 2026-12-14: both weekly asserts failed early morning; the causes were fixed by hand and the checks re-run (passing
  // rows in treasury.anon_execute_runs / frozen_invariant_runs that afternoon), but the alert stayed until next Monday.
  describe('an assert job fixed by hand (a passing results row newer than its failed run)', () => {
    const failedWeekly = (over: Partial<PgCronRow>) => job({
      jobname: 'frozen-invariant-assert', schedule: '33 6 * * 1', last_start: ago(1890), fails: 0,
      latest_run_failed: true, latest_fail_message: 'ERROR:  frozen invariant NOT OK', ...over,
    });

    it('clears the latest-run failure', () => {
      expect(evaluate({ ...base, pgCron: [failedWeekly({ newest_ok_result_at: ago(1260) })] })).toEqual([]);
    });

    it('clears a failure still inside the 24h window', () => {
      const recent = failedWeekly({ last_start: ago(600), fails: 1, first_fail_at: ago(600), newest_fail_at: ago(600), newest_ok_result_at: ago(60) });
      expect(evaluate({ ...base, pgCron: [recent] })).toEqual([]);
    });

    it('does not clear when the passing row is older than the failure, or the newest row failed (null)', () => {
      for (const newest_ok_result_at of [ago(1891), null]) {
        const [p, ...rest] = evaluate({ ...base, pgCron: [failedWeekly({ newest_ok_result_at })] });
        expect(rest).toEqual([]);
        expect(p.what).toMatch(/^its latest run .* failed and none has passed since/);
      }
    });

    it('still alerts when the weekly assert job stops running (one missed run)', () => {
      const missing = failedWeekly({ last_start: ago(9 * 1440 + 1), newest_ok_result_at: ago(9 * 1440 - 600) });
      const [p, ...rest] = evaluate({ ...base, pgCron: [missing] });
      expect(rest).toEqual([]);
      expect(p.job).toBe('frozen-invariant-assert');
      expect(p.what).toBe(`no run since ${ago(9 * 1440 + 1).toISOString()} (schedule 33 6 * * 1)`);
      // Inside the 9 days (one weekly interval plus 2 days), a cleared job is quiet.
      expect(evaluate({ ...base, pgCron: [failedWeekly({ last_start: ago(9 * 1440 - 1), newest_ok_result_at: ago(9 * 1440 - 600) })] })).toEqual([]);
    });

    it('logs one line for each cleared failure, and none when nothing was cleared', () => {
      expect(clearedLines([failedWeekly({ newest_ok_result_at: ago(1260) })])).toEqual([
        `frozen-invariant-assert — not alerted: its run at ${ago(1890).toISOString()} failed, but a passing check was ` +
          `recorded at ${ago(1260).toISOString()} (fixed by hand); its next scheduled run confirms it`,
      ]);
      expect(clearedLines([
        failedWeekly({ newest_ok_result_at: ago(1891) }), // passing row older than the failure
        failedWeekly({ newest_ok_result_at: null }), // newest row failed
        failedWeekly({ latest_run_failed: false, newest_ok_result_at: ago(60) }), // nothing failed
        failedWeekly({ active: false, newest_ok_result_at: ago(60) }), // paused: rule (b) never alerted
        job({ latest_run_failed: true, last_start: ago(60) }), // not a paired job
      ])).toEqual([]);
    });

    it('uses one missed run for a daily assert too (interval plus 2 days)', () => {
      const daily = (last: number) => failedWeekly({ jobname: 'zero-baseline-tie-assert', schedule: '40 3 * * *', last_start: ago(last), newest_ok_result_at: ago(last - 10) });
      expect(evaluate({ ...base, pgCron: [daily(3 * 1440 - 1)] })).toEqual([]);
      expect(evaluate({ ...base, pgCron: [daily(3 * 1440 + 1)] })[0].what).toMatch(/^no run since/);
    });
  });

  it('reports a latest-run failure inside the 24h window once, as the 24h line', () => {
    const problems = evaluate({ ...base, pgCron: [job({ fails: 1, first_fail_at: ago(60), newest_fail_at: ago(60), newest_fail_message: 'boom', latest_run_failed: true, latest_fail_message: 'boom' })] });
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toMatch(/^1 failed run in the last 24h/);
  });

  it('does not report an old failure once a later run passed, nor the latest failure of a paused job', () => {
    expect(evaluate({ ...base, pgCron: [job({ latest_run_failed: false })] })).toEqual([]);
    expect(evaluate({ ...base, pgCron: [job({ active: false, last_start: ago(99_999), latest_run_failed: true, latest_fail_message: 'x' })] })).toEqual([]);
  });

  // ev-jobs-trivia-pipeline was suspended on purpose 2026-12-09 (ev-infra #36), and job-health reported it every day.
  it('stays silent on a Render job marked suspended, until it runs again', () => {
    const suspendedSince = ago(3 * 1440);
    const quiet = { job: 'ev-jobs-trivia-pipeline', newest: ago(3 * 1440 + 30), maxAgeMinutes: 9 * 1440, suspendedSince };
    expect(evaluate({ ...base, proofs: [{ ...quiet, newest: ago(99 * 1440) }] })).toEqual([]);
    expect(evaluate({ ...base, proofs: [{ ...quiet, newest: null }] })).toEqual([]);
    const [p] = evaluate({ ...base, proofs: [{ ...quiet, newest: ago(60) }] });
    expect(p.job).toBe('ev-jobs-trivia-pipeline');
    expect(p.what).toMatch(/^marked suspended since .* but it ran at .*: if it was resumed, remove suspendedSince/);
  });

  // ev-jobs-pac-career-weekly got a new proof (#2201) on Thu 2026-12-11, after that week's run, and job-health said
  // "no proof it has ever run" every day until the next Wednesday.
  it('waits one window after a proof went live before calling a job never run', () => {
    const weekly = { job: 'ev-jobs-pac-career-weekly', newest: null, maxAgeMinutes: 9 * 1440 };
    expect(evaluate({ ...base, proofs: [{ ...weekly, proofLiveSince: ago(3 * 1440) }] })).toEqual([]);
    const [late] = evaluate({ ...base, proofs: [{ ...weekly, proofLiveSince: ago(10 * 1440) }] });
    expect(late.what).toMatch(/^no proof it has ever run since its proof went live at .* \(expected within 9d\)/);
    // The mark never hides a stale proof once one exists.
    const [stale] = evaluate({ ...base, proofs: [{ ...weekly, newest: ago(10 * 1440), proofLiveSince: ago(3 * 1440) }] });
    expect(stale.what).toMatch(/^no proof it ran since/);
    // Without the mark, a missing proof is reported at once, as before.
    expect(evaluate({ ...base, proofs: [weekly] })[0].what).toBe('no proof it has ever run');
  });

  it('flags stale and missing Render proofs', () => {
    const problems = evaluate({
      ...base,
      proofs: [
        { job: 'ev-jobs-fec-burst', newest: ago(49 * 60), maxAgeMinutes: 48 * 60 },
        { job: 'ev-jobs-trivia-pipeline', newest: null, maxAgeMinutes: 48 * 60 },
      ],
    });
    expect(problems.map((p) => p.job)).toEqual(['ev-jobs-fec-burst', 'ev-jobs-trivia-pipeline']);
  });

  it('reports stranded runs and refused HTTP triggers', () => {
    const problems = evaluate({
      ...base,
      stranded: [{ adapter_name: 'fec', runs: 3, oldest_start: ago(2000) }],
      http: [{ status_code: 401, timed_out: false, error_msg: null, responses: 72, first_seen: ago(360) }],
    });
    expect(problems.map((p) => p.what)).toEqual([
      "3 runs stuck in 'running' for over 24h",
      '72 requests answered HTTP 401',
    ]);
  });

  it('ignores one or two HTTP 409 (already-running) answers', () => {
    const problems = evaluate({
      ...base,
      http: [
        { status_code: 409, timed_out: false, error_msg: null, responses: 1, first_seen: ago(30) },
        { status_code: 409, timed_out: false, error_msg: null, responses: 2, first_seen: ago(30) },
      ],
    });
    expect(problems).toEqual([]);
  });

  it(`reports HTTP 409 at ${HTTP_CONFLICT_MIN_RESPONSES} or more answers`, () => {
    const problems = evaluate({
      ...base,
      http: [{ status_code: 409, timed_out: false, error_msg: null, responses: 3, first_seen: ago(30) }],
    });
    expect(problems.map((p) => p.what)).toEqual(['3 requests answered HTTP 409']);
  });

  it('still reports every other refused trigger at a count of one', () => {
    const problems = evaluate({
      ...base,
      http: [
        { status_code: 401, timed_out: false, error_msg: null, responses: 1, first_seen: ago(30) },
        { status_code: 500, timed_out: false, error_msg: null, responses: 1, first_seen: ago(30) },
        { status_code: null, timed_out: true, error_msg: null, responses: 1, first_seen: ago(30) },
      ],
    });
    expect(problems.map((p) => p.what)).toEqual([
      '1 request answered HTTP 401',
      '1 request answered HTTP 500',
      '1 request timed out',
    ]);
  });

  it('the test override trips every job, including ones with an unparsed schedule', () => {
    const problems = evaluate({
      ...base,
      staleOverrideMinutes: 1,
      pgCron: [job({ last_start: ago(2) }), job({ jobname: 'odd', schedule: '@daily', last_start: ago(2) })],
      proofs: [{ job: 'ev-jobs-ocpf', newest: ago(2), maxAgeMinutes: 40 * 1440 }],
    });
    expect(problems.map((p) => p.job)).toEqual(['j', 'odd', 'ev-jobs-ocpf']);
  });
});

describe('evaluate — FEC burst coverage (watchlist #102)', () => {
  const window_start = new Date('2026-11-20T06:00:00Z');

  it('is silent on a healthy day (2026-11-17: 1,652 of 1,656)', () => {
    expect(evaluate({ ...base, fecCoverage: { window_start, sources: 1656, covered: 1652 } })).toEqual([]);
  });

  it('flags a burst cut off part-way (2026-11-20: 1,074 of 1,656)', () => {
    const [p, ...rest] = evaluate({ ...base, fecCoverage: { window_start, sources: 1656, covered: 1074 } });
    expect(rest).toEqual([]);
    expect(p.job).toBe('ev-jobs-fec-burst');
    expect(p.what).toMatch(/covered 1074 of 1656 FEC sources \(65%/);
    expect(p.since).toEqual(window_start);
  });

  it('flags a burst that covered nothing, and stays quiet with no data or no sources', () => {
    expect(evaluate({ ...base, fecCoverage: { window_start, sources: 1656, covered: 0 } })).toHaveLength(1);
    expect(evaluate({ ...base, fecCoverage: null })).toEqual([]);
    expect(evaluate({ ...base, fecCoverage: { window_start, sources: 0, covered: 0 } })).toEqual([]);
  });

  it('draws the line at the declared share', () => {
    const at = Math.ceil(FEC_COVERAGE_MIN_SHARE * 1000);
    expect(evaluate({ ...base, fecCoverage: { window_start, sources: 1000, covered: at } })).toEqual([]);
    expect(evaluate({ ...base, fecCoverage: { window_start, sources: 1000, covered: at - 1 } })).toHaveLength(1);
  });
});

describe('evaluate — run plausibility (ops.job_run_log, CA_0446)', () => {
  const finishedAt = new Date('2026-11-30T13:31:00Z');
  const row = (value: number | null, over = {}) => ({
    job: 'ev-jobs-leadership-drift', metric: 'current federal leadership rows', min: 20, max: 40, finishedAt, value, ...over,
  });

  it('is silent on a healthy run (27 rows, 2026-11-29)', () => {
    expect(evaluate({ ...base, plausibility: [row(27)] })).toEqual([]);
  });

  it.each([[0], [19], [41], [400]])('flags a run that read %i rows', (n) => {
    const [p, ...rest] = evaluate({ ...base, plausibility: [row(n)] });
    expect(rest).toEqual([]);
    expect(p.job).toBe('ev-jobs-leadership-drift');
    expect(p.what).toBe(`the last run (2026-11-30T13:31:00.000Z) read ${n} current federal leadership rows; a healthy run reads 20-40`);
    expect(p.since).toEqual(finishedAt);
  });

  it('draws the line at both ends inclusively', () => {
    expect(evaluate({ ...base, plausibility: [row(20), row(40)] })).toEqual([]);
  });

  it('flags a run that logged no count at all', () => {
    expect(evaluate({ ...base, plausibility: [row(null)] })[0].what).toMatch(/read no count of current federal/);
  });

  it('leaves a job that never logged a run to the proof-of-run rule', () => {
    expect(evaluate({ ...base, plausibility: [row(null, { finishedAt: null })] })).toEqual([]);
  });

  it('the proof-of-run rule reports 8 days without a run', () => {
    const [p] = evaluate({ ...base, proofs: [{ job: 'ev-jobs-leadership-drift', newest: ago(8 * 1440 + 1), maxAgeMinutes: 8 * 1440 }] });
    expect(p.what).toMatch(/no proof it ran since/);
    expect(evaluate({ ...base, proofs: [{ job: 'ev-jobs-leadership-drift', newest: ago(7 * 1440), maxAgeMinutes: 8 * 1440 }] })).toEqual([]);
  });
});

describe('evaluate — bills waiting for the weekly Mac run (essentials.bill_topic_queue)', () => {
  const queue = (count: number, ageMinutes: number | null) => ({ count, oldestQueuedAt: ageMinutes === null ? null : ago(ageMinutes) });

  it('is silent on an empty queue', () => {
    expect(evaluate({ ...base, queue: queue(0, null) })).toEqual([]);
  });

  it('is silent when the queue holds only this week\'s bills', () => {
    expect(evaluate({ ...base, queue: queue(1200, 8 * 1440) })).toEqual([]);
  });

  it('flags a queue whose oldest bill has waited more than 9 days', () => {
    const [p, ...rest] = evaluate({ ...base, queue: queue(1200, 9 * 1440 + 1) });
    expect(rest).toEqual([]);
    expect(p.job).toBe('record-topics (weekly Mac run)');
    expect(p.what).toBe('1200 bills have waited in the queue since 2026-10-17T12:59:00.000Z; the Sunday run on the Mac has not coded them');
    expect(p.since).toEqual(ago(9 * 1440 + 1));
  });

  it('says "1 bill" for one bill', () => {
    expect(evaluate({ ...base, queue: queue(1, 10 * 1440) })[0].what).toMatch(/^1 bill has waited/);
  });

  it('draws the line at exactly 9 days', () => {
    expect(evaluate({ ...base, queue: queue(5, 9 * 1440) })).toEqual([]);
  });

  it('does not run when the caller passes no queue reading', () => {
    expect(evaluate({ ...base })).toEqual([]);
  });

  it('the test override tightens the threshold, but an empty queue stays silent', () => {
    expect(evaluate({ ...base, queue: queue(3, 90), staleOverrideMinutes: 60 })).toHaveLength(1);
    expect(evaluate({ ...base, queue: queue(0, null), staleOverrideMinutes: 60 })).toEqual([]);
  });
});

describe('rule (h): the Resend key (watchlist #110)', () => {
  it('a rejected key is a problem that names the cost', () => {
    const problems = evaluate({ ...base, resendKey: { state: 'rejected', detail: 'HTTP 400 validation_error: API key is invalid' } });
    expect(problems).toHaveLength(1);
    expect(problems[0].job).toBe('Resend email key (RESEND_API_KEY)');
    expect(problems[0].what).toContain('HTTP 400 validation_error: API key is invalid');
    expect(problems[0].what).toContain('password resets');
  });

  it('an unset key is a problem', () => {
    const problems = evaluate({ ...base, resendKey: { state: 'unset', detail: 'RESEND_API_KEY is not set' } });
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toContain('not set');
  });

  it.each(['ok', 'unknown'] as const)('%s is not a problem', (state) => {
    expect(evaluate({ ...base, resendKey: { state, detail: 'x' } })).toEqual([]);
  });

  it('no probe result (older callers) is not a problem', () => {
    expect(evaluate({ ...base, resendKey: null })).toEqual([]);
  });
});

describe('rule (m): refused LegiScan dataset downloads (CA_0753)', () => {
  const dec20 = new Date('2026-12-20T14:20:00Z');
  const dec13 = new Date('2026-12-13T14:20:00Z');
  const run = (finishedAt: Date, datasetRefusals?: string[]) =>
    ({ finishedAt, ok: !datasetRefusals?.length, states: 32, loaded: 31, failedStates: datasetRefusals?.length ? ['ND'] : [], datasetRefusals });

  it('emails a refusal by LegiScan (a suspension) in the newest run, and says to write to LegiScan', () => {
    const [p, ...rest] = evaluate({ ...base, legiscanRuns: [run(dec20, ['ND 2252 legiscan']), run(dec13)] });
    expect(rest).toEqual([]);
    expect(p.job).toBe('ev-jobs-legiscan (dataset downloads)');
    expect(p.what).toMatch(/^1 dataset download was refused in the run of 2026-12-20T14:20:00.000Z: ND 2252 legiscan\. LegiScan refused/);
    expect(p.since).toEqual(dec20);
  });

  it('emails a repeat our ledger refused, without the suspension sentence', () => {
    const [p] = evaluate({ ...base, legiscanRuns: [run(dec20, ['HI 2245 repeat', 'OR 2191 gate']), run(dec13)] });
    expect(p.what).toMatch(/^2 dataset downloads were refused/);
    expect(p.what).not.toMatch(/suspended/);
  });

  it('is silent on a run with none, a run logged before CA_0753, an older run\'s refusal, or no runs', () => {
    expect(evaluate({ ...base, legiscanRuns: [run(dec20, []), run(dec13)] })).toEqual([]);
    expect(evaluate({ ...base, legiscanRuns: [run(dec20), run(dec13)] })).toEqual([]);
    expect(evaluate({ ...base, legiscanRuns: [run(dec20, []), run(dec13, ['ND 2252 legiscan'])] })).toEqual([]);
    expect(evaluate({ ...base })).toEqual([]);
  });
});

describe('rule (i): LegiScan runs that loaded no state (ops.job_run_log job=legiscan)', () => {
  const ALL = ['AK', 'AZ', 'CA', 'CO', 'FL', 'GA', 'HI', 'ID', 'IN', 'KS', 'KY', 'MA', 'MD', 'ME', 'MI', 'MN', 'MO', 'MS',
    'NC', 'ND', 'NV', 'OH', 'OR', 'PA', 'SC', 'SD', 'TN', 'TX', 'UT', 'VA', 'WA', 'WI'];
  const nov22 = new Date('2026-11-22T14:20:00Z');
  const nov29 = new Date('2026-11-29T14:20:00Z');
  // A week where every state errored: the shape of 2026-11-22 and 2026-11-29 (LegiScan's monthly cap was spent).
  const failed = (finishedAt: Date) => ({ finishedAt, ok: false, states: 32, loaded: 0, failedStates: ALL });
  // An off-season week: every session unchanged, so nothing is written, and that is a success.
  const unchanged = (finishedAt: Date) => ({ finishedAt, ok: true, states: 32, loaded: 32, failedStates: [] });

  it('flags two runs in a row that loaded no state (2026-11-22 and 2026-11-29)', () => {
    const [p, ...rest] = evaluate({ ...base, legiscanRuns: [failed(nov29), failed(nov22)] });
    expect(rest).toEqual([]);
    expect(p.job).toBe('ev-jobs-legiscan');
    expect(p.what).toBe(
      'the last 2 runs (2026-11-22T14:20:00.000Z, 2026-11-29T14:20:00.000Z) loaded no state: ' +
        'the newest failed in 32 of 32 states; no state bills or votes are being written',
    );
    expect(p.since).toEqual(nov22);
  });

  it('is silent on two all-unchanged off-season weeks', () => {
    expect(evaluate({ ...base, legiscanRuns: [unchanged(nov29), unchanged(nov22)] })).toEqual([]);
  });

  it('is silent on one empty week after a good one (Render\'s failure email covers a single run)', () => {
    expect(evaluate({ ...base, legiscanRuns: [failed(nov29), unchanged(nov22)] })).toEqual([]);
  });

  it('is silent when one state fails two weeks running but the rest load', () => {
    const partial = (finishedAt: Date) => ({ finishedAt, ok: false, states: 32, loaded: 31, failedStates: ['PA'] });
    expect(evaluate({ ...base, legiscanRuns: [partial(nov29), partial(nov22)] })).toEqual([]);
  });

  it('counts a run stopped early by the query budget as empty when no state loaded', () => {
    const stopped = (finishedAt: Date) => ({ finishedAt, ok: false, states: 32, loaded: 0, failedStates: ['AK'] });
    expect(evaluate({ ...base, legiscanRuns: [stopped(nov29), stopped(nov22)] })[0].what).toMatch(/failed in 1 of 32 states/);
  });

  it('needs two logged runs; one, none, or no reading is silent', () => {
    expect(evaluate({ ...base, legiscanRuns: [failed(nov29)] })).toEqual([]);
    expect(evaluate({ ...base, legiscanRuns: [] })).toEqual([]);
    expect(evaluate({ ...base })).toEqual([]);
  });
});

describe('rule (j): member-id health counts that rose (ops.job_run_log job=member-ids, ADR 0009 § 7)', () => {
  const dec6 = new Date('2026-12-06T14:05:00Z');
  const dec13 = new Date('2026-12-13T14:05:00Z');
  // The counts as measured on prod 2026-12-05.
  const standing: Record<string, number> = {
    ids_on_two_people: 0,
    people_two_ids_one_type: 1,
    state_legislators_no_openstates: 138,
    congress_no_bioguide: 0,
    'name_rows:bioguide': 60,
    'name_rows:legiscan': 247,
    'name_rows:legistar': 5,
    'name_rows:onboard': 9,
    skipped_votes_not_loaded: 0,
  };
  const examples = { people_two_ids_one_type: ['Mike Thompson (legiscan 21512, 24862)'] };
  const run = (finishedAt: Date, counts: Record<string, number> | null, ex: Record<string, string[]> = examples) =>
    ({ finishedAt, counts, examples: ex });
  const last = run(dec6, standing);

  it('is silent when every count is standing still (the known backlogs never alert)', () => {
    expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing }), last] })).toEqual([]);
  });

  it('is silent when counts fall', () => {
    const fell = { ...standing, 'name_rows:legiscan': 4, state_legislators_no_openstates: 90 };
    expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, fell), last] })).toEqual([]);
  });

  // One fixture per count: a rise of one in that count alone gives exactly one problem, naming it.
  it.each([
    ['ids_on_two_people', /outside ids held by two people .* rose from 0 to 1/],
    ['people_two_ids_one_type', /people holding two ids of one type rose from 1 to 2/],
    ['state_legislators_no_openstates', /sitting state legislators with no trusted Open States id rose from 138 to 139/],
    ['congress_no_bioguide', /sitting members of Congress with no bioguide id rose from 0 to 1/],
    ['name_rows:legiscan', /'legiscan' id rows made by name rose from 247 to 248/],
    ['name_rows:bioguide', /'bioguide' id rows made by name rose from 60 to 61/],
    ['skipped_votes_not_loaded', /people newly linked whose skipped past votes have not loaded \(action: .*fill-on-add\.ts.*\) rose from 0 to 1/],
  ])('flags a rise in %s', (key, what) => {
    const problems = evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, [key]: standing[key] + 1 }), last] });
    expect(problems).toHaveLength(1);
    expect(problems[0].job).toBe('ev-jobs-legiscan (member-ids)');
    expect(problems[0].what).toMatch(what);
    expect(problems[0].what).toContain('between the runs of 2026-12-06T14:05:00.000Z and 2026-12-13T14:05:00.000Z');
    expect(problems[0].since).toEqual(dec13);
  });

  it('names only the examples the earlier run did not list', () => {
    const ex = { people_two_ids_one_type: ['Jane Roe (legiscan 1, 2)', 'Mike Thompson (legiscan 21512, 24862)'] };
    const [p] = evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, people_two_ids_one_type: 2 }, ex), last] });
    expect(p.what).toMatch(/\(new: Jane Roe \(legiscan 1, 2\)\)$/);
    expect(p.what).not.toContain('Mike Thompson');
  });

  it('treats a new name_rows type as a rise from 0', () => {
    const [p, ...rest] = evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, 'name_rows:openstates': 3 }), last] });
    expect(rest).toEqual([]);
    expect(p.what).toMatch(/'openstates' id rows made by name rose from 0 to 3/);
  });

  it('waits a week for the baseline of a count the earlier run did not have', () => {
    expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, a_count_added_later: 5 }), run(dec6, standing)] })).toEqual([]);
  });

  it('is silent with one run, no runs, or a run that logged no health', () => {
    expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, ids_on_two_people: 4 })] })).toEqual([]);
    expect(evaluate({ ...base, memberIdHealthRuns: [] })).toEqual([]);
    expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, null), last] })).toEqual([]);
    expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, ids_on_two_people: 4 }), run(dec6, null)] })).toEqual([]);
  });

  // The Open States gap split (job-health 2026-12-16): 259 → 286 was Open States not yet publishing the November
  // winners, which nobody can act on. Only "Open States lists them, we did not link them" alerts.
  describe('the Open States gap split', () => {
    const split = { ...standing, state_legislators_no_openstates: 286, state_legislators_openstates_unlinked: 142, state_legislators_waiting_on_openstates: 144 };
    const was = run(dec6, split);

    it('is silent when only the waiting-on-Open-States count rises (and the total with it)', () => {
      const lag = { ...split, state_legislators_no_openstates: 290, state_legislators_waiting_on_openstates: 148 };
      expect(evaluate({ ...base, memberIdHealthRuns: [run(dec13, lag), was] })).toEqual([]);
    });

    it('flags a rise in the gaps Open States lists, with the action, and not the total as well', () => {
      const ours = { ...split, state_legislators_no_openstates: 287, state_legislators_openstates_unlinked: 143 };
      const ex = { state_legislators_openstates_unlinked: ['Jane Smith (ME HD 12)'] };
      const problems = evaluate({ ...base, memberIdHealthRuns: [run(dec13, ours, ex), was] });
      expect(problems).toHaveLength(1);
      expect(problems[0].what).toMatch(/^sitting state legislators Open States lists but we have not linked .*sync-member-ids\.ts.* rose from 142 to 143 .*\(new: Jane Smith \(ME HD 12\)\)$/);
    });

    it('the week the split first appears, the total still alerts (no silent week waiting for a baseline)', () => {
      const first = { ...split, state_legislators_no_openstates: 290 };
      const problems = evaluate({ ...base, memberIdHealthRuns: [run(dec13, first), run(dec6, { ...standing, state_legislators_no_openstates: 286 })] });
      expect(problems.map((p) => p.what.split(' rose ')[0])).toEqual(['sitting state legislators with no trusted Open States id']);
    });
  });

  it('reports each risen count on its own line', () => {
    const problems = evaluate({ ...base, memberIdHealthRuns: [run(dec13, { ...standing, ids_on_two_people: 1, congress_no_bioguide: 2 }), last] });
    expect(problems.map((p) => p.what.split(' rose ')[0])).toEqual([
      'sitting members of Congress with no bioguide id',
      'outside ids held by two people (the unique index uq_leg_id_map_type_value should refuse this)',
    ]);
  });
});

describe('rule (k): dataset copies missing from the legiscan-datasets bucket (ops.legiscan_archive_gaps, CA_0576)', () => {
  // now = 2026-10-26T13:00Z in this file, before the hold existed (HOLD_SINCE), so these tests use their own clock.
  const now2 = new Date('2026-12-08T12:00:00Z');
  const base2 = { ...base, now: now2 };
  const gap = (over: Partial<ArchiveGap> = {}): ArchiveGap => ({
    jurisdiction: 'federal', sessionId: 2199, hash: '3c8e5cb2cd0a', importedAt: new Date('2026-12-06T14:27:41Z'), held: false, ...over,
  });
  const heldRow = (over: Partial<HeldDataset> = {}): HeldDataset => ({
    state: 'US', sessionId: 2199, hash: '3c8e5cb2cd0a', heldAt: new Date('2026-12-06T14:20:00Z'), attempts: 0,
    lastError: '413: Payload too large', bytes: 66_000_000, ...over,
  });

  // A copy lost after the hold went live means the hold itself failed: that is the action.
  const afterHold = new Date('2026-12-13T14:27:41Z');
  const now3 = new Date('2026-12-14T13:00:00Z');

  it('a copy lost after the hold went live raises exactly one problem, naming the dataset and the action', () => {
    const problems = evaluate({ ...base2, now: now3, archiveGaps: [gap({ importedAt: afterHold })] });
    expect(problems).toHaveLength(1);
    expect(problems[0].job).toBe('ev-jobs-legiscan (dataset copies)');
    expect(problems[0].what).toMatch(/federal session 2199/);
    expect(problems[0].what).toMatch(/hold did not keep it/);
    expect(problems[0].since).toEqual(afterHold);
  });

  it('a copy lost before the hold existed (US 2199 on 2026-12-06) is backlog: nothing to do, so no email', () => {
    expect(evaluate({ ...base2, archiveGaps: [gap()] })).toEqual([]);
    expect(archiveBacklog([gap()], now2)).toBe(1);
  });

  it('no gaps and an empty hold raise none', () => {
    expect(evaluate({ ...base2, archiveGaps: [], archiveHeld: [] })).toEqual([]);
  });

  it('a gap that is held and not yet retried raises none: the next run saves it', () => {
    expect(evaluate({ ...base2, archiveGaps: [gap({ held: true })], archiveHeld: [heldRow()] })).toEqual([]);
  });

  it('a held dataset refused again on retry raises one problem with the reason', () => {
    const problems = evaluate({ ...base2, archiveGaps: [gap({ held: true })], archiveHeld: [heldRow({ attempts: 2, lastError: '413: still too large' })] });
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toMatch(/US 2199/);
    expect(problems[0].what).toMatch(/2 retries/);
    expect(problems[0].what).toMatch(/still too large/);
  });

  it('a lost copy older than the alert window, or imported before saving began, is backlog: no problem, but counted', () => {
    const old = gap({ importedAt: new Date('2026-12-13T14:00:00Z') }); // after the hold, but past the window below
    const pre = gap({ sessionId: 2008, importedAt: new Date('2026-10-08T00:00:00Z') });
    const later = new Date('2026-12-25T00:00:00Z');
    expect(evaluate({ ...base2, now: later, archiveGaps: [old, pre] })).toEqual([]);
    expect(archiveBacklog([old, pre, gap(), gap({ held: true })], later)).toBe(3);
  });

  it('a hold near its cap raises one problem', () => {
    const problems = evaluate({ ...base2, archiveHeld: [heldRow({ bytes: Math.ceil(HOLD_CAP_BYTES * 0.8) })] });
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toMatch(/cap/);
  });

  it('a check that could not run is itself a problem, never a silent pass', () => {
    const problems = evaluate({ ...base2, archiveCheckError: 'function ops.legiscan_archive_gaps() does not exist' });
    expect(problems).toHaveLength(1);
    expect(problems[0].what).toMatch(/could not check/);
  });
});
