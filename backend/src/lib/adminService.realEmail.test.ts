import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ rpc: vi.fn(), shown: vi.fn() }));
vi.mock('./supabase.js', () => ({ adminRpc: h.rpc, supabaseAdmin: {} }));
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./accountEmail.js', () => ({
  // stand-in: swap any placeholder for "real@<id>", the way the real helper swaps in the WorkOS address
  withShownEmails: h.shown.mockImplementation(async (rows: Array<Record<string, unknown>>, idKey = 'id') =>
    rows.map((r) => (String(r.email).endsWith('@signup-placeholder.invalid') ? { ...r, email: `real@${String(r[idKey])}` } : r))),
}));

import { listAccounts, getAccountDetail } from './adminService.js';

beforeEach(() => { vi.clearAllMocks(); });

describe('admin pages show the real email for new sign-ups (R4)', () => {
  it('listAccounts', async () => {
    h.rpc.mockResolvedValue({ data: { accounts: [
      { id: 'old', email: 'old@example.org' },
      { id: 'new', email: 'x@signup-placeholder.invalid' },
    ], total: 2, page: 1, pages: 1 }, error: null });
    const r = await listAccounts({});
    expect((r.accounts as Array<{ email: string }>).map((a) => a.email)).toEqual(['old@example.org', 'real@new']);
  });
  it('getAccountDetail', async () => {
    h.rpc.mockImplementation((fn: string) => Promise.resolve(fn === 'admin_get_account_detail'
      ? { data: { id: 'new', email: 'x@signup-placeholder.invalid', connected_profile: null }, error: null }
      : { data: [], error: null }));
    const d = await getAccountDetail('new');
    expect(d.email).toBe('real@new');
  });
});
