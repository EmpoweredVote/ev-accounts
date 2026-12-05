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
  getSelfDeletionStatus,
  type DeletionDeps,
} from './accountDeletion.js';
import type { Queryable } from './pseudonymService.js';
import { env } from './env.js';

const USER = '11111111-1111-1111-1111-111111111111';

/**
 * A database that answers the blocker check with `blockers`, the civic-spaces erase with `civicError` (when given)
 * or a count, and the name erase with `erased`.
 */
function dbFor(
  order: string[], blockers: string[], erased = true, eraseError?: unknown, civicError?: unknown,
): DeletionDeps['db'] {
  return {
    query: vi.fn(async (sql: string) => {
      if (sql.includes('id_vault.account_delete_blockers')) { order.push('blockers'); return { rows: [{ blockers }] }; }
      if (sql.includes('id_vault.erase_civic_spaces_member')) {
        order.push('civic');
        if (civicError) throw civicError;
        return { rows: [{ removed: { profiles: 1, memberships: 2 } }] };
      }
      order.push('erase');
      if (eraseError) throw eraseError;
      return { rows: [{ erased }] };
    }),
  } as unknown as DeletionDeps['db'];
}

/** Deps whose every call is recorded, in one shared order list. */
function makeDeps(order: string[], over: Partial<DeletionDeps> = {}): DeletionDeps {
  return {
    getEmail: vi.fn(async () => { order.push('getEmail'); return 'member@example.com'; }),
    db: dbFor(order, []),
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
    expect(order).toEqual(['getEmail', 'blockers', 'erase', 'civic', 'workos', 'supabase', 'send']);
    expect(result).toEqual({ nameErased: true, workosDeleted: true, emailSent: true });
    // The blocker check and the erase go through SECURITY DEFINER functions, with the account id as a parameter.
    const [bsql, bparams] = (deps.db.query as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(bsql)).toContain('id_vault.account_delete_blockers($1');
    expect(bparams).toEqual([USER]);
    const [sql, params] = (deps.db.query as ReturnType<typeof vi.fn>).mock.calls[1];
    expect(String(sql)).toContain('id_vault.erase_account_pseudonym($1');
    expect(params).toEqual([USER]);
    // The civic-spaces copy of the name, memberships and links: a SECURITY DEFINER function, the id as a parameter.
    const [csql, cparams] = (deps.db.query as ReturnType<typeof vi.fn>).mock.calls[2];
    expect(String(csql)).toContain('id_vault.erase_civic_spaces_member($1');
    expect(cparams).toEqual([USER]);
    expect(deps.sendConfirmation).toHaveBeenCalledWith('member@example.com');
  });

  it('a civic-spaces erase error throws ERASE_FAILED and stops before WorkOS; a second run completes', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, {
      db: dbFor(order, [], true, undefined, Object.assign(new Error('row for Blue-Otter'), { code: '40P01' })),
    });
    await expect(deleteAccountCompletely(USER, deps)).rejects.toMatchObject({ code: 'ERASE_FAILED', step: 'erase_civic_spaces' });
    expect(order).toEqual(['getEmail', 'blockers', 'erase', 'civic']);
    expect(deps.workos.deleteByExternalId).not.toHaveBeenCalled();
    expect(deps.supabaseDeleteUser).not.toHaveBeenCalled();
    const logged = JSON.stringify((console.error as unknown as ReturnType<typeof vi.fn>).mock.calls);
    expect(logged).toContain('40P01');
    expect(logged).not.toContain('Blue-Otter');

    // The name is already erased (the second erase answers false); the civic step runs again and the deletion finishes.
    const order2: string[] = [];
    const second = makeDeps(order2, { db: dbFor(order2, [], false) });
    const result = await deleteAccountCompletely(USER, second);
    expect(order2).toEqual(['getEmail', 'blockers', 'erase', 'civic', 'workos', 'supabase', 'send']);
    expect(result).toEqual({ nameErased: false, workosDeleted: true, emailSent: true });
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
      db: dbFor(order2, [], false),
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

  it('notify: false sends no email (admin path), and the default sends one', async () => {
    const quiet = makeDeps([]);
    const r1 = await deleteAccountCompletely(USER, quiet, { notify: false });
    expect(quiet.sendConfirmation).not.toHaveBeenCalled();
    expect(r1.emailSent).toBe(false);
    expect(quiet.supabaseDeleteUser).toHaveBeenCalledWith(USER);

    const loud = makeDeps([]);
    const r2 = await deleteAccountCompletely(USER, loud, {});
    expect(loud.sendConfirmation).toHaveBeenCalledWith('member@example.com');
    expect(r2.emailSent).toBe(true);
  });

  it('passes the real address to the WorkOS step (for the email fallback), never a placeholder', async () => {
    const real = makeDeps([]);
    await deleteAccountCompletely(USER, real);
    expect(real.workos.deleteByExternalId).toHaveBeenCalledWith(USER, 'member@example.com');

    const placeholder = makeDeps([], { getEmail: vi.fn(async () => 'x1@signup-placeholder.invalid') });
    await deleteAccountCompletely(USER, placeholder);
    expect(placeholder.workos.deleteByExternalId).toHaveBeenCalledWith(USER, null);
  });

  it('an erase error throws ERASE_FAILED and stops before WorkOS', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, {
      db: dbFor(order, [], true, Object.assign(new Error('name Blue-Otter clashes'), { code: '23505' })),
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

describe('deleteAccountCompletely — a row that would block the deletion (review finding 2+3)', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined); });
  afterEach(() => { vi.restoreAllMocks(); });

  for (const notify of [true, false]) {
    it(`blocked (notify: ${notify}) → ACCOUNT_DELETE_BLOCKED with the table names; no erase, WorkOS, Supabase or email`, async () => {
      const order: string[] = [];
      const deps = makeDeps(order, { db: dbFor(order, ['inform.politician_answers', 'public.role_audit_log']) });
      const err = await deleteAccountCompletely(USER, deps, { notify }).catch((e: unknown) => e);
      expect(err).toMatchObject({ code: 'ACCOUNT_DELETE_BLOCKED', tables: ['inform.politician_answers', 'public.role_audit_log'] });
      expect(order).toEqual(['getEmail', 'blockers']);
      expect(deps.workos.deleteByExternalId).not.toHaveBeenCalled();
      expect(deps.supabaseDeleteUser).not.toHaveBeenCalled();
      expect(deps.sendConfirmation).not.toHaveBeenCalled();
    });
  }

  it('a failed blocker check throws BLOCKER_CHECK_FAILED and erases nothing', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, {
      db: { query: vi.fn(async (sql: string) => {
        if (sql.includes('account_delete_blockers')) throw Object.assign(new Error('x'), { code: '42883' });
        order.push('erase'); return { rows: [{ erased: true }] };
      }) } as unknown as DeletionDeps['db'],
    });
    await expect(deleteAccountCompletely(USER, deps)).rejects.toMatchObject({ code: 'BLOCKER_CHECK_FAILED' });
    expect(order).toEqual(['getEmail']);
    expect(deps.workos.deleteByExternalId).not.toHaveBeenCalled();
    expect(deps.supabaseDeleteUser).not.toHaveBeenCalled();
  });

  it('a NULL answer (no blocking key) counts as none', async () => {
    const order: string[] = [];
    const deps = makeDeps(order, {
      db: { query: vi.fn(async (sql: string) => {
        if (sql.includes('account_delete_blockers')) return { rows: [{ blockers: null }] };
        return { rows: [{ erased: true }] };
      }) } as unknown as DeletionDeps['db'],
    });
    await expect(deleteAccountCompletely(USER, deps)).resolves.toMatchObject({ nameErased: true });
    expect(deps.supabaseDeleteUser).toHaveBeenCalledWith(USER);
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

  it('every WorkOS call carries a timeout signal', async () => {
    fetchMock.mockResolvedValueOnce(res(200, { id: 'user_01ABC' }));
    fetchMock.mockResolvedValueOnce(res(202));
    await workosDeleteByExternalId(USER);
    for (const call of fetchMock.mock.calls) expect(call[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it('a timeout throws, and deleteAccountCompletely reports WORKOS_FAILED', async () => {
    fetchMock.mockRejectedValueOnce(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }));
    await expect(workosDeleteByExternalId(USER)).rejects.toThrow();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const deps = makeDeps([], {
      workos: { deleteByExternalId: vi.fn(async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); }) },
    });
    await expect(deleteAccountCompletely(USER, deps)).rejects.toMatchObject({ code: 'WORKOS_FAILED' });
  });

  it('a 404 on DELETE after a found user is absent, and the deletion continues', async () => {
    fetchMock.mockResolvedValueOnce(res(200, { id: 'user_01ABC' }));
    fetchMock.mockResolvedValueOnce(res(404));
    await expect(workosDeleteByExternalId(USER)).resolves.toBe('absent');

    const deps = makeDeps([], { workos: { deleteByExternalId: workosDeleteByExternalId } });
    fetchMock.mockResolvedValueOnce(res(200, { id: 'user_01ABC' }));
    fetchMock.mockResolvedValueOnce(res(404));
    const result = await deleteAccountCompletely(USER, deps);
    expect(result.workosDeleted).toBe(false);
    expect(deps.supabaseDeleteUser).toHaveBeenCalledWith(USER);
  });

  it('no WORKOS_API_KEY is absent, with no fetch made', async () => {
    const saved = env.WORKOS_API_KEY;
    (env as { WORKOS_API_KEY?: string }).WORKOS_API_KEY = undefined;
    try {
      await expect(workosDeleteByExternalId(USER, 'member@example.com')).resolves.toBe('absent');
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      (env as { WORKOS_API_KEY?: string }).WORKOS_API_KEY = saved;
    }
  });

  it('fallback: no external_id match, one unlinked user with the address → deleted', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    fetchMock.mockResolvedValueOnce(res(200, { data: [{ id: 'user_01UNL', email: 'Member@Example.com', external_id: null }] }));
    fetchMock.mockResolvedValueOnce(res(202));
    await expect(workosDeleteByExternalId(USER, 'member@example.com')).resolves.toBe('deleted');
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.workos.com/user_management/users?email=member%40example.com');
    expect(fetchMock.mock.calls[2][0]).toBe('https://api.workos.com/user_management/users/user_01UNL');
    expect(fetchMock.mock.calls[2][1]).toMatchObject({ method: 'DELETE' });
  });

  it('fallback: a user with the address linked to our id → deleted', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    fetchMock.mockResolvedValueOnce(res(200, { data: [{ id: 'user_01OWN', email: 'member@example.com', external_id: USER }] }));
    fetchMock.mockResolvedValueOnce(res(202));
    await expect(workosDeleteByExternalId(USER, 'member@example.com')).resolves.toBe('deleted');
  });

  it('fallback: a match linked to a different external_id is left alone', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    fetchMock.mockResolvedValueOnce(res(200, { data: [{ id: 'user_01OTH', email: 'member@example.com', external_id: 'someone-else' }] }));
    await expect(workosDeleteByExternalId(USER, 'member@example.com')).resolves.toBe('absent');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fallback: more than one match is left alone', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    fetchMock.mockResolvedValueOnce(res(200, { data: [
      { id: 'user_01A', email: 'member@example.com', external_id: null },
      { id: 'user_01B', email: 'member@example.com', external_id: null },
    ] }));
    await expect(workosDeleteByExternalId(USER, 'member@example.com')).resolves.toBe('absent');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('fallback: no address means no email search', async () => {
    fetchMock.mockResolvedValueOnce(res(404));
    await expect(workosDeleteByExternalId(USER, null)).resolves.toBe('absent');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('a failed delete throws', async () => {
    fetchMock.mockResolvedValueOnce(res(200, { id: 'user_01ABC' }));
    fetchMock.mockResolvedValueOnce(res(500));
    await expect(workosDeleteByExternalId(USER)).rejects.toThrow();
  });
});

describe('checkSelfDeletion', () => {
  function db(staff: boolean | 'admin', name: string | null): Queryable {
    return {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('public.user_roles') || sql.includes('public.admin_users')) {
          const hit = (staff === true && sql.includes('public.user_roles')) || (staff === 'admin' && sql.includes('public.admin_users'));
          return { rows: hit ? [{ one: 1 }] : [] };
        }
        if (sql.includes('id_vault.names_for_accounts')) return { rows: name ? [{ display_name: name }] : [] };
        throw new Error(`unexpected SQL: ${sql}`);
      }),
    } as unknown as Queryable;
  }

  it('staff accounts are refused', async () => {
    await expect(checkSelfDeletion(USER, 'Blue-Otter', db(true, 'Blue-Otter'))).resolves.toBe('STAFF_ACCOUNT');
    await expect(checkSelfDeletion(USER, 'Blue-Otter', db('admin', 'Blue-Otter'))).resolves.toBe('STAFF_ACCOUNT');
  });
  it('every member types "delete my account", ignoring case and extra spaces', async () => {
    for (const name of ['Blue-Otter', null]) {
      await expect(checkSelfDeletion(USER, 'delete my account', db(false, name))).resolves.toBe('ok');
      await expect(checkSelfDeletion(USER, '  Delete   MY account ', db(false, name))).resolves.toBe('ok');
    }
  });
  it('anything else is refused: the public name, DELETE, a partial phrase, empty', async () => {
    for (const typed of ['Blue-Otter', 'DELETE', 'delete my', 'delete myaccount', '']) {
      await expect(checkSelfDeletion(USER, typed, db(false, 'Blue-Otter'))).resolves.toBe('CONFIRM_MISMATCH');
    }
  });
});

describe('getSelfDeletionStatus (GET /api/account/me/delete-check)', () => {
  function db(staff: boolean, name: string | null, blockers: string[]): Queryable {
    return {
      query: vi.fn(async (sql: string) => {
        if (sql.includes('public.user_roles')) return { rows: staff ? [{ one: 1 }] : [] };
        if (sql.includes('id_vault.names_for_accounts')) return { rows: name ? [{ display_name: name }] : [] };
        if (sql.includes('id_vault.account_delete_blockers')) return { rows: [{ blockers }] };
        throw new Error(`unexpected SQL: ${sql}`);
      }),
    } as unknown as Queryable;
  }

  it('a vault name → hasPublicName true; none → false', async () => {
    await expect(getSelfDeletionStatus(USER, db(false, 'Blue-Otter', []))).resolves.toEqual({ hasPublicName: true, staff: false, blocked: false });
    await expect(getSelfDeletionStatus(USER, db(false, null, []))).resolves.toEqual({ hasPublicName: false, staff: false, blocked: false });
  });
  it('staff and blocked are reported, and the answer never carries the name or the tables', async () => {
    const r = await getSelfDeletionStatus(USER, db(true, 'Blue-Otter', ['inform.politician_answers']));
    expect(r).toEqual({ hasPublicName: true, staff: true, blocked: true });
    expect(JSON.stringify(r)).not.toContain('Blue-Otter');
    expect(JSON.stringify(r)).not.toContain('politician_answers');
  });
});
