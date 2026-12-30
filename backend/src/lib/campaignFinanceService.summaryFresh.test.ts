import { vi, describe, it, expect, beforeEach } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('./db.js', () => ({ pool: { query } }));

import { refreshSummaryAggForSource, summaryAggIsFresh } from './campaignFinanceService.js';
import { totalsAreDue } from './contributionTotals.js';

const NOW = new Date('2026-12-30T12:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);
// '0000' gives the shortest limit (7 days), '0006' the longest (13).
const SHORT = '00000000-0000-4000-8000-000000000000';
const LONG = '00060000-0000-4000-8000-000000000000';

beforeEach(() => { query.mockReset(); });

describe('summaryAggIsFresh', () => {
  it.each([[SHORT, 6, true], [SHORT, 8, false], [LONG, 8, true], [LONG, 14, false]])('%s at %i days: %s', async (id, age, want) => {
    query.mockResolvedValue({ rows: [{ oldest: daysAgo(age) }] });
    expect(await summaryAggIsFresh(id, NOW)).toBe(want);
  });

  it('is never fresh without a summary row, or when the read fails', async () => {
    query.mockResolvedValue({ rows: [{ oldest: null }] });
    expect(await summaryAggIsFresh(SHORT, NOW)).toBe(false);
    query.mockRejectedValue(new Error('down'));
    expect(await summaryAggIsFresh(SHORT, NOW)).toBe(false);
  });
});

describe('a refresh that fails', () => {
  it('marks the summary old, so the next run refreshes it, and passes the error on', async () => {
    query.mockRejectedValueOnce(new Error('statement timeout')).mockResolvedValue({ rows: [] });
    await expect(refreshSummaryAggForSource(SHORT)).rejects.toThrow('statement timeout');
    expect(query.mock.calls[1][0]).toMatch(/SET refreshed_at = 'epoch'/);
    expect(query.mock.calls[1][1]).toEqual([SHORT]);
    query.mockResolvedValue({ rows: [{ oldest: new Date(0) }] });
    expect(await summaryAggIsFresh(SHORT, NOW)).toBe(false);
  });
});

describe('totalsAreDue', () => {
  it('runs on Monday and Thursday (UTC), before the Tuesday and Friday briefings', () => {
    const days = [0, 1, 2, 3, 4, 5, 6].map((d) => new Date(Date.UTC(2027, 0, 3 + d, 15)));   // 2027-01-03 is a Sunday
    expect(days.map((d) => totalsAreDue(d, new Date(d.getTime() - 86_400_000)))).toEqual([false, true, false, false, true, false, false]);
  });

  it('runs on any day when the row is missing or over four days old', () => {
    expect(totalsAreDue(NOW, null)).toBe(true);
    expect(totalsAreDue(NOW, daysAgo(5))).toBe(true);
    expect(totalsAreDue(NOW, daysAgo(2))).toBe(false);
  });
});
