/**
 * addOnlyImport.test.ts — the weekly job's add-only mode end to end, with LegiScan and the database faked
 * (ADR 0010 § 3a item 5, bill-history task 49). What it pins:
 *   - a merged session writes only the roll calls addOnly.ts decides `write`, insert-only (ON CONFLICT DO NOTHING),
 *     and writes no bill, status, subject or summary;
 *   - a carry-over repeat stays out of an add-only write (carryOver.ts, task 46);
 *   - a dry run writes nothing;
 *   - in the same run, a LegiScan-only session still goes the old way (bills refreshed, votes upserted);
 *   - a session in handedToOpenStates is skipped even if it is also listed as merged.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdmZip from 'adm-zip';

type Q = { sql: string; params: unknown[] };
const writes: Q[] = [];
const state = vi.hoisted(() => ({ stored: [] as unknown[], lsBills: [] as unknown[], existing: [] as unknown[] }));
const queryMock = vi.hoisted(() => vi.fn());
vi.mock('../db.js', () => ({ pool: { query: (...a: unknown[]) => queryMock(...a) } }));
const legiscanQuery = vi.hoisted(() => vi.fn());
vi.mock('./client.js', () => ({ legiscanQuery: (...a: unknown[]) => legiscanQuery(...a) }));
// Downloads go through datasetSource.ts (CA_0753); here it hands the getDataset call to the same fake.
vi.mock('./datasetSource.js', () => ({
  getDatasetZip: async (k: string, _st: string, ds: { session_id: number }) =>
    ({ zip: Buffer.from((await legiscanQuery(k, 'getDataset', { id: String(ds.session_id) })).dataset.zip, 'base64'), from: 'legiscan' }),
}));
vi.mock('./archive.js', async (orig) => ({ ...(await orig<typeof import('./archive.js')>()), saveOrHold: async () => 'skipped-dry-run' }));

const { importAddOnly, importState, emptyAddOnlyTally, STORED_ROLL_CALLS_SQL } = await import('./importer.js');

function router(sql: string, params: unknown[] = []) {
  if (sql.includes('legislative_politician_id_map')) return { rows: [{ id_value: '1', politician_id: 'pol-1' }, { id_value: '2', politician_id: 'pol-2' }] };
  if (/^\s*SELECT dataset_hash/.test(sql)) return { rows: [] };
  if (sql.includes('FROM essentials.legislative_sessions')) return { rows: [{ id: `sess-${params[1]}` }] };
  if (sql === STORED_ROLL_CALLS_SQL) return { rows: state.stored };
  if (sql.includes("WHERE session_id = $1 AND source = 'legiscan'")) return { rows: state.lsBills };
  if (sql.includes('SELECT external_id, id, raw_status')) return { rows: state.existing };
  if (/^\s*SELECT/.test(sql)) return { rows: [] };
  writes.push({ sql, params });
  return { rows: [], rowCount: 0 };
}

const vote = (id: number, over: Record<string, unknown> = {}) => ({
  roll_call_id: id, date: '2026-02-10', desc: 'House Judiciary: Do pass', passed: 1, yea: 7, nay: 2,
  votes: [{ people_id: 1, vote_text: 'Yea' }, { people_id: 2, vote_text: 'Nay' }, { people_id: 3, vote_text: 'Yea' }], ...over,
});
function zipOf(folder: string, bills: Array<{ id: number; number: string; votes: number[] }>, rcs: Array<Record<string, unknown>>): string {
  const z = new AdmZip();
  for (const b of bills) z.addFile(`${folder}/bill/${b.id}.json`, Buffer.from(JSON.stringify({ bill: { bill_id: b.id, bill_number: b.number, status: 4, title: 't', votes: b.votes.map((roll_call_id) => ({ roll_call_id })) } })));
  for (const r of rcs) z.addFile(`${folder}/vote/${r.roll_call_id}.json`, Buffer.from(JSON.stringify({ roll_call: r })));
  return z.toBuffer().toString('base64');
}

// UT 2026 (merged): rc 1 is a committee vote no other source holds (write), rc 2 is held by Open States (refuse).
const merged = zipOf('UT/2026', [{ id: 10, number: 'HB10', votes: [1, 2] }], [vote(1), vote(2, { desc: 'House Floor: Third reading', yea: 60, nay: 10 })]);
// UT 2025 (LegiScan-only): rc 3.
const lsOnly = zipOf('UT/2025', [{ id: 20, number: 'HB20', votes: [3] }], [vote(3, { date: '2025-02-10' })]);

beforeEach(() => {
  writes.length = 0;
  queryMock.mockReset().mockImplementation(async (sql: string, params: unknown[]) => router(sql, params));
  state.lsBills = [{ external_id: 'legiscan-10', id: 'bill-10' }];
  // ocd-vote/x has rc 2's bill, date and totals; ocd-vote/y is 10 days later (too far to matter).
  state.stored = [{ external_vote_id: 'ocd-vote/x', source: 'openstates', number: 'HB 10', date: '2026-02-10', yea: 60, nay: 10, question: 'Third reading' },
    { external_vote_id: 'ocd-vote/y', source: 'openstates', number: 'HB 10', date: '2026-02-20', yea: 61, nay: 9, question: 'Concur' }];
  state.existing = [{ external_id: 'legiscan-20', id: 'bill-20', raw_status: '1', no_summary: false }];
  legiscanQuery.mockReset().mockImplementation(async (_k: string, op: string, p: Record<string, string>) => {
    if (op === 'getDatasetList') return { datasetlist: [
      { session_id: 2214, year_start: 2026, special: 0, dataset_hash: 'aaaaaaaa', access_key: 'k' },
      { session_id: 2137, year_start: 2025, special: 0, dataset_hash: 'bbbbbbbb', access_key: 'k' }] };
    if (op === 'getSessionPeople') return { sessionpeople: { people: [{ people_id: 1, name: 'A' }, { people_id: 2, name: 'B' }] } };
    if (op === 'getDataset') return { dataset: { zip: p.id === '2214' ? merged : lsOnly } };
    throw new Error(`unexpected ${op}`);
  });
});

const voteInserts = () => writes.filter((w) => w.sql.includes('INSERT INTO essentials.legislative_votes'));
const rollCallsIn = (w: Q) => new Set(w.params.filter((p) => typeof p === 'string' && p.startsWith('legiscan-')));

describe('importState: a merged session goes add-only, a LegiScan-only one the old way', () => {
  it('merged: writes only rc 1, insert-only, and touches no bill; LegiScan-only: upserts and refreshes the bill', async () => {
    const r = await importState('k', 'UT', { mergedSessions: new Set([2214]), handedToOpenStates: new Set() });
    expect(r.errors).toEqual([]);
    const ins = voteInserts();
    expect(ins).toHaveLength(2);
    const [addOnly, old] = ins;
    expect(addOnly.sql).toMatch(/ON CONFLICT \(politician_id, bill_id, session_id, external_vote_id\) DO NOTHING/);
    expect(addOnly.sql).not.toMatch(/DO UPDATE/);
    expect([...rollCallsIn(addOnly)]).toEqual(['legiscan-1']);
    expect(addOnly.params.filter((p) => p === 'pol-1' || p === 'pol-2')).toEqual(['pol-1', 'pol-2']); // people 3 has no bridge
    expect(old.sql).toMatch(/DO UPDATE SET/);
    expect([...rollCallsIn(old)]).toEqual(['legiscan-3']);
    // No bill row of the merged session is inserted or updated; the LegiScan-only bill gets its status refresh.
    const billWrites = writes.filter((w) => /legislative_bills/.test(w.sql));
    expect(billWrites.filter((w) => w.params.includes('bill-10'))).toEqual([]);
    expect(billWrites.some((w) => w.params.includes('bill-20'))).toBe(true);
    expect(r.addOnly).toMatchObject({ sessions: 1, rollCallsWritten: 1, votes: 2, refused: { os_same_key: 1 }, writtenList: ['UT 2214 legiscan-1'] });
    // Both sessions are marked imported (the next unchanged week skips them).
    expect(writes.filter((w) => w.sql.includes('legiscan_dataset_state')).map((w) => w.params[0])).toEqual([2214, 2137]);
  });

  it('a session in handedToOpenStates is skipped even if it is listed as merged', async () => {
    await importState('k', 'UT', { mergedSessions: new Set([2214]), handedToOpenStates: new Set([2214]) });
    expect(legiscanQuery.mock.calls.filter((c) => c[1] === 'getDataset').map((c) => c[2].id)).toEqual(['2137']);
  });

  it('without mergedSessions a session is loaded the old way (the contract importState had before task 49)', async () => {
    state.existing = [{ external_id: 'legiscan-10', id: 'bill-10', raw_status: '1', no_summary: false }];
    await importState('k', 'UT', { sessions: ['current'] });
    const [ins] = voteInserts();
    expect(ins.sql).toMatch(/DO UPDATE SET/);
    expect([...rollCallsIn(ins)].sort()).toEqual(['legiscan-1', 'legiscan-2']);
  });
});

describe('importAddOnly', () => {
  const reader = () => {
    const bills = new Map([[10, { bill_id: 10, bill_number: 'HB10', votes: [{ roll_call_id: 1 }, { roll_call_id: 2 }] }]]);
    const rcs = new Map([[1, vote(1)], [2, vote(2, { desc: 'House Floor: Third reading', yea: 60, nay: 10 })]]);
    return { billIds: [10], readBills: (ids: number[]) => new Map(ids.map((i) => [i, bills.get(i)])), readRollCall: (id: number) => rcs.get(id) };
  };
  const bridge = new Map([[1, 'pol-1'], [2, 'pol-2']]);

  it('a dry run decides the same and writes nothing', async () => {
    const tally = emptyAddOnlyTally();
    const r = await importAddOnly(reader(), 'sess-2214', 'UT', 2214, bridge, true, undefined, tally);
    expect(r.votes).toBe(2);
    expect([...r.decisions.write]).toEqual([1]);
    expect(writes).toEqual([]);
  });

  it('control: a carry-over repeat stays out of an add-only write', async () => {
    const { heldKeys } = await import('./carryOver.js');
    // pol-1 already holds rc 1's vote in the previous session (same bill, date, chamber, totals); the roll call is dated
    // the year before the session began, so it is a repeat for pol-1 and only pol-2's row is written.
    const r1 = vote(1, { date: '2025-02-10' });
    const rd = { ...reader(), readRollCall: (id: number) => (id === 1 ? r1 : reader().readRollCall(id)) };
    const filter = { sessionStartYear: 2026, held: heldKeys([{ politician_id: 'pol-1', number: 'HB10', date: '2025-02-10', question: 'House Judiciary: Do pass', yea: 7, nay: 2 }]) };
    const r = await importAddOnly(rd, 'sess-2214', 'UT', 2214, bridge, false, filter, emptyAddOnlyTally());
    expect(r.carryRepeatsSkipped).toBe(1);
    expect(r.votes).toBe(1);
    const [ins] = voteInserts();
    expect(ins.params.filter((p) => p === 'pol-1' || p === 'pol-2')).toEqual(['pol-2']);
  });

  it('a session whose every roll call is held or Open States\'s writes nothing and counts each refusal', async () => {
    state.stored = [...state.stored, { external_vote_id: 'legiscan-1', source: 'legiscan', number: 'HB10', date: '2026-02-10', yea: 7, nay: 2, question: 'House Judiciary: Do pass' }];
    const tally = emptyAddOnlyTally();
    const r = await importAddOnly(reader(), 'sess-2214', 'UT', 2214, bridge, false, undefined, tally);
    expect(r.votes).toBe(0);
    expect(voteInserts()).toEqual([]);
    expect(tally).toMatchObject({ sessions: 1, rollCallsWritten: 0, votes: 0, refused: { held: 1, os_same_key: 1 }, refusedList: [] });
  });

  it('lists a refusal worth a look (os_near) in the tally', async () => {
    state.stored = [{ external_vote_id: 'ocd-vote/z', source: 'openstates', number: 'HB 10', date: '2026-02-11', yea: 5, nay: 4, question: 'Amend' }];
    const tally = emptyAddOnlyTally();
    await importAddOnly(reader(), 'sess-2214', 'UT', 2214, bridge, true, undefined, tally);
    expect(tally.refusedList).toEqual(['UT 2214 legiscan-1 os_near ocd-vote/z', 'UT 2214 legiscan-2 os_near ocd-vote/z']);
  });
});

describe('importState: an add-only failure stays inside its session', () => {
  it('a merged session that throws is reported as an error, is not marked imported, and the other session still loads', async () => {
    queryMock.mockImplementation(async (sql: string, params: unknown[]) => {
      if (sql === STORED_ROLL_CALLS_SQL) throw new Error('permission denied for table legislative_votes'); // not a transient error (query() would retry one)
      return router(sql, params);
    });
    const r = await importState('k', 'UT', { mergedSessions: new Set([2214]), handedToOpenStates: new Set() });
    expect(r.errors).toEqual(['UT 2214 add-only: permission denied for table legislative_votes']);
    expect(writes.filter((w) => w.sql.includes('legiscan_dataset_state')).map((w) => w.params[0])).toEqual([2137]);
    expect(voteInserts().map((w) => [...rollCallsIn(w)])).toEqual([['legiscan-3']]);
  });
});
