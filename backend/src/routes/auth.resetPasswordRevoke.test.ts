import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';

// POST /api/auth/reset-password — the SUPABASE branch must revoke outstanding access tokens.
//
// Why this exists: on the WorkOS branch a reset already kills every session (WorkOS does it
// server-side, and its tokens live 300 s anyway). The Supabase branch updated the password and
// returned 200, revoking nothing — so a token minted before the reset stayed valid for its full
// 86,400 s. That is the exact scenario a password reset is for.
//
// It bites hardest on the accounts least able to afford it: a session begun before the
// 2026-08-28 WorkOS cutover is refreshed as Supabase indefinitely, the oldest accounts are the
// ones still on it, and the oldest account is the admin.
// Measurements: docs/security/access-token-lifetimes.md

vi.mock('express-rate-limit', () => ({
  default: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn() } }));

const h = vi.hoisted(() => ({
  verifyOtp: vi.fn(),
  updateUserById: vi.fn(),
  recordLogout: vi.fn(),
  confirmWorkosPasswordReset: vi.fn(),
  env: { NODE_ENV: 'test', COOKIE_DOMAIN: '', AUTHKIT_PRIMARY: 'false', LOGIN_URL: 'https://login.empowered.vote' },
}));

vi.mock('../lib/supabase.js', () => ({
  supabaseAdmin: { auth: { admin: { updateUserById: h.updateUserById } } },
  supabaseAuth: { auth: { verifyOtp: h.verifyOtp, refreshSession: vi.fn() } },
  adminRpc: vi.fn(),
}));
vi.mock('../lib/env.js', () => ({ env: h.env }));
vi.mock('../lib/authService.js', () => ({
  signUpWithEmail: vi.fn(), signInWithEmail: vi.fn(), signOutUser: vi.fn(), recordLogout: h.recordLogout,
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
  confirmWorkosPasswordReset: h.confirmWorkosPasswordReset,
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

const USER = 'user-7';
const SESSION_EXP = 1_900_000_000;   // the exp of the session verifyOtp mints
const BODY = { token_hash: 'hash-abc', password: 'a-long-enough-passw0rd!' };

beforeEach(() => {
  vi.clearAllMocks();
  h.env.AUTHKIT_PRIMARY = 'false';
  h.verifyOtp.mockResolvedValue({
    data: { user: { id: USER }, session: { expires_at: SESSION_EXP } },
    error: null,
  });
  h.updateUserById.mockResolvedValue({ error: null });
});

describe('POST /api/auth/reset-password — the Supabase branch revokes outstanding tokens', () => {
  it('records the logout for the user, bounded by the session it just minted', async () => {
    const res = await request(app).post('/api/auth/reset-password').send(BODY);
    expect(res.status).toBe(200);
    expect(h.recordLogout).toHaveBeenCalledTimes(1);
    expect(h.recordLogout).toHaveBeenCalledWith(USER, SESSION_EXP);
  });

  // The bound must come from the token, not from a number typed into the source. A constant
  // would be wrong the moment either issuer's setting moves, and nothing would report it.
  it('follows the session exp rather than any fixed lifetime', async () => {
    h.verifyOtp.mockResolvedValue({
      data: { user: { id: USER }, session: { expires_at: 1_234_567 } },
      error: null,
    });
    await request(app).post('/api/auth/reset-password').send(BODY);
    expect(h.recordLogout).toHaveBeenCalledWith(USER, 1_234_567);
  });

  // Negative control: a reset that did not happen must not revoke anything.
  it('revokes nothing when the reset token is bad', async () => {
    h.verifyOtp.mockResolvedValue({ data: { user: null, session: null }, error: { message: 'bad' } });
    const res = await request(app).post('/api/auth/reset-password').send(BODY);
    expect(res.status).toBe(422);
    expect(h.recordLogout).not.toHaveBeenCalled();
  });

  // Negative control: the password did not actually change, so the old token is still the
  // right one. Revoking here would sign a user out on a failure they did not cause.
  it('revokes nothing when the password update fails', async () => {
    h.updateUserById.mockResolvedValue({ error: { code: 'weak_password', message: 'weak' } });
    const res = await request(app).post('/api/auth/reset-password').send(BODY);
    expect(res.status).toBe(422);
    expect(h.recordLogout).not.toHaveBeenCalled();
  });

  // The fallback. verifyOtp should always return a session for a recovery token, but if it ever
  // does not, failing to revoke is the worse outcome — that is the silent one. Over-covering is
  // free, so the ceiling must comfortably exceed the longest lifetime we have measured.
  it('still revokes, with a generous ceiling, when verifyOtp returns no session', async () => {
    h.verifyOtp.mockResolvedValue({ data: { user: { id: USER }, session: null }, error: null });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const before = Math.floor(Date.now() / 1000);

    const res = await request(app).post('/api/auth/reset-password').send(BODY);

    expect(res.status).toBe(200);
    expect(h.recordLogout).toHaveBeenCalledTimes(1);
    const [userArg, expArg] = h.recordLogout.mock.calls[0];
    expect(userArg).toBe(USER);
    // At least the longest lifetime measured (86,400 s), so the entry outlives any token it guards.
    expect(expArg).toBeGreaterThanOrEqual(before + 86_400);
  });

  // Scope control: the WorkOS branch already revokes server-side and must not gain a second,
  // different mechanism here.
  it('leaves the WorkOS branch alone', async () => {
    h.env.AUTHKIT_PRIMARY = 'true';
    h.confirmWorkosPasswordReset.mockResolvedValue({ ok: true });
    const res = await request(app).post('/api/auth/reset-password').send(BODY);
    expect(res.status).toBe(200);
    expect(h.recordLogout).not.toHaveBeenCalled();
  });
});
