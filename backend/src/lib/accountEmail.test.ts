import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => ({ env: { WORKOS_API_KEY: 'sk_test' } as Record<string, string>, getEmail: vi.fn() }));
vi.mock('./env.js', () => ({ env: h.env }));
vi.mock('./authService.js', () => ({ getSupabaseEmailById: h.getEmail }));

import { resolveShownEmail, isPlaceholderEmail, getAccountEmail, getWorkosEmail, withShownEmails, findAccountIdByEmail, findStoredAccountByEmail } from './accountEmail.js';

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

describe('withShownEmails: lists show the real address, never a placeholder', () => {
  it('replaces placeholder emails from WorkOS by row id, leaves real ones, and never calls WorkOS for them', async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/external_id/new-1')
        ? new Response(JSON.stringify({ email: 'real.new@example.org' }), { status: 200 })
        : new Response('{}', { status: 404 }));
    vi.stubGlobal('fetch', fetchMock);
    const rows = await withShownEmails([
      { id: 'old-1', email: 'old@example.org', tier: 'inform' },
      { id: 'new-1', email: 'a1b2@signup-placeholder.invalid', tier: 'inform' },
      { id: 'new-2', email: 'c3d4@signup-placeholder.invalid', tier: 'inform' },
    ]);
    expect(rows.map((r) => r.email)).toEqual(['old@example.org', 'real.new@example.org', '']);
    expect(rows[0]!.tier).toBe('inform');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(rows)).not.toContain('signup-placeholder');
  });
  it('a custom id key works (user_id rows)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ email: 'r@example.org' }), { status: 200 })));
    const rows = await withShownEmails([{ user_id: 'u9', email: 'x@signup-placeholder.invalid' }], 'user_id');
    expect(rows[0]!.email).toBe('r@example.org');
  });
});

describe('findAccountIdByEmail: a new account is found by its REAL address', () => {
  it('asks WorkOS with its documented email filter and returns the external id', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify({ data: [{ email: 'real@example.org', external_id: 'u-new' }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    expect(await findAccountIdByEmail('Real@Example.org')).toBe('u-new');
    expect(String(vi.mocked(fetchMock).mock.calls[0]![0])).toBe('https://api.workos.com/user_management/users?email=real%40example.org');
  });
  it('a WorkOS user whose email does not match exactly is not accepted', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [{ email: 'someone@else.org', external_id: 'u-x' }] }), { status: 200 })));
    expect(await findAccountIdByEmail('real@example.org')).toBeNull();
  });
});

describe('findStoredAccountByEmail: the account id and the address Supabase holds for it', () => {
  it('returns the WorkOS account id with its Supabase (placeholder) address', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [{ email: 'real@example.org', external_id: 'u-new' }] }), { status: 200 })));
    h.getEmail.mockResolvedValue('abc@signup-placeholder.invalid');
    expect(await findStoredAccountByEmail('real@example.org')).toEqual({ id: 'u-new', storedEmail: 'abc@signup-placeholder.invalid' });
    expect(h.getEmail).toHaveBeenCalledWith('u-new');
  });
  it('null when WorkOS has nobody with that address (Supabase is not asked)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [] }), { status: 200 })));
    expect(await findStoredAccountByEmail('real@example.org')).toBeNull();
    expect(h.getEmail).not.toHaveBeenCalled();
  });
  it('null when Supabase has no address for the id', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: [{ email: 'real@example.org', external_id: 'u-new' }] }), { status: 200 })));
    h.getEmail.mockResolvedValue(null);
    expect(await findStoredAccountByEmail('real@example.org')).toBeNull();
  });
});
