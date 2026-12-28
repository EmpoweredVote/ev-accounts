/**
 * weeklyGuard.test.ts — the weekly LegiScan job reads legiscan-corrections.tsv and roll-call-copies.tsv (follow-ups run 2,
 * Chris's decision 2). What it pins:
 *   - the guard itself: wrong_bill and listed copies refused, member/tally/date corrections applied, wrong_person left out,
 *     a stale row still refuses and is listed;
 *   - the job, a LegiScan-held session (the upsert path): a wrong_bill roll call and a listed copy are never written, a
 *     corrected member gets the official position and tally;
 *   - the job, a merged session (add-only): a wrong_bill roll call is refused as `wrong_bill`;
 *   - the real files: every member, tally, wrong_bill and copy row of the sessions the job owns, fed LegiScan's own values,
 *     comes out as the record (CA_0662 NC, CA_0663 MS, CA_0667 VA, CA_0671 ID; ND 69, AK 34, TX 88R/89R deletes).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdmZip from 'adm-zip';
import { parseCorrections, type Correction } from './diskHistory.js';
import { parseCopies, loadCopies } from '../openstates/rollCallCopies.js';
import { loadCrosswalk } from '../openstates/crosswalk.js';
import { WeeklyGuard, loadLegiscanCorrections } from './weeklyGuard.js';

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

const { importState, importAddOnly, emptyAddOnlyTally, queueRollCall, VoteBuffer, STORED_ROLL_CALLS_SQL } = await import('./importer.js');

const HEADER = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
const URL = 'https://example.gov/record';
const corr = (rows: string[]): Correction[] => parseCorrections([HEADER, ...rows].join('\n'));
const COPIES_HEADER = 'state\tsource\tsession\tcopy_id\tkept_id\tdecision\tevidence\tchecked\tnote';

// Session 2214 (UT): rc 1 is filed under HB10 but is another bill's vote; rc 2 is a listed copy of rc 3;
// rc 3 is right except member 2 (LegiScan Nay, record Yea) and the tally (record 8-1).
const FILE = corr([
  `wrong_bill\t2214\t1\tHB10\t2026-02-10\t\t\t\t\t\t\t\t${URL}`,
  `member\t2214\t3\tHB10\t2026-02-10\t2\tB\tNay\tYea\tYea\t\t\t${URL}`,
  `tally\t2214\t3\tHB10\t2026-02-10\t\t\t\t\t\t8\t1\t${URL}`,
  `wrong_person\t2214\t4\tHB10\t2026-02-11\t1\tA\tYea\t\t\t\t\t${URL}`,
  `date\t2214\t5\tHB10\t2026-02-12\t\t\t\t\t\t\t\t${URL}`,
  `not_a_bill\t2214\t\tHB99\t\t\t\t\t\t\t\t\t${URL}`,
  `member\t9999\t3\tHB10\t2026-02-10\t1\tA\tYea\tNay\tNay\t\t\t${URL}`, // another session: never applied here
]);
const COPIES = parseCopies([COPIES_HEADER, `UT\tlegiscan\t2214\tlegiscan-2\tlegiscan-3\tcopy\t${URL}\t2026-12-09\t`].join('\n'));

const vote = (id: number, over: Record<string, unknown> = {}) => ({
  roll_call_id: id, date: '2026-02-10', desc: 'House Floor: Third reading', passed: 1, yea: 7, nay: 2,
  votes: [{ people_id: 1, vote_text: 'Yea' }, { people_id: 2, vote_text: 'Nay' }], ...over,
});

describe('WeeklyGuard', () => {
  const g = () => new WeeklyGuard('UT', 2214, FILE, COPIES);
  it('refuses a wrong_bill roll call and a listed copy, and nothing else', () => {
    const guard = g();
    expect(guard.knownBad(vote(1), 'HB10')).toBe('wrong_bill');
    expect(guard.knownBad(vote(2), 'HB10')).toBe('listed_copy');
    expect(guard.knownBad(vote(3), 'HB10')).toBeNull();
    expect(guard.knownBad(vote(1), 'HB10')).toBe('wrong_bill'); // asked twice, counted once
    expect(guard.tally).toMatchObject({ wrongBill: 1, listedCopy: 1, stale: [] });
  });
  it('a stale wrong_bill row (the dataset moved the roll call) still refuses, and is listed', () => {
    const guard = g();
    expect(guard.knownBad(vote(1), 'HB11')).toBe('wrong_bill');
    expect(guard.tally.stale).toEqual(['UT 2214 wrong_bill 1: the dataset files it under HB11 on 2026-02-10, the file says HB10 on 2026-02-10; still left out']);
  });
  it('a member row writes the official value; a wrong_person row writes nothing for that member', () => {
    const guard = g();
    expect(guard.memberVote(3, 2, 'Nay')).toBe('Yea');
    expect(guard.memberVote(3, 1, 'Yea')).toBe('Yea'); // not listed
    expect(guard.memberVote(4, 1, 'Yea')).toBeNull();
    expect(guard.tally).toMatchObject({ membersCorrected: 1, membersLeftOut: 1 });
  });
  it('a stale member row: the dataset now agrees with the record → written; disagrees with both → left out and listed', () => {
    const guard = g();
    expect(guard.memberVote(3, 2, 'Yea')).toBe('Yea');
    expect(guard.memberVote(3, 2, 'Absent')).toBeNull();
    expect(guard.tally.stale).toHaveLength(1);
    expect(guard.tally.stale[0]).toMatch(/^UT 2214 member 3\/2: the dataset says Absent/);
  });
  it('tally, date and not_a_bill rows; rows of another session are never read', () => {
    const guard = g();
    expect(guard.officialTally(3)).toEqual({ yea: 8, nay: 1 });
    expect(guard.officialTally(1)).toBeNull();
    expect(guard.officialDate(vote(5, { date: '0000-00-00' }))).toBe('2026-02-12');
    expect(guard.officialDate(vote(5, { date: '2026-03-01' }))).toBeNull(); // dated now: stale, the dataset's date stands
    expect(guard.notABill('HB99')).toBe(true);
    expect(guard.notABill('HB10')).toBe(false);
    expect(new WeeklyGuard('UT', 2214, FILE, []).size).toBe(6);
  });
  it('a result row writes the official result while LegiScan still says the other; once LegiScan agrees, its own value stands', () => {
    const guard = new WeeklyGuard('UT', 2214, [...FILE, ...corr([`result\t2214\t3\tHB10\t2026-02-10\t\t\tpassed\tfailed\tfailed\t\t\t${URL}`])], COPIES);
    expect(guard.officialResult(vote(3))).toBe('failed');
    expect(guard.officialResult(vote(3))).toBe('failed'); // asked twice, counted once
    expect(guard.officialResult(vote(4))).toBeNull(); // not listed
    expect(guard.officialResult(vote(3, { passed: 0 }))).toBeNull(); // LegiScan now says failed: nothing to correct
    expect(guard.tally).toMatchObject({ resultsApplied: 1, stale: [] });
    expect(guard.size).toBe(8);
  });
});

describe('queueRollCall with a guard', () => {
  it('writes the official position and tally, and leaves a wrong_person member out', () => {
    const rows: unknown[][] = [];
    const buf = new (class extends VoteBuffer { override add(r: unknown[][]) { rows.push(...r); } })();
    const bridge = new Map([[1, 'pol-1'], [2, 'pol-2']]);
    const guard = new WeeklyGuard('UT', 2214, FILE, COPIES);
    queueRollCall(vote(3), 'bill-10', 'sess', bridge, buf as never, false, undefined, guard);
    expect(rows.map((r) => [r[0], r[5], r[8], r[9]])).toEqual([['pol-1', 'yea', 8, 1], ['pol-2', 'yea', 8, 1]]);
    rows.length = 0;
    queueRollCall(vote(4, { date: '2026-02-11' }), 'bill-10', 'sess', bridge, buf as never, false, undefined, guard);
    expect(rows.map((r) => r[0])).toEqual(['pol-2']);
    rows.length = 0;
    queueRollCall(vote(5, { date: '0000-00-00' }), 'bill-10', 'sess', bridge, buf as never, false, undefined, guard);
    expect(rows.map((r) => r[6])).toEqual(['2026-02-12', '2026-02-12']);
  });
  it('writes the official result in place of LegiScan\'s `passed` (TX "Amendment fails of adoption"); control: no row, LegiScan\'s', () => {
    const rows: unknown[][] = [];
    const buf = new (class extends VoteBuffer { override add(r: unknown[][]) { rows.push(...r); } })();
    const bridge = new Map([[1, 'pol-1'], [2, 'pol-2']]);
    const withRow = new WeeklyGuard('UT', 2214, [...FILE, ...corr([`result\t2214\t3\tHB10\t2026-02-10\t\t\tpassed\tfailed\tfailed\t\t\t${URL}`])], COPIES);
    queueRollCall(vote(3), 'bill-10', 'sess', bridge, buf as never, false, undefined, withRow);
    expect(rows.map((r) => r[7])).toEqual(['failed', 'failed']);
    rows.length = 0;
    queueRollCall(vote(3), 'bill-10', 'sess', bridge, buf as never, false, undefined, new WeeklyGuard('UT', 2214, FILE, COPIES));
    expect(rows.map((r) => r[7])).toEqual(['passed', 'passed']);
  });
  it('control: without a guard the same roll call writes LegiScan\'s values', () => {
    const rows: unknown[][] = [];
    const buf = new (class extends VoteBuffer { override add(r: unknown[][]) { rows.push(...r); } })();
    queueRollCall(vote(3), 'bill-10', 'sess', new Map([[1, 'pol-1'], [2, 'pol-2']]), buf as never, false);
    expect(rows.map((r) => [r[0], r[5], r[8], r[9]])).toEqual([['pol-1', 'yea', 7, 2], ['pol-2', 'nay', 7, 2]]);
  });
});

// ---- The job end to end, LegiScan and the database faked (the addOnlyImport.test.ts harness) ----

function router(sql: string, params: unknown[] = []) {
  if (sql.includes('legislative_politician_id_map')) return { rows: [{ id_value: '1', politician_id: 'pol-1' }, { id_value: '2', politician_id: 'pol-2' }] };
  if (/^\s*SELECT dataset_hash/.test(sql)) return { rows: [] };
  if (sql.includes('FROM essentials.legislative_sessions')) return { rows: [{ id: `sess-${params[1]}` }] };
  if (sql === STORED_ROLL_CALLS_SQL) return { rows: state.stored };
  if (sql.includes("WHERE session_id = $1 AND source = 'legiscan'")) return { rows: state.lsBills };
  if (sql.includes('SELECT external_id, id, raw_status')) return { rows: state.existing };
  if (/^\s*SELECT/.test(sql)) return { rows: [] };
  writes.push({ sql, params });
  if (sql.includes('INSERT INTO essentials.legislative_bills')) {
    return { rows: params.filter((p) => typeof p === 'string' && /^legiscan-\d+$/.test(p)).map((e) => ({ external_id: e, id: `bill-${String(e).slice(9)}` })) };
  }
  return { rows: [], rowCount: 0 };
}
function zipOf(folder: string, bills: Array<{ id: number; number: string; votes: number[] }>, rcs: Array<Record<string, unknown>>): string {
  const z = new AdmZip();
  for (const b of bills) z.addFile(`${folder}/bill/${b.id}.json`, Buffer.from(JSON.stringify({ bill: { bill_id: b.id, bill_number: b.number, status: 4, title: 't', votes: b.votes.map((roll_call_id) => ({ roll_call_id })) } })));
  for (const r of rcs) z.addFile(`${folder}/vote/${r.roll_call_id}.json`, Buffer.from(JSON.stringify({ roll_call: r })));
  return z.toBuffer().toString('base64');
}
const ZIP = zipOf('UT/2026', [{ id: 10, number: 'HB10', votes: [1, 2, 3] }, { id: 99, number: 'HB99', votes: [] }], [vote(1), vote(2), vote(3)]);

const voteInserts = () => writes.filter((w) => w.sql.includes('INSERT INTO essentials.legislative_votes'));
const rollCallsIn = (w: Q) => [...new Set(w.params.filter((p) => typeof p === 'string' && p.startsWith('legiscan-')))].sort();

beforeEach(() => {
  writes.length = 0;
  queryMock.mockReset().mockImplementation(async (sql: string, params: unknown[]) => router(sql, params));
  state.stored = [];
  state.lsBills = [{ external_id: 'legiscan-10', id: 'bill-10' }];
  state.existing = [{ external_id: 'legiscan-10', id: 'bill-10', raw_status: '1', no_summary: false }];
  legiscanQuery.mockReset().mockImplementation(async (_k: string, op: string) => {
    if (op === 'getDatasetList') return { datasetlist: [{ session_id: 2214, year_start: 2026, special: 0, dataset_hash: 'aaaaaaaa', access_key: 'k' }] };
    if (op === 'getSessionPeople') return { sessionpeople: { people: [{ people_id: 1, name: 'A' }, { people_id: 2, name: 'B' }] } };
    if (op === 'getDataset') return { dataset: { zip: ZIP } };
    throw new Error(`unexpected ${op}`);
  });
});

describe('importState reads the corrections and copies files (a LegiScan-held session, the upsert path)', () => {
  it('writes only rc 3, with the record\'s position and tally; never rc 1 (wrong_bill) or rc 2 (listed copy); no HB99 bill', async () => {
    state.existing = []; // every bill new, so the not_a_bill row is reached
    const r = await importState('k', 'UT', { sessions: ['current'], corrections: FILE, copies: COPIES });
    expect(r.errors).toEqual([]);
    const ins = voteInserts();
    expect(ins).toHaveLength(1);
    expect(ins[0].sql).toMatch(/DO UPDATE SET/);
    expect(rollCallsIn(ins[0])).toEqual(['legiscan-3']);
    const p = ins[0].params;
    // rows of 10: politician, bill, session, external id, question, position, date, result, yea, nay
    const rows = Array.from({ length: p.length / 10 }, (_, i) => p.slice(i * 10, i * 10 + 10));
    expect(rows.map((x) => [x[0], x[5], x[8], x[9]])).toEqual([['pol-1', 'yea', 8, 1], ['pol-2', 'yea', 8, 1]]);
    const billInserts = writes.filter((w) => w.sql.includes('INSERT INTO essentials.legislative_bills'));
    expect(billInserts.flatMap((w) => w.params).filter((x) => x === 'legiscan-99')).toEqual([]);
    expect(r.guard).toMatchObject({ wrongBill: 1, listedCopy: 1, membersCorrected: 1, talliesApplied: 1, notABill: 1, stale: [] });
  });

  it('the same for a bill already stored (a refresh of an existing bill)', async () => {
    const r = await importState('k', 'UT', { sessions: ['current'], corrections: FILE, copies: COPIES });
    expect(voteInserts().map(rollCallsIn)).toEqual([['legiscan-3']]);
    expect(r.guard).toMatchObject({ wrongBill: 1, listedCopy: 1 });
  });

  it('control: with empty files the job writes all three roll calls with LegiScan\'s values', async () => {
    await importState('k', 'UT', { sessions: ['current'], corrections: [], copies: [] });
    expect(voteInserts().map(rollCallsIn)).toEqual([['legiscan-1', 'legiscan-2', 'legiscan-3']]);
  });
});

describe('importAddOnly reads them too (a merged session)', () => {
  const reader = () => {
    const bills = new Map([[10, { bill_id: 10, bill_number: 'HB10', votes: [{ roll_call_id: 1 }, { roll_call_id: 3 }] }]]);
    const rcs = new Map([[1, vote(1)], [3, vote(3, { yea: 5, nay: 4, desc: 'House Floor: Amend' })]]);
    return { billIds: [10], readBills: (ids: number[]) => new Map(ids.map((i) => [i, bills.get(i)])), readRollCall: (id: number) => rcs.get(id) };
  };
  it('refuses the wrong_bill roll call as `wrong_bill` and writes the other with the record\'s values', async () => {
    const tally = emptyAddOnlyTally();
    const guard = new WeeklyGuard('UT', 2214, FILE, COPIES);
    const r = await importAddOnly(reader(), 'sess-2214', 'UT', 2214, new Map([[1, 'pol-1'], [2, 'pol-2']]), false, undefined, tally, guard);
    expect([...r.decisions.write]).toEqual([3]);
    expect(r.decisions.counts.wrong_bill).toBe(1);
    expect(tally.refused).toMatchObject({ wrong_bill: 1 });
    const [ins] = voteInserts();
    expect(ins.params.filter((x) => x === 'yea' || x === 'nay')).toEqual(['yea', 'yea']);
  });
});

// ---- The real files, for the sessions the weekly job owns ----

describe('the real files: the job keeps what the clean-ups and corrections set', () => {
  const all = loadLegiscanCorrections();
  const copies = loadCopies();
  // Sessions the weekly job loads: upsert while LegiScan holds them, add-only once merged (openstates+legiscan, e.g. MS 2249 from
  // 2026-12-10); both paths read the guard.
  const weekly = new Map(loadCrosswalk().filter((r) => (r.heldBy === 'legiscan' || r.heldBy === 'openstates+legiscan') && r.legiscanSessionId).map((r) => [r.legiscanSessionId!, r.state]));

  it.each([
    ['NC', 2189, 'CA_0662'], ['MS', 2249, 'CA_0663'], ['VA', 2237, 'CA_0667'], ['ID', 2168, 'CA_0671'],
  ])('%s %i (%s): every member row, fed LegiScan\'s value, writes the official one', (st, sid) => {
    expect(weekly.get(sid)).toBe(st); // a session the weekly job loads
    const rows = all.filter((c) => c.sessionId === sid && c.kind === 'member');
    expect(rows.length).toBeGreaterThan(0);
    const guard = new WeeklyGuard(st, sid, all, copies);
    for (const c of rows) expect(guard.memberVote(c.rollCallId, c.peopleId!, c.legiscanVote)).toBe(c.officialVote);
    for (const c of all.filter((x) => x.sessionId === sid && x.kind === 'tally')) {
      expect(guard.officialTally(c.rollCallId)).toEqual({ yea: c.officialYea, nay: c.officialNay });
    }
    expect(guard.tally.stale).toEqual([]);
  });

  it('ND 69 (2140): the 36 wrong_bill roll calls are refused (7 by CA_0682, 29 committee-report copies by CA_0697)', () => {
    expect(weekly.get(2140)).toBe('ND');
    const rows = all.filter((c) => c.sessionId === 2140 && c.kind === 'wrong_bill');
    const seven = [1487970, 1490668, 1494017, 1520236, 1520370, 1520595, 1558336];
    const copies29 = [1471307, 1471309, 1471310, 1471311, 1471313, 1471319, 1471328, 1471330, 1471333, 1471335, 1471338, 1471427, 1471430, 1471445, 1471447, 1471449, 1471478, 1471569, 1471571, 1471579, 1471586, 1471588, 1471590, 1471592, 1471595, 1471597, 1471599, 1471609, 1471645];
    expect(copies29).toHaveLength(29);
    expect(rows.map((c) => c.rollCallId).sort((a, b) => a - b)).toEqual([...seven, ...copies29].sort((a, b) => a - b));
    const guard = new WeeklyGuard('ND', 2140, all, copies);
    for (const c of rows) expect(guard.knownBad({ roll_call_id: c.rollCallId, date: c.date }, c.billNumber)).toBe('wrong_bill');
  });

  it('ND 69 (2140): the 15 committee-report copies of a bill\'s own floor vote are refused as listed copies (CA_0698)', () => {
    const listed = copies.filter((d) => d.state === 'ND' && d.source === 'legiscan' && d.session === '2140');
    expect(listed).toHaveLength(15);
    const guard = new WeeklyGuard('ND', 2140, all, copies);
    for (const d of listed) expect(guard.knownBad({ roll_call_id: Number(d.copyId.slice(9)), date: '2025-01-10' }, 'X')).toBe('listed_copy');
    for (const d of listed) expect(guard.knownBad({ roll_call_id: Number(d.keptId.slice(9)), date: '2025-01-10' }, 'X')).toBeNull();
  });

  it('TX 88R (2003) and 89R (2160): the 394 wrong_bill Senate roll calls are refused (CA_0685 deleted their rows)', () => {
    for (const [sid, n] of [[2003, 138], [2160, 256]] as const) {
      expect(weekly.get(sid)).toBe('TX');
      const rows = all.filter((c) => c.sessionId === sid && c.kind === 'wrong_bill');
      expect(rows).toHaveLength(n);
      const guard = new WeeklyGuard('TX', sid, all, copies);
      for (const c of rows) expect(guard.knownBad({ roll_call_id: c.rollCallId, date: c.date }, c.billNumber)).toBe('wrong_bill');
      expect(guard.tally.stale).toEqual([]);
    }
  });

  it('TX 88R (2003) and 89R (2160): the Senate Journal values CA_0725 set are what the job writes, and its 9 copies are refused', () => {
    const fix = all.filter((c) => (c.sessionId === 2003 || c.sessionId === 2160) && c.kind === 'member' && c.url.includes('journals.senate.texas.gov'));
    expect(fix).toHaveLength(15 + 297); // CA_0725 15, CA_0730 297 (run 4 C1c sweep, the next test)
    const who = all.filter((c) => c.sessionId === 2160 && c.kind === 'wrong_person');
    expect(who.map((c) => [c.rollCallId, c.peopleId, c.officialPeopleId])).toEqual([[1574727, 25224, 26344], [1569017, 21679, 25224]]);
    const listed = copies.filter((d) => d.state === 'TX' && d.source === 'legiscan' && d.note.includes('run 4 C1b; CA_0725 deletes its stored rows'));
    expect(listed.map((d) => d.copyId).sort()).toEqual(['legiscan-1294478', 'legiscan-1294479', 'legiscan-1324638', 'legiscan-1324639',
      'legiscan-1528672', 'legiscan-1559343', 'legiscan-1572685', 'legiscan-1574911', 'legiscan-1579786']);
    for (const sid of [2003, 2160]) {
      const guard = new WeeklyGuard('TX', sid, all, copies);
      for (const c of fix.filter((x) => x.sessionId === sid)) expect(guard.memberVote(c.rollCallId, c.peopleId!, c.legiscanVote)).toBe(c.officialVote);
      for (const c of who.filter((x) => x.sessionId === sid)) expect(guard.memberVote(c.rollCallId, c.peopleId!, c.legiscanVote)).toBeNull();
      const tallies = all.filter((x) => x.sessionId === sid && x.kind === 'tally');
      expect(tallies).toHaveLength(sid === 2003 ? 7 + 234 : 10 + 324); // CA_0725, then CA_0730 + CA_0731 (run 4 C1c)
      for (const c of tallies) expect(guard.officialTally(c.rollCallId)).toEqual({ yea: c.officialYea, nay: c.officialNay });
      for (const d of listed.filter((x) => x.session === String(sid))) {
        expect(guard.knownBad({ roll_call_id: Number(d.copyId.slice(9)) }, 'X')).toBe('listed_copy');
        expect(guard.knownBad({ roll_call_id: Number(d.keptId.slice(9)) }, 'X')).toBeNull();
      }
      expect(guard.tally.stale).toEqual([]);
    }
  });

  it('TX 88R (2003) and 89R (2160): the C1c sweep (CA_0729-CA_0731) — its 11 copies are refused, their kept roll calls are not, and the two 89R Hinojosas stay two people', () => {
    const listed = copies.filter((d) => d.state === 'TX' && d.source === 'legiscan' && d.note.includes('run 4 C1c; CA migration deletes its stored rows'));
    expect(listed.map((d) => d.copyId).sort()).toEqual(['legiscan-1294626', 'legiscan-1297189', 'legiscan-1297190', 'legiscan-1297359',
      'legiscan-1336835', 'legiscan-1336836', 'legiscan-1533571', 'legiscan-1537232', 'legiscan-1557661', 'legiscan-1557662', 'legiscan-1572638']);
    for (const sid of [2003, 2160]) {
      const guard = new WeeklyGuard('TX', sid, all, copies);
      for (const d of listed.filter((x) => x.session === String(sid))) {
        expect(guard.knownBad({ roll_call_id: Number(d.copyId.slice(9)) }, 'X')).toBe('listed_copy');
        expect(guard.knownBad({ roll_call_id: Number(d.keptId.slice(9)) }, 'X')).toBeNull();
      }
    }
    // The three named roll calls: HB 19 1324636 and SB 1349 1557133 take the journal's values; SB 2015 1294626 is a copy.
    const g88 = new WeeklyGuard('TX', 2003, all, copies), g89 = new WeeklyGuard('TX', 2160, all, copies);
    expect(g88.officialTally(1324636)).toEqual({ yea: 11, nay: 19 });
    expect(g89.officialTally(1557133)).toEqual({ yea: 11, nay: 20 });
    expect(g89.memberVote(1557133, 25224, 'Nay')).toBe('Yea'); // Molly Cook (25224) voted for the amendment
    // 89R prints "A. Hinojosa" (Adam, LegiScan 26345) and "J. Hinojosa" (Juan, 6014): keyed on the surname alone, one man's journal vote
    // would be given to the other. SB 3 1522172 corrects both (journal: both nay on the amendment); SB 95 1545749 corrects Juan only.
    const hin = (rc: number) => all.filter((c) => c.sessionId === 2160 && c.kind === 'member' && c.rollCallId === rc && (c.peopleId === 26345 || c.peopleId === 6014))
      .map((c) => [c.peopleId, c.legiscanVote, c.officialVote]).sort();
    expect(hin(1522172)).toEqual([[26345, 'Yea', 'Nay'], [6014, 'Yea', 'Nay']].sort());
    expect(hin(1545749)).toEqual([[6014, 'Nay', 'Yea']]);
  });

  it('TX 88R (2003) and 89R (2160): the 7 "Amendment fails of adoption" roll calls LegiScan marks passed are written failed (run 5)', () => {
    const rows = all.filter((c) => c.kind === 'result' && (c.sessionId === 2003 || c.sessionId === 2160));
    expect(rows.map((c) => [c.sessionId, c.rollCallId, c.billNumber]).sort()).toEqual([
      [2003, 1279276, 'SB610'], [2003, 1324636, 'HB19'], [2003, 1330704, 'HB1526'],
      [2160, 1522172, 'SB3'], [2160, 1528506, 'SB24'], [2160, 1561430, 'SB2253'], [2160, 1578467, 'HB18'],
    ]);
    for (const sid of [2003, 2160]) {
      const guard = new WeeklyGuard('TX', sid, all, copies);
      for (const c of rows.filter((x) => x.sessionId === sid)) {
        expect([c.legiscanVote, c.officialVote]).toEqual(['passed', 'failed']);
        // the journal's tally (a tally row of the same roll call) must agree: fewer yeas than nays
        const t = all.find((x) => x.kind === 'tally' && x.sessionId === sid && x.rollCallId === c.rollCallId)!;
        expect(t.officialYea!).toBeLessThan(t.officialNay!);
        expect(t.url).toBe(c.url);
        expect(guard.officialResult({ roll_call_id: c.rollCallId, passed: 1 })).toBe('failed');
      }
      expect(guard.tally.stale).toEqual([]);
    }
  });

  it('AK 34 (2171): the 93 listed copies are refused (92 run 1 + legiscan-1700381, CA_0713), and the 3 real repeats are not', () => {
    expect(weekly.get(2171)).toBe('AK');
    const mine = copies.filter((d) => d.state === 'AK' && d.source === 'legiscan' && d.session === '2171');
    const guard = new WeeklyGuard('AK', 2171, all, copies);
    const copyIds = mine.filter((d) => d.decision === 'copy').map((d) => Number(d.copyId.slice(9)));
    expect(copyIds).toHaveLength(93);
    for (const id of copyIds) expect(guard.knownBad({ roll_call_id: id }, 'X')).toBe('listed_copy');
    for (const d of mine.filter((x) => x.decision === 'real')) {
      expect(guard.knownBad({ roll_call_id: Number(d.copyId.slice(9)) }, 'X')).toBeNull();
      expect(guard.knownBad({ roll_call_id: Number(d.keptId.slice(9)) }, 'X')).toBeNull();
    }
  });
});
