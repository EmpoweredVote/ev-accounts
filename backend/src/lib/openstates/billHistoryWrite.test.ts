import { describe, expect, it } from 'vitest';
import type { SessionPlan } from './billHistory.js';
import { BILL_BATCH, QUEUE_REASON, VOTE_BATCH, writeSessionPlan, writeSubjectsAndQueue } from './billHistoryWrite.js';

function plan(votes = 2): SessionPlan {
  const bill = (id: string, sponsorId: string | null, cosponsorIds: string[], subjects: string[] = []) => ({
    externalId: id, number: `HB ${id.slice(-1)}`, title: 't', summary: null, rawStatus: null, statusLabel: 'Introduced',
    introducedAt: '2017-01-09', passedAt: null, signedAt: null, url: null, sponsorId, cosponsorIds, subjects,
  });
  return {
    identifier: '2017-2018', status: 'load',
    session: { externalId: 'openstates:2017-2018', jurisdiction: 'washington', name: '2017-2018 Washington Regular Session', startDate: '2017-01-09', endDate: '2018-03-08', isCurrent: false, source: 'openstates' },
    bills: [bill('ocd-bill/1', 'pol-A', ['pol-B'], ['TAXES', 'RESOLUTIONS, HONORS']), bill('ocd-bill/2', null, [])],
    votes: Array.from({ length: votes }, (_, i) => ({
      politicianId: `pol-${i}`, billExternalId: 'ocd-bill/1', billNumber: 'HB 1', chamber: 'lower', externalVoteId: 'ocd-vote/1',
      voteQuestion: 'final passage', position: 'Yea', voteDate: '2017-02-01', result: 'passed', yeaCount: 90, nayCount: 8,
    })),
    counts: {} as SessionPlan['counts'], unmatched: [],
  };
}

/** A fake database. `held` names the tables where another source's row blocks the upsert. */
function fakeDb(held: Partial<Record<'sessions' | 'bills' | 'votes', boolean>> = {}) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const query = async (sql: string, params: unknown[]) => {
    calls.push({ sql, params });
    if (sql.includes('INTO essentials.legislative_sessions')) return { rows: held.sessions ? [] : [{ id: 'ses-1' }] };
    if (sql.includes('INTO essentials.legislative_bills')) {
      const rows = [];
      for (let i = 0; i < params.length; i += 13) if (!(held.bills && i === 0)) rows.push({ external_id: params[i + 1], id: `row-${params[i + 1]}` });
      return { rows };
    }
    if (sql.includes('INTO essentials.legislative_bill_cosponsors')) return { rows: [], rowCount: params.length / 2 };
    if (sql.includes('INTO essentials.legislative_votes')) return { rows: [], rowCount: params.length / 10 - (held.votes ? 1 : 0) };
    if (sql.includes('essentials.bill_source_subjects')) {
      const rows = JSON.parse(params[0] as string) as unknown[];
      return { rows: [{ removed: 0, added: rows.length, queued: rows.length ? 1 : 0 }] };
    }
    if (sql.includes('INTO essentials.bill_topic_queue')) return { rows: [], rowCount: (params[0] as string[]).length - 1 };
    throw new Error(`unexpected: ${sql}`);
  };
  return { query, calls };
}

describe('writeSessionPlan (ADR 0010 § 3)', () => {
  it('writes the session, bills with sponsor, cosponsors and votes, on Open States ids only', async () => {
    const db = fakeDb();
    const w = await writeSessionPlan(db.query, plan());
    expect(w).toEqual({ sessionId: 'ses-1', bills: 2, sponsors: 1, cosponsorsInserted: 1, votes: 2, subjectsAdded: 2, subjectsRemoved: 0, queued: 2 });
    for (const c of db.calls.filter((x) => /DO UPDATE/.test(x.sql))) expect(c.sql).toMatch(/WHERE essentials\.legislative_\w+\.source = 'openstates'/);
    const vote = db.calls.find((c) => c.sql.includes('INTO essentials.legislative_votes'))!;
    expect(vote.params.slice(0, 4)).toEqual(['pol-0', 'row-ocd-bill/1', 'ses-1', 'ocd-vote/1']);
  });

  it('stores subjects as source openstates and queues EVERY bill written, subjects or not (task 1.4)', async () => {
    const db = fakeDb();
    await writeSessionPlan(db.query, plan());
    const sync = db.calls.find((c) => c.sql.includes('essentials.bill_source_subjects'))!;
    expect(JSON.parse(sync.params[0] as string)).toEqual([
      { bill_id: 'row-ocd-bill/1', source: 'openstates', subject: 'TAXES' },
      { bill_id: 'row-ocd-bill/1', source: 'openstates', subject: 'RESOLUTIONS, HONORS' },
    ]);
    expect(sync.params.slice(1)).toEqual([['row-ocd-bill/1', 'row-ocd-bill/2'], ['openstates']]);
    const q = db.calls.filter((c) => /INSERT INTO essentials\.bill_topic_queue/.test(c.sql) && !c.sql.includes('bill_source_subjects'));
    expect(q).toHaveLength(1);
    expect(q[0].params).toEqual([['row-ocd-bill/1', 'row-ocd-bill/2'], QUEUE_REASON]);
    // Order: subjects and queue come after the bills, so they name real row ids.
    const at = (needle: string) => db.calls.findIndex((c) => c.sql.includes(needle));
    expect(at('bill_source_subjects')).toBeGreaterThan(at('INTO essentials.legislative_bills'));
  });

  it('queues in batches of BILL_BATCH and refuses a plan bill with no row id', async () => {
    const p = plan(0);
    p.bills = Array.from({ length: BILL_BATCH + 1 }, (_, i) => ({ ...p.bills[1], externalId: `ocd-bill/x${i}` }));
    const ids = new Map(p.bills.map((b) => [b.externalId, `row-${b.externalId}`]));
    const db = fakeDb();
    await writeSubjectsAndQueue(db.query, p, ids);
    const q = db.calls.filter((c) => /INSERT INTO essentials\.bill_topic_queue/.test(c.sql) && !c.sql.includes('bill_source_subjects'));
    expect(q.map((c) => (c.params[0] as string[]).length)).toEqual([BILL_BATCH, 1]);
    ids.delete('ocd-bill/x3');
    await expect(writeSubjectsAndQueue(fakeDb().query, p, ids)).rejects.toThrow(/ocd-bill\/x3 has no row id/);
  });

  it('refuses when a session, a bill or a vote already belongs to another source (never overwrites LegiScan)', async () => {
    await expect(writeSessionPlan(fakeDb({ sessions: true }).query, plan())).rejects.toThrow(/session .* another source/);
    await expect(writeSessionPlan(fakeDb({ bills: true }).query, plan())).rejects.toThrow(/1 bill\(s\) already held/);
    await expect(writeSessionPlan(fakeDb({ votes: true }).query, plan())).rejects.toThrow(/1 vote row\(s\) already held/);
  });

  it('writes votes in batches below the 65,535-value limit', async () => {
    const db = fakeDb();
    const w = await writeSessionPlan(db.query, plan(VOTE_BATCH + 3));
    const batches = db.calls.filter((c) => c.sql.includes('INTO essentials.legislative_votes'));
    expect(batches.map((b) => b.params.length)).toEqual([VOTE_BATCH * 10, 30]);
    expect(Math.max(...db.calls.map((c) => c.params.length))).toBeLessThan(65_535);
    expect(w.votes).toBe(VOTE_BATCH + 3);
  });
});
