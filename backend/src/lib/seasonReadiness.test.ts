/**
 * The open-season guard (spec 2026-12-12 §9.3, plan Task 10): the route opens a draft season only when a readiness
 * record written by `season:ready` still matches the database, topic by topic, field by field.
 */
import { describe, it, expect } from 'vitest';
import { checkReadiness, compareSnapshots, READINESS_TABLE, type Snapshot } from './seasonReadiness.js';

const SEASON = '11111111-1111-4111-8111-111111111111';
const REV = (n: number) => `aaaaaaaa-aaaa-4aaa-8aaa-${String(n).padStart(12, '0')}`;
const TOPIC = (n: number) => `bbbbbbbb-bbbb-4bbb-8bbb-${String(n).padStart(12, '0')}`;

/** The database as the snapshot's three reads see it. */
type Db = {
  pins: { topic_id: string; key: string; revision_id: string }[];
  outcomes: { topic_id: string; outcome: string; n: number }[];
  review: { topic_id: string; status: string; n: number }[];
};
const DB: Db = {
  pins: [
    { topic_id: TOPIC(1), key: 'gun-policy', revision_id: REV(1) },
    { topic_id: TOPIC(2), key: 'voting-rights', revision_id: REV(2) },
  ],
  outcomes: [
    { topic_id: TOPIC(1), outcome: 'seated', n: 40 },
    { topic_id: TOPIC(2), outcome: 'seated', n: 12 },
    { topic_id: TOPIC(2), outcome: 'no-stance', n: 3 },
  ],
  review: [
    { topic_id: TOPIC(1), status: 'resolved', n: 40 },
    { topic_id: TOPIC(2), status: 'resolved', n: 15 },
  ],
};
/** The snapshot `season:ready` stored for DB. */
const RECORDED: Snapshot = {
  season_id: SEASON,
  topics: [
    { topic_id: TOPIC(1), key: 'gun-policy', revision_id: REV(1), outcomes: { seated: 40 }, review: { resolved: 40 } },
    { topic_id: TOPIC(2), key: 'voting-rights', revision_id: REV(2), outcomes: { 'no-stance': 3, seated: 12 }, review: { resolved: 15 } },
  ],
};

function fake(db: Db, record: Snapshot | null) {
  const calls: { sql: string; params: unknown[] }[] = [];
  return {
    calls,
    query: async (sql: string, params: unknown[] = []) => {
      calls.push({ sql, params });
      if (sql.includes(READINESS_TABLE)) return { rows: record ? [{ snapshot: record }] : [] };
      if (sql.includes('inform.season_questions')) return { rows: db.pins };
      if (sql.includes('inform.topic_research_outcomes')) return { rows: db.outcomes };
      if (sql.includes('inform.stance_research_review')) return { rows: db.review };
      throw new Error(`unexpected query: ${sql}`);
    },
  };
}

describe('checkReadiness', () => {
  it('no record for the season: not ok, and says to run season:ready', async () => {
    const c = fake(DB, null);
    const r = await checkReadiness(c, SEASON);
    expect(r).toEqual({ ok: false, reasons: ['no readiness record: run season:ready'] });
    const read = c.calls.find((q) => q.sql.includes(READINESS_TABLE))!;
    expect(read.sql).toMatch(/WHERE\s+season_id\s*=\s*\$1/);
    expect(read.sql).toMatch(/ORDER BY created_at DESC/);
    expect(read.sql).toMatch(/LIMIT 1/);
    expect(read.params).toEqual([SEASON]);
  });

  it('the database still matches the record: ok', async () => {
    expect(await checkReadiness(fake(DB, RECORDED), SEASON)).toEqual({ ok: true });
  });

  it('the rows arrive in another order: still ok (the comparison is by topic and field, not by text)', async () => {
    const db = { ...DB, outcomes: [...DB.outcomes].reverse(), pins: [...DB.pins].reverse() };
    expect(await checkReadiness(fake(db, RECORDED), SEASON)).toEqual({ ok: true });
  });

  it('a batch written after season:ready (one topic\'s review counts changed): not ok, naming that topic only', async () => {
    const db = { ...DB, review: [...DB.review, { topic_id: TOPIC(2), status: 'pending', n: 4 }] };
    const r = await checkReadiness(fake(db, RECORDED), SEASON);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reasons).toHaveLength(1);
    expect(r.reasons[0]).toContain('voting-rights');
    expect(r.reasons[0]).toContain('review.pending');
    expect(r.reasons.join('\n')).not.toContain('gun-policy');
  });

  it('a pin changed: not ok, naming the topic and revision_id', async () => {
    const db = { ...DB, pins: [DB.pins[0], { ...DB.pins[1], revision_id: REV(9) }] };
    const r = await checkReadiness(fake(db, RECORDED), SEASON);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.reasons).toEqual([expect.stringMatching(/voting-rights.*revision_id/)]);
    expect(r.reasons[0]).toContain(REV(2));
    expect(r.reasons[0]).toContain(REV(9));
  });

  it('an unreadable stored snapshot: not ok', async () => {
    const r = await checkReadiness(fake(DB, { nope: 1 } as unknown as Snapshot), SEASON);
    expect(r.ok).toBe(false);
  });
});

describe('compareSnapshots', () => {
  const cur = (): Snapshot => JSON.parse(JSON.stringify(RECORDED));

  it('equal: no reasons', () => {
    expect(compareSnapshots(RECORDED, cur())).toEqual([]);
  });

  it('a topic added to the season after the record: names it', () => {
    const c = cur();
    c.topics.push({ topic_id: TOPIC(3), key: 'housing', revision_id: REV(3), outcomes: {}, review: {} });
    expect(compareSnapshots(RECORDED, c)).toEqual([expect.stringMatching(/housing.*not in the readiness record/)]);
  });

  it('a topic removed from the season after the record: names it', () => {
    const c = cur();
    c.topics = c.topics.slice(0, 1);
    expect(compareSnapshots(RECORDED, c)).toEqual([expect.stringMatching(/voting-rights.*no longer in the season/)]);
  });

  it('an outcome count that went to zero (key gone) is a difference, named with its field', () => {
    const c = cur();
    c.topics[1].outcomes = { seated: 12 };
    expect(compareSnapshots(RECORDED, c)).toEqual([expect.stringMatching(/voting-rights.*outcomes\.no-stance.*3.*0/)]);
  });

  it('a different season id is a difference', () => {
    const c = cur();
    c.season_id = '22222222-2222-4222-8222-222222222222';
    expect(compareSnapshots(RECORDED, c)).toEqual([expect.stringMatching(/season_id/)]);
  });

  it('a topic id changed under the same key is a difference', () => {
    const c = cur();
    c.topics[0].topic_id = TOPIC(7);
    expect(compareSnapshots(RECORDED, c)).toEqual([expect.stringMatching(/gun-policy.*topic_id/)]);
  });
});
