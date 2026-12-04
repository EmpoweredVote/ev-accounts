import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ refresh: vi.fn(), clearAuth: vi.fn() }));
vi.mock('./api', () => ({ refreshAccessToken: h.refresh }));
vi.mock('../store/authStore', () => ({ useAuthStore: { getState: () => ({ clearAuth: h.clearAuth }) } }));

import { finish, checkCode, SignupApiError } from './signupApi';

const BODY = { legal_name: 'A', address: '1 Main St', code: 'ABCD-2345', name: 'SwiftCedarOtter', name_source: 'generated' as const };
const res = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
let calls: Array<{ url: string; auth: string | undefined }>;

function serve(...answers: Response[]) {
  calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url: String(url), auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
    return answers.shift() ?? res(500, {});
  }));
}

beforeEach(() => { vi.clearAllMocks(); });

describe('sign-up requests renew an expired sign-in (found live 2026-12-04: 11 minutes on the form, then 401 at /finish)', () => {
  it('a 401 renews the token once and retries with the NEW token', async () => {
    serve(res(401, { code: 'UNAUTHORIZED' }), res(201, { ok: true, display_name: 'X', city: 'C', state: 'IN', districts_matched: true }));
    h.refresh.mockResolvedValue('NEW');
    const r = await finish(BODY, 'OLD');
    expect(r.display_name).toBe('X');
    expect(calls.map((c) => c.auth)).toEqual(['Bearer OLD', 'Bearer NEW']);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
  it('the session really ended: SESSION_EXPIRED, and the sign-in is cleared', async () => {
    serve(res(401, {}));
    h.refresh.mockResolvedValue(null);
    await expect(finish(BODY, 'OLD')).rejects.toMatchObject({ code: 'SESSION_EXPIRED', status: 401 });
    expect(h.clearAuth).toHaveBeenCalled();
    expect(calls).toHaveLength(1);
  });
  it('renewal could not be reached: SESSION_UNAVAILABLE, and the sign-in is KEPT', async () => {
    serve(res(401, {}));
    h.refresh.mockRejectedValue(new Error('refresh_unavailable'));
    await expect(finish(BODY, 'OLD')).rejects.toMatchObject({ code: 'SESSION_UNAVAILABLE' });
    expect(h.clearAuth).not.toHaveBeenCalled();
  });
  it('retries only once: a second 401 is SESSION_EXPIRED', async () => {
    serve(res(401, {}), res(401, {}));
    h.refresh.mockResolvedValue('NEW');
    await expect(finish(BODY, 'OLD')).rejects.toBeInstanceOf(SignupApiError);
    expect(calls).toHaveLength(2);
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
  it('a request sent signed out (no token) is never renewed', async () => {
    serve(res(401, {}));
    await expect(checkCode('ABCD-2345', null)).rejects.toBeInstanceOf(SignupApiError);
    expect(h.refresh).not.toHaveBeenCalled();
  });
  it('other errors are unchanged (a 409 keeps its code and suggestion)', async () => {
    serve(res(409, { code: 'NAME_TAKEN', suggestion: 'QuietMapleFox' }));
    await expect(finish(BODY, 'OLD')).rejects.toMatchObject({ code: 'NAME_TAKEN', suggestion: 'QuietMapleFox' });
    expect(h.refresh).not.toHaveBeenCalled();
  });
});
