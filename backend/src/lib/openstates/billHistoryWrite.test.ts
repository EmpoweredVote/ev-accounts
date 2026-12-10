import { describe, expect, it } from 'vitest';
import type { SessionPlan } from './billHistory.js';
import { BILL_BATCH, LEGISCAN_DISK_QUEUE_REASON, QUEUE_REASON, VOTE_BATCH, sessionIdShapeOk, writeSessionPlan, writeSubjectsAndQueue } from './billHistoryWrite.js';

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
function fakeDb(held: Partial<Record<'sessions' | 'bills' | 'votes' | 'staleCosponsor', boolean>> = {}) {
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
    if (sql.includes('DELETE FROM essentials.legislative_bill_cosponsors')) return { rows: [], rowCount: held.staleCosponsor ? 1 : 0 };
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
    expect(w).toEqual({ sessionId: 'ses-1', bills: 2, sponsors: 1, cosponsorsInserted: 1, cosponsorsDroppedAsSponsor: 0, votes: 2, subjectsAdded: 2, subjectsRemoved: 0, queued: 2 });
    for (const c of db.calls.filter((x) => /DO UPDATE/.test(x.sql))) expect(c.sql).toMatch(/WHERE essentials\.legislative_\w+\.source = 'openstates'/);
    const vote = db.calls.find((c) => c.sql.includes('INTO essentials.legislative_votes'))!;
    expect(vote.params.slice(0, 4)).toEqual(['pol-0', 'row-ocd-bill/1', 'ses-1', 'ocd-vote/1']);
  });

  // A lead named later (South Dakota from the record, task 39) was stored as a cosponsor by the earlier run: a bill's
  // sponsor is never also its cosponsor (both importers keep them apart), so that one link goes, for planned pairs only.
  it('drops a stored cosponsor link of the bill\'s planned sponsor, on this source\'s bills, and counts it', async () => {
    const db = fakeDb({ staleCosponsor: true });
    const w = await writeSessionPlan(db.query, plan());
    expect(w.cosponsorsDroppedAsSponsor).toBe(1);
    const del = db.calls.filter((c) => c.sql.includes('DELETE FROM essentials.legislative_bill_cosponsors'));
    expect(del).toHaveLength(1);
    expect(del[0].params).toEqual(['row-ocd-bill/1', 'pol-A']);
    expect(del[0].sql).toMatch(/b\.source = 'openstates'/);
    const at = (needle: string) => db.calls.findIndex((c) => c.sql.includes(needle));
    expect(at('DELETE FROM essentials.legislative_bill_cosponsors')).toBeGreaterThan(at('INTO essentials.legislative_bills'));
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

describe('writeSessionPlan with a LegiScan disk plan (task 4.IN-b)', () => {
  const lsPlan = (): SessionPlan => {
    const p = plan();
    p.identifier = '1408';
    p.session = { ...p.session!, externalId: '1408', name: '2017 Indiana Regular Session', jurisdiction: 'indiana', source: 'legiscan' };
    p.bills = p.bills.map((b, i) => ({ ...b, externalId: `legiscan-${100 + i}` }));
    p.votes = p.votes.map((v) => ({ ...v, billExternalId: 'legiscan-100', externalVoteId: 'legiscan-500' }));
    return p;
  };

  it("writes every row with source 'legiscan' and guards every DO UPDATE with it, never 'openstates'", async () => {
    const db = fakeDb();
    await writeSessionPlan(db.query, lsPlan());
    const writes = db.calls.filter((c) => /INTO essentials\.legislative_(sessions|bills|votes)/.test(c.sql));
    expect(writes.length).toBe(3);
    for (const c of writes) {
      expect(c.sql).toContain("'legiscan'");
      expect(c.sql).not.toContain("'openstates'");
      expect(c.sql).toMatch(/WHERE essentials\.legislative_\w+\.source = 'legiscan'/);
    }
  });

  it("stores subjects as source legiscan and queues with reason 'legiscan-backfill'", async () => {
    const db = fakeDb();
    await writeSessionPlan(db.query, lsPlan());
    const sync = db.calls.find((c) => c.sql.includes('essentials.bill_source_subjects'))!;
    expect(JSON.parse(sync.params[0] as string).map((r: { source: string }) => r.source)).toEqual(['legiscan', 'legiscan']);
    const q = db.calls.find((c) => /INSERT INTO essentials\.bill_topic_queue/.test(c.sql) && !c.sql.includes('bill_source_subjects'))!;
    expect(q.params[1]).toBe(LEGISCAN_DISK_QUEUE_REASON);
    expect(LEGISCAN_DISK_QUEUE_REASON).not.toBe(QUEUE_REASON);
  });

  it('refuses a session id that is not its source\'s shape (an Open States id under legiscan, a made-up LegiScan id)', async () => {
    const a = lsPlan(); a.session!.externalId = 'openstates:2017';
    await expect(writeSessionPlan(fakeDb().query, a)).rejects.toThrow(/not a legiscan session row/);
    const b = lsPlan(); b.session!.externalId = '900104';
    await expect(writeSessionPlan(fakeDb().query, b)).rejects.toThrow(/not a legiscan session row/);
    const c = plan(); c.session!.externalId = '2017';
    await expect(writeSessionPlan(fakeDb().query, c)).rejects.toThrow(/not a openstates session row/);
  });

  it('takes a LegiScan series session id `<id>:<from>-<to>` (TN 112S1, CA_0705), with the same made-up-id rule', () => {
    expect(sessionIdShapeOk('legiscan', '1777:7000-7999')).toBe(true);
    expect(sessionIdShapeOk('legiscan', '1777')).toBe(true);
    for (const bad of ['900001:7000-7999', '1777:7999-7000', '1777:7000', '1777:x-y', '1777:7000-7999x']) {
      expect(sessionIdShapeOk('legiscan', bad)).toBe(false);
    }
  });
});

// task 9x FL follow-ups (2026-12-08): --only-people on a session a LegiScan supplement filled must not write the plan's
// NULL over a stored sponsor, and drops a cosponsor link only where the stored sponsor is the planned one.
describe('writeSessionPlan fillSponsorOnly (--only-people on a supplemented session)', () => {
  it('by default sets the planned sponsor (a NULL included) over the stored one', async () => {
    const db = fakeDb();
    await writeSessionPlan(db.query, plan());
    const bills = db.calls.find((c) => c.sql.includes('INTO essentials.legislative_bills'))!;
    expect(bills.sql).toMatch(/sponsor_id = EXCLUDED\.sponsor_id,/);
  });
  it('with fillSponsorOnly keeps a stored sponsor and fills only a NULL', async () => {
    const db = fakeDb();
    await writeSessionPlan(db.query, plan(), { fillSponsorOnly: true });
    const bills = db.calls.find((c) => c.sql.includes('INTO essentials.legislative_bills'))!;
    expect(bills.sql).toMatch(/sponsor_id = COALESCE\(essentials\.legislative_bills\.sponsor_id, EXCLUDED\.sponsor_id\),/);
    expect(bills.sql).not.toMatch(/sponsor_id = EXCLUDED\.sponsor_id/);
  });
  it('with fillSponsorOnly drops a cosponsor link only where the stored sponsor is the planned one', async () => {
    const db = fakeDb({ staleCosponsor: true });
    await writeSessionPlan(db.query, plan(), { fillSponsorOnly: true });
    const del = db.calls.find((c) => c.sql.includes('DELETE FROM essentials.legislative_bill_cosponsors'))!;
    expect(del.sql).toMatch(/AND b\.sponsor_id = v\.politician_id/);
    const plain = fakeDb({ staleCosponsor: true });
    await writeSessionPlan(plain.query, plan());
    expect(plain.calls.find((c) => c.sql.includes('DELETE FROM essentials.legislative_bill_cosponsors'))!.sql).not.toMatch(/b\.sponsor_id = v\.politician_id/);
  });
});
