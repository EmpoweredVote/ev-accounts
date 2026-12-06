// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { cleanup as kitCleanup, flush, json } from './testkit';

/**
 * The flag, in the admin app: OFF means the old pages are what runs (the whole point of the flag), ON means the new
 * flow. App.tsx reads the flag at import time, so each case sets the env and re-imports App.
 */
const roots: Array<() => void> = [];

async function renderApp(route: string, flag: 'true' | 'false' | undefined) {
  vi.resetModules();
  if (flag === undefined) vi.stubEnv('VITE_SIGNUP_REDESIGN', ''); else vi.stubEnv('VITE_SIGNUP_REDESIGN', flag);
  const { default: App } = await import('../../App');
  const { useAuthStore } = await import('../../store/authStore');
  useAuthStore.getState().clearAuth();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>); });
  await flush(6);
  roots.push(() => act(() => root.unmount()));
  return container;
}

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  vi.stubGlobal('fetch', vi.fn(async () => json(401, {})));
});
afterEach(async () => {
  for (const r of roots.splice(0)) await r();
  await kitCleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('flag OFF (the default): the old sign-up pages are what runs', () => {
  it.each([undefined, 'false'] as const)('flag=%s: /signup is the old Connect form, with invite code and Request access', async (flag) => {
    const c = await renderApp('/signup', flag);
    expect(c.textContent).toContain('Create your Connected Account');
    expect(c.textContent).toContain('Request access');
    expect(c.textContent).not.toContain('Create your Empowered Vote account');
  });

  it('/signup/inform is the old Inform form, with its Display name field', async () => {
    const c = await renderApp('/signup/inform', undefined);
    expect(c.textContent).toContain('Display name');
    expect(c.textContent).toContain('Create my Inform Account');
  });

  it('/signup/connect does not exist: it falls through to the login page, as before', async () => {
    const c = await renderApp('/signup/connect', undefined);
    expect(c.textContent).not.toContain('Join Empowered Vote Connect');
  });

  it('Login keeps the "Create an Account" button and the invite-code line', async () => {
    const c = await renderApp('/login', undefined);
    expect(c.textContent).toContain('Create an Account');
    expect(c.textContent).toContain('Have an invite code?');
    expect(c.querySelector('a[href="/signup"]')?.textContent).toBe('Create a Connected Account');
  });
});

describe('flag ON: the new flow', () => {
  it('/signup is the entry screen', async () => {
    const c = await renderApp('/signup', 'true');
    expect(c.textContent).toContain('Create your Empowered Vote account');
    expect(c.textContent).not.toContain('Request access');
  });
  it('/signup/inform has no display name; /signup/connect is the code screen', async () => {
    let c = await renderApp('/signup/inform', 'true');
    expect(c.textContent).not.toContain('Display name');
    expect(c.textContent).toContain('Step 1 of 2');
    c = await renderApp('/signup/connect', 'true');
    expect(c.textContent).toContain('Join Empowered Vote Connect');
  });
  it('Login: "Create an Account" is a plain link to /signup, and the invite-code line is gone', async () => {
    const c = await renderApp('/login', 'true');
    const link = Array.from(c.querySelectorAll('a')).find((a) => a.textContent === 'Create an Account');
    expect(link?.getAttribute('href')).toBe('/signup');
    expect(c.textContent).not.toContain('Have an invite code?');
  });
});
