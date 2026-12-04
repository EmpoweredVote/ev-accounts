import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ env: { WORKOS_API_KEY: 'sk_test' } as Record<string, string>, getEmail: vi.fn() }));
vi.mock('./env.js', () => ({ env: h.env }));
vi.mock('./authService.js', () => ({ getSupabaseEmailById: h.getEmail }));

import { resolveShownEmail, isPlaceholderEmail, getAccountEmail, getWorkosEmail } from './accountEmail.js';

beforeEach(() => { vi.clearAllMocks(); h.env.WORKOS_API_KEY = 'sk_test'; });

// WorkOS "Get a user by external ID" answers ONE user object (200) or 404 when no user carries that id.
function workosReturns(email: string | null, ok = true) {
  vi.stubGlobal('fetch', vi.fn(async () =>
    !ok ? new Response('{}', { status: 500 })
      : email ? new Response(JSON.stringify({ object: 'user', email }), { status: 200 })
        : new Response(JSON.stringify({ code: 'entity_not_found' }), { status: 404 })));
}

describe('getWorkosEmail: the lookup WorkOS actually offers', () => {
  it('calls GET /user_management/users/external_id/{id}, never the list endpoint with an unknown filter', async () => {
    workosReturns('real@example.org');
    expect(await getWorkosEmail('47b51e15-65c0-4117-b4c7-4cca5f0e4a78')).toBe('real@example.org');
    const url = String(vi.mocked(fetch).mock.calls[0]![0]);
    expect(url).toBe('https://api.workos.com/user_management/users/external_id/47b51e15-65c0-4117-b4c7-4cca5f0e4a78');
    expect(url).not.toContain('?');
  });
  it('a list-shaped answer (what the old call got) is not read as an email', async () => {
    // The list endpoint has no `external_id` filter. If it ignores the parameter, data[0] is the NEWEST user — someone else.
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [{ email: 'someone.else@example.org' }] }), { status: 200 })));
    expect(await getWorkosEmail('u1')).toBeNull();
  });
  it('no user with that external id (404) gives null', async () => {
    workosReturns(null);
    expect(await getWorkosEmail('u1')).toBeNull();
  });
});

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
    h.getEmail.mockResolvedValue('s@example.org');
    expect(await getAccountEmail('u1')).toBe('s@example.org');
    h.getEmail.mockResolvedValue('abc@signup-placeholder.invalid');
    expect(await getAccountEmail('u1')).toBeNull();
  });
});
