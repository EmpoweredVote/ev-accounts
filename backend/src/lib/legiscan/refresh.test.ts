import { beforeEach, describe, expect, it, vi } from 'vitest';

const importState = vi.fn();
const query = vi.fn();
vi.mock('./importer.js', () => ({
  importState: (...a: unknown[]) => importState(...a),
  statesWithLegislators: async () => ['CA', 'IN', 'TX'],
  emptyResult: () => ({ bridgeRows: 0, bills: 0, votes: 0, cosponsors: 0, committees: 0, sessionsSkipped: 0, carryRepeatsSkipped: 0, specialsNotInCrosswalk: [], addOnly: { sessions: 0, rollCallsWritten: 0, votes: 0, refused: {}, refusedList: [], writtenList: [] }, guard: { wrongBill: 0, listedCopy: 0, membersCorrected: 0, membersLeftOut: 0, talliesApplied: 0, datesApplied: 0, notABill: 0, stale: [] }, errors: []}),
}));
vi.mock('./client.js', () => ({ DatasetRefused: class extends Error {}, MONTHLY_QUERY_CAP: 10000, readQueriesThisMonth: async () => 10015, useProductionShare: () => {} }));
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => query(...a) } }));
const loadCrosswalk = vi.fn();
vi.mock('../openstates/crosswalk.js', async (orig) => ({
  ...(await orig<typeof import('../openstates/crosswalk.js')>()),
  loadCrosswalk: () => loadCrosswalk(),
}));

const drainHeld = vi.fn();
vi.mock('./archive.js', async (orig) => ({
  ...(await orig<typeof import('./archive.js')>()),
  drainHeld: (...a: unknown[]) => drainHeld(...a),
}));

const { runLegiscanRefresh } = await import('./refresh.js');

const ok = (over = {}) => ({ bridgeRows: 0, bills: 0, votes: 0, cosponsors: 0, committees: 0, sessionsSkipped: 2, specialsNotInCrosswalk: [], errors: [], ...over });
const logged = () => {
  const calls = query.mock.calls.filter(([sql]) => String(sql).includes('ops.job_run_log'));
  expect(calls).toHaveLength(1);
  const [sql, [isOk, metrics]] = calls[0] as [string, [boolean, string]];
  expect(sql).toMatch(/VALUES \('legiscan'/);
  return { ok: isOk, metrics: JSON.parse(metrics) };
};

describe('runLegiscanRefresh writes one ops.job_run_log row per run (job-health rule (i))', () => {
  beforeEach(() => {
    importState.mockReset();
    drainHeld.mockReset().mockResolvedValue({ saved: [], stillHeld: [] });
    loadCrosswalk.mockReset().mockReturnValue([]);
    query.mockReset().mockResolvedValue({ rows: [] });
    process.env.LEGISCAN_API_KEY = 'test';
    delete process.env.LEGISCAN_STATES;
    delete process.env.LEGISCAN_DRY_RUN;
  });

  it('hands every state the parsed corrections and copies files, and logs what they kept out (weeklyGuard.ts)', async () => {
    importState.mockResolvedValue(ok({ guard: { wrongBill: 2, listedCopy: 3, membersCorrected: 1, membersLeftOut: 0, talliesApplied: 1, datesApplied: 0, notABill: 0, stale: ['ND 2140 wrong_bill 1: x'] } }));
    await runLegiscanRefresh();
    for (const call of importState.mock.calls) {
      const opts = call[2] as { corrections: unknown[]; copies: unknown[] };
      expect(opts.corrections.length).toBeGreaterThan(400); // the real file, parsed
      expect(opts.copies.length).toBeGreaterThan(1000);
    }
    expect(logged().metrics).toMatchObject({ guard_wrong_bill: 6, guard_listed_copy: 9, guard_members_corrected: 3, guard_tallies: 3, guard_stale: ['ND 2140 wrong_bill 1: x'] });
  });

  it('an all-unchanged week logs every state as loaded', async () => {
    importState.mockResolvedValue(ok());
    await runLegiscanRefresh();
    const r = logged();
    expect(r.ok).toBe(true);
    expect(r.metrics).toMatchObject({ states: 3, loaded: 3, failed_states: [], sessions_unchanged: 6, queries_this_month: 10015 });
  });

  it('a week where every state errors (2026-11-22 shape) logs loaded 0, then still throws for Render', async () => {
    importState.mockResolvedValue(ok({ sessionsSkipped: 0, errors: ['LegiScan API error: monthly query limit'] }));
    await expect(runLegiscanRefresh()).rejects.toThrow(/problems in: CA, IN, TX/);
    const r = logged();
    expect(r.ok).toBe(false);
    expect(r.metrics).toMatchObject({ states: 3, loaded: 0, failed_states: ['CA', 'IN', 'TX'] });
  });

  it('a run stopped by the query budget counts the states it never reached as not loaded', async () => {
    importState.mockRejectedValue(new Error('LegiScan budget nearly exhausted'));
    await expect(runLegiscanRefresh()).rejects.toThrow();
    expect(importState).toHaveBeenCalledTimes(1);
    expect(logged().metrics).toMatchObject({ states: 3, loaded: 0, failed_states: ['CA'] });
  });

  it('a dry run or a hand-picked set of states writes no row', async () => {
    importState.mockResolvedValue(ok());
    process.env.LEGISCAN_DRY_RUN = '1';
    await runLegiscanRefresh();
    delete process.env.LEGISCAN_DRY_RUN;
    process.env.LEGISCAN_STATES = 'CA';
    await runLegiscanRefresh();
    expect(query.mock.calls.filter(([sql]) => String(sql).includes('ops.job_run_log'))).toEqual([]);
  });

  // importState adds each save's outcome to the tally the run hands it (opts.archiveTally), so a state that throws
  // after its save failed still has that failure counted.
  const saves = (saved: number, failed: string[], then: () => unknown) => async (_k: string, _s: string, opts: { archiveTally: { saved: number; failed: string[] } }) => {
    opts.archiveTally.saved += saved;
    opts.archiveTally.failed.push(...failed);
    return then();
  };

  it('counts the dataset saves: a refused save is listed by state and session, and does not fail the run', async () => {
    importState
      .mockImplementationOnce(saves(1, ['CA 2171'], () => ok({ sessionsSkipped: 0 })))
      .mockImplementationOnce(saves(2, [], () => ok({ sessionsSkipped: 0 })))
      .mockResolvedValueOnce(ok());
    await expect(runLegiscanRefresh()).resolves.toBeDefined();
    const r = logged();
    expect(r.ok).toBe(true);
    expect(r.metrics).toMatchObject({ loaded: 3, archive_saved: 3, archive_failed: 1, archive_failed_datasets: ['CA 2171'] });
  });

  it('a state that throws after its save failed still has the failed save counted', async () => {
    importState
      .mockImplementationOnce(saves(0, ['CA 2171'], () => { throw new Error('getSessionPeople: boom'); }))
      .mockResolvedValue(ok());
    await expect(runLegiscanRefresh()).rejects.toThrow(/problems in: CA/);
    expect(logged().metrics).toMatchObject({ archive_saved: 0, archive_failed: 1, archive_failed_datasets: ['CA 2171'] });
  });

  it('an all-saved run logs archive_failed 0 and an empty list', async () => {
    importState.mockImplementation(saves(1, [], () => ok()));
    await runLegiscanRefresh();
    expect(logged().metrics).toMatchObject({ archive_saved: 3, archive_held: [], archive_failed: 0, archive_failed_datasets: [] });
  });

  it('saves the held datasets first, before any state, and logs what it saved and what is still held', async () => {
    const order: string[] = [];
    drainHeld.mockImplementation(async () => { order.push('drain'); return { saved: ['US 2199'], stillHeld: ['WA 2037'] }; });
    importState.mockImplementation(async (_k: string, st: string) => { order.push(st); return ok(); });
    await runLegiscanRefresh();
    expect(order).toEqual(['drain', 'CA', 'IN', 'TX']);
    expect(logged().metrics).toMatchObject({ held_saved: ['US 2199'], held_still: ['WA 2037'] });
  });

  it('a dry run does not touch the held datasets', async () => {
    importState.mockResolvedValue(ok());
    process.env.LEGISCAN_DRY_RUN = '1';
    await runLegiscanRefresh();
    expect(drainHeld).not.toHaveBeenCalled();
  });

  it('a run-log write that fails does not hide the run\'s own result', async () => {
    importState.mockResolvedValue(ok());
    query.mockRejectedValue(new Error('db down'));
    await expect(runLegiscanRefresh()).resolves.toBeDefined();
  });
});

describe('runLegiscanRefresh skips sessions the crosswalk handed to Open States (ADR 0010 § 3)', () => {
  beforeEach(() => {
    importState.mockReset().mockResolvedValue(ok());
    query.mockReset().mockResolvedValue({ rows: [] });
    process.env.LEGISCAN_API_KEY = 'test';
    delete process.env.LEGISCAN_STATES;
    delete process.env.LEGISCAN_DRY_RUN;
  });

  it('passes every LegiScan session marked openstates to each state import', async () => {
    const { parseCrosswalk } = await import('../openstates/crosswalk.js');
    loadCrosswalk.mockReturnValue(parseCrosswalk([
      'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
      'WA\t2023-2024\tprimary\t2023\t2024\t2037\topenstates\tswapped',
      'WA\t2025-2026\tprimary\t2025\t2026\t2166\tlegiscan\tcurrent session',
    ].join('\n')));
    await runLegiscanRefresh();
    expect(importState).toHaveBeenCalledTimes(3);
    for (const call of importState.mock.calls) expect(call[2].handedToOpenStates).toEqual(new Set([2037]));
  });

  it('passes every LegiScan id the crosswalk names, and logs the special sessions no row names', async () => {
    const { parseCrosswalk } = await import('../openstates/crosswalk.js');
    loadCrosswalk.mockReturnValue(parseCrosswalk([
      'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
      'WA\t2023-2024\tprimary\t2023\t2024\t2037\topenstates\tswapped',
      'WA\t2025-2026\tprimary\t2025\t2026\t2166\tlegiscan\tcurrent session',
      'WA\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t',
    ].join('\n')));
    importState
      .mockResolvedValueOnce(ok({ specialsNotInCrosswalk: ['CA 2301 2025'] }))
      .mockResolvedValueOnce(ok())
      .mockResolvedValueOnce(ok({ specialsNotInCrosswalk: ['TX 2299 2025', 'TX 2310 2025'] }));
    await runLegiscanRefresh();
    for (const call of importState.mock.calls) expect(call[2].crosswalkLegiscanIds).toEqual(new Set([2037, 2166]));
    const r = logged();
    expect(r.ok).toBe(true); // a special session we have not loaded yet is a to-do, not a failed run
    expect(r.metrics.specials_not_in_crosswalk).toEqual(['CA 2301 2025', 'TX 2299 2025', 'TX 2310 2025']);
  });

  it('a crosswalk that will not load stops the run before any state', async () => {
    loadCrosswalk.mockImplementation(() => { throw new Error('session crosswalk row 3: bad years'); });
    await expect(runLegiscanRefresh()).rejects.toThrow(/bad years/);
    expect(importState).not.toHaveBeenCalled();
  });
});

describe('runLegiscanRefresh loads merged sessions in add-only mode (ADR 0010 § 3a item 5, task 49)', () => {
  const xwalk = async () => (await import('../openstates/crosswalk.js')).parseCrosswalk([
    'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
    'WA\t2023-2024\tprimary\t2023\t2024\t2037\topenstates\tswapped',
    'UT\t2026\tprimary\t2026\t2026\t2214\topenstates+legiscan\tmerged',
    'UT\t2025\tprimary\t2025\t2025\t2137\tlegiscan\tLegiScan only',
  ].join('\n'));
  beforeEach(async () => {
    importState.mockReset().mockResolvedValue(ok());
    drainHeld.mockReset().mockResolvedValue({ saved: [], stillHeld: [] });
    query.mockReset().mockResolvedValue({ rows: [] });
    loadCrosswalk.mockReset().mockReturnValue(await xwalk());
    process.env.LEGISCAN_API_KEY = 'test';
    delete process.env.LEGISCAN_STATES;
    delete process.env.LEGISCAN_DRY_RUN;
    delete process.env.LEGISCAN_ADD_ONLY;
  });

  it('passes merged sessions as mergedSessions, and only openstates ones as handedToOpenStates', async () => {
    await runLegiscanRefresh();
    for (const call of importState.mock.calls) {
      expect(call[2].handedToOpenStates).toEqual(new Set([2037]));
      expect(call[2].mergedSessions).toEqual(new Set([2214]));
    }
  });

  it('LEGISCAN_ADD_ONLY=0 skips merged sessions, as before task 49', async () => {
    process.env.LEGISCAN_ADD_ONLY = '0';
    await runLegiscanRefresh();
    delete process.env.LEGISCAN_ADD_ONLY;
    for (const call of importState.mock.calls) {
      expect(call[2].handedToOpenStates).toEqual(new Set([2037, 2214]));
      expect(call[2].mergedSessions).toEqual(new Set());
    }
  });

  it('logs what add-only wrote and refused, summed over the states', async () => {
    const a = (over = {}) => ({ sessions: 1, rollCallsWritten: 0, votes: 0, refused: {}, refusedList: [], writtenList: [], ...over });
    importState
      .mockResolvedValueOnce(ok({ addOnly: a({ rollCallsWritten: 1, votes: 70, refused: { held: 900, os_same_key: 300 }, writtenList: ['CA 1 legiscan-5'] }) }))
      .mockResolvedValueOnce(ok({ addOnly: a({ refused: { held: 10, os_near: 1 }, refusedList: ['IN 2 legiscan-6 os_near ocd-vote/q'] }) }))
      .mockResolvedValueOnce(ok()); // a result with no add-only part (an older shape) adds nothing
    await runLegiscanRefresh();
    expect(logged().metrics).toMatchObject({
      add_only_sessions: 2, add_only_roll_calls: 1, add_only_votes: 70,
      add_only_refused: { held: 910, os_same_key: 300, os_near: 1 },
      add_only_refused_list: ['IN 2 legiscan-6 os_near ocd-vote/q'], add_only_written_list: ['CA 1 legiscan-5'],
    });
  });
});
