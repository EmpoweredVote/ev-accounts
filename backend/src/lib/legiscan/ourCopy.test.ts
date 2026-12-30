/**
 * Our copy first (Chris, 2026-12-17): legiscanQuery answers from the datasets we hold before spending a query.
 * Controls: a lookup our copy cannot answer does reach LegiScan, and LEGISCAN_LIVE=1 does too, so a pass below is
 * the copy answering, not a broken fetch.
 */
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

const poolQuery = vi.fn();
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => poolQuery(...a) } }));
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

/** A cache holding UT 2214 (bill 9001, roll call 7001, two people) and UT 2137 (bill 9001 too, an older copy). */
function fixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'legiscan-ours-'));
  const put = (sid: number, folder: string, sub: string, name: string, body: unknown) => {
    const dir = join(root, `UT-${sid}`, 'UT', folder, sub);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, name), JSON.stringify(body));
  };
  for (const [sid, folder, title] of [[2214, '2026_General', 'new'], [2137, '2025_General', 'old']] as const) {
    put(sid, folder, 'bill', 'HB1.json', { bill: { bill_id: 9001, bill_number: 'HB1', title, change_hash: title, session: { session_id: sid } } });
  }
  put(2214, '2026_General', 'vote', '7001.json', { roll_call: { roll_call_id: 7001, yea: 60 } });
  put(2214, '2026_General', 'people', 'a.json', { person: { people_id: 1, name: 'A' } });
  put(2214, '2026_General', 'people', 'b.json', { person: { people_id: 2, name: 'B' } });
  return root;
}
const ROOT = fixture();

async function client() {
  vi.resetModules();
  return import('./client.js');
}

beforeEach(() => {
  poolQuery.mockReset().mockImplementation(async (sql: string) =>
    sql.includes('legislative_bills') ? { rows: [{ external_id: '2214' }] } : { rows: [{ queries: 5, research_queries: 1 }] });
  fetchMock.mockReset().mockResolvedValue({ ok: true, json: async () => ({ status: 'OK', live: true }) });
  delete process.env.LEGISCAN_DATASETS;
  delete process.env.LEGISCAN_LIVE;
  process.env.LEGISCAN_CACHE = ROOT;
});
afterAll(() => { delete process.env.LEGISCAN_CACHE; });

const spent = () => poolQuery.mock.calls.some(([sql]) => String(sql).includes('legiscan_take_query'));

describe('legiscanQuery reads our copy first', () => {
  it('a roll call we hold: read from our copy, no query spent, no call', async () => {
    const { legiscanQuery } = await client();
    expect((await legiscanQuery('k', 'getRollCall', { id: '7001' })).roll_call.yea).toBe(60);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(spent()).toBe(false);
  });

  it('a session member list we hold: from our copy', async () => {
    const { legiscanQuery } = await client();
    const r = await legiscanQuery('k', 'getSessionPeople', { id: '2214' });
    expect(r.sessionpeople.people.map((p: { people_id: number }) => p.people_id)).toEqual([1, 2]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('a bill: our database names its session, and that dataset is read (not the older copy elsewhere)', async () => {
    const { legiscanQuery } = await client();
    expect((await legiscanQuery('k', 'getBill', { id: '9001' })).bill.title).toBe('new');
    const lookup = poolQuery.mock.calls.find(([sql]) => String(sql).includes('legislative_bills'));
    expect(lookup?.[1]).toEqual(['legiscan-9001']);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('control: a bill our database does not hold is asked of LegiScan, counted', async () => {
    poolQuery.mockImplementation(async (sql: string) =>
      sql.includes('legislative_bills') ? { rows: [] } : { rows: [{ queries: 5, research_queries: 1 }] });
    const { legiscanQuery } = await client();
    expect((await legiscanQuery('k', 'getBill', { id: '9001' })).live).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(spent()).toBe(true);
  });

  it('control: a roll call or session we do not hold is asked of LegiScan', async () => {
    const { legiscanQuery } = await client();
    expect((await legiscanQuery('k', 'getRollCall', { id: '7999' })).live).toBe(true);
    expect((await legiscanQuery('k', 'getSessionPeople', { id: '9999' })).live).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('control: LEGISCAN_LIVE=1 skips our copy', async () => {
    process.env.LEGISCAN_LIVE = '1';
    const { legiscanQuery } = await client();
    expect((await legiscanQuery('k', 'getRollCall', { id: '7001' })).live).toBe(true);
  });

  it('getDatasetList (how a change is noticed) and getSessionList are never answered from our copy', async () => {
    const { legiscanQuery } = await client();
    await legiscanQuery('k', 'getDatasetList', { state: 'UT' });
    await legiscanQuery('k', 'getSessionList', { state: 'UT' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe('a session we hold that is not on this computer', () => {
  // No storage in a test (vitest.config.ts), so the door must stop. The fault it guards: null here means "ask LegiScan".
  const held = async (op: string, id: string) => {
    const { legiscanQuery } = await client();
    await expect(legiscanQuery('k', op, { id })).rejects.toThrow(/STOP/);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(spent()).toBe(false);
  };
  it('a roll call, asked by its number alone, stops', async () => { await held('getRollCall', '1729151'); }); // MI-2183, by rollcalls.gz
  it('a member list stops', async () => { await held('getSessionPeople', '2183'); });
  it('a bill our database files under it stops', async () => {
    poolQuery.mockImplementation(async (sql: string) =>
      sql.includes('legislative_bills') ? { rows: [{ external_id: '2183' }] } : { rows: [{ queries: 5, research_queries: 1 }] });
    await held('getBill', '9001');
  });
  it('a made-up roll call number is never asked of LegiScan', async () => {
    const { legiscanQuery } = await client();
    await expect(legiscanQuery('k', 'getRollCall', { id: '99999999' })).rejects.toThrow(/Open States/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ourCopyRoot', () => {
  it('uses LEGISCAN_CACHE, none turns it off, and a folder that is not there throws', async () => {
    const { ourCopyRoot } = await import('./datasetQuery.js');
    expect(ourCopyRoot()).toBe(ROOT);
    process.env.LEGISCAN_CACHE = 'none';
    expect(ourCopyRoot()).toBe(null);
    process.env.LEGISCAN_CACHE = '/nonexistent-legiscan-cache';
    expect(() => ourCopyRoot()).toThrow(/No LegiScan call/);
  });

  it('without LEGISCAN_CACHE, finds <workspace>/.planning/research/legiscan-cache/datasets above the working folder', async () => {
    delete process.env.LEGISCAN_CACHE;
    const ws = mkdtempSync(join(tmpdir(), 'ws-'));
    const cache = join(ws, '.planning', 'research', 'legiscan-cache', 'datasets');
    mkdirSync(join(cache, '..'), { recursive: true }); // the datasets folder itself is gone
    mkdirSync(join(ws, 'ev-accounts', 'backend'), { recursive: true });
    const { ourCopyRoot } = await import('./datasetQuery.js');
    expect(ourCopyRoot(join(ws, 'ev-accounts', 'backend'))).toBe(cache);
  });
});
