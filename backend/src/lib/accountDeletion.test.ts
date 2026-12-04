import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Every production dependency is replaced: no database, no Supabase, no WorkOS, no email provider.
vi.mock('./env.js', () => ({ env: { WORKOS_API_KEY: 'test-key' } }));
vi.mock('./db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./supabase.js', () => ({ supabaseAdmin: {} }));
vi.mock('./authService.js', () => ({ deleteSupabaseAuthUser: vi.fn() }));
vi.mock('./accountEmail.js', () => ({
  getAccountEmail: vi.fn(),
  isPlaceholderEmail: (e: string | null | undefined) => Boolean(e && e.endsWith('@signup-placeholder.invalid')),
}));
vi.mock('./emailService.js', () => ({ sendEmail: vi.fn() }));
vi.mock('./signupAlerts.js', () => ({ signupAlerts: { record: vi.fn() } }));

import {
  deleteAccountCompletely,
  workosDeleteByExternalId,
  checkSelfDeletion,
  type DeletionDeps,
} from './accountDeletion.js';
import type { Queryable } from './pseudonymService.js';

const USER = '11111111-1111-1111-1111-111111111111';

/** Deps whose every call is recorded, in one shared order list. */
function makeDeps(order: string[], over: Partial<DeletionDeps> = {}): DeletionDeps {
  return {
    getEmail: vi.fn(async () => { order.push('getEmail'); return 'member@example.com'; }),
    db: {
      query: vi.fn(async () => { order.push('erase'); return { rows: [{ erased: true }] }; }),
    } as unknown as DeletionDeps['db'],
    workos: { deleteByExternalId: vi.fn(async () => { order.push('workos'); return 'deleted' as const; }) },
    supabaseDeleteUser: vi.fn(async () => { order.push('supabase'); }),
    sendConfirmation: vi.fn(async () => { order.push('send'); return true; }),
    ...over,
  };
}

describe('deleteAccountCompletely', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('runs the steps in order', async () => {
    const order: string[] = [];
    const deps = makeDeps(order);
    const result = await deleteAccountCompletely(USER, deps);
    expect(order).toEqual(['getEmail', 'erase', 'workos', 'supabase', 'send']);
    expect(result).toEqual({ nameErased: true, workosDeleted: true, emailSent: true });
    // The erase goes through the SECURITY DEFINER function, with the account id as a parameter.
    const [sql, params] = (deps.db.query as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(sql)).toContain('id_vault.erase_account_pseudonym($1');
    expect(params).toEqual([USER]);
    expect(deps.sendConfirmation).toHaveBeenCalledWith('member@example.com');
  });

  it('a second run after a WorkOS failure completes', async () => {
    const order1: string[] = [];
    const first = makeDeps(order1, {
      workos: { deleteByExternalId: vi.fn(async () => { order1.push('workos'); throw new Error('boom'); }) },
    });
    await expect(deleteAccountCompletely(USER, first)).rejects.toMatchObject({ code: 'WORKOS_FAILED' });
    expect(first.supabaseDeleteUser).not.toHaveBeenCalled();
    expect(first.sendConfirmation).not.toHaveBeenCalled();

    const order2: string[] = [];
    const second = makeDeps(order2, {
      db: { query: vi.fn(async () => { order2.push('erase'); return { rows: [{ erased: false }] }; }) } as unknown as DeletionDeps['db'],
      workos: { deleteByExternalId: vi.fn(async () => { order2.push('workos'); return 'absent' as const; }) },
    });
    const result = await deleteAccountCompletely(USER, second);
    expect(second.supabaseDeleteUser).toHaveBeenCalledWith(USER);
    expect(result).toEqual({ nameErased: false, workosDeleted: false, emailSent: true });
  });

  it('no email for a placeholder address', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, {
      getEmail: vi.fn(async () => { order.push('getEmail'); return 'x1@signup-placeholder.invalid'; }),
    });
    const result = await deleteAccountCompletely(USER, deps);
    expect(deps.sendConfirmation).not.toHaveBeenCalled();
    expect(result.emailSent).toBe(false);
    expect(deps.supabaseDeleteUser).toHaveBeenCalled();
  });

  it('no email when no address is known', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, { getEmail: vi.fn(async () => null) });
    const result = await deleteAccountCompletely(USER, deps);
    expect(deps.sendConfirmation).not.toHaveBeenCalled();
    expect(result.emailSent).toBe(false);
  });

  it('a failed email still returns success', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, { sendConfirmation: vi.fn(async () => { throw new Error('resend down'); }) });
    const result = await deleteAccountCompletely(USER, deps);
    expect(result).toEqual({ nameErased: true, workosDeleted: true, emailSent: false });
  });

  it('an erase error throws ERASE_FAILED and stops before WorkOS', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, {
      db: { query: vi.fn(async () => { throw Object.assign(new Error('name Blue-Otter clashes'), { code: '23505' }); }) } as unknown as DeletionDeps['db'],
    });
    await expect(deleteAccountCompletely(USER, deps)).rejects.toMatchObject({ code: 'ERASE_FAILED' });
    expect(deps.workos.deleteByExternalId).not.toHaveBeenCalled();
    expect(deps.supabaseDeleteUser).not.toHaveBeenCalled();
    // The log carries the step and the database code, never the message (which can hold a name).
    const logged = JSON.stringify((console.error as unknown as ReturnType<typeof vi.fn>).mock.calls);
    expect(logged).toContain('23505');
    expect(logged).not.toContain('Blue-Otter');
  });

  it('a Supabase failure throws ACCOUNT_DELETE_FAILED; a missing user throws NOT_FOUND', async () => {
    const order: string[] = [];
    const failing = makeDeps(order, { supabaseDeleteUser: vi.fn(async () => { throw new Error('500'); }) });
    await expect(deleteAccountCompletely(USER, failing)).rejects.toMatchObject({ code: 'ACCOUNT_DELETE_FAILED' });
    expect(failing.sendConfirmation).not.toHaveBeenCalled();

    const missing = makeDeps([], {
      supabaseDeleteUser: vi.fn(async () => { throw Object.assign(new Error('User not found'), { code: 'NOT_FOUND' }); }),
    });
    await expect(deleteAccountCompletely(USER, missing)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});

describe('workosDeleteByExternalId', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => { vi.unstubAllGlobals(); });

  const res = (status: number, body: unknown = {}) =>
    ({ ok: status >= 200 && status < 300, status, json: async () => body }) as Response;

  it('looks the user up by external id, then deletes by the WorkOS id', async () => {
    fetchMock.mockResolvedValueOnce(res(200, { id: 'user_01ABC', external_id: USER }));
    fetchMock.mockResolvedValueOnce(res(202));
    await expect(workosDeleteByExternalId(USER)).resolves.toBe('deleted');
    expect(fetchMock.mock.calls[0][0]).toBe(`https://api.workos.com/user_management/users/external_id/${USER}`);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.workos.com/user_management/users/user_01ABC');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ method: 'DELETE', headers: { Authorization: 'Bearer test-key' } });
  });

  it('a 404 on lookup is absent, with no delete call', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    await expect(workosDeleteByExternalId(USER)).resolves.toBe('absent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('any other lookup status throws', async () => {
    fetchMock.mockResolvedValueOnce(res(500));
    await expect(workosDeleteByExternalId(USER)).rejects.toThrow();
  });

  it('a failed delete throws', async () => {
    fetchMock.mockResolvedValueOnce(res(200, { id: 'user_01ABC' }));
    fetchMock.mockResolvedValueOnce(res(500));
    await expect(workosDeleteByExternalId(USER)).rejects.toThrow();
  });
});

describe('checkSelfDeletion', () => {
  function db(staff: boolean, name: string | null): Queryable {
    return {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('public.user_roles')) return { rows: staff ? [{ one: 1 }] : [] };
        if (sql.includes('id_vault.names_for_accounts')) return { rows: name ? [{ display_name: name }] : [] };
        throw new Error(`unexpected SQL: ${sql}`);
      }),
    } as unknown as Queryable;
  }

  it('staff accounts are refused', async () => {
    await expect(checkSelfDeletion(USER, 'Blue-Otter', db(true, 'Blue-Otter'))).resolves.toBe('STAFF_ACCOUNT');
  });
  it('the name matches ignoring case and outer spaces', async () => {
    await expect(checkSelfDeletion(USER, ' BLUE-otter ', db(false, 'Blue-Otter'))).resolves.toBe('ok');
    await expect(checkSelfDeletion(USER, 'Blue Otter', db(false, 'Blue-Otter'))).resolves.toBe('CONFIRM_MISMATCH');
    await expect(checkSelfDeletion(USER, 'DELETE', db(false, 'Blue-Otter'))).resolves.toBe('CONFIRM_MISMATCH');
  });
  it('an account with no public name types DELETE, case-sensitive', async () => {
    await expect(checkSelfDeletion(USER, 'DELETE', db(false, null))).resolves.toBe('ok');
    await expect(checkSelfDeletion(USER, 'delete', db(false, null))).resolves.toBe('CONFIRM_MISMATCH');
    await expect(checkSelfDeletion(USER, '', db(false, null))).resolves.toBe('CONFIRM_MISMATCH');
  });
});
