import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * CA_0443: a party caucus role is shown without the party's name. The API must read public_title
 * before the official title, and return it in the `title` field the record page prints.
 */
const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }));
vi.mock('./db.js', () => ({ pool: { query: mockQuery } }));

import { getLeadershipByPolitician } from './essentialsLegislativeService.js';

describe('leadership titles', () => {
  beforeEach(() => mockQuery.mockReset());

  it('reads public_title before the official title', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getLeadershipByPolitician('11111111-1111-4111-8111-111111111111');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/COALESCE\(public_title, title, ''\) AS title/);
  });

  it('returns the shown title in the title field', async () => {
    mockQuery.mockResolvedValue({
      rows: [{ title: "Chair of their party's House caucus", chamber: 'house', is_current: true, start_date: null, end_date: null }],
    });
    const [row] = await getLeadershipByPolitician('11111111-1111-4111-8111-111111111111');
    expect(row.title).toBe("Chair of their party's House caucus");
  });
});
