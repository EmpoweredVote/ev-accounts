import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// ---------------------------------------------------------------------------
// POST /api/account/me/delete — a member deletes their own account (decision 2026-12-04).
//
// The guard is the real checkSelfDeletion (lib/accountDeletion.ts) running against a mocked pool, so the
// staff check and the typed-name comparison are tested as they run. Only deleteAccountCompletely is replaced:
// no database, Supabase, WorkOS or email call is made.
// ---------------------------------------------------------------------------

const { poolQueryMock, deleteMock } = vi.hoisted(() => ({
  poolQueryMock: vi.fn(),
  deleteMock: vi.fn(),
}));

vi.mock('../lib/env.js', () => ({ env: { NODE_ENV: 'test', COOKIE_DOMAIN: undefined } }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, requestDb: vi.fn(), adminRpc: vi.fn() }));
vi.mock('../lib/db.js', () => ({ pool: { query: poolQueryMock } }));
vi.mock('../lib/geocodingService.js', () => ({ geocodeAddress: vi.fn(), GeocodingError: class extends Error {} }));
vi.mock('../lib/connectService.js', () => ({ getLocationConsent: vi.fn() }));
vi.mock('../lib/authService.js', () => ({ getRequestAuthUser: vi.fn(), deleteSupabaseAuthUser: vi.fn() }));
vi.mock('../lib/adminService.js', () => ({ isUserAdmin: vi.fn() }));
vi.mock('../lib/accountMeService.js', () => ({ getAccountMe: vi.fn() }));
vi.mock('../lib/accountEmail.js', () => ({ getAccountEmail: vi.fn(), isPlaceholderEmail: () => false }));
vi.mock('../lib/emailService.js', () => ({ sendEmail: vi.fn() }));
vi.mock('../lib/signupAlerts.js', () => ({ signupAlerts: { record: vi.fn() } }));
vi.mock('../lib/accountDeletion.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/accountDeletion.js')>()),
  deleteAccountCompletely: deleteMock,
}));
vi.mock('../middleware/requireVerified.js', () => ({
  requireVerified: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: { userId?: string; headers: Record<string, string> }, res: express.Response, next: () => void) => {
    if (!req.headers.authorization) {
      res.status(401).json({ code: 'UNAUTHORIZED' });
      return;
    }
    req.userId = 'user-1';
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

/** The database as the guard sees it: staff or not, and the current public name (null = none). */
/** staff: 'role' = a public.user_roles row; 'admin' = a public.admin_users row only; false = neither. */
function dbState(staff: false | 'role' | 'admin', name: string | null) {
  poolQueryMock.mockImplementation(async (sql: string) => {
    if (sql.includes('public.user_roles') || sql.includes('public.admin_users')) {
      const hit = (staff === 'role' && sql.includes('public.user_roles')) || (staff === 'admin' && sql.includes('public.admin_users'));
      return { rows: hit ? [{ one: 1 }] : [] };
    }
    if (sql.includes('id_vault.names_for_accounts')) return { rows: name ? [{ display_name: name }] : [] };
    throw new Error(`unexpected SQL: ${sql}`);
  });
}

const post = (confirm: unknown) =>
  request(app).post('/api/account/me/delete').set('Authorization', 'Bearer t').send({ confirm });

beforeEach(() => {
  poolQueryMock.mockReset();
  deleteMock.mockReset();
  deleteMock.mockResolvedValue({ nameErased: true, workosDeleted: true, emailSent: true });
});

describe('POST /api/account/me/delete', () => {
  it('staff → 403 STAFF_ACCOUNT, and nothing is deleted', async () => {
    dbState('role', 'Blue-Otter');
    const res = await post('Blue-Otter');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('STAFF_ACCOUNT');
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('an account only in admin_users → 403 STAFF_ACCOUNT, and the module is not called', async () => {
    dbState('admin', 'Blue-Otter');
    const res = await post('Blue-Otter');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('STAFF_ACCOUNT');
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('wrong name → 400 CONFIRM_MISMATCH, and the module is not called', async () => {
    dbState(false, 'Blue-Otter');
    const res = await post('Red-Fox');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('CONFIRM_MISMATCH');
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('a missing confirm → 400 CONFIRM_MISMATCH', async () => {
    dbState(false, 'Blue-Otter');
    const res = await request(app).post('/api/account/me/delete').set('Authorization', 'Bearer t').send({});
    expect(res.status).toBe(400);
    expect(deleteMock).not.toHaveBeenCalled();
  });

  it('" BLUE-otter " against name Blue-Otter → 200', async () => {
    dbState(false, 'Blue-Otter');
    const res = await post(' BLUE-otter ');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ deleted: true });
    expect(deleteMock).toHaveBeenCalledWith('user-1');
  });

  it('Inform account (no public name): DELETE → 200, delete → 400', async () => {
    dbState(false, null);
    const ok = await post('DELETE');
    expect(ok.status).toBe(200);
    expect(deleteMock).toHaveBeenCalledTimes(1);

    const lower = await post('delete');
    expect(lower.status).toBe(400);
    expect(lower.body.code).toBe('CONFIRM_MISMATCH');
    expect(deleteMock).toHaveBeenCalledTimes(1);
  });

  it('success clears the session cookies (ev_session, ev_wos_session, ev_wos_pending)', async () => {
    dbState(false, 'Blue-Otter');
    const res = await post('Blue-Otter');
    expect(res.status).toBe(200);
    const cookies = ([] as string[]).concat(res.headers['set-cookie'] ?? []);
    const cleared = (name: string) =>
      cookies.some((c) => c.startsWith(`${name}=;`) && /Expires=Thu, 01 Jan 1970/.test(c) && /Path=\//.test(c) && /HttpOnly/.test(c));
    expect(cleared('ev_session')).toBe(true);
    expect(cleared('ev_wos_session')).toBe(true);
    expect(cleared('ev_wos_pending')).toBe(true);
  });

  it('a failed deletion → 500 with the step code, and no cookies cleared', async () => {
    dbState(false, 'Blue-Otter');
    deleteMock.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'WORKOS_FAILED' }));
    const res = await post('Blue-Otter');
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('WORKOS_FAILED');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('unauthenticated → 401', async () => {
    const res = await request(app).post('/api/account/me/delete').send({ confirm: 'DELETE' });
    expect(res.status).toBe(401);
    expect(poolQueryMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });
});
