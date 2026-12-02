import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ env: { WORKOS_API_KEY: 'sk_test' } as Record<string, string>, getUserById: vi.fn() }));
vi.mock('./env.js', () => ({ env: h.env }));
vi.mock('./supabase.js', () => ({ supabaseAdmin: { auth: { admin: { getUserById: h.getUserById } } } }));

import { resolveShownEmail, isPlaceholderEmail, getAccountEmail } from './accountEmail.js';

beforeEach(() => { vi.clearAllMocks(); h.env.WORKOS_API_KEY = 'sk_test'; });

function workosReturns(email: string | null, ok = true) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: email ? [{ email }] : [] }), { status: ok ? 200 : 500 })));
}

describe('resolveShownEmail', () => {
  it('an old account shows its Supabase address and never calls WorkOS', async () => {
    workosReturns('x@y.z');
    expect(await resolveShownEmail('u1', 'old@example.org')).toBe('old@example.org');
    expect(fetch).not.toHaveBeenCalled();
  });
  it('a placeholder is replaced by the WorkOS address', async () => {
    workosReturns('real@example.org');
    expect(await resolveShownEmail('u1', 'abc@signup-placeholder.invalid')).toBe('real@example.org');
  });
  it('a placeholder with WorkOS down shows nothing, never the placeholder', async () => {
    workosReturns(null, false);
    expect(await resolveShownEmail('u1', 'abc@signup-placeholder.invalid')).toBe('');
  });
  it('control: isPlaceholderEmail', () => {
    expect(isPlaceholderEmail('a@SIGNUP-PLACEHOLDER.invalid')).toBe(true);
    expect(isPlaceholderEmail('a@example.org')).toBe(false);
    expect(isPlaceholderEmail(null)).toBe(false);
  });
});

describe('getAccountEmail', () => {
  it('prefers WorkOS, falls back to Supabase, and refuses a placeholder', async () => {
    workosReturns('w@example.org');
    expect(await getAccountEmail('u1')).toBe('w@example.org');
    workosReturns(null);
    h.getUserById.mockResolvedValue({ data: { user: { email: 's@example.org' } } });
    expect(await getAccountEmail('u1')).toBe('s@example.org');
    h.getUserById.mockResolvedValue({ data: { user: { email: 'abc@signup-placeholder.invalid' } } });
    expect(await getAccountEmail('u1')).toBeNull();
  });
});
