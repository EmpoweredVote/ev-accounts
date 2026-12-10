import { vi, describe, it, expect, beforeEach } from 'vitest';

/**
 * 🔴 GET /politicians/:id/endorsements ANSWERED 500 FOR EVERY POLITICIAN, FROM THE DAY IT
 * SHIPPED UNTIL 2026-12-09.
 *
 * The query selected the column "org.issue". The column is "org.issue_name". Postgres answered
 * "42703: column org.issue does not exist" on every request, the route caught it and returned
 * INTERNAL_ERROR, and the frontend's publicFetch returns { data, error } — so the profile page
 * rendered without endorsements and nothing anywhere looked broken. A whole endpoint was dead
 * and no page, log line or test said so.
 *
 * There is real data behind it: the first three rows on production are SEIU Local 721, DSA-LA
 * and Unite Here! Local 11. Readers have never been shown any of them.
 *
 * ⚠ A MOCKED TEST CANNOT SEE A COLUMN THAT DOES NOT EXIST — that is precisely how this
 * survived. So these guard the TEXT, which is all a mocked test can do. The real check is that
 * the query now runs against production, which it does.
 */
const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }));
vi.mock('./db.js', () => ({ pool: { query: mockQuery } }));

import { getEndorsementsByPolitician } from './essentialsProfileService.js';

const PID = '11111111-1111-4111-8111-111111111111';

/**
 * The query carries an explanation above the column, and that explanation NAMES the old broken
 * reference. An assertion over the whole string therefore matches the prose and fails on a file
 * that is perfectly correct — it did, on the first run. So assert over the SQL the planner
 * sees, not the comment a human reads. Both controls exist because a stripper can fail in
 * either direction: removing too much, or leaving a comment behind.
 */
function sqlWithoutComments(raw: string): string {
  const sql = raw
    .split('\n')
    .filter((line) => !/^\s*--/.test(line))
    .join('\n');
  expect(sql, 'the stripper removed the query itself').toContain('FROM essentials.endorsements');
  expect(sql, 'the stripper left a comment line behind').not.toContain('42703');
  return sql;
}

describe('getEndorsementsByPolitician', () => {
  beforeEach(() => mockQuery.mockReset());

  it('reads the column the table actually has', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getEndorsementsByPolitician(PID);

    expect(mockQuery, 'no query was issued at all').toHaveBeenCalledTimes(1);
    const sql = sqlWithoutComments(mockQuery.mock.calls[0][0] as string);

    expect(sql).toContain('org.issue_name');
    // 🔴 the assertion that would have caught the original defect
    expect(sql).not.toMatch(/COALESCE\(org\.issue,/);
    expect(sql).not.toMatch(/\borg\.issue\b(?!_name)/);
  });

  it('keeps the response key the frontend reads', async () => {
    // Renaming the SOURCE column must not rename the FIELD. organization_issue is what the
    // profile page looks for; changing it would be a second, quieter break.
    mockQuery.mockResolvedValue({
      rows: [{
        endorser_string: 'SEIU Local 721', recommendation: 'PRO', status: 'endorsed',
        election_date: null, organization_name: '', organization_description: '',
        organization_logo_url: '', organization_issue: 'Labor',
      }],
    });
    const [row] = await getEndorsementsByPolitician(PID);
    expect(mockQuery.mock.calls[0][0]).toContain('AS organization_issue');
    expect(row.organization_issue).toBe('Labor');
    expect(row.endorser_string).toBe('SEIU Local 721');
  });

  it('passes the politician id as a parameter, never interpolated', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getEndorsementsByPolitician(PID);
    expect(mockQuery.mock.calls[0][1]).toEqual([PID]);
    expect(mockQuery.mock.calls[0][0]).not.toContain(PID);
  });
});
