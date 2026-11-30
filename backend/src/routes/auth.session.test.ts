import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AuthApiError, AuthRetryableFetchError, AuthUnknownError } from '@supabase/supabase-js';

// GET /api/auth/session — the Supabase (ev_session cookie) branch.
//
// Every EV app treats a 401 from this route as "signed out" and a 5xx or network
// failure as "keep the visitor signed in" (ev-ui sessionFromCookie, audit F6-04).
// So this branch must answer 401 ONLY when GoTrue says the refresh token itself is
// bad, and 503 REFRESH_UNAVAILABLE (the WorkOS branch's shape) for anything
// transient — otherwise one Supabase hiccup signs visitors out of every app.

vi.mock('express-rate-limit', () => ({
  default: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn() } }));
const { refreshSession } = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock('../lib/supabase.js', () => ({
  supabaseAdmin: {},
  supabaseAuth: { auth: { refreshSession } },
  adminRpc: vi.fn(),
}));
vi.mock('../lib/env.js', () => ({
  env: { NODE_ENV: 'test', COOKIE_DOMAIN: '', AUTHKIT_PRIMARY: 'true', LOGIN_URL: 'https://login.empowered.vote' },
}));
vi.mock('../lib/authService.js', () => ({
  signUpWithEmail: vi.fn(), signInWithEmail: vi.fn(), signOutUser: vi.fn(), recordLogout: vi.fn(),
}));
vi.mock('../lib/emailService.js', () => ({ sendEmail: vi.fn() }));
vi.mock('../lib/enrollService.js', () => ({ completeOnboarding: vi.fn() }));
vi.mock('../lib/adminService.js', () => ({ insertAccessRequest: vi.fn() }));
vi.mock('../lib/workosProvisionService.js', () => ({ provisionWorkosUser: vi.fn(), signUpWorkosFirst: vi.fn() }));
vi.mock('../lib/workosAuthService.js', () => ({
  authenticateWithPassword: vi.fn(),
  authenticateWithEmailCode: vi.fn(),
  refreshWorkosSession: vi.fn(),
  sendWorkosPasswordReset: vi.fn(),
  confirmWorkosPasswordReset: vi.fn(),
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  verifyWorkosAccessToken: vi.fn(),
}));

import authRouter from './auth.js';

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRouter);

beforeEach(() => { refreshSession.mockReset(); });

const NO_DATA = { data: { session: null, user: null } };

function get() {
  return request(app).get('/api/auth/session').set('Cookie', 'ev_session=rt_live');
}

function setCookies(res: request.Response): string {
  return (res.get('Set-Cookie') ?? []).join(';');
}

function expectKeptSignedIn(res: request.Response) {
  expect(res.status).toBe(503);
  expect(res.body).toEqual({ code: 'REFRESH_UNAVAILABLE' });
  // The cookie is untouched: clearing it would sign the visitor out for good,
  // and would clobber a token a concurrent /session call just rotated in.
  expect(setCookies(res)).not.toContain('ev_session=');
}

function expectSignedOut(res: request.Response) {
  expect(res.status).toBe(401);
  expect(setCookies(res)).toContain('ev_session=;');
}

describe('GET /api/auth/session — Supabase branch, transient failures keep the session', () => {
  it('network error (GoTrue unreachable) → 503, cookie kept', async () => {
    refreshSession.mockResolvedValueOnce({ ...NO_DATA, error: new AuthRetryableFetchError('fetch failed', 0) });
    expectKeptSignedIn(await get());
  });

  it('Supabase 5xx → 503, cookie kept', async () => {
    refreshSession.mockResolvedValueOnce({ ...NO_DATA, error: new AuthRetryableFetchError('Bad Gateway', 502) });
    expectKeptSignedIn(await get());
  });

  it('Supabase 429 (rate limited) → 503, cookie kept', async () => {
    refreshSession.mockResolvedValueOnce({ ...NO_DATA, error: new AuthApiError('Too many requests', 429, 'over_request_rate_limit') });
    expectKeptSignedIn(await get());
  });

  it('non-JSON error body (a proxy page, not GoTrue) → 503, cookie kept', async () => {
    refreshSession.mockResolvedValueOnce({ ...NO_DATA, error: new AuthUnknownError('Unexpected token <', null) });
    expectKeptSignedIn(await get());
  });

  it('refreshSession throws (timeout / abort) → 503, cookie kept', async () => {
    refreshSession.mockRejectedValueOnce(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }));
    expectKeptSignedIn(await get());
  });
});

describe('GET /api/auth/session — Supabase branch, a bad token still signs out (controls)', () => {
  it('revoked / already-used refresh token → 401, cookie cleared', async () => {
    refreshSession.mockResolvedValueOnce({
      ...NO_DATA,
      error: new AuthApiError('Invalid Refresh Token: Refresh Token Not Found', 400, 'refresh_token_not_found'),
    });
    expectSignedOut(await get());
  });

  it('session revoked server-side (403 session_not_found) → 401, cookie cleared', async () => {
    refreshSession.mockResolvedValueOnce({ ...NO_DATA, error: new AuthApiError('Session not found', 403, 'session_not_found') });
    expectSignedOut(await get());
  });

  it('no error and no session → 401, cookie cleared', async () => {
    refreshSession.mockResolvedValueOnce({ ...NO_DATA, error: null });
    expectSignedOut(await get());
  });

  it('a thrown 4xx AuthApiError is still a bad token → 401, cookie cleared', async () => {
    refreshSession.mockRejectedValueOnce(new AuthApiError('Invalid Refresh Token', 400, 'refresh_token_not_found'));
    expectSignedOut(await get());
  });

  it('no cookie → 401 without calling Supabase', async () => {
    const res = await request(app).get('/api/auth/session');
    expect(res.status).toBe(401);
    expect(refreshSession).not.toHaveBeenCalled();
  });

  it('success → 200 and the rotated refresh token is written back', async () => {
    refreshSession.mockResolvedValueOnce({
      data: { session: { access_token: 'at_new', refresh_token: 'rt_new' }, user: {} },
      error: null,
    });
    const res = await get();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ access_token: 'at_new', refresh_token: 'rt_new' });
    expect(setCookies(res)).toContain('ev_session=rt_new');
  });
});
