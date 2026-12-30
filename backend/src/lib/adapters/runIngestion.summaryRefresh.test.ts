import { vi, describe, it, expect, beforeEach } from 'vitest';
import type { NormalizeResult, SourceAdapter, StreamingAdapter, UpsertResult } from './adapterInterface.js';
import type { PoliticianSource } from '../campaignFinanceService.js';

const poolQueryMock = vi.hoisted(() => vi.fn());
const refresh = vi.hoisted(() => vi.fn());
const fresh = vi.hoisted(() => vi.fn());
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => poolQueryMock(...a) } }));
vi.mock('../campaignFinanceService.js', () => ({ refreshSummaryAggForSource: refresh, summaryAggIsFresh: fresh }));

import { runIngestion } from './runIngestion.js';

const ps = { id: 'ps-1', external_id: 'X' } as unknown as PoliticianSource;
const NOTHING: UpsertResult = { inserted: 0, updated: 0, skipped: 0, unresolved: 0, errors: 0 };

const adapterWith = (up: Partial<UpsertResult>): SourceAdapter => ({
  name: () => 'cal_access',
  fetch: async () => ({ records: [], totalExpected: 0, totalFetched: 0 }),
  normalize: async () => ({ contributions: [], skipped: 0, totalParsed: 0 }) as NormalizeResult,
  upsert: async () => ({ ...NOTHING, ...up }),
});

beforeEach(() => {
  poolQueryMock.mockReset().mockResolvedValue({ rows: [{ id: '1' }], rowCount: 1 });
  refresh.mockReset().mockResolvedValue(undefined);
  fresh.mockReset().mockResolvedValue(true);
});

describe('the summary is recomputed only when it can have changed', () => {
  it('leaves a fresh summary alone when the run changed nothing', async () => {
    await runIngestion(adapterWith({ skipped: 5 }), ps, '');
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([['inserted'], ['updated'], ['removed'], ['errors']] as const)('refreshes when %s is not zero', async (k) => {
    await runIngestion(adapterWith({ [k]: 1 }), ps, '');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes an old or missing summary even when nothing changed', async () => {
    fresh.mockResolvedValue(false);
    await runIngestion(adapterWith({}), ps, '');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  const streaming = (up: Partial<UpsertResult>, fail: boolean): SourceAdapter & StreamingAdapter => ({
    ...adapterWith(up),
    fetchStream: async (_ps, onBatch) => {
      await onBatch([{ sub_id: '1' }]);
      if (fail) throw new Error('lost');
      return { records: [], totalExpected: 1, totalFetched: 1 };
    },
  });

  it('counts the rows of a streamed run', async () => {
    await runIngestion(streaming({ inserted: 1 }, false), ps, '');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes when a run fails after saving rows, because the next run will see them as present', async () => {
    await expect(runIngestion(streaming({ inserted: 1 }, true), ps, '')).rejects.toThrow('lost');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('refreshes when the upsert itself throws, because its first rows may be saved', async () => {
    const a = adapterWith({});
    a.upsert = async () => { throw new Error('prune failed'); };
    await expect(runIngestion(a, ps, '')).rejects.toThrow('prune failed');
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('does not refresh when a run fails before saving any row', async () => {
    await expect(runIngestion(streaming({}, true), ps, '')).rejects.toThrow('lost');
    expect(refresh).not.toHaveBeenCalled();
  });
});
