/**
 * The votes and bills routes are fast on a first request only while their SQL fits CA_0867 and CA_0868. A wrong order or
 * an extra column still returns the right rows, so nothing else would notice.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const query = vi.hoisted(() => vi.fn());
vi.mock('./db.js', () => ({ pool: { query } }));

import { getBillsByPolitician, getVotesByPolitician } from './essentialsLegislativeService.js';

const ID = '00000000-0000-4000-8000-000000000001';
const sql = () => (query.mock.calls[0][0] as string).replace(/\s+/g, ' ');

beforeEach(() => query.mockReset().mockResolvedValue({ rows: [] }));

describe('newest-first SQL fits its indexes', () => {
  it('votes: orders exactly as idx_leg_votes_politician_date', async () => {
    await getVotesByPolitician(ID, 100);
    expect(sql()).toMatch(/WHERE v\.politician_id = \$1 ORDER BY v\.vote_date DESC NULLS LAST LIMIT \$2/);
  });

  it.each([false, true])('bills: picks the newest ids from the covering index alone (all statuses: %s)', async (all) => {
    await getBillsByPolitician(ID, 200, all);
    const pick = sql().match(/WITH newest AS MATERIALIZED \((.*LIMIT \$2) \)/)?.[1];
    expect(pick).toBeDefined();
    const columns = new Set([...pick!.matchAll(/\bb\.(\w+)/g)].map((m) => m[1]));
    expect([...columns].sort()).toEqual(all ? ['id', 'introduced_at'] : ['id', 'introduced_at', 'status_label']);
  });
});
