import { vi, describe, it, expect, beforeEach } from 'vitest';

// GET /api/account/me carries `analytics_id`: the id the apps pass to PostHog identify()
// in place of the account id (ev-cto P10-02, decided 2026-12-04; lib/analyticsId.ts).

const ACCOUNT = '3f2b9c1e-8d4a-4f6b-9a2e-1c7d5e0f9b31';
const envMock = vi.hoisted(() => ({ ANALYTICS_ID_SECRET: undefined as string | undefined }));

vi.mock('./env.js', () => ({ env: envMock }));
vi.mock('./supabase.js', () => {
  // Every query chain resolves: users → the account row; tier tables → no row.
  const chain = (table: string): unknown =>
    new Proxy({}, {
      get(_t, prop) {
        if (prop === 'single' || prop === 'maybeSingle') {
          return async () => ({ data: table === 'users' ? { id: ACCOUNT, display_name: 'Someone' } : null, error: null });
        }
        if (prop === 'from') return (t: string) => chain(t);
        return () => chain(table);
      },
    });
  return { requestDb: () => chain(''), adminRpc: vi.fn() };
});
vi.mock('./authService.js', () => ({
  getRequestAuthUser: async () => ({ user: { id: ACCOUNT, email: 'x@example.test' }, error: null }),
}));
vi.mock('./db.js', () => ({ pool: { query: async () => ({ rows: [] }) } }));
vi.mock('./adminService.js', () => ({ isUserAdmin: async () => false }));
vi.mock('./accountEmail.js', () => ({ resolveShownEmail: async () => 'x@example.test' }));
vi.mock('./storedJurisdiction.js', () => ({
  readStoredJurisdiction: async () => null,
  toJurisdictionResponse: () => null,
  locationNeedsConfirmation: async () => false,
}));

import { getAccountMe } from './accountMeService.js';
import { analyticsIdFor } from './analyticsId.js';

describe('getAccountMe analytics_id', () => {
  beforeEach(() => {
    envMock.ANALYTICS_ID_SECRET = undefined;
  });

  it('is the HMAC of the account id under ANALYTICS_ID_SECRET, never the account id', async () => {
    envMock.ANALYTICS_ID_SECRET = 'test-analytics-secret';
    const me = await getAccountMe('token', ACCOUNT);
    expect(me.id).toBe(ACCOUNT);
    expect(me.analytics_id).toBe(analyticsIdFor(ACCOUNT, 'test-analytics-secret'));
    expect(me.analytics_id).not.toBe(ACCOUNT);
  });

  it('is null when the secret is unset, so apps send no identify at all', async () => {
    const me = await getAccountMe('token', ACCOUNT);
    expect(me).toHaveProperty('analytics_id', null);
  });
});
