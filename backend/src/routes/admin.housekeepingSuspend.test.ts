import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Why this file exists: suspending an account is not always a judgement about the person. A
// duplicate account, a test account, somebody who asked to be taken down — all of those need
// the same standing change and none of them should cost the inviter anything. The only suspend
// the admin app had charged the inviter every time (spec §14.11(a)), so an operator cleaning up
// their own test account docked a real member who had vouched for nobody.
//
// These tests pin what the housekeeping route does NOT do. The punitive route and its two test
// files are untouched.

vi.mock('../lib/accountDeletion.js', () => ({ deleteAccountCompletely: vi.fn() }));
vi.mock('../lib/accountEmail.js', () => ({ withShownEmails: async (r: unknown[]) => r, resolveShownEmail: async () => '', findAccountIdByEmail: async () => null, getAccountEmail: async () => null }));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, adminRpc: vi.fn() }));
vi.mock('../middleware/auth.js', () => ({ requireAuth: (_q: unknown, _r: unknown, n: () => void) => n() }));
vi.mock('../middleware/requireAdmin.js', () => ({ requireAdmin: (_q: unknown, _r: unknown, n: () => void) => n() }));
vi.mock('../lib/signupRedesign.js', () => ({ isSignupRedesignEnabled: () => false }));
vi.mock('../lib/connectInvite.js', () => ({ inviteToConnect: vi.fn() }));

const h = vi.hoisted(() => ({
  setStanding: vi.fn(),
  log: vi.fn(),
  sanction: vi.fn(),
  clearLock: vi.fn(),
}));
vi.mock('../lib/adminService.js', async (orig) => ({
  ...(await orig<typeof import('../lib/adminService.js')>()),
  setAccountStanding: h.setStanding,
  logAdminAction: h.log,
}));
vi.mock('../lib/inviteQuotaService.js', async (orig) => ({
  ...(await orig<typeof import('../lib/inviteQuotaService.js')>()),
  sanctionInvitee: h.sanction,
  clearSlotLock: h.clearLock,
}));

import adminRouter from './admin.js';

const ACTOR = 'admin-1';
const app = express();
app.use(express.json());
app.use((req, _res, next) => { (req as unknown as { userId: string }).userId = ACTOR; next(); });
app.use('/api/admin', adminRouter);

beforeEach(() => {
  vi.clearAllMocks();
  h.setStanding.mockResolvedValue(undefined);
  h.log.mockResolvedValue(undefined);
  h.sanction.mockResolvedValue(undefined);
  h.clearLock.mockResolvedValue(undefined);
});

describe('POST /api/admin/accounts/:userId/suspend-housekeeping', () => {
  it('suspends the account', async () => {
    const res = await request(app).post('/api/admin/accounts/member-9/suspend-housekeeping');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(h.setStanding).toHaveBeenCalledWith('member-9', 'suspended');
  });

  it('does NOT sanction the inviter', async () => {
    // connect.sanction_invitee has four effects (spec §14.4): it docks the inviter's tolerance
    // rating, locks their slot for 60 days, suspends them outright at zero, and notifies them.
    // None of those belong to a housekeeping takedown.
    await request(app).post('/api/admin/accounts/member-9/suspend-housekeeping');
    expect(h.sanction).not.toHaveBeenCalled();
  });

  it('records the action as housekeeping, distinguishable from a punitive suspend', async () => {
    await request(app).post('/api/admin/accounts/member-9/suspend-housekeeping');
    expect(h.log).toHaveBeenCalledWith(ACTOR, 'suspend_account_housekeeping', 'member-9', {
      punitive: false,
    });
  });

  it('refuses when the target is the actor, and nothing is written', async () => {
    // The same one-click lockout guard the punitive route carries. requireAuth refuses any
    // standing that is not 'active' and returns before next(), on every admin route including
    // /unsuspend — so a self-suspension has no way back through the API. A new suspend route
    // without this guard would reopen the hole admin.selfSuspend.test.ts exists to close.
    const res = await request(app).post(`/api/admin/accounts/${ACTOR}/suspend-housekeeping`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/your own account/i);
    expect(h.setStanding).not.toHaveBeenCalled();
    expect(h.log).not.toHaveBeenCalled();
  });

  it('leaves the punitive suspend exactly as it was', async () => {
    // Scope control. If a later change makes the punitive route stop sanctioning, the
    // housekeeping route has no reason to exist and this test says so.
    const res = await request(app).post('/api/admin/accounts/member-9/suspend');
    expect(res.status).toBe(200);
    expect(h.setStanding).toHaveBeenCalledWith('member-9', 'suspended');
    expect(h.sanction).toHaveBeenCalledWith('member-9');
    expect(h.log).toHaveBeenCalledWith(ACTOR, 'suspend_account', 'member-9');
  });
});
