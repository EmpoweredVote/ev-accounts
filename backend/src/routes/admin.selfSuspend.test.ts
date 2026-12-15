import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Why this file exists: an admin could suspend THEIR OWN account with one click and had no way
// back. requireAuth (middleware/auth.ts) returns 403 for any standing that is not 'active' and
// returns BEFORE next(), and admin.ts mounts requireAuth on every admin route — including
// /unsuspend. So the one click locked the actor out of the page that undoes it. The account most
// exposed is the one with no inviter, which is the first account in and therefore an admin.
//
// The refusal in middleware/auth.ts is correct and is NOT what these tests pin. They pin the
// route's own comparison of the target id against the actor id.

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

describe('POST /api/admin/accounts/:userId/suspend — an admin cannot suspend themselves', () => {
  it('refuses when the target is the actor, and nothing is written', async () => {
    const res = await request(app).post(`/api/admin/accounts/${ACTOR}/suspend`);
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/your own account/i);
    expect(h.setStanding).not.toHaveBeenCalled();
    expect(h.sanction).not.toHaveBeenCalled();
  });

  // Positive control: the guard must refuse ONE id, not every id. Without this, a route that
  // returned 400 for everything would pass the test above.
  it('still suspends a different account', async () => {
    const res = await request(app).post('/api/admin/accounts/member-9/suspend');
    expect(res.status).toBe(200);
    expect(h.setStanding).toHaveBeenCalledWith('member-9', 'suspended');
  });

  // Scope control: unsuspend is deliberately NOT guarded. It is the recovery direction and
  // cannot lock anyone out. If a later change guards it too, this test says so.
  it('leaves unsuspend alone, including on the actor', async () => {
    const res = await request(app).post(`/api/admin/accounts/${ACTOR}/unsuspend`);
    expect(res.status).toBe(200);
    expect(h.setStanding).toHaveBeenCalledWith(ACTOR, 'active');
  });
});
