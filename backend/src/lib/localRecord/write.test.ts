import { describe, expect, it } from 'vitest';
import { findBill, groupFeedByNumber, recordException, writeConfirmed, writeFeed, writeRecordBills, writeSponsorships } from './write.js';
import type { RecordBill } from './recordBills.js';
import type { Sponsorship } from './sponsorships.js';
import { EXCEPTION_CAUSES } from './types.js';
import type { FeedItem, MinutesRollCall } from './types.js';

function recordingDb() {
  const calls: { text: string; params: unknown[] }[] = [];
  return {
    calls,
    async query(text: string, params: unknown[] = []) {
      calls.push({ text, params });
      return { rows: [{ id: 'row1' }], rowCount: 1 };
    },
  } as any;
}

/** The JSON array of votes inside a statement's params, found by shape, not by position. */
const voteSet = (call: { params: unknown[] }): any[] =>
  JSON.parse(call.params.find((p) => typeof p === 'string' && p.startsWith('[{')) as string);

const rc: MinutesRollCall = {
  index: 2,
  itemNumber: 'Res 2026-09',
  question: 'Final passage',
  tally: { yes: 2, no: 1, abstain: 0 },
  named: [],
  inlineNotes: [],
  outcome: 'passed',
  sentence: 's',
};
const ok = {
  ok: true as const,
  feedDisagreement: null,
  votes: [
    { politicianId: 'p1', nameAsPrinted: 'A', position: 'yea' as const, workedOut: false },
    { politicianId: 'p2', nameAsPrinted: 'B', position: 'nay' as const, workedOut: true },
  ],
};

describe('writeConfirmed', () => {
  it('is idempotent: every INSERT carries ON CONFLICT', async () => {
    const db = recordingDb();
    await writeConfirmed(db, 'place:1', rc, ok, 'bill1', '2026-10-07', 'doc1');
    await writeConfirmed(db, 'place:1', rc, ok, 'bill1', '2026-10-07', 'doc1');
    const half = db.calls.length / 2;
    expect(half).toBeGreaterThan(0);
    expect(db.calls.slice(half).map((c: any) => c.text)).toEqual(db.calls.slice(0, half).map((c: any) => c.text));
    for (const c of db.calls.slice(half)) {
      if (/INTO essentials.legislative_roll_calls/.test(c.text)) {
        expect(c.text).toMatch(/ON CONFLICT \(city_scope, external_vote_id\)/);
      } else if (/INTO essentials.legislative_votes/.test(c.text)) {
        expect(c.text).toMatch(/ON CONFLICT \(politician_id, bill_id, session_id, external_vote_id\)/);
      } else if (/INSERT/i.test(c.text)) {
        throw new Error(`unexpected INSERT: ${c.text}`);
      }
    }
    expect(db.calls.some((c: any) => /legislative_votes/.test(c.text))).toBe(true);
  });

  it('records the vote document as the source of the confirmation', async () => {
    const db = recordingDb();
    await writeConfirmed(db, 'place:1', rc, ok, 'bill1', '2026-10-07', 'doc1');
    const votes = db.calls.find((c: any) => /INTO essentials.legislative_votes/.test(c.text));
    expect(votes.params).toContain('onboard-minutes');
    expect(JSON.stringify(votes.params)).toContain('doc1');
    expect(voteSet(votes).map((v: any) => v.workedOut)).toEqual([false, true]);
  });
});

describe('writeConfirmed: source', () => {
  it('writes the given source on the vote rows; the default is onboard-minutes', async () => {
    const db = recordingDb();
    await writeConfirmed(db, 'place:1', rc, ok, 'bill1', '2026-10-07', 'doc1', 'owner-check');
    const votes = db.calls.find((c: any) => /INTO essentials.legislative_votes/.test(c.text));
    expect(votes.params).toContain('owner-check');
    expect(votes.params).not.toContain('onboard-minutes');
  });
});

describe('writeConfirmed: source on conflict', () => {
  it('a later confirmation replaces the source, so minutes take over from an owner check', async () => {
    const db = recordingDb();
    await writeConfirmed(db, 'place:1', rc, ok, 'bill1', '2026-10-07', 'doc1');
    const votes = db.calls.find((c: any) => /INTO essentials.legislative_votes/.test(c.text));
    expect(votes.text).toMatch(/DO UPDATE SET[\s\S]*source = EXCLUDED\.source/);
  });
});

describe('writeConfirmed: replacing and promoting', () => {
  it('deletes votes on the roll call that are not in the new set', async () => {
    const db = recordingDb();
    await writeConfirmed(db, 'place:1', rc, ok, 'bill1', '2026-10-07', 'doc1');
    const del = db.calls.find((c: any) => /DELETE FROM essentials.legislative_votes/.test(c.text));
    expect(del).toBeTruthy();
    expect(del.text).toMatch(/roll_call_id = \$1/);
    expect(del.text).toMatch(/<> ALL\(\$2/);
    expect(del.params[0]).toBe('row1');
    expect(del.params[1]).toEqual(['p1', 'p2']);
  });

  it('clears every vote when the new set is empty', async () => {
    const db = recordingDb();
    await writeConfirmed(db, 'place:1', rc, { ...ok, votes: [] }, 'bill1', '2026-10-07', 'doc1');
    const del = db.calls.find((c: any) => /DELETE FROM essentials.legislative_votes/.test(c.text));
    expect(del.params[1]).toEqual([]);
  });

  // A roll call table that behaves like the unique key (city_scope, external_vote_id).
  function rollCallTable() {
    const rows = new Map<string, { state: string; bill: string }>();
    return {
      rows,
      async query(text: string, params: unknown[] = []) {
        if (/INTO essentials.legislative_roll_calls/.test(text)) {
          const key = `${params[0]}|${params[2]}`;
          const confirming = /'confirmed'/.test(text.split('VALUES')[1].split('ON CONFLICT')[0]);
          const have = rows.get(key);
          if (confirming) rows.set(key, { state: 'confirmed', bill: params[1] as string });
          else if (!have) rows.set(key, { state: 'pending_minutes', bill: params[1] as string });
          return { rows: [{ id: key }] };
        }
        return { rows: [{ id: 'x' }] };
      },
    } as any;
  }
  const finalItem: FeedItem = {
    feedId: 7, type: 'Resolution', number: '2026-09', itemNumber: 'Res 2026-09', title: 't', synopsis: null,
    status: 'Adopted', firstActionDate: null, pageUrl: 'https://x/7',
    final: { date: '2026-10-07', outcome: 'passed', tally: { yes: 2, no: 1, abstain: 0 } },
  };

  it('promotes the pending Final passage row in place: no second row', async () => {
    const db = rollCallTable();
    await writeFeed(db, 'place:1', [finalItem]);
    expect(db.rows.size).toBe(1);
    await writeConfirmed(db, 'place:1', rc, ok, 'row1', '2026-10-07', 'doc1');
    expect(db.rows.size).toBe(1);
    expect([...db.rows.values()][0].state).toBe('confirmed');
    // a later feed read must not demote it
    await writeFeed(db, 'place:1', [finalItem]);
    expect([...db.rows.values()][0].state).toBe('confirmed');
  });

  it('an amendment roll call on the same bill leaves the pending row alone', async () => {
    const db = rollCallTable();
    await writeFeed(db, 'place:1', [finalItem]);
    await writeConfirmed(db, 'place:1', { ...rc, question: 'Amendment 03' }, ok, 'row1', '2026-10-07', 'doc1');
    expect(db.rows.size).toBe(2);
    expect([...db.rows.values()].map((r) => r.state).sort()).toEqual(['confirmed', 'pending_minutes']);
  });
});

describe('writeFeed', () => {
  const item = (over: Partial<FeedItem>): FeedItem => ({
    feedId: 7, type: 'Resolution', number: '2026-09', itemNumber: 'Res 2026-09', title: 't', synopsis: null,
    status: 'Adopted', final: null, firstActionDate: null, pageUrl: 'https://x/7', ...over,
  });

  it('upserts sessions and bills, and a pending roll call only for finals', async () => {
    const db = recordingDb();
    const res = await writeFeed(db, 'place:1', [
      item({ feedId: 7, final: { date: '2026-01-02', outcome: 'passed', tally: { yes: 1, no: 0, abstain: 0 } } }),
      item({ feedId: 8, number: '2026-10', itemNumber: 'Res 2026-10' }),
    ]);
    expect(res).toEqual({ bills: 2, pending: 1, folded: 0 });
    expect(JSON.stringify(db.calls.map((c: any) => c.params))).toContain('onboard-2026');
    expect(JSON.stringify(db.calls.map((c: any) => c.params))).toContain('onboard-7');
    for (const c of db.calls) if (/INSERT/i.test(c.text)) expect(c.text).toMatch(/ON CONFLICT|WHERE NOT EXISTS/i);
    const pending = db.calls.filter((c: any) => /legislative_roll_calls/.test(c.text));
    expect(pending).toHaveLength(1);
    expect(pending[0].text).toMatch(/pending_minutes/);
    expect(pending[0].text).toMatch(/state = 'pending_minutes'/);
    expect(pending[0].text).toMatch(/IS DISTINCT FROM/);
  });

  // The 2022 feed lists Ord 22-05 twice: '22-05 (Failed)' (feed 6135, no Final, failed 2022-04-06) and '22-05'
  // (feed 6170, adopted 2022-06-01). One item, one row.
  const failed = item({
    feedId: 6135, type: 'Ordinance', number: '22-05', printedNumber: '22-05 (Failed)', itemNumber: 'Ord 22-05',
    status: 'Failed', firstActionDate: '2022-04-06', pageUrl: 'https://x/22-05 (Failed)',
  });
  const adopted = item({
    feedId: 6170, type: 'Ordinance', number: '22-05', itemNumber: 'Ord 22-05', status: 'Adopted',
    firstActionDate: '2022-06-01', final: { date: '2022-06-01', outcome: 'passed', tally: { yes: 9, no: 0, abstain: 0 } },
  });

  it('writes one bill row for an item number listed twice, from the entry acted on last', async () => {
    for (const order of [[failed, adopted], [adopted, failed]]) {
      const db = recordingDb();
      const res = await writeFeed(db, 'place:1', order);
      expect(res).toEqual({ bills: 1, pending: 1, folded: 1 });
      const inserts = db.calls.filter((c: any) => /INSERT INTO essentials\.legislative_bills/.test(c.text));
      expect(inserts).toHaveLength(1);
      expect(inserts[0].params[1]).toBe('onboard-6170');
      expect(JSON.stringify(db.calls.map((c: any) => c.params))).not.toContain('onboard-6135');
    }
  });

  it('puts the Final of an entry that is not kept on the kept row', async () => {
    const db = recordingDb();
    const failedFinal = { ...failed, final: { date: '2022-04-06', outcome: 'failed' as const, tally: { yes: 4, no: 5, abstain: 0 } } };
    const res = await writeFeed(db, 'place:1', [failedFinal, adopted]);
    expect(res).toEqual({ bills: 1, pending: 2, folded: 1 });
    const pending = db.calls.filter((c: any) => /legislative_roll_calls/.test(c.text));
    expect(pending.map((c: any) => c.params[3]).sort()).toEqual(['2022-04-06', '2022-06-01']);
  });

  it('groups the two year forms of a number, and keeps the later entry on a full tie', () => {
    const a = item({ feedId: 9, number: '2024-01', itemNumber: 'Res 2024-01', title: 'first read' });
    const b = item({ feedId: 9, number: '24-01', itemNumber: 'Res 24-01', title: 'read last' });
    const groups = groupFeedByNumber([a, b, item({ feedId: 10, number: '2024-02', itemNumber: 'Res 2024-02' })]);
    expect(groups).toHaveLength(2);
    expect(groups[0].kept.title).toBe('read last');
    expect(groups[0].entries).toHaveLength(2);
  });
});

describe('recordException', () => {
  it('stores {} when there is no detail', async () => {
    const db = recordingDb();
    await recordException(db, 'place:1', 'run1', 'unknown_name', 'subj', undefined);
    expect(db.calls[0].params[4]).toBe('{}');
  });

  it('upserts on city, cause and subject and reopens only when detail changed', async () => {
    const db = recordingDb();
    await recordException(db, 'place:1', 'run1', 'minutes_disagree', 'subj', { a: 1 });
    const c = db.calls[0];
    expect(c.text).toMatch(/ON CONFLICT \(city_scope, cause, subject\)/);
    expect(c.text).toMatch(/IS DISTINCT FROM/);
    expect(c.params).toEqual(['place:1', 'run1', 'minutes_disagree', 'subj', '{"a":1}']);
  });

  it('dates an exception by opened_at: set on insert, reset only when a resolved row is reopened', async () => {
    const db = recordingDb();
    await recordException(db, 'place:1', 'run1', 'unknown_name', 'subj', { a: 1 });
    const t = db.calls[0].text;
    expect(t).toMatch(/\(id, city_scope, run_id, cause, subject, detail, opened_at\)/);
    expect(t).toMatch(/\$5::jsonb, now\(\)\)/);
    // Reopening a resolved row restarts its age; a still-open row keeps its date.
    expect(t).toMatch(/opened_at = CASE WHEN e\.detail IS DISTINCT FROM EXCLUDED\.detail AND e\.status = 'resolved'\s+THEN now\(\) ELSE e\.opened_at END/);
    expect(t).toMatch(/updated_at = now\(\)/);
  });

  it('accepts every known cause and rejects others', async () => {
    const db = recordingDb();
    for (const cause of EXCEPTION_CAUSES) await recordException(db, 'place:1', 'r', cause, 's', 'd');
    await expect(recordException(db, 'place:1', 'r', 'nope' as any, 's', 'd')).rejects.toThrow();
  });
});

describe('writeSponsorships', () => {
  const sp = (over: Partial<Sponsorship> = {}): Sponsorship => ({
    itemNumber: 'Ord 2025-41',
    label: null,
    politicianId: 'p1',
    role: 'sponsor',
    nameAsPrinted: 'Smith',
    sentence: 'Sponsored by Smith.',
    sourceKind: 'legislation_feed',
    sourceDocumentId: 'doc1',
    ...over,
  });

  /** Routes by statement: bill lookup, stored-sponsor read, everything else answers with one row. */
  /** `stored` entries are "p1" (role sponsor) or "p1:cosponsor"; `held` are subjects with an open sponsor_disagrees. */
  function sponsorDb(opts: { bills?: Record<string, string>; stored?: Record<string, string[]>; dupes?: string[]; held?: string[] } = {}) {
    const bills = opts.bills ?? { 'Ord 2025-41': 'bill1' };
    const dupes = opts.dupes ?? [];
    const stored = opts.stored ?? {};
    const held = opts.held ?? [];
    const calls: { text: string; params: unknown[] }[] = [];
    return {
      calls,
      async query(text: string, params: unknown[] = []) {
        calls.push({ text, params });
        if (/FROM essentials.legislative_bills/.test(text)) {
          const forms = ([] as string[]).concat(params[1] as string | string[]);
          if (forms.some((f) => dupes.includes(f))) return { rows: [{ id: 'a' }, { id: 'b' }], rowCount: 2 };
          const id = forms.map((f) => bills[f]).find(Boolean);
          return { rows: id ? [{ id }] : [], rowCount: id ? 1 : 0 };
        }
        if (/FROM essentials.legislative_sponsorships/.test(text)) {
          const rows = (stored[params[0] as string] ?? []).map((x) => {
            const [politician_id, role = 'sponsor'] = x.split(':');
            return { politician_id, role };
          });
          return { rows, rowCount: rows.length };
        }
        if (/SELECT subject FROM essentials.local_record_exceptions/.test(text)) {
          return { rows: held.map((subject) => ({ subject })), rowCount: held.length };
        }
        return { rows: [{ id: 'row1' }], rowCount: 1 };
      },
    } as any;
  }
  const upserts = (db: any) => db.calls.filter((c: any) => /INSERT INTO essentials.legislative_sponsorships/.test(c.text));
  const exceptions = (db: any) =>
    db.calls.filter((c: any) => /INSERT INTO essentials.local_record_exceptions/.test(c.text)).map((c: any) => ({ cause: c.params[2], subject: c.params[3], detail: JSON.parse(c.params[4]) }));

  it('inserts one row per member and amendment', async () => {
    const db = sponsorDb();
    const rows = [
      sp(),
      sp({ politicianId: 'p2', role: 'cosponsor', nameAsPrinted: 'Jones' }),
      sp({ label: 'Amendment 01', politicianId: 'p2', role: 'sponsor' }),
    ];
    const r = await writeSponsorships(db, 'place:1', 'run1', rows, { subjectsRead: new Set() });
    expect(r).toEqual({ written: 3, unknownItems: 0, dropped: 0, keptStored: 0 });
    expect(upserts(db)).toHaveLength(3);
    expect(upserts(db).map((c: any) => c.params)).toContainEqual(
      expect.arrayContaining(['place:1', 'bill1', 'Amendment 01', 'p2', 'sponsor', 'doc1']),
    );
  });

  it('writes the page and an amendment\'s synopsis; never a synopsis on an item row', async () => {
    const db = sponsorDb();
    await writeSponsorships(db, 'place:1', 'run1', [
      sp({ documentPage: 3, synopsis: 'Not an item field.' }),
      sp({ label: 'Amendment 01', politicianId: 'p2', documentPage: 12, synopsis: 'This amendment, sponsored by Cm. Smith, fixes a typo.' }),
      sp({ label: 'Amendment 02', politicianId: 'p3' }),
    ], { subjectsRead: new Set() });
    const byLabel = Object.fromEntries(upserts(db).map((c: any) => [c.params[2] ?? 'item', c.params.slice(9)]));
    expect(byLabel.item).toEqual([3, null]);
    expect(byLabel['Amendment 01']).toEqual([12, 'This amendment, sponsored by Cm. Smith, fixes a typo.']);
    expect(byLabel['Amendment 02']).toEqual([null, null]);
    const text = upserts(db)[0].text as string;
    expect(text).toMatch(/source_document_id, document_page, synopsis\)/);
    // A run without a page for the same document keeps the stored one; a new document brings its own.
    expect(text).toMatch(/document_page = CASE WHEN EXCLUDED\.source_document_id = s\.source_document_id\s+THEN coalesce\(EXCLUDED\.document_page, s\.document_page\) ELSE EXCLUDED\.document_page END/);
  });

  it('upserts the same row twice without a duplicate', async () => {
    const db = sponsorDb();
    await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set() });
    await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set() });
    const u = upserts(db);
    expect(u).toHaveLength(2);
    expect(u[0].text).toBe(u[1].text);
    expect(u[0].text).toMatch(/ON CONFLICT \(bill_id, coalesce\(amendment_label, ''\), politician_id\) DO UPDATE/);
    expect(u[0].text).toMatch(/updated_at = now\(\)/);
    expect(u[0].text).toMatch(/sentence = EXCLUDED\.sentence/);
  });

  it('raises unknown_item when the bill is not stored', async () => {
    const db = sponsorDb({ bills: {} });
    const r = await writeSponsorships(db, 'place:1', 'run1', [sp(), sp({ politicianId: 'p2' })], { subjectsRead: new Set() });
    expect(r).toEqual({ written: 0, unknownItems: 1, dropped: 2, keptStored: 0 });
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([expect.objectContaining({ cause: 'unknown_item', subject: 'Ord 2025-41' })]);
  });

  const disagrees = (stored: string[], read: string[]) => ({
    cause: 'sponsor_disagrees', subject: 'Ord 2025-41', detail: expect.objectContaining({ reason: 'stored_differs', stored, read }),
  });

  it('a member missing from what was read: raises sponsor_disagrees with both sets and writes nothing', async () => {
    const db = sponsorDb({ stored: { bill1: ['p1', 'p9'] } });
    const r = await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set(['Ord 2025-41']) });
    expect(r).toEqual({ written: 0, unknownItems: 0, dropped: 1, keptStored: 0 });
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([disagrees(['p1:sponsor', 'p9:sponsor'], ['p1:sponsor'])]);
  });

  it('a member added by what was read: raises sponsor_disagrees and never adds them beside the stored one', async () => {
    const db = sponsorDb({ stored: { bill1: ['p9'] } });
    const r = await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set(['Ord 2025-41']) });
    expect(r.written).toBe(0);
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([disagrees(['p9:sponsor'], ['p1:sponsor'])]);
  });

  it('a role changed (sponsor stored, cosponsor read): raises sponsor_disagrees and keeps the stored role', async () => {
    const db = sponsorDb({ stored: { bill1: ['p1'] } });
    const r = await writeSponsorships(db, 'place:1', 'run1', [sp({ role: 'cosponsor' })], { subjectsRead: new Set(['Ord 2025-41']) });
    expect(r.written).toBe(0);
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([disagrees(['p1:sponsor'], ['p1:cosponsor'])]);
  });

  it('the same members in the same roles: upserts (refreshes sentence and document) and raises nothing', async () => {
    const db = sponsorDb({ stored: { bill1: ['p1', 'p2:cosponsor'] } });
    const r = await writeSponsorships(
      db, 'place:1', 'run1', [sp(), sp({ politicianId: 'p2', role: 'cosponsor', nameAsPrinted: 'Jones' })],
      { subjectsRead: new Set(['Ord 2025-41']) },
    );
    expect(r).toEqual({ written: 2, unknownItems: 0, dropped: 0, keptStored: 0 });
    expect(exceptions(db)).toEqual([]);
  });

  it('compares stored rows even for a subject not in subjectsRead when it has rows to write', async () => {
    const db = sponsorDb({ stored: { bill1: ['p9'] } });
    await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set() });
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([disagrees(['p9:sponsor'], ['p1:sponsor'])]);
  });

  it('does not compare a stored subject that was neither read nor written', async () => {
    const db = sponsorDb({ bills: { 'Ord 2025-41': 'bill1', 'Ord 2025-42': 'bill2' }, stored: { bill2: ['p9'] } });
    await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set(['Ord 2025-41']) });
    expect(exceptions(db)).toEqual([]);
    expect(db.calls.some((c: any) => /legislative_sponsorships/.test(c.text) && c.params[0] === 'bill2')).toBe(false);
  });

  it('never writes a subject with an open sponsor_disagrees exception', async () => {
    const db = sponsorDb({ held: ['Ord 2025-41'] });
    const r = await writeSponsorships(
      db, 'place:1', 'run1', [sp(), sp({ label: 'Amendment 01', politicianId: 'p2' })],
      { subjectsRead: new Set(['Ord 2025-41', 'Ord 2025-41 / Amendment 01']) },
    );
    expect(r).toEqual({ written: 1, unknownItems: 0, dropped: 1, keptStored: 0 });
    expect(upserts(db).map((c: any) => c.params[2])).toEqual(['Amendment 01']);
    expect(exceptions(db)).toEqual([]);
    const q = db.calls.find((c: any) => /SELECT subject FROM essentials.local_record_exceptions/.test(c.text));
    expect(q.text).toMatch(/cause = 'sponsor_disagrees' AND status = 'open'/);
  });

  it('never issues a DELETE', async () => {
    const db = sponsorDb({ stored: { bill1: ['p1', 'p9'] } });
    await writeSponsorships(db, 'place:1', 'run1', [sp()], { subjectsRead: new Set(['Ord 2025-41']) });
    expect(db.calls.some((c: any) => /\bDELETE\b/i.test(c.text))).toBe(false);
  });

  it('writes no row without a saved document and raises sponsor_unresolved', async () => {
    const db = sponsorDb();
    const r = await writeSponsorships(db, 'place:1', 'run1', [sp({ sourceDocumentId: null })], { subjectsRead: new Set() });
    expect(r).toEqual({ written: 0, unknownItems: 0, dropped: 1, keptStored: 0 });
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([
      expect.objectContaining({ cause: 'sponsor_unresolved', subject: 'Ord 2025-41', detail: expect.objectContaining({ reason: 'no_document' }) }),
    ]);
  });

  it('raises sponsor_disagrees and writes neither row when one person appears twice for a subject', async () => {
    const db = sponsorDb();
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp(), sp({ role: 'cosponsor' }), sp({ politicianId: 'p2', nameAsPrinted: 'Jones' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 1, unknownItems: 0, dropped: 2, keptStored: 0 });
    expect(upserts(db)).toHaveLength(1);
    expect(upserts(db)[0].params).toContain('p2');
    expect(exceptions(db)).toEqual([expect.objectContaining({ cause: 'sponsor_disagrees', subject: 'Ord 2025-41' })]);
    expect(exceptions(db)[0].detail.people).toEqual([
      { politicianId: 'p1', roles: ['sponsor', 'cosponsor'], sentences: ['Sponsored by Smith.', 'Sponsored by Smith.'] },
    ]);
  });

  it('looks the bill up by source and refuses when two bills share a number', async () => {
    const db = sponsorDb({ dupes: ['Ord 2025-41'] });
    const r = await writeSponsorships(db, 'place:1', 'run1', [sp(), sp({ politicianId: 'p2' })], { subjectsRead: new Set() });
    expect(r).toEqual({ written: 0, unknownItems: 1, dropped: 2, keptStored: 0 });
    expect(upserts(db)).toHaveLength(0);
    const lookup = db.calls.find((c: any) => /FROM essentials.legislative_bills/.test(c.text));
    expect(lookup.text).toMatch(/source = 'onboard'/);
    expect(lookup.text).toMatch(/LIMIT 2/);
    expect(exceptions(db)).toEqual([
      { cause: 'unknown_item', subject: 'Ord 2025-41', detail: { reason: 'ambiguous_bill', number: 'Ord 2025-41' } },
    ]);
  });

  it('a packet never rewrites a stored subject', async () => {
    // Stored from the minutes; a packet names the same member for the same subject.
    const db = sponsorDb({ bills: { 'Ord 2026-06': 'bill6' }, stored: { bill6: ['pA'] } });
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pA', sourceKind: 'packet', sourceDocumentId: 'doc-packet' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 0, unknownItems: 0, dropped: 0, keptStored: 1 });
    expect(upserts(db)).toHaveLength(0);
    expect(db.calls.filter((c: any) => /ON CONFLICT|UPDATE essentials\.legislative_sponsorships/.test(c.text))).toHaveLength(0);
    expect(exceptions(db)).toEqual([]);
  });

  it('a packet that names someone else is held', async () => {
    const db = sponsorDb({ bills: { 'Ord 2026-06': 'bill6' }, stored: { bill6: ['pA'] } });
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pB', sourceKind: 'packet', sourceDocumentId: 'doc-packet' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 0, unknownItems: 0, dropped: 1, keptStored: 0 });
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([
      {
        cause: 'sponsor_disagrees',
        subject: 'Ord 2026-06 / Amendment 01',
        detail: expect.objectContaining({ reason: 'stored_differs', stored: ['pA:sponsor'], read: ['pB:sponsor'] }),
      },
    ]);
  });

  it('a packet still adds a subject that has no stored row', async () => {
    const db = sponsorDb({ bills: { 'Ord 2026-06': 'bill6' } });
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pA', sourceKind: 'packet', sourceDocumentId: 'doc-packet' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 1, unknownItems: 0, dropped: 0, keptStored: 0 });
    expect(upserts(db)).toHaveLength(1);
  });

  it('a group with a non-packet row is not kept back: it refreshes the stored row as before', async () => {
    const db = sponsorDb({ bills: { 'Ord 2026-06': 'bill6' }, stored: { bill6: ['pA'] } });
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pA', sourceKind: 'minutes', sourceDocumentId: 'doc-min' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 1, unknownItems: 0, dropped: 0, keptStored: 0 });
  });

  it('uses the amendment subject form', async () => {
    const db = sponsorDb({ bills: { 'Ord 2025-41': 'bill1' } });
    await writeSponsorships(db, 'place:1', 'run1', [sp({ label: 'Amendment 01', sourceDocumentId: null })], { subjectsRead: new Set() });
    expect(exceptions(db)[0].subject).toBe('Ord 2025-41 / Amendment 01');
  });

  /** Stored rows with their labels; the stored-sponsor read is answered as its SQL would: exact unless it normalises. */
  function labelledDb(stored: { bill: string; label: string | null; politician_id: string; role: string }[]) {
    const calls: { text: string; params: unknown[] }[] = [];
    const norm = (l: unknown) => String(l ?? '').replace(/ 0*([0-9]+)$/, ' $1');
    return {
      calls,
      async query(text: string, params: unknown[] = []) {
        calls.push({ text, params });
        if (/FROM essentials.legislative_bills/.test(text)) return { rows: [{ id: 'bill6' }], rowCount: 1 };
        if (/FROM essentials.legislative_sponsorships/.test(text)) {
          const same = /regexp_replace/.test(text) ? (l: unknown) => norm(l) === norm(params[1]) : (l: unknown) => String(l ?? '') === String(params[1] ?? '');
          const rows = stored.filter((r) => r.bill === params[0] && same(r.label))
            .map((r) => ({ politician_id: r.politician_id, role: r.role, amendment_label: r.label }));
          return { rows, rowCount: rows.length };
        }
        if (/SELECT subject FROM essentials.local_record_exceptions/.test(text)) return { rows: [], rowCount: 0 };
        return { rows: [{ id: 'row1' }], rowCount: 1 };
      },
    } as any;
  }

  it('compares labels without padding: a stored "Amendment 1" is the same subject as a read "Amendment 01" (F8)', async () => {
    const db = labelledDb([{ bill: 'bill6', label: 'Amendment 1', politician_id: 'pA', role: 'sponsor' }]);
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pA', sourceKind: 'packet', sourceDocumentId: 'doc-packet' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 0, unknownItems: 0, dropped: 0, keptStored: 1 });
    expect(upserts(db)).toHaveLength(0);
  });

  it('a different member under the padded label is a disagreement, not a second row (F8)', async () => {
    const db = labelledDb([{ bill: 'bill6', label: 'Reasonable Condition 05', politician_id: 'pA', role: 'sponsor' }]);
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Reasonable Condition 5', politicianId: 'pB', sourceKind: 'minutes' })],
      { subjectsRead: new Set() },
    );
    expect(r.written).toBe(0);
    expect(upserts(db)).toHaveLength(0);
    expect(exceptions(db)).toEqual([expect.objectContaining({ cause: 'sponsor_disagrees', subject: 'Ord 2026-06 / Reasonable Condition 5' })]);
  });

  it('the same members under the padded label are kept as stored, from any source: no write, never a twin row (F8, G1)', async () => {
    const db = labelledDb([{ bill: 'bill6', label: 'Amendment 1', politician_id: 'pA', role: 'sponsor' }]);
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pA', sourceKind: 'minutes' })],
      { subjectsRead: new Set() },
    );
    expect(r).toEqual({ written: 0, unknownItems: 0, dropped: 0, keptStored: 1 });
    expect(upserts(db)).toHaveLength(0);
    expect(db.calls.filter((c: any) => /UPDATE essentials\.legislative_sponsorships/.test(c.text))).toHaveLength(0);
  });

  it('an exact label match from the minutes is upserted as before this branch (G1)', async () => {
    const db = labelledDb([{ bill: 'bill6', label: 'Amendment 01', politician_id: 'pA', role: 'sponsor' }]);
    const r = await writeSponsorships(
      db, 'place:1', 'run1',
      [sp({ itemNumber: 'Ord 2026-06', label: 'Amendment 01', politicianId: 'pA', sourceKind: 'minutes' })],
      { subjectsRead: new Set() },
    );
    expect(r.written).toBe(1);
    expect(upserts(db).map((c: any) => c.params[2])).toEqual(['Amendment 01']);
  });
});

/** A bills table keyed like the real one (unique external_id + jurisdiction), answering the statements write.ts sends. */
function billsTable(initial: { id: string; external_id: string; number: string; title: string; source?: string }[] = []) {
  const rows = initial.map((r) => ({ jurisdiction: 'place:1', source: 'onboard', ...r }));
  const calls: { text: string; params: unknown[] }[] = [];
  let next = 1;
  return {
    rows,
    calls,
    async query(text: string, params: unknown[] = []) {
      calls.push({ text, params });
      if (/legislative_sessions/.test(text)) return { rows: [{ id: 'sess1' }], rowCount: 1 };
      if (/^\s*UPDATE essentials\.legislative_bills SET external_id/.test(text)) {
        const [city, ext, forms] = params as [string, string, string[]];
        if (rows.some((r) => r.external_id === ext && r.jurisdiction === city)) return { rows: [], rowCount: 0 };
        const hit = rows.filter((r) => r.jurisdiction === city && r.external_id.startsWith('onboard-record:') && forms.includes(r.number));
        for (const r of hit) r.external_id = ext;
        return { rows: [], rowCount: hit.length };
      }
      if (/^\s*UPDATE essentials\.legislative_bills SET title/.test(text)) {
        const [id, title] = params as [string, string];
        const r = rows.find((x) => x.id === id && x.title !== title);
        if (r) r.title = title;
        return { rows: [], rowCount: r ? 1 : 0 };
      }
      if (/^\s*SELECT id, external_id FROM essentials\.legislative_bills/.test(text)) {
        const [city, forms] = params as [string, string[]];
        const hit = rows.filter((r) => r.jurisdiction === city && r.source === 'onboard' && forms.includes(r.number)).slice(0, 2);
        return { rows: hit.map((r) => ({ id: r.id, external_id: r.external_id })), rowCount: hit.length };
      }
      if (/INSERT INTO essentials\.legislative_bills/.test(text)) {
        const [, ext, city, number, title] = params as string[];
        const have = rows.find((r) => r.external_id === ext && r.jurisdiction === city);
        if (have) {
          if (/DO NOTHING/.test(text)) return { rows: [], rowCount: 0 };
          Object.assign(have, { number, title });
          return { rows: [{ id: have.id }], rowCount: 1 };
        }
        const row = { id: `new${next++}`, external_id: ext, jurisdiction: city, number, title, source: 'onboard' };
        rows.push(row);
        return { rows: [{ id: row.id }], rowCount: 1 };
      }
      return { rows: [{ id: 'x' }], rowCount: 1 };
    },
  } as any;
}

const recordBill = (over: Partial<RecordBill> = {}): RecordBill => ({
  itemNumber: 'Ord 2025-44',
  title: 'To Amend Title 20',
  meetingDate: '2025-11-05',
  documentUrl: 'https://x/m.pdf',
  line: 'Ordinance 2025-44 - To Amend Title 20',
  ...over,
});

describe('writeRecordBills', () => {
  it('writeRecordBills inserts with record values', async () => {
    const db = billsTable();
    const r = await writeRecordBills(db, 'place:1', [recordBill()]);
    expect(r).toEqual({ made: 1, retitled: 0, skipped: 0 });
    const ins = db.calls.find((c: any) => /INSERT INTO essentials\.legislative_bills/.test(c.text));
    expect(ins.params).toEqual(['sess1', 'onboard-record:Ord 2025-44', 'place:1', 'Ord 2025-44', 'To Amend Title 20']);
    // summary, raw_status, status_label '', passed_at and url null, source onboard: fixed in the statement.
    expect(ins.text).toMatch(/\(gen_random_uuid\(\), \$1, \$2, \$3, \$4, \$5, '', '', '', NULL, NULL, 'onboard'\)/);
    expect(ins.text).toMatch(/\(id, session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label,\s+passed_at, url, source\)/);
    const sess = db.calls.filter((c: any) => /legislative_sessions/.test(c.text));
    expect(JSON.stringify(sess.map((c: any) => c.params))).toContain('onboard-2025');
  });

  it('never touches a feed row', async () => {
    const db = billsTable([{ id: 'feed1', external_id: 'onboard-6440', number: 'Ord 21-05', title: 'Feed title' }]);
    const r = await writeRecordBills(db, 'place:1', [recordBill({ itemNumber: 'Ord 21-05', title: 'Heading title' })]);
    expect(r).toEqual({ made: 0, retitled: 0, skipped: 1 });
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0].title).toBe('Feed title');
    expect(db.calls.some((c: any) => /^\s*(UPDATE|INSERT)/.test(c.text) && /legislative_bills/.test(c.text))).toBe(false);
  });

  it('is safe to repeat', async () => {
    const db = billsTable();
    await writeRecordBills(db, 'place:1', [recordBill()]);
    const again = await writeRecordBills(db, 'place:1', [recordBill()]);
    expect(again).toEqual({ made: 0, retitled: 0, skipped: 0 });
    expect(db.rows).toHaveLength(1);
  });

  it('retitles an existing record row when the winning heading changed', async () => {
    const db = billsTable([{ id: 'rec1', external_id: 'onboard-record:Ord 2025-44', number: 'Ord 2025-44', title: 'Old' }]);
    const r = await writeRecordBills(db, 'place:1', [recordBill({ title: 'New' })]);
    expect(r).toEqual({ made: 0, retitled: 1, skipped: 0 });
    expect(db.rows[0]).toMatchObject({ id: 'rec1', title: 'New' });
  });

  it('skips an item with two bills: never a twin', async () => {
    const db = billsTable([
      { id: 'a', external_id: 'onboard-1', number: 'Ord 21-05', title: 'A' },
      { id: 'b', external_id: 'onboard-2', number: 'Ord 2021-05', title: 'B' },
    ]);
    const r = await writeRecordBills(db, 'place:1', [recordBill({ itemNumber: 'Ord 21-05' })]);
    expect(r).toEqual({ made: 0, retitled: 0, skipped: 1 });
    expect(db.rows).toHaveLength(2);
  });
});

describe('writeFeed takeover', () => {
  it('writeFeed takes over a record row', async () => {
    const db = billsTable([{ id: 'rec1', external_id: 'onboard-record:Ord 2026-31', number: 'Ord 2026-31', title: 'Heading title' }]);
    const feedItem: FeedItem = {
      feedId: 6440, type: 'Ordinance', number: '2026-31', itemNumber: 'Ord 2026-31', title: 'Feed title', synopsis: null,
      status: 'Adopted', final: null, firstActionDate: null, pageUrl: 'https://x/6440',
    };
    await writeFeed(db, 'place:1', [feedItem]);
    expect(db.rows).toHaveLength(1);
    expect(db.rows[0]).toMatchObject({ id: 'rec1', external_id: 'onboard-6440', title: 'Feed title' });
    const take = db.calls.find((c: any) => /SET external_id/.test(c.text));
    expect(take.text).toMatch(/external_id LIKE 'onboard-record:%'/);
    expect(take.text).toMatch(/NOT EXISTS/);
    expect(take.params).toEqual(['place:1', 'onboard-6440', ['Ord 2026-31', 'Ord 26-31']]);
  });

  it('leaves a feed row it already has alone', async () => {
    const db = billsTable([
      { id: 'feed1', external_id: 'onboard-6440', number: 'Ord 2026-31', title: 'Old feed title' },
      { id: 'rec1', external_id: 'onboard-record:Ord 2026-31', number: 'Ord 2026-31', title: 'Heading title' },
    ]);
    await writeFeed(db, 'place:1', [{
      feedId: 6440, type: 'Ordinance', number: '2026-31', itemNumber: 'Ord 2026-31', title: 'Feed title', synopsis: null,
      status: 'Adopted', final: null, firstActionDate: null, pageUrl: 'https://x/6440',
    }]);
    expect(db.rows.find((r: any) => r.id === 'rec1').external_id).toBe('onboard-record:Ord 2026-31');
    expect(db.rows.find((r: any) => r.id === 'feed1').title).toBe('Feed title');
  });
});

describe('findBill', () => {
  it('findBill matches either year form', async () => {
    const db = billsTable([{ id: 'b1', external_id: 'onboard-1', number: 'Ord 21-05', title: 'T' }]);
    expect(await findBill(db, 'place:1', 'Ord 2021-05')).toMatchObject({ id: 'b1' });
    expect(await findBill(db, 'place:1', 'Ord 21-05')).toMatchObject({ id: 'b1' });
    expect(await findBill(db, 'place:1', 'Ord 2021-06')).toBeNull();
    const q = db.calls[0];
    expect(q.text).toMatch(/source = 'onboard'/);
    expect(q.text).toMatch(/number = ANY\(\$2\)/);
    expect(q.text).toMatch(/LIMIT 2/);
  });

  it('findBill returns ambiguous for two rows', async () => {
    const db = billsTable([
      { id: 'a', external_id: 'onboard-1', number: 'Ord 21-05', title: 'A' },
      { id: 'b', external_id: 'onboard-2', number: 'Ord 2021-05', title: 'B' },
    ]);
    expect(await findBill(db, 'place:1', 'Ord 21-05')).toBe('ambiguous');
  });
});
