// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Security audit F6-05: after sign-in the hub sent the visitor to the
 * requesting app as `<app>#access_token=<token>`. Page analytics on the app
 * recorded the full address, token included. Every app now restores sign-in
 * from the httpOnly `.empowered.vote` cookie (`GET /api/auth/session`, F6-04),
 * so the hub sends the visitor to the plain target: no `#` at all.
 *
 * Each case drives a real sign-in path of Login.tsx with `?redirect=` set and
 * records the one address the page navigates to.
 */

const TARGET = 'https://compass.empowered.vote/quiz?x=1';
const TOKEN = 'AT-must-not-travel-in-the-address';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const leavePage = vi.fn();
vi.mock('../lib/leavePage', () => ({ leavePage: (url: string) => leavePage(url) }));

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const ME = { id: 'user-1', email: 'ada@example.com', is_admin: false, tier: 'inform', completed_onboarding: true };

beforeEach(() => {
  vi.resetModules();
  leavePage.mockReset();
  window.history.replaceState(null, '', `/login?redirect=${encodeURIComponent(TARGET)}`);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/login') || url.endsWith('/auth/workos/authenticate')) {
        return json(200, { access_token: TOKEN });
      }
      if (url.endsWith('/account/me')) return json(200, ME);
      return json(404, {});
    }),
  );
});

let unmount: (() => void) | null = null;
afterEach(async () => {
  if (unmount) {
    const { act } = await import('react');
    act(() => unmount!());
    unmount = null;
  }
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

async function renderLogin(props: { allowClassic?: boolean } = {}, signedIn = false) {
  const React = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { MemoryRouter } = await import('react-router');
  const { useAuthStore } = await import('../store/authStore');
  const { default: Login } = await import('./Login');
  if (signedIn) {
    useAuthStore.getState().setAuth(TOKEN, { ...ME, isAdmin: false, tier: 'inform', completedOnboarding: true });
  } else {
    useAuthStore.getState().clearAuth();
  }
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await React.act(async () => {
    root.render(
      <MemoryRouter initialEntries={['/login']}>
        <Login {...props} />
      </MemoryRouter>,
    );
  });
  unmount = () => root.unmount();
  return container;
}

async function submit(container: HTMLElement) {
  const { act } = await import('react');
  const set = (id: string, value: string) => {
    const input = container.querySelector<HTMLInputElement>(`#${id}`)!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };
  await act(async () => {
    set('email', 'ada@example.com');
    set('password', 'pw');
  });
  await act(async () => {
    container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

/**
 * Every distinct address the page was sent to. jsdom does not unload the page,
 * so after a sign-in the already-signed-in effect sends it to the same address
 * a second time; a browser has left by then.
 */
const everyNavigation = () => [...new Set(leavePage.mock.calls.map(([u]) => u as string))];

async function waitFor(check: () => void, ms = 3000) {
  const end = Date.now() + ms;
  for (;;) {
    try {
      check();
      return;
    } catch (err) {
      if (Date.now() > end) throw err;
      await new Promise((r) => setTimeout(r, 10));
    }
  }
}

describe('sign-in with ?redirect= lands on the target with no # in the address (audit F6-05)', () => {
  it('embedded WorkOS form (the live path)', async () => {
    const container = await renderLogin();
    await submit(container);
    await waitFor(() => expect(leavePage).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).endsWith('/auth/workos/authenticate'))).toBe(true);
    expect(everyNavigation()).toEqual([TARGET]);
  });

  it('classic break-glass form (/login/classic)', async () => {
    const container = await renderLogin({ allowClassic: true });
    await submit(container);
    await waitFor(() => expect(leavePage).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls.some(([u]) => String(u).endsWith('/auth/login'))).toBe(true);
    expect(everyNavigation()).toEqual([TARGET]);
  });

  it('already signed in: sent straight on', async () => {
    await renderLogin({}, true);
    await waitFor(() => expect(leavePage).toHaveBeenCalled());
    expect(everyNavigation()).toEqual([TARGET]);
  });
});
