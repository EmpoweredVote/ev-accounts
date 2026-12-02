import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const h = vi.hoisted(() => ({
  env: { NODE_ENV: 'test', COOKIE_DOMAIN: '', AUTHKIT_PRIMARY: 'true', SIGNUP_REDESIGN: 'false', LOGIN_URL: 'https://login.empowered.vote' } as Record<string, string>,
  query: vi.fn(), signUpWorkosFirst: vi.fn(), adminRpc: vi.fn(),
}));
vi.mock('express-rate-limit', () => ({ default: () => (_q: unknown, _r: unknown, n: () => void) => n() }));
vi.mock('../lib/db.js', () => ({ pool: { query: h.query } }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, supabaseAuth: {}, adminRpc: h.adminRpc }));
vi.mock('../lib/env.js', () => ({ env: h.env }));
vi.mock('../lib/authService.js', () => ({ signUpWithEmail: vi.fn(), signInWithEmail: vi.fn(), signOutUser: vi.fn(), recordLogout: vi.fn() }));
vi.mock('../lib/emailService.js', () => ({ sendEmail: vi.fn() }));
vi.mock('../lib/enrollService.js', () => ({ completeOnboarding: vi.fn() }));
vi.mock('../lib/adminService.js', () => ({ insertAccessRequest: vi.fn() }));
vi.mock('../lib/workosProvisionService.js', () => ({ provisionWorkosUser: vi.fn(), signUpWorkosFirst: h.signUpWorkosFirst }));
vi.mock('../middleware/auth.js', () => ({ requireAuth: (_q: unknown, _r: unknown, n: () => void) => n(), verifyWorkosAccessToken: vi.fn() }));
vi.mock('../lib/workosAuthService.js', () => ({
  authenticateWithPassword: vi.fn(), authenticateWithEmailCode: vi.fn(), refreshWorkosSession: vi.fn(),
  sendWorkosPasswordReset: vi.fn(), confirmWorkosPasswordReset: vi.fn(),
}));
vi.mock('../lib/idVault.js', () => ({ isVaultEnabled: () => false, upsertSeal: vi.fn() }));

import authRouter from './auth.js';

function app() { const a = express(); a.use(express.json()); a.use('/api/auth', authRouter); return a; }
const displayNameWrites = () => h.query.mock.calls.filter(([sql]) => /SET display_name/.test(String(sql)));

beforeEach(() => {
  vi.clearAllMocks();
  h.env.SIGNUP_REDESIGN = 'false';
  h.query.mockResolvedValue({ rows: [] });
  h.signUpWorkosFirst.mockResolvedValue({ ok: true, userId: 'user-1' });
});

describe('POST /api/auth/signup with the flag OFF: unchanged', () => {
  it('still requires display_name', async () => {
    const res = await request(app()).post('/api/auth/signup').send({ email: 'a@b.co', password: 'longenough1' });
    expect(res.status).toBe(422);
    expect(h.signUpWorkosFirst).not.toHaveBeenCalled();
  });
  it('still writes the typed display name for an Inform sign-up', async () => {
    const res = await request(app()).post('/api/auth/signup').send({ email: 'a@b.co', password: 'longenough1', display_name: 'Typed Name' });
    expect(res.status).toBe(201);
    expect(displayNameWrites()).toHaveLength(1);
    expect(displayNameWrites()[0]![1]).toEqual(['user-1', 'Typed Name']);
  });
  it('still accepts the old Connect body (code + legal name) at this route', async () => {
    h.query.mockResolvedValueOnce({ rows: [{ is_claimed: false, expires_at: null }] });
    h.adminRpc.mockResolvedValue({ data: { ok: true, inviter_id: null }, error: null });
    const res = await request(app()).post('/api/auth/signup').send({
      email: 'a@b.co', password: 'longenough1', display_name: 'X', legal_name: 'Ada L', invite_code: 'ABCD-2345',
    });
    expect(res.status).toBe(201);
    expect(h.adminRpc).toHaveBeenCalledWith('signup_with_invite', expect.anything(), 'connect');
  });
});

describe('POST /api/auth/signup with the flag ON (D2, D31)', () => {
  beforeEach(() => { h.env.SIGNUP_REDESIGN = 'true'; });

  it('accepts email + password only, and stores no display name', async () => {
    const res = await request(app()).post('/api/auth/signup').send({ email: 'a@b.co', password: 'longenough1', defer_verification_email: true });
    expect(res.status).toBe(201);
    expect(h.signUpWorkosFirst).toHaveBeenCalledWith('a@b.co', 'longenough1', { sendVerificationEmail: false });
    expect(displayNameWrites()).toHaveLength(0);
  });
  it('refuses a display_name, an invite_code and a legal_name instead of ignoring them', async () => {
    for (const extra of [{ display_name: 'X' }, { invite_code: 'ABCD-2345' }, { legal_name: 'Ada L' }]) {
      const res = await request(app()).post('/api/auth/signup').send({ email: 'a@b.co', password: 'longenough1', ...extra });
      expect(res.status, JSON.stringify(extra)).toBe(422);
    }
    expect(h.signUpWorkosFirst).not.toHaveBeenCalled();
  });
  it('keeps the existing-email answer (409)', async () => {
    h.signUpWorkosFirst.mockResolvedValue({ ok: false, code: 'EMAIL_EXISTS' });
    const res = await request(app()).post('/api/auth/signup').send({ email: 'a@b.co', password: 'longenough1' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('EMAIL_EXISTS');
  });
});
