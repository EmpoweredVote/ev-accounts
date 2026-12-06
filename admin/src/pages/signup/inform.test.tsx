// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router';
import InformFlow from './InformFlow';
import { useAuthStore } from '../../store/authStore';
import { blur as _blur, button, byId, cleanup, flush, json, mount, submit, text, type, type Mounted } from './testkit';

void _blur;
const leavePage = vi.fn();
vi.mock('../../lib/leavePage', () => ({ leavePage: (u: string) => leavePage(u) }));

const ME = { id: 'u1', email: 'ada@example.org', is_admin: false, tier: 'inform', completed_onboarding: false };
let calls: Array<{ url: string; body: Record<string, unknown> | null }> = [];
let signupStatus = 201;
let authResult: Record<string, unknown> = { status: 'email_verification_required' };

beforeEach(() => {
  calls = []; signupStatus = 201; authResult = { status: 'email_verification_required' };
  leavePage.mockReset();
  useAuthStore.getState().clearAuth();
  window.history.replaceState(null, '', '/signup/inform');
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, body: init?.body ? JSON.parse(String(init.body)) : null });
    if (url.endsWith('/auth/signup')) return signupStatus === 201 ? json(201, { id: 'u1' }) : json(signupStatus, { code: 'EMAIL_EXISTS' });
    if (url.endsWith('/auth/workos/authenticate')) return json(200, authResult);
    if (url.endsWith('/auth/workos/verify-email')) return json(200, { access_token: 'TOK' });
    if (url.endsWith('/account/me')) return json(200, ME);
    return json(404, {});
  }));
});
afterEach(async () => { await cleanup(); vi.unstubAllGlobals(); });

const routes = (
  <Routes>
    <Route path="/signup/inform" element={<InformFlow />} />
    <Route path="/profile" element={<div>PROFILE PAGE</div>} />
  </Routes>
);

async function fillAccount(m: Mounted) {
  await type(byId(m, 'su-email'), 'ada@example.org');
  await type(byId(m, 'su-password'), 'Str0ng!passw0rd');
  await type(byId(m, 'su-confirm'), 'Str0ng!passw0rd');
  await submit(m.container.querySelector('form'));
}

describe('Inform sign-up (D31): two screens', () => {
  it('screen 1 is "Step 1 of 2", asks email and password only, and says nothing about Connect (D32)', async () => {
    const m = await mount(routes, '/signup/inform');
    expect(text(m)).toContain('Step 1 of 2');
    expect(m.container.querySelector('h1')!.textContent).toBe('Create your Inform account');
    const labels = Array.from(m.container.querySelectorAll('label')).map((l) => l.textContent);
    expect(labels).toEqual(expect.arrayContaining(['Email', 'Confirm password']));
    expect(text(m)).not.toMatch(/display name|what should we call you/i);
    expect(text(m)).not.toMatch(/connect|invite|request access/i);
    expect(button(m, 'Create account')).not.toBeNull();
  });

  it('sends email and password and NO display name (D2); then "Step 2 of 2" names the address, still no Connect', async () => {
    const m = await mount(routes, '/signup/inform');
    await fillAccount(m);
    const signup = calls.find((c) => c.url.endsWith('/auth/signup'))!;
    expect(Object.keys(signup.body!).sort()).toEqual(['defer_verification_email', 'email', 'password']);
    expect(text(m)).toContain('Step 2 of 2');
    expect(text(m)).toContain('ada@example.org');
    expect(m.container.querySelector('h1')!.textContent).toBe('Check your email');
    expect(text(m)).not.toMatch(/connect|invite/i);
    expect(document.activeElement).toBe(m.container.querySelector('h1'));
  });

  it('after the email code it goes to /profile, or to a validated redirect, with no done screen', async () => {
    const m = await mount(routes, '/signup/inform');
    await fillAccount(m);
    await type(byId(m, 'su-code'), '123456');
    await submit(m.container.querySelector('form'));
    await flush();
    expect(text(m)).toContain('PROFILE PAGE');
    expect(leavePage).not.toHaveBeenCalled();
  });

  it('with a valid redirect it leaves for that target instead', async () => {
    const target = 'https://compass.empowered.vote/quiz';
    window.history.replaceState(null, '', `/signup/inform?redirect=${encodeURIComponent(target)}`);
    const m = await mount(routes, '/signup/inform');
    expect(text(m)).toContain("You'll be returned to Compass after signing up.");
    await fillAccount(m);
    await type(byId(m, 'su-code'), '123456');
    await submit(m.container.querySelector('form'));
    await flush();
    expect(leavePage).toHaveBeenCalledWith(target);
  });

  it('an email that already started shows the D22 message and signs in on THE SAME screen', async () => {
    signupStatus = 409;
    const m = await mount(routes, '/signup/inform');
    await fillAccount(m);
    expect(text(m)).toContain('You already started signing up with this email. Sign in to finish.');
    expect(m.container.querySelector('[role="alert"]')).not.toBeNull();
    // the typed values are still there
    expect(byId(m, 'su-email')!.value).toBe('ada@example.org');
    await (async () => { const b = button(m, 'Sign in'); (b as HTMLElement).click(); await flush(); })();
    expect(calls.some((c) => c.url.endsWith('/auth/workos/authenticate'))).toBe(true);
    expect(text(m)).toContain('Step 2 of 2'); // a fresh code was sent -> the code screen
  });

  it('control: the password mismatch is refused before anything is sent', async () => {
    const m = await mount(routes, '/signup/inform');
    await type(byId(m, 'su-email'), 'ada@example.org');
    await type(byId(m, 'su-password'), 'Str0ng!passw0rd');
    await type(byId(m, 'su-confirm'), 'different');
    await submit(m.container.querySelector('form'));
    expect(text(m)).toContain('Passwords do not match');
    expect(calls.some((c) => c.url.endsWith('/auth/signup'))).toBe(false);
  });
});
