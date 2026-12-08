import { describe, it, expect, vi } from 'vitest';

// importer.ts imports the pool; nothing here touches it.
vi.mock('../db.js', () => ({ pool: { query: vi.fn(async () => ({ rows: [] })) } }));
vi.mock('./client.js', () => ({ legiscanQuery: vi.fn() }));

import { chamberWord, heldKeys, isCarryRepeat, legiscanCarryKey, planCarryCleanup, type StoredVote } from './carryOver.js';
import { previousYearDataset, queueRollCall, VoteBuffer } from './importer.js';
import type { DatasetListEntry } from './helpers.js';

// Shapes from Hawaii (task 46): LegiScan 2026 (2245) lists SB1492's 2025-02-07 HHS vote again as legiscan-1611332;
// the 2025 session (2175) holds it as an Open States row (merged by task 45), with Open States' own question text.
const held2025 = heldKeys([
  { politician_id: 'pol-a', number: 'SB1492', date: '2025-02-07', question: 'Senate Committee: The committee(s) on HHS recommend(s) that the measure be PASSED, UNAMENDED.', yea: '4', nay: '0' },
  { politician_id: 'pol-b', number: 'SB 416', date: '2025-02-10', question: 'Senate Commerce and Consumer Protection: Passed, With Amendments', yea: 4, nay: 0 },
]);
const f = { sessionStartYear: 2026, held: held2025 };
const Q = 'Senate Health and Human Services: Passed, Unamended';

describe('carry-over key', () => {
  it('reads the chamber word, ignores bill-number spacing', () => {
    expect(chamberWord('House Committee: x')).toBe('House');
    expect(chamberWord('Conference: x')).toBe('');
    // VA (disk-gaps W8): LegiScan's floor and committee questions start "House: …"/"Senate: …"; Open States' "House Committee: …".
    expect(chamberWord('House: Subcommittee recommends reporting (7-Y 0-N)')).toBe('House');
    expect(chamberWord('Senate: Passed')).toBe('Senate');
    expect(legiscanCarryKey('HB591', '2022-02-03', 'House: Subcommittee recommends', 7, 0)).toBe(legiscanCarryKey('HB 591', '2022-02-03', 'House Committee: Subcommittee recommends', 7, 0));
    expect(legiscanCarryKey('SB 416', '2025-02-10', 'Senate x', 4, 0)).toBe(legiscanCarryKey('sb416', '2025-02-10', 'Senate y', 4, 0));
  });
});

describe('isCarryRepeat', () => {
  it('a member vote the previous session holds on the same bill, date, chamber and totals is a repeat (across sources)', () => {
    expect(isCarryRepeat(f, 'pol-a', 'SB1492', '2025-02-07', Q, 4, 0)).toBe(true);
  });
  it('another member on the same roll call is kept: the previous session does not hold THEIR vote', () => {
    expect(isCarryRepeat(f, 'pol-z', 'SB1492', '2025-02-07', Q, 4, 0)).toBe(false);
  });
  it('different totals are kept (SB416 2025-02-10: 2026 lists 4-1, 2025 holds 4-0)', () => {
    expect(isCarryRepeat(f, 'pol-b', 'SB416', '2025-02-10', 'Senate Commerce and Consumer Protection: Passed, With Amendments', 4, 1)).toBe(false);
    expect(isCarryRepeat(f, 'pol-b', 'SB416', '2025-02-10', 'Senate Commerce and Consumer Protection: Passed, With Amendments', 4, 0)).toBe(true);
  });
  it('the other chamber, another date, or the session\'s own year is kept', () => {
    expect(isCarryRepeat(f, 'pol-a', 'SB1492', '2025-02-07', 'House Health: Passed', 4, 0)).toBe(false);
    expect(isCarryRepeat(f, 'pol-a', 'SB1492', '2025-02-08', Q, 4, 0)).toBe(false);
    expect(isCarryRepeat({ sessionStartYear: 2025, held: held2025 }, 'pol-a', 'SB1492', '2025-02-07', Q, 4, 0)).toBe(false);
  });
  it('a vote dated before the term is kept by this filter (no-loss)', () => {
    const old = heldKeys([{ politician_id: 'pol-a', number: 'SB1492', date: '2024-02-07', question: Q, yea: 4, nay: 0 }]);
    expect(isCarryRepeat({ sessionStartYear: 2026, held: old }, 'pol-a', 'SB1492', '2024-02-07', Q, 4, 0)).toBe(false);
  });
});

describe('queueRollCall with the carry-over filter (the weekly job)', () => {
  const rc = {
    roll_call_id: 1611332, date: '2025-02-07', desc: Q, passed: 1, yea: 4, nay: 0,
    votes: [{ people_id: 1, vote_text: 'Yea' }, { people_id: 2, vote_text: 'Yea' }],
  };
  const bridge = new Map([[1, 'pol-a'], [2, 'pol-z']]);
  it('leaves out the held member and keeps the other; tallies what it left out', () => {
    const tally = { skipped: 0 };
    expect(queueRollCall(rc, 'bill-26', 'sess-26', bridge, new VoteBuffer(), false, { filter: f, billNumber: 'SB1492', tally })).toBe(1);
    expect(tally.skipped).toBe(1);
  });
  it('without the filter (any other state) both are queued', () => {
    expect(queueRollCall(rc, 'bill-26', 'sess-26', bridge, new VoteBuffer(), false)).toBe(2);
  });
  it('a roll call of the session\'s own year is never left out', () => {
    const tally = { skipped: 0 };
    expect(queueRollCall({ ...rc, date: '2026-02-07' }, 'b', 's', bridge, new VoteBuffer(), false, { filter: f, billNumber: 'SB1492', tally })).toBe(2);
    expect(tally.skipped).toBe(0);
  });
});

describe('previousYearDataset', () => {
  const d = (session_id: number, year_start: number, special = 0) => ({ session_id, year_start, year_end: year_start, special, dataset_hash: 'h' }) as unknown as DatasetListEntry;
  it('finds the regular session one year earlier; none for a biennium or a gap', () => {
    const list = [d(2245, 2026), d(2175, 2025), d(2300, 2025, 1)];
    expect(previousYearDataset(list[0], list)?.session_id).toBe(2175);
    expect(previousYearDataset(d(2175, 2025), [d(2175, 2025), d(2100, 2023)])).toBeUndefined();
  });
  it('in 2027 the job\'s previous session (2026) still finds 2025, outside the two sessions the job loads', () => {
    const list = [d(2400, 2027), d(2245, 2026), d(2175, 2025)];
    expect(previousYearDataset(list[1], list)?.session_id).toBe(2175);
  });
});

describe('planCarryCleanup', () => {
  const row = (id: string, ext: string, pol: string, date: string, yea = 4, nay = 0, source = 'legiscan'): StoredVote =>
    ({ id, external_vote_id: ext, politician_id: pol, number: 'SB1492', date, question: Q, yea, nay, source });
  it('deletes only held member votes dated the year before; lists what it keeps', () => {
    const p = planCarryCleanup([
      row('1', 'legiscan-1', 'pol-a', '2025-02-07'),           // repeat → delete
      row('2', 'legiscan-2', 'pol-a', '2025-02-07', 4, 1),     // other totals → roll call kept
      row('3', 'legiscan-3', 'pol-a', '2025-02-07'),           // repeat
      row('4', 'legiscan-3', 'pol-z', '2025-02-07'),           // same roll call, member not held → kept, roll call partly kept
      row('5', 'legiscan-5', 'pol-a', '2026-02-07'),           // own year
      row('6', 'legiscan-6', 'pol-a', '2024-02-07'),           // before the term
      row('7', 'ocd-vote/x', 'pol-a', '2025-02-07', 4, 0, 'openstates'),
    ], 2026, held2025);
    expect(p.deletes.sort()).toEqual(['1', '3']);
    expect(p).toMatchObject({ repeatRollCalls: 1, partRollCalls: 1, keptRollCalls: ['legiscan-2'], keptVotes: 2, beforeTerm: 1, otherSource: 1 });
  });
});
