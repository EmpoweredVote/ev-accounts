import { describe, it, expect, vi, beforeEach } from 'vitest';

/**
 * The control for adminService.standingMirror.test.ts.
 *
 * 🔴 That suite mocks `../civic_spaces/services/accountStandingMirror.js`, and
 * `setAccountStanding` reaches it through a DYNAMIC import inside a `try` that swallows
 * failures by design. So a wrong specifier — a typo, a moved file, a renamed export — would
 * leave the mirror silently unwritten forever and every test in that suite would still pass:
 * the mock answers to the path the test names, not to the path the source uses.
 *
 * This file mocks nothing between the two units. It replaces only the two POOLS, calls the real
 * setAccountStanding, and asserts the mirror's own UPDATE arrived on the civic_spaces pool.
 * Separate file because vi.mock is file-scoped and hoisted.
 */

const { enginePool, civicPool } = vi.hoisted(() => ({
  enginePool: vi.fn(),
  civicPool: vi.fn(),
}));

vi.mock('./accountDeletion.js', () => ({ deleteAccountCompletely: vi.fn() }));
vi.mock('./accountEmail.js', () => ({
  withShownEmails: async (r: unknown[]) => r,
  findStoredAccountByEmail: vi.fn(),
}));
vi.mock('./supabase.js', () => ({ adminRpc: vi.fn(), supabaseAdmin: {} }));
vi.mock('./db.js', () => ({ pool: { query: enginePool } }));
// env.js validates at import and calls process.exit(1) under vitest; the civic_spaces pool
// module reads it. Only the pool below is replaced — the mirror module itself is the real one.
vi.mock('./env.js', () => ({ env: {} }));
vi.mock('../civic_spaces/config/database.js', () => ({ pool: { query: civicPool } }));

import { setAccountStanding } from './adminService.js';

describe('setAccountStanding reaches the real mirror', () => {
  beforeEach(() => {
    enginePool.mockReset().mockResolvedValue({ rowCount: 1, rows: [] });
    civicPool.mockReset().mockResolvedValue({ rowCount: 1, rows: [] });
  });

  it('writes connect.connected_profiles on the engine pool and the mirror on the walled pool', async () => {
    await setAccountStanding('user-123', 'suspended');

    const authoritative = enginePool.mock.calls[0] as [string, unknown[]];
    expect(authoritative[0]).toMatch(/UPDATE connect\.connected_profiles/);
    expect(authoritative[1]).toEqual(['user-123', 'suspended']);

    expect(civicPool).toHaveBeenCalledTimes(1);
    const mirrored = civicPool.mock.calls[0] as [string, unknown[]];
    expect(mirrored[0]).toMatch(/UPDATE connected_profiles/);
    expect(mirrored[1]).toEqual(['user-123', 'suspended']);
  });

  // 🔴 The two pools are two roles. `ev_api` holds no USAGE on civic_spaces, so the mirror must
  // never be issued on the engine pool — it would fail at the grant and the catch would hide it.
  it('never sends the mirror down the engine pool', async () => {
    await setAccountStanding('user-123', 'active');
    for (const [sql] of enginePool.mock.calls as [string][]) {
      expect(sql).not.toMatch(/civic_spaces/);
    }
    expect(enginePool).toHaveBeenCalledTimes(1);
  });
});
