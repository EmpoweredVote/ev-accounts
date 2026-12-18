/**
 * The CA_0753 gate: no getDataset call is made for a session_id + dataset_hash LegiScan has sent us before.
 * Controls: a fresh pair goes through (so the refusals below are the gate, not a broken fetch), and the claim is
 * asked BEFORE the query is reserved and the call made.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const poolQuery = vi.fn();
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => poolQuery(...a) } }));
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

async function client() {
  vi.resetModules();
  return import('./client.js');
}

const ds = { session_id: 2252, dataset_hash: '6f8a4bb495681282ad830474dd16e520', access_key: 'ak' };
const zipBody = (text: string) => ({
  ok: true,
  body: (async function* () { yield Buffer.from(text); })(),
});
/** A claim db that answers the claim with `claimed` (or throws), and records every statement. */
function claimDb(claimed: boolean | Error) {
  const calls: string[] = [];
  return {
    calls,
    query: vi.fn(async (sql: string, _params?: unknown[]) => {
      calls.push(sql);
      if (sql.includes('legiscan_claim_dataset')) {
        if (claimed instanceof Error) throw claimed;
        return { rows: [{ ok: claimed }] };
      }
      return { rows: [] };
    }),
  };
}

beforeEach(() => {
  poolQuery.mockReset().mockResolvedValue({ rows: [{ queries: 5, research_queries: 1 }] });
  fetchMock.mockReset();
  delete process.env.LEGISCAN_DATASETS;
  // Never the real Mac cache: our-copy lookups (datasetQuery.ts ourCopyQuery) find nothing here.
  process.env.LEGISCAN_CACHE = '/nonexistent-legiscan-cache';
  delete process.env.LEGISCAN_LIVE;
});

describe('legiscanDatasetZip claims the version first (CA_0753)', () => {
  it('control: a version never sent is claimed, downloaded, and stamped received', async () => {
    fetchMock.mockResolvedValue(zipBody(`{"status":"OK","dataset":{"zip":"${Buffer.from('PKzip').toString('base64')}"}}`));
    const db = claimDb(true);
    const { legiscanDatasetZip } = await client();
    const zip = await legiscanDatasetZip('k', ds, { state: 'OR', caller: 'test', db });
    expect(zip.toString()).toBe('PKzip');
    expect(db.query.mock.calls[0]).toEqual(['SELECT ops.legiscan_claim_dataset($1, $2, $3, $4) AS ok', [2252, ds.dataset_hash, 'OR', 'test']]);
    expect(db.calls.some((s) => s.includes('legiscan_mark_received'))).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // The claim comes before the query is reserved, and both before the call.
    const take = poolQuery.mock.invocationCallOrder[0];
    expect(db.query.mock.invocationCallOrder[0]).toBeLessThan(take);
    expect(take).toBeLessThan(fetchMock.mock.invocationCallOrder[0]);
  });

  it('a version the ledger holds is refused as a repeat: no query reserved, no call made', async () => {
    const { legiscanDatasetZip, DatasetRefused } = await client();
    const err = await legiscanDatasetZip('k', ds, { state: 'OR', caller: 'test', db: claimDb(false) }).catch((e) => e);
    expect(err).toBeInstanceOf(DatasetRefused);
    expect(err.kind).toBe('repeat');
    expect(err.sessionId).toBe(2252);
    expect(poolQuery).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a ledger that cannot be read fails closed: no call made', async () => {
    const { legiscanDatasetZip } = await client();
    const err = await legiscanDatasetZip('k', ds, { caller: 'test', db: claimDb(new Error('function does not exist')) }).catch((e) => e);
    expect(err.kind).toBe('gate');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("LegiScan's suspension reply (2026-12-17, verbatim start) is a 'legiscan' refusal, not a plain error", async () => {
    fetchMock.mockResolvedValue(zipBody('{"status":"ERROR","alert":{"message":"Your access to datasets has been suspended because of ' +
      'excessive downloads of unchanged datasets, same session_id + dataset_hash."}}'));
    const { legiscanDatasetZip } = await client();
    const db = claimDb(true);
    const err = await legiscanDatasetZip('k', ds, { caller: 'test', db }).catch((e) => e);
    expect(err.name).toBe('DatasetRefused');
    expect(err.kind).toBe('legiscan');
    // LegiScan sent nothing: the pair is marked refused, so it can be claimed again later (CA_0754); never received.
    expect(db.query.mock.calls.find(([sql]) => sql.includes('legiscan_mark_refused'))?.[1]).toEqual([2252, ds.dataset_hash]);
    expect(db.calls.some((sql) => sql.includes('legiscan_mark_received'))).toBe(false);

    // After one suspension reply, the same process asks for nothing more: no claim, no query, no call.
    const other = { ...ds, session_id: 2253 };
    const db2 = claimDb(true);
    const before = fetchMock.mock.calls.length;
    const err2 = await legiscanDatasetZip('k', other, { caller: 'test', db: db2 }).catch((e) => e);
    expect(err2.kind).toBe('legiscan');
    expect(err2.message).toMatch(/not asked/);
    expect(db2.query).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it('a plain failure (not a suspension) neither marks the pair refused nor stops later downloads', async () => {
    fetchMock.mockResolvedValueOnce(zipBody('{"status":"ERROR","alert":{"message":"Unknown session"}}'));
    const { legiscanDatasetZip } = await client();
    const db = claimDb(true);
    await expect(legiscanDatasetZip('k', ds, { caller: 'test', db })).rejects.toThrow();
    expect(db.calls.some((sql) => sql.includes('legiscan_mark_refused'))).toBe(false);
    fetchMock.mockResolvedValueOnce(zipBody(`{"status":"OK","dataset":{"zip":"${Buffer.from('PKzip').toString('base64')}"}}`));
    expect((await legiscanDatasetZip('k', { ...ds, session_id: 2253 }, { caller: 'test', db: claimDb(true) })).toString()).toBe('PKzip');
  });

  it('legiscanQuery refuses getDataset outright, before any query or call', async () => {
    const { legiscanQuery } = await client();
    await expect(legiscanQuery('k', 'getDataset', { id: '2252', access_key: 'ak' })).rejects.toThrow(/refuses getDataset/);
    expect(poolQuery).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('getDatasetZip reads our copy first (datasetSource.ts)', () => {
  const PK = Buffer.from('PK\x03\x04rest');
  async function source() {
    vi.resetModules();
    return import('./datasetSource.js');
  }
  const holdDb = (zip?: Buffer) => ({ query: vi.fn(async () => ({ rows: zip ? [{ zip }] : [] })) });

  it('the bucket copy wins: no hold read, no download', async () => {
    const download = vi.fn();
    const db = holdDb();
    const readBucket = vi.fn(async () => PK);
    const { getDatasetZip } = await source();
    const r = await getDatasetZip('k', 'OR', ds, { caller: 't', deps: { readBucket, db, download } });
    expect(r).toEqual({ zip: PK, from: 'bucket' });
    expect(readBucket).toHaveBeenCalledWith('OR/2252/6f8a4bb495681282ad830474dd16e520.zip');
    expect(db.query).not.toHaveBeenCalled();
    expect(download).not.toHaveBeenCalled();
  });

  it('then the hold: no download', async () => {
    const download = vi.fn();
    const { getDatasetZip } = await source();
    const r = await getDatasetZip('k', 'OR', ds, { caller: 't', deps: { readBucket: async () => null, db: holdDb(PK), download } });
    expect(r.from).toBe('hold');
    expect(download).not.toHaveBeenCalled();
  });

  it('LegiScan only when neither has it, through the claimed download, with the caller and state', async () => {
    const download = vi.fn(async () => PK);
    const db = holdDb();
    const { getDatasetZip } = await source();
    const r = await getDatasetZip('k', 'OR', ds, { caller: 'legiscan-job', deps: { readBucket: async () => null, db, download } });
    expect(r.from).toBe('legiscan');
    expect(download).toHaveBeenCalledWith('k', ds, { state: 'OR', caller: 'legiscan-job', db });
  });

  it('a bucket answer that is not a ZIP (an error page) is ignored, never used as the dataset', async () => {
    const download = vi.fn(async () => PK);
    const { getDatasetZip } = await source();
    const r = await getDatasetZip('k', 'OR', ds, { caller: 't', deps: { readBucket: async () => Buffer.from('{"error":"x"}'), db: holdDb(), download } });
    expect(r.from).toBe('legiscan');
  });
});
