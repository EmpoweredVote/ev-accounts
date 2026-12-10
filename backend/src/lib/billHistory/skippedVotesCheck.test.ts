import { describe, expect, it } from 'vitest';
import { measureSkippedVotes } from './skippedVotesCheck.js';
import type { SkippedRow } from './skippedPeople.js';

const S1 = '11111111-0000-0000-0000-000000000001';
const P1 = 'aaaaaaaa-0000-0000-0000-000000000001';
const P2 = 'bbbbbbbb-0000-0000-0000-000000000002';
const row = (personId: string, votes: number, name = `N${personId}`): SkippedRow => ({
  state: 'MO', source: 'legiscan', loader: 'legiscan-supplement', sessionId: S1, session: '2018', legiscanSession: '1500',
  flags: '--no-chamber', personId, name, role: 'Rep', district: 'HD-080', votes, sponsorships: 0, reason: 'not_held', report: 'r',
});

/** Answers the three reads by what they select; records every statement. */
function fakeDb(opts: { map: unknown[]; votes: unknown[]; links?: unknown[] }) {
  const seen: { sql: string; params: unknown[] }[] = [];
  return {
    seen,
    query: async (sql: string, params: unknown[] = []) => {
      seen.push({ sql, params });
      if (sql.includes('legislative_politician_id_map')) return { rows: opts.map };
      if (sql.includes('FROM essentials.legislative_votes')) return { rows: opts.votes };
      if (sql.includes('legislative_bill_cosponsors')) return { rows: opts.links ?? [] };
      throw new Error('unexpected query ' + sql);
    },
  };
}

describe('measureSkippedVotes — the weekly check', () => {
  it('counts linked people whose skipped votes are not stored, and names them', async () => {
    const db = fakeDb({
      map: [{ id_type: 'legiscan', id_value: '1', politician_id: P1, match_method: 'manual' },
        { id_type: 'legiscan', id_value: '2', politician_id: P2, match_method: 'seat' }],
      votes: [{ politician_id: P1, session_id: S1, votes: 30, legiscan_votes: 30 }],
    });
    const r = await measureSkippedVotes(db as never, [row('1', 30), row('2', 40, 'Dan Stacy'), row('3', 50)]);
    expect(r.count).toBe(1);
    expect(r.examples).toEqual(['Dan Stacy (MO 2018 legiscan-supplement, 40 votes; legiscan:2)']);
    expect(r.waiting).toBe(1);
    expect(r.loaded).toBe(1);
  });

  it('reads votes only by politician_id (an index that leads with it), never the whole table', async () => {
    const db = fakeDb({ map: [{ id_type: 'legiscan', id_value: '1', politician_id: P1, match_method: 'manual' }], votes: [] });
    await measureSkippedVotes(db as never, [row('1', 3)]);
    const v = db.seen.find((q) => q.sql.includes('FROM essentials.legislative_votes'))!;
    expect(v.sql).toMatch(/WHERE politician_id = ANY\(\$1::uuid\[\]\)/);
    expect(v.params[0]).toEqual([P1]);
  });

  it('reads no vote at all when nobody in the list is linked', async () => {
    const db = fakeDb({ map: [], votes: [] });
    const r = await measureSkippedVotes(db as never, [row('1', 3)]);
    expect(r.count).toBe(0);
    expect(db.seen.some((q) => q.sql.includes('legislative_votes'))).toBe(false);
  });

  it('a row with sponsorships only is loaded once a sponsorship or cosponsor link is stored', async () => {
    const r0 = { ...row('1', 0), sponsorships: 4 };
    const map = [{ id_type: 'legiscan', id_value: '1', politician_id: P1, match_method: 'manual' }];
    expect((await measureSkippedVotes(fakeDb({ map, votes: [] }) as never, [r0])).count).toBe(1);
    expect((await measureSkippedVotes(fakeDb({ map, votes: [], links: [{ politician_id: P1, session_id: S1, links: 2 }] }) as never, [r0])).count).toBe(0);
  });
});
