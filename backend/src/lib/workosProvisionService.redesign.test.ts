import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({
  env: { WORKOS_API_KEY: 'sk_test', SIGNUP_REDESIGN: 'false' } as Record<string, string>,
  createUser: vi.fn(), deleteUser: vi.fn(), query: vi.fn(),
}));
vi.mock('./env.js', () => ({ env: h.env }));
vi.mock('./db.js', () => ({ pool: { query: h.query } }));
vi.mock('./supabase.js', () => ({ supabaseAdmin: { auth: { admin: { createUser: h.createUser, deleteUser: h.deleteUser } } } }));
vi.mock('./displayName.js', () => ({ generateUniqueAutoName: vi.fn() }));
vi.mock('./accountEmail.js', () => ({ PLACEHOLDER_EMAIL_DOMAIN: 'signup-placeholder.invalid' }));

import { signUpWorkosFirst } from './workosProvisionService.js';

const UID = '22222222-2222-2222-2222-222222222222';
let putStatus = 200;
const calls: Array<{ url: string; method: string }> = [];

beforeEach(() => {
  vi.clearAllMocks();
  calls.length = 0;
  putStatus = 200;
  h.env.SIGNUP_REDESIGN = 'false';
  h.createUser.mockResolvedValue({ data: { user: { id: UID } }, error: null });
  h.deleteUser.mockResolvedValue({});
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: { method?: string }) => {
    const method = init?.method ?? 'GET';
    calls.push({ url, method });
    if (method === 'POST' && url.endsWith('/users')) return new Response(JSON.stringify({ id: 'wos_1' }), { status: 200 });
    if (method === 'PUT') return new Response('{}', { status: putStatus });
    return new Response('{}', { status: 200 });
  }));
});

describe('signUpWorkosFirst: flag OFF behaves exactly as before', () => {
  it('the shadow row holds the REAL email', async () => {
    const r = await signUpWorkosFirst('real@example.org', 'pw-long-enough', { sendVerificationEmail: false });
    expect(r).toEqual({ ok: true, userId: UID });
    expect(h.createUser).toHaveBeenCalledWith({ email: 'real@example.org', email_confirm: true });
  });
  it('a failed external_id write is still not fatal', async () => {
    putStatus = 500;
    expect((await signUpWorkosFirst('real@example.org', 'pw-long-enough', { sendVerificationEmail: false })).ok).toBe(true);
    expect(h.deleteUser).not.toHaveBeenCalled();
  });
});

describe('signUpWorkosFirst: flag ON (D1.2)', () => {
  beforeEach(() => { h.env.SIGNUP_REDESIGN = 'true'; });

  it('the shadow row holds a unique placeholder, never the real email', async () => {
    await signUpWorkosFirst('real@example.org', 'pw-long-enough', { sendVerificationEmail: false });
    const arg = h.createUser.mock.calls[0]![0] as { email: string };
    expect(arg.email).toMatch(/^[0-9a-f-]{36}@signup-placeholder\.invalid$/);
    expect(arg.email).not.toContain('real@example.org');
    await signUpWorkosFirst('real@example.org', 'pw-long-enough', { sendVerificationEmail: false });
    expect((h.createUser.mock.calls[1]![0] as { email: string }).email).not.toBe(arg.email);
  });
  it('WorkOS still receives the real email (it is the one store that keeps it)', async () => {
    const f = fetch as unknown as ReturnType<typeof vi.fn>;
    await signUpWorkosFirst('real@example.org', 'pw-long-enough', { sendVerificationEmail: false });
    const create = f.mock.calls.find(([u, i]) => String(u).endsWith('/users') && (i as { method?: string })?.method === 'POST')!;
    expect(JSON.parse((create[1] as { body: string }).body).email).toBe('real@example.org');
  });
  it('a failed external_id write rolls BOTH rows back and fails, because email repair cannot find a placeholder', async () => {
    putStatus = 500;
    const r = await signUpWorkosFirst('real@example.org', 'pw-long-enough', { sendVerificationEmail: false });
    expect(r).toEqual({ ok: false, code: 'WORKOS_ERROR' });
    expect(h.deleteUser).toHaveBeenCalledWith(UID);
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/wos_1'))).toBe(true);
  });
});
