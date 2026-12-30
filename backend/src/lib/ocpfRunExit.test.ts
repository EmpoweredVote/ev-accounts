import { vi, describe, it, expect, beforeEach } from 'vitest';

// runAdapterForAll('ocpf') reads its sources from the pool, runs each through runIngestion, records
// each failure, and then decides whether the job fails. src/jobs/run.ts turns a rejection into exit 1.
const poolQueryMock = vi.hoisted(() => vi.fn());
const runIngestionMock = vi.hoisted(() => vi.fn());

vi.mock('./env.js', () => ({ env: { DATABASE_URL: 'postgres://test' } }));
vi.mock('./db.js', () => ({ pool: { query: (...a: unknown[]) => poolQueryMock(...a) } }));
vi.mock('./adapters/runIngestion.js', () => ({
  runIngestion: (...a: unknown[]) => runIngestionMock(...a),
}));

const SOURCES = Array.from({ length: 20 }, (_, i) => ({ id: `src-${i}`, external_id: String(15000 + i) }));

function failFirst(n: number) {
  let call = 0;
  runIngestionMock.mockImplementation(async () => {
    if (call++ < n) throw new Error(`[ocpfAdapter] HTTP 429 for cpfId=${15000 + call - 1} window=…–12/31/1994: slow down`);
  });
}

beforeEach(() => {
  vi.resetModules();
  runIngestionMock.mockReset();
  poolQueryMock.mockReset().mockImplementation(async (sql: string) =>
    /FROM transparent_motivations\.politician_sources/.test(sql) ? { rows: SOURCES } : { rows: [], rowCount: 1 });
});

describe("runAdapterForAll('ocpf') — the job fails when more than half the sources fail", () => {
  it('rejects when 11 of 20 sources fail, after every source has had its turn', async () => {
    failFirst(11);
    const { runAdapterForAll } = await import('./campaignFinanceScheduler.js');
    await expect(runAdapterForAll('ocpf')).rejects.toThrow(/11 of 20 source.*more than half/);
    expect(runIngestionMock).toHaveBeenCalledTimes(20);
  });

  it('resolves when exactly half fail, and when none do', async () => {
    failFirst(10);
    let { runAdapterForAll } = await import('./campaignFinanceScheduler.js');
    await expect(runAdapterForAll('ocpf')).resolves.toBeUndefined();

    vi.resetModules();
    runIngestionMock.mockReset().mockResolvedValue(undefined);
    ({ runAdapterForAll } = await import('./campaignFinanceScheduler.js'));
    await expect(runAdapterForAll('ocpf')).resolves.toBeUndefined();
  });

  it('records each failure with errors >= 1 and the labelled reason, for that source only', async () => {
    failFirst(1);
    const { runAdapterForAll } = await import('./campaignFinanceScheduler.js');
    await runAdapterForAll('ocpf');
    const failureUpdates = poolQueryMock.mock.calls.filter(([sql]) =>
      /UPDATE transparent_motivations\.ingestion_runs/.test(sql as string));
    expect(failureUpdates).toHaveLength(1);
    const [sql, params] = failureUpdates[0] as [string, unknown[]];
    expect(sql).toMatch(/errors\s+= GREATEST\(COALESCE\(errors, 0\), 1\)/);
    expect(params.slice(0, 3)).toEqual([
      '[ocpfAdapter] HTTP 429 for cpfId=15000 window=…–12/31/1994: slow down', 'src-0', 'all',
    ]);
  });
});
