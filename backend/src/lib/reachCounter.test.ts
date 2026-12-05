import { describe, it, expect, beforeEach } from 'vitest';
import { recordReach, flushReach, pendingReachForTests, resetReachForTests, MAX_PENDING_KEYS } from './reachCounter.js';

// ev-cto decision 0043, option B (CA_0465): count /api/geo answers as daily totals by place. Nothing that names a
// visitor may reach the database: only day, country, region, city and a count.

const IN = { country: 'US', region: 'Indiana', city: 'Bloomington' };
const DAY = new Date(Date.UTC(2026, 11, 4, 15));

function fakeDb() {
  const calls: Array<{ text: string; params: unknown[] }> = [];
  return {
    calls,
    async query(text: string, params: unknown[] = []) {
      calls.push({ text, params });
      return { rows: [] };
    },
  };
}

beforeEach(() => resetReachForTests());

describe('recordReach', () => {
  it('adds up visits per day and place', () => {
    recordReach(IN, 'Mozilla/5.0 (Macintosh)', DAY);
    recordReach(IN, 'Mozilla/5.0 (Macintosh)', DAY);
    recordReach({ country: 'US', region: 'Ohio', city: null }, 'Mozilla/5.0', DAY);
    expect(pendingReachForTests()).toEqual({
      '2026-12-04|US|Indiana|Bloomington': 2,
      '2026-12-04|US|Ohio|': 1,
    });
  });

  it('skips bots and scripts, and requests with no browser user agent', () => {
    recordReach(IN, 'Mozilla/5.0 (compatible; Googlebot/2.1)', DAY);
    recordReach(IN, 'Mozilla/5.0 HeadlessChrome/120', DAY);
    recordReach(IN, 'curl/8.0', DAY);
    recordReach(IN, undefined, DAY);
    expect(pendingReachForTests()).toEqual({});
  });

  it('stops growing past the cap instead of using unbounded memory', () => {
    for (let i = 0; i < MAX_PENDING_KEYS + 10; i++) recordReach({ country: 'US', region: 'X', city: `c${i}` }, 'Mozilla/5.0', DAY);
    expect(Object.keys(pendingReachForTests()).length).toBe(MAX_PENDING_KEYS);
  });
});

describe('flushReach', () => {
  it('writes one batched upsert of exactly day, country, region, city and visits, then clears', async () => {
    recordReach(IN, 'Mozilla/5.0', DAY);
    recordReach(IN, 'Mozilla/5.0', DAY);
    const db = fakeDb();
    await flushReach(db);
    expect(db.calls).toHaveLength(1);
    const { text, params } = db.calls[0]!;
    expect(text).toMatch(/INSERT INTO ops\.visitor_reach_daily \(day, country, region, city, visits\)/);
    expect(text).toMatch(/ON CONFLICT \(day, country, region, city\) DO UPDATE SET visits = ops\.visitor_reach_daily\.visits \+ EXCLUDED\.visits/);
    expect(params).toEqual([['2026-12-04'], ['US'], ['Indiana'], ['Bloomington'], [2]]);
    expect(pendingReachForTests()).toEqual({});
  });

  it('never writes the user agent or anything else that came with the request (positive control: it was supplied)', async () => {
    const ua = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) UniqueMarker/9.9';
    recordReach(IN, ua, DAY);
    const db = fakeDb();
    await flushReach(db);
    expect(JSON.stringify(db.calls)).not.toContain('UniqueMarker');
    expect((db.calls[0]!.params as unknown[]).length).toBe(5);
  });

  it('does nothing when there is nothing to write', async () => {
    const db = fakeDb();
    await flushReach(db);
    expect(db.calls).toHaveLength(0);
  });

  it('keeps the counts for the next flush when the write fails', async () => {
    recordReach(IN, 'Mozilla/5.0', DAY);
    await flushReach({ query: async () => { throw new Error('db down'); } });
    recordReach(IN, 'Mozilla/5.0', DAY);
    expect(pendingReachForTests()).toEqual({ '2026-12-04|US|Indiana|Bloomington': 2 });
  });
});
