import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.fn();
const legiscanQuery = vi.fn();
const isUnchanged = vi.fn();
const saveOrHold = vi.fn();
const lightZip = vi.fn();
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => query(...a) } }));
vi.mock('../legiscan/client.js', () => ({
  legiscanQuery: (...a: unknown[]) => legiscanQuery(...a),
  readQueriesThisMonth: async () => 1, MONTHLY_QUERY_CAP: 10000, useProductionShare: () => {},
}));
vi.mock('../legiscan/datasetSource.js', () => ({ getDatasetZip: async () => ({ zip: Buffer.from('PK zip bytes'), from: 'legiscan' }) }));
vi.mock('../legiscan/importer.js', () => ({
  VoteBuffer: class {}, isUnchanged: (...a: unknown[]) => isUnchanged(...a), markImported: vi.fn(),
}));
vi.mock('./federalBillsRefresh.js', () => ({ ensureSession: async () => 'session-uuid', loadBioguideMap: async () => new Map() }));
vi.mock('./lightZip.js', () => ({ LightZip: class { constructor(b: Buffer) { lightZip(b); } } }));
vi.mock('../legiscan/archive.js', async (orig) => ({
  ...(await orig<typeof import('../legiscan/archive.js')>()),
  saveOrHold: (...a: unknown[]) => saveOrHold(...a),
}));

const { runFederalVotesRefresh } = await import('./federalVotesRefresh.js');

const logged = () => {
  const calls = query.mock.calls.filter(([sql]) => String(sql).includes('ops.job_run_log'));
  expect(calls).toHaveLength(1);
  const [sql, [isOk, metrics]] = calls[0] as [string, [boolean, string]];
  expect(sql).toMatch(/VALUES \('federal-votes'/);
  return { ok: isOk, metrics: JSON.parse(metrics) };
};

describe('runFederalVotesRefresh writes one ops.job_run_log row per run (job-health rule (k))', () => {
  beforeEach(() => {
    query.mockReset().mockResolvedValue({ rows: [] });
    legiscanQuery.mockReset().mockResolvedValue({
      datasetlist: [{ session_id: 2199, session_name: '119th Congress', special: 0, dataset_hash: '3c8e5cb2cd0a', access_key: 'k' }],
    });
    isUnchanged.mockReset().mockResolvedValue(false);
    saveOrHold.mockReset();
    lightZip.mockReset().mockImplementation(() => { throw new Error('bad zip'); });
    process.env.LEGISCAN_API_KEY = 'test';
    process.env.FEDERAL_CONGRESS = '119';
    delete process.env.FEDERAL_VOTES_DRY_RUN;
  });

  it('a refused save is logged by dataset even when the run then fails, and the run still throws', async () => {
    saveOrHold.mockResolvedValue('failed');
    await expect(runFederalVotesRefresh()).rejects.toThrow(/bad zip/);
    const r = logged();
    expect(r.ok).toBe(false);
    expect(r.metrics).toMatchObject({ congress: 119, archive_saved: 0, archive_failed: 1, archive_failed_datasets: ['US 2199'] });
    expect(r.metrics.error).toMatch(/bad zip/);
  });

  it('a refused save that was held is logged as held, not failed', async () => {
    saveOrHold.mockResolvedValue('held');
    await expect(runFederalVotesRefresh()).rejects.toThrow(/bad zip/);
    expect(logged().metrics).toMatchObject({ archive_held: ['US 2199'], archive_failed: 0, archive_failed_datasets: [] });
    expect(saveOrHold.mock.calls[0][0]).toBe('US');
  });

  it('an unchanged week logs a row with nothing downloaded and nothing failed', async () => {
    isUnchanged.mockResolvedValue(true);
    await runFederalVotesRefresh();
    const r = logged();
    expect(r.ok).toBe(true);
    expect(r.metrics).toMatchObject({ skipped_unchanged: true, archive_saved: 0, archive_failed: 0, archive_failed_datasets: [] });
    expect(saveOrHold).not.toHaveBeenCalled();
  });

  it('a dry run writes no row', async () => {
    isUnchanged.mockResolvedValue(true);
    process.env.FEDERAL_VOTES_DRY_RUN = '1';
    await runFederalVotesRefresh();
    expect(query.mock.calls.filter(([sql]) => String(sql).includes('ops.job_run_log'))).toEqual([]);
  });

  it('a run-log write that fails does not hide the run\'s own result', async () => {
    isUnchanged.mockResolvedValue(true);
    query.mockRejectedValue(new Error('db down'));
    await expect(runFederalVotesRefresh()).resolves.toMatchObject({ skippedUnchanged: true });
  });
});
