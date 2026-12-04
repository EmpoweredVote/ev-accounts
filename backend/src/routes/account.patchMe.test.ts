import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// ---------------------------------------------------------------------------
// PATCH /api/account/me — the public name is NOT changed here.
//
// This route used to accept any display_name (1-100 characters) and write it to public.users and
// connect.connected_profiles. That skipped every public-name rule (sign-up redesign D13-D16): shape,
// blocklist, official names, uniqueness, the 30-day limit, the history row and the 90-day hold. It also
// left behavior.pseudonyms on the old name. No screen of ours called it, so it was a back door only.
// A name change now has exactly one way in: behavior.change_pseudonym, through the rename route.
//
// avatar_url still works, and is written by the server's own connection, not the member's token, so it
// survives the member-write revoke on public.users (CA migration in the same change).
// ---------------------------------------------------------------------------

const { poolQueryMock, requestDbMock } = vi.hoisted(() => ({
  poolQueryMock: vi.fn(),
  requestDbMock: vi.fn(),
}));

// account.ts also holds the self-delete route; its module and the cookie options load env.js.
vi.mock('../lib/accountDeletion.js', () => ({ checkSelfDeletion: vi.fn(), deleteAccountCompletely: vi.fn(), getSelfDeletionStatus: vi.fn() }));
vi.mock('../lib/sessionCookies.js', () => ({ evSessionCookieOptions: () => ({}), EV_SESSION_COOKIE: 'ev_session', WOS_SESSION_COOKIE: 'ev_wos_session', WOS_PENDING_COOKIE: 'ev_wos_pending' }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, requestDb: requestDbMock, adminRpc: vi.fn(async () => ({ data: null })) }));
vi.mock('../lib/db.js', () => ({ pool: { query: poolQueryMock } }));
vi.mock('../lib/geocodingService.js', () => ({ geocodeAddress: vi.fn(), GeocodingError: class extends Error {} }));
vi.mock('../lib/connectService.js', () => ({ getLocationConsent: vi.fn() }));
vi.mock('../lib/authService.js', () => ({ getRequestAuthUser: vi.fn(async () => ({ user: { email: 'member@example.org' } })) }));
vi.mock('../lib/adminService.js', () => ({ isUserAdmin: vi.fn(async () => false) }));
vi.mock('../lib/accountMeService.js', () => ({ getAccountMe: vi.fn() }));
vi.mock('../middleware/requireVerified.js', () => ({
  requireVerified: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: { userId?: string; accessToken?: string }, _res: unknown, next: () => void) => {
    req.userId = 'user-1';
    req.accessToken = 'token-1';
    next();
  },
}));
vi.mock('../middleware/tierGuards.js', () => ({
  requireConnected: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireInform: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import accountRouter from './account.js';

const app = express();
app.use(express.json());
app.use('/api/account', accountRouter);

const AVATAR = 'https://example.org/a.png';

/** A read-only stand-in for the member's client: every chain ends in a row for users, nothing else. */
function readOnlyDb() {
  const writes: string[] = [];
  const chain = (table: string): Record<string, unknown> => {
    const c: Record<string, unknown> = {};
    for (const m of ['select', 'eq', 'schema']) c[m] = () => c;
    for (const m of ['update', 'insert', 'upsert', 'delete']) c[m] = () => { writes.push(`${m}:${table}`); return c; };
    c.single = async () => ({ data: { id: 'user-1', display_name: 'Unchanged', avatar_url: AVATAR, created_at: 'x', updated_at: 'y' }, error: null });
    c.maybeSingle = async () => ({ data: null, error: null });
    return c;
  };
  const db = { from: (t: string) => chain(t), schema: () => ({ from: (t: string) => chain(t) }) };
  return { db, writes };
}

describe('PATCH /api/account/me', () => {
  let writes: string[];
  beforeEach(() => {
    poolQueryMock.mockReset();
    poolQueryMock.mockResolvedValue({ rows: [] });
    const r = readOnlyDb();
    writes = r.writes;
    requestDbMock.mockReset();
    requestDbMock.mockReturnValue(r.db);
  });

  it('refuses a display_name and writes nothing', async () => {
    const res = await request(app).patch('/api/account/me').send({ display_name: 'AnyNameAtAll' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('NAME_CHANGE_NOT_HERE');
    expect(poolQueryMock).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('refuses the whole request when display_name comes with avatar_url', async () => {
    const res = await request(app).patch('/api/account/me').send({ display_name: 'AnyNameAtAll', avatar_url: AVATAR });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('NAME_CHANGE_NOT_HERE');
    expect(poolQueryMock).not.toHaveBeenCalled();
    expect(writes).toEqual([]);
  });

  it('still updates avatar_url, through the server connection, without touching the name', async () => {
    const res = await request(app).patch('/api/account/me').send({ avatar_url: AVATAR });
    expect(res.status).toBe(200);
    expect(writes).toEqual([]); // not through the member's token
    const updates = poolQueryMock.mock.calls.filter(([sql]) => /^\s*UPDATE/i.test(String(sql)));
    expect(updates).toHaveLength(1);
    const [sql, params] = updates[0]!;
    expect(String(sql)).toMatch(/UPDATE public\.users\s+SET avatar_url = \$2/);
    expect(String(sql)).not.toMatch(/display_name/);
    expect(params).toEqual(['user-1', AVATAR]);
  });

  it('still answers 422 for an empty body', async () => {
    const res = await request(app).patch('/api/account/me').send({});
    expect(res.status).toBe(422);
  });
});
