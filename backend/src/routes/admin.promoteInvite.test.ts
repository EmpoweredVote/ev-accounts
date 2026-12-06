import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// The email helper loads env.js; admin code now uses it for real addresses (R4).
// adminService.deleteAccount goes through accountDeletion.js, which loads env.js; not exercised here.
vi.mock('../lib/accountDeletion.js', () => ({ deleteAccountCompletely: vi.fn() }));
vi.mock('../lib/accountEmail.js', () => ({ withShownEmails: async (r: unknown[]) => r, resolveShownEmail: async () => '', findAccountIdByEmail: async () => null, getAccountEmail: async () => null }));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, adminRpc: vi.fn() }));
vi.mock('../middleware/auth.js', () => ({ requireAuth: (_q: unknown, _r: unknown, n: () => void) => n() }));
vi.mock('../middleware/requireAdmin.js', () => ({ requireAdmin: (_q: unknown, _r: unknown, n: () => void) => n() }));

const h = vi.hoisted(() => ({
  flag: { on: true },
  invite: vi.fn(),
  promote: vi.fn(),
  log: vi.fn(),
  adminEmail: vi.fn(),
}));
vi.mock('../lib/signupRedesign.js', () => ({ isSignupRedesignEnabled: () => h.flag.on }));
vi.mock('../lib/connectInvite.js', () => ({ inviteToConnect: h.invite }));
vi.mock('../lib/adminService.js', async (orig) => ({
  ...(await orig<typeof import('../lib/adminService.js')>()),
  promoteToConnected: h.promote,
  logAdminAction: h.log,
  getAdminEmailById: h.adminEmail,
}));

import adminRouter from './admin.js';

const app = express();
app.use(express.json());
app.use((req, _res, next) => { (req as unknown as { userId: string }).userId = 'admin-1'; next(); });
app.use('/api/admin', adminRouter);

beforeEach(() => {
  vi.clearAllMocks();
  h.flag.on = true;
  h.invite.mockResolvedValue({ emailSent: true, expiresAt: '2027-01-03T00:00:00Z', reused: false });
  h.adminEmail.mockResolvedValue('admin@example.org');
});

describe('POST /api/admin/accounts/:id/promote', () => {
  it('with the sign-up redesign ON: sends a locked Connect invite, never the old direct promotion', async () => {
    const res = await request(app).post('/api/admin/accounts/member-1/promote').send({ note: 'board ok' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, status: 'invited', email_sent: true, expires_at: '2027-01-03T00:00:00Z', reused: false });
    expect(h.invite).toHaveBeenCalledWith('admin-1', 'member-1');
    expect(h.promote).not.toHaveBeenCalled();
    expect(h.log).toHaveBeenCalledWith('admin-1', 'invite_to_connect', 'member-1', expect.objectContaining({ note: 'board ok', email_sent: true }));
  });
  it('with the redesign ON: an already-Connect account is 409, an unknown one 404', async () => {
    h.invite.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'ALREADY_CONNECTED' }));
    expect((await request(app).post('/api/admin/accounts/m/promote').send({})).status).toBe(409);
    h.invite.mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'NOT_FOUND' }));
    expect((await request(app).post('/api/admin/accounts/m/promote').send({})).status).toBe(404);
  });
  it('with the redesign OFF: the old direct promotion, unchanged', async () => {
    h.flag.on = false;
    h.promote.mockResolvedValue({ display_name: 'x' });
    const res = await request(app).post('/api/admin/accounts/member-1/promote').send({});
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(h.promote).toHaveBeenCalled();
    expect(h.invite).not.toHaveBeenCalled();
  });
});
