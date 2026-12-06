import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';

const query = vi.fn();
vi.mock('../lib/db.js', () => ({ pool: { query: (...a: unknown[]) => query(...a) } }));

const { requireMeetingReviewer, isAdminUser } = await import('./requireMeetingReviewer.js');

async function run() {
  let status: number | null = null;
  let body: unknown = null;
  let nexted = false;
  const res = {
    status: (c: number) => {
      status = c;
      return res;
    },
    json: (b: unknown) => {
      body = b;
      return res;
    },
  } as unknown as Response;
  const next: NextFunction = () => {
    nexted = true;
  };
  await requireMeetingReviewer({ userId: 'u1' } as unknown as Request, res, next);
  return { status, body, nexted };
}

describe('requireMeetingReviewer', () => {
  beforeEach(() => query.mockReset());

  it('admin passes without role lookup', async () => {
    query.mockResolvedValueOnce({ rowCount: 1 });
    const r = await run();
    expect(r.nexted).toBe(true);
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('role holder passes', async () => {
    query.mockResolvedValueOnce({ rowCount: 0 }).mockResolvedValueOnce({ rowCount: 1 });
    const r = await run();
    expect(r.nexted).toBe(true);
    expect(query.mock.calls[1][1]).toEqual(['u1']);
    expect(query.mock.calls[1][0]).toContain("'meeting_reviewer'");
  });

  it('revoked role -> 403 (the query filters revoked_at IS NULL, so no row)', async () => {
    query.mockResolvedValueOnce({ rowCount: 0 }).mockResolvedValueOnce({ rowCount: 0 });
    const r = await run();
    expect(r.nexted).toBe(false);
    expect(r.status).toBe(403);
    expect(query.mock.calls[1][0]).toContain('revoked_at IS NULL');
  });

  it('neither -> 403 with body', async () => {
    query.mockResolvedValue({ rowCount: 0 });
    const r = await run();
    expect(r.status).toBe(403);
    expect(r.body).toEqual({ error: 'Meeting reviewer access required' });
  });
});

describe('isAdminUser', () => {
  beforeEach(() => query.mockReset());

  it('returns false for unknown user', async () => {
    query.mockResolvedValueOnce({ rowCount: 0 });
    expect(await isAdminUser('nobody')).toBe(false);
  });

  it('returns true for admin', async () => {
    query.mockResolvedValueOnce({ rowCount: 1 });
    expect(await isAdminUser('a')).toBe(true);
  });
});
