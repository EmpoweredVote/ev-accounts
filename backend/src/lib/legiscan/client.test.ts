import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => query(...a) } }));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

/** A fresh copy of the module, so the production flag starts unset in each test. */
async function client() {
  vi.resetModules();
  return import('./client.js');
}

/** Answer the gate with `take` rows, and the plain counter read with `used`. */
function db(take: unknown[], used = 0) {
  query.mockImplementation(async (sql: string) =>
    sql.includes('legiscan_take_query') ? { rows: take } : { rows: [{ queries: used }] });
}

beforeEach(() => {
  query.mockReset();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: true, json: async () => ({ status: 'OK' }) });
  delete process.env.LEGISCAN_DATASETS;
  // Never the real Mac cache: our-copy lookups (datasetQuery.ts ourCopyQuery) find nothing here.
  process.env.LEGISCAN_CACHE = '/nonexistent-legiscan-cache';
  delete process.env.LEGISCAN_LIVE;
});

describe('legiscanQuery: the CA_0459 gate', () => {
  it('reserves a RESEARCH query by default, before the call', async () => {
    db([{ queries: 5, research_queries: 1 }]);
    const { legiscanQuery } = await client();
    await legiscanQuery('k', 'getBill', { id: '1' });
    const take = query.mock.calls.find(([sql]) => String(sql).includes('legiscan_take_query'));
    expect(take?.[1]).toEqual([true]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(query.mock.invocationCallOrder[0]).toBeLessThan(fetchMock.mock.invocationCallOrder[0]);
  });

  it('spends the production budget after useProductionShare()', async () => {
    db([{ queries: 5, research_queries: 0 }]);
    const { legiscanQuery, useProductionShare } = await client();
    useProductionShare();
    await legiscanQuery('k', 'getBill', { id: '1' });
    expect(query.mock.calls.find(([sql]) => String(sql).includes('legiscan_take_query'))?.[1]).toEqual([false]);
  });

  it('refuses without calling when the research share is spent', async () => {
    db([], 2000);
    const { legiscanQuery } = await client();
    await expect(legiscanQuery('k', 'getBill', { id: '1' })).rejects.toThrow(/research share used up/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the "budget nearly exhausted" message at the overall cap (refresh.ts stops on it)', async () => {
    db([], 9900);
    const { legiscanQuery, useProductionShare } = await client();
    useProductionShare();
    await expect(legiscanQuery('k', 'getBill', { id: '1' })).rejects.toThrow(/budget nearly exhausted/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('spends nothing when reading datasets on disk', async () => {
    process.env.LEGISCAN_DATASETS = '/nonexistent';
    const { legiscanQuery } = await client();
    await legiscanQuery('k', 'getBill', { id: '1' }).catch(() => undefined);
    expect(query.mock.calls.some(([sql]) => String(sql).includes('legiscan_take_query'))).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
