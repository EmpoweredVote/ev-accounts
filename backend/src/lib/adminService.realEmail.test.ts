import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ rpc: vi.fn(), shown: vi.fn(), byEmail: vi.fn(), sbEmail: vi.fn() }));
// adminService.deleteAccount goes through accountDeletion.js, which loads env.js; not exercised here.
vi.mock('./accountDeletion.js', () => ({ deleteAccountCompletely: vi.fn() }));
vi.mock('./supabase.js', () => ({ adminRpc: h.rpc, supabaseAdmin: {} }));
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./accountEmail.js', () => ({
  // stand-in: WorkOS id (h.byEmail) plus the Supabase address for it (h.sbEmail)
  findStoredAccountByEmail: async (email: string) => {
    const id = await h.byEmail(email);
    const storedEmail = id ? await h.sbEmail(id) : null;
    return id && storedEmail ? { id, storedEmail } : null;
  },
  // stand-in: swap any placeholder for "real@<id>", the way the real helper swaps in the WorkOS address
  withShownEmails: h.shown.mockImplementation(async (rows: Array<Record<string, unknown>>, idKey = 'id') =>
    rows.map((r) => (String(r.email).endsWith('@signup-placeholder.invalid') ? { ...r, email: `real@${String(r[idKey])}` } : r))),
}));

import { listAccounts, getAccountDetail } from './adminService.js';

beforeEach(() => { vi.clearAllMocks(); h.byEmail.mockResolvedValue(null); h.sbEmail.mockResolvedValue(null); });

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

describe('admin account search finds new sign-ups by their real email', () => {
  const NEW = { id: 'new', email: 'x@signup-placeholder.invalid' };
  // The database only knows the placeholder: a search for the real address finds nothing there,
  // and a search for the placeholder finds the one row.
  const rpcByEmail = (rowsFor: Record<string, unknown[]>) => h.rpc.mockImplementation((_fn: string, args: { p_search: string | null }) => {
    const rows = rowsFor[String(args.p_search)] ?? [];
    return Promise.resolve({ data: { accounts: rows, total: rows.length }, error: null });
  });

  it('a search for the real email returns the new account, with its real address shown', async () => {
    rpcByEmail({ 'x@signup-placeholder.invalid': [NEW] });
    h.byEmail.mockResolvedValue('new');
    h.sbEmail.mockResolvedValue('x@signup-placeholder.invalid');
    const r = await listAccounts({ search: 'Member@Example.org', tier: 'connected', standing: 'active' });
    expect(h.byEmail).toHaveBeenCalledWith('Member@Example.org');
    expect((r.accounts as Array<{ id: string; email: string }>).map((a) => [a.id, a.email])).toEqual([['new', 'real@new']]);
    expect(r.total).toBe(1);
    // the tier and standing filters still apply to the account found this way
    expect(h.rpc).toHaveBeenLastCalledWith('admin_list_accounts', expect.objectContaining({
      p_search: 'x@signup-placeholder.invalid', p_tier: 'connected', p_standing: 'active', p_page: 1 }));
  });

  it('an account the normal search already found is not listed twice', async () => {
    const OLD = { id: 'old', email: 'old@example.org' };
    rpcByEmail({ 'old@example.org': [OLD] });
    h.byEmail.mockResolvedValue('old');
    const r = await listAccounts({ search: 'old@example.org' });
    expect((r.accounts as Array<{ id: string }>).map((a) => a.id)).toEqual(['old']);
    expect(r.total).toBe(1);
    expect(h.rpc).toHaveBeenCalledTimes(1);
  });

  it('a filtered-out account stays out (the second search applies the filters and finds nothing)', async () => {
    rpcByEmail({});
    h.byEmail.mockResolvedValue('new');
    h.sbEmail.mockResolvedValue('x@signup-placeholder.invalid');
    const r = await listAccounts({ search: 'member@example.org', tier: 'empowered' });
    expect(r.accounts).toEqual([]);
    expect(r.total).toBe(0);
  });

  it('only a row with the WorkOS account id is added', async () => {
    rpcByEmail({ 'x@signup-placeholder.invalid': [{ id: 'someone-else', email: 'x@signup-placeholder.invalid' }] });
    h.byEmail.mockResolvedValue('new');
    h.sbEmail.mockResolvedValue('x@signup-placeholder.invalid');
    const r = await listAccounts({ search: 'member@example.org' });
    expect(r.accounts).toEqual([]);
  });

  it('a search that is not an email address never asks WorkOS', async () => {
    rpcByEmail({});
    await listAccounts({ search: 'Pat' });
    await listAccounts({});
    expect(h.byEmail).not.toHaveBeenCalled();
  });

  it('the extra account is added on page 1 only', async () => {
    rpcByEmail({ 'x@signup-placeholder.invalid': [NEW] });
    h.byEmail.mockResolvedValue('new');
    h.sbEmail.mockResolvedValue('x@signup-placeholder.invalid');
    const r = await listAccounts({ search: 'member@example.org', page: 2 });
    expect(r.accounts).toEqual([]);
    expect(h.byEmail).not.toHaveBeenCalled();
  });
});
