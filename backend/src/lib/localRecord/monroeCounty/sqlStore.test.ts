import { describe, expect, it } from 'vitest';
import type { Queryable } from '../store.js';
import { sqlCountyStore } from './sqlStore.js';
import type { CountyRollCallWrite } from './run.js';

type Handler = [RegExp, (params: unknown[]) => unknown[]];
function stubDb(handlers: Handler[]) {
  const calls: { text: string; params: unknown[] }[] = [];
  const db = {
    calls,
    async query(text: string, params: unknown[] = []) {
      calls.push({ text, params });
      const h = handlers.find(([re]) => re.test(text));
      const rows = h ? h[1](params) : [];
      return { rows, rowCount: rows.length };
    },
  };
  return db as typeof db & Queryable;
}
const storage = { upload: async () => undefined, download: async () => new Uint8Array() };

const RC: CountyRollCallWrite = {
  externalVoteId: 'monroe-county-2026-07-14-item-6a-roll-call-01',
  meetingDate: '2026-07-14',
  question: 'Split the motion',
  motion: 'Hawk moved to split the motion into two votes. Deckard seconded.',
  questionOrder: 1,
  outcome: 'passed',
  tally: { yes: 6, no: 1, abstain: 0 },
  notPresentCount: 0,
  bill: { externalId: 'monroe-county-minutes:2026-07-14:6A', number: '2026-07-14 item 6A', title: 'HEALTH DEPARTMENT, Lori Kelley', summary: 'Feitl moved ...', year: '2026' },
  votes: [
    { politicianId: '00000000-0000-0000-0000-00000000000a', nameAsPrinted: 'Hawk', position: 'nay' },
    { politicianId: '00000000-0000-0000-0000-00000000000b', nameAsPrinted: 'Wiltz', position: 'yea' },
  ],
  verbatim: '...',
};

describe('sqlCountyStore.writeRollCall', () => {
  it('writes session, bill, roll call and votes under county:18105 with the county source, then drops stale votes', async () => {
    const db = stubDb([
      [/SELECT id FROM essentials\.legislative_sessions/, () => [{ id: 'ses-2026' }]],
      [/INSERT INTO essentials\.legislative_bills/, () => [{ id: 'bill-6a', topic_inputs_changed: true }]],
      [/INSERT INTO essentials\.legislative_roll_calls/, () => [{ id: 'rc-1' }]],
    ]);
    await sqlCountyStore(db, storage, 'county:18105', 'run-1').writeRollCall(RC, 'doc-1');
    const kinds = db.calls.map((c) => /^\s*(?:WITH up AS \(\s*)?(\w+ \w+ \w+\.\w+|\w+)/.exec(c.text)![1]);
    expect(kinds).toEqual([
      'INSERT INTO essentials.legislative_sessions',
      'SELECT',
      'INSERT INTO essentials.legislative_bills',
      'INSERT INTO essentials.bill_topic_queue',
      'INSERT INTO essentials.legislative_roll_calls',
      'INSERT INTO essentials.legislative_votes',
      'DELETE FROM essentials.legislative_votes',
    ]);
    expect(db.calls[0].params).toEqual(['county:18105', '2026 Monroe County Council', 'monroe-county-2026', 'monroe-county-minutes']);
    expect(db.calls[2].params).toEqual([
      'ses-2026', 'monroe-county-minutes:2026-07-14:6A', 'county:18105', '2026-07-14 item 6A', 'HEALTH DEPARTMENT, Lori Kelley', 'Feitl moved ...', 'monroe-county-minutes',
    ]);
    expect(db.calls[3].params).toEqual([['bill-6a'], 'minutes']);
    expect(db.calls[4].params).toEqual([
      'county:18105', 'bill-6a', RC.externalVoteId, '2026-07-14', 'Split the motion', 1, 'passed', 6, 1, 0, 0, 'doc-1',
    ]);
    const votes = db.calls[5].params;
    expect(votes[0]).toBe('bill-6a');
    expect(votes[7]).toBe('rc-1');
    expect(votes[10]).toBe('monroe-county-minutes');
    expect(JSON.parse(votes[9] as string)).toEqual([
      { politicianId: '00000000-0000-0000-0000-00000000000a', position: 'nay', nameAsPrinted: 'Hawk', workedOut: false },
      { politicianId: '00000000-0000-0000-0000-00000000000b', position: 'yea', nameAsPrinted: 'Wiltz', workedOut: false },
    ]);
    expect(db.calls[6].params).toEqual(['rc-1', ['00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-00000000000b']]);
  });

  it('queues the bill for topic tagging only when the write made or changed its title or summary (as Bloomington)', async () => {
    let changed = true;
    const db = stubDb([
      [/SELECT id FROM essentials\.legislative_sessions/, () => [{ id: 'ses-2026' }]],
      [/INSERT INTO essentials\.legislative_bills/, () => [{ id: 'bill-6a', topic_inputs_changed: changed }]],
      [/INSERT INTO essentials\.legislative_roll_calls/, () => [{ id: 'rc-1' }]],
    ]);
    const store = sqlCountyStore(db, storage, 'county:18105', 'run-1');
    await store.writeRollCall(RC, 'doc-1');
    changed = false;
    await store.writeRollCall({ ...RC, externalVoteId: 'x2' }, 'doc-1');
    const queued = db.calls.filter((c) => /INSERT INTO essentials\.bill_topic_queue/.test(c.text));
    expect(queued.map((c) => c.params)).toEqual([[['bill-6a'], 'minutes']]);
    // The bill statement says which arm answered: a row from the upsert is new or changed, the fallback read is not.
    const bill = db.calls.find((c) => /INSERT INTO essentials\.legislative_bills/.test(c.text))!.text;
    expect(bill).toMatch(/SELECT id, true AS topic_inputs_changed FROM up/);
    expect(bill).toMatch(/SELECT id, false AS topic_inputs_changed FROM essentials\.legislative_bills[\s\S]*NOT EXISTS \(SELECT 1 FROM up\)/);
  });

  it('reads the session id once per year', async () => {
    const db = stubDb([
      [/SELECT id FROM essentials\.legislative_sessions/, () => [{ id: 'ses-2026' }]],
      [/INSERT INTO essentials\.legislative_bills/, () => [{ id: 'b' }]],
      [/INSERT INTO essentials\.legislative_roll_calls/, () => [{ id: 'r' }]],
    ]);
    const store = sqlCountyStore(db, storage, 'county:18105', 'run-1');
    await store.writeRollCall(RC, 'doc-1');
    await store.writeRollCall({ ...RC, externalVoteId: 'x2' }, 'doc-1');
    expect(db.calls.filter((c) => /legislative_sessions/.test(c.text))).toHaveLength(2);
  });
});

describe('sqlCountyStore.raise', () => {
  it('is new when no row has this detail, and not new when one does', async () => {
    const detail = { countyCause: 'needs_ocr', pages: 15 };
    let stored: unknown[] = [];
    const db = stubDb([[/SELECT detail FROM essentials\.local_record_exceptions/, () => stored]]);
    const store = sqlCountyStore(db, storage, 'county:18105', 'run-1');
    expect(await store.raise('unparsed_roll_call', '2026-08-25 needs OCR', detail)).toBe(true);
    stored = [{ detail: { pages: 15, countyCause: 'needs_ocr' } }];
    expect(await store.raise('unparsed_roll_call', '2026-08-25 needs OCR', detail)).toBe(false);
    const insert = db.calls.filter((c) => /INSERT INTO essentials\.local_record_exceptions/.test(c.text));
    expect(insert).toHaveLength(2);
    expect(insert[0].params.slice(0, 4)).toEqual(['county:18105', 'run-1', 'unparsed_roll_call', '2026-08-25 needs OCR']);
  });

  it('refuses a cause outside the database list (the CHECK would refuse it too)', async () => {
    const db = stubDb([]);
    await expect(sqlCountyStore(db, storage, 'county:18105', 'run-1').raise('needs_ocr' as any, 's', {})).rejects.toThrow(/Unknown exception cause/);
  });
});
