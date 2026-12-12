import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { queryMock, mirrorMock } = vi.hoisted(() => ({
  queryMock: vi.fn(),
  mirrorMock: vi.fn(),
}));

// adminService pulls in several modules that touch env.js or the network at import time.
// Mock them the way the other adminService unit tests do; none of them is exercised here.
vi.mock('./accountDeletion.js', () => ({ deleteAccountCompletely: vi.fn() }));
vi.mock('./accountEmail.js', () => ({
  withShownEmails: async (r: unknown[]) => r,
  findStoredAccountByEmail: vi.fn(),
}));
vi.mock('./supabase.js', () => ({ adminRpc: vi.fn(), supabaseAdmin: {} }));
vi.mock('./db.js', () => ({ pool: { query: queryMock } }));
vi.mock('../civic_spaces/services/accountStandingMirror.js', () => ({
  mirrorAccountStanding: mirrorMock,
}));

import { setAccountStanding } from './adminService.js';

describe('setAccountStanding — the Civic Spaces mirror', () => {
  beforeEach(() => {
    queryMock.mockReset().mockResolvedValue({ rowCount: 1, rows: [] });
    mirrorMock.mockReset().mockResolvedValue(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it('mirrors a suspension into civic_spaces', async () => {
    await setAccountStanding('user-123', 'suspended');
    expect(mirrorMock).toHaveBeenCalledWith('user-123', 'suspended');
  });

  it('mirrors a reinstatement into civic_spaces', async () => {
    await setAccountStanding('user-123', 'active');
    expect(mirrorMock).toHaveBeenCalledWith('user-123', 'active');
  });

  // 🔴 Order is load-bearing. `connect.connected_profiles` is authoritative and Civic Spaces'
  // RLS policies read it live; the mirror is a cache of it. Writing the cache first would
  // publish a standing that the authoritative write might then fail to make true.
  it('writes the authoritative row before the cache', async () => {
    const order: string[] = [];
    queryMock.mockImplementation(async () => {
      order.push('connect');
      return { rowCount: 1, rows: [] };
    });
    mirrorMock.mockImplementation(async () => {
      order.push('mirror');
      return true;
    });

    await setAccountStanding('user-123', 'suspended');

    expect(order).toEqual(['connect', 'mirror']);
  });

  // 🔴 The mirror is not the gate — `connect.caller_may_write()` is, and it reads the row the
  // first statement just wrote. So a mirror that cannot be written must not undo or fail a
  // suspension that already landed: the member is still stopped from posting, they just get a
  // bare 42501 instead of a sentence. Loudly logged, never thrown.
  it('does not fail the suspension when the mirror write fails', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    mirrorMock.mockRejectedValue(new Error('no route to civic_spaces'));

    await expect(setAccountStanding('user-123', 'suspended')).resolves.toBeUndefined();

    expect(queryMock).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalled();
  });

  // The authoritative write is the one that must not be swallowed: an admin who is told the
  // account is suspended has to be right about that.
  it('still throws when the authoritative write fails', async () => {
    queryMock.mockRejectedValue(new Error('connect is down'));
    await expect(setAccountStanding('user-123', 'suspended')).rejects.toThrow('connect is down');
    expect(mirrorMock).not.toHaveBeenCalled();
  });
});
