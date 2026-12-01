// @vitest-environment jsdom
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Security audit F6-04: the member app (app.empowered.vote, profile.empowered.vote)
 * copied the visitor's access token into localStorage as `ev_token`, where any
 * script on the page could read it. It now keeps the token in memory (the auth
 * store) and restores it on load from the accounts API's httpOnly cookie
 * (`/api/auth/session`).
 *
 * The App tests render the real App and plant a recognisable token in every
 * place the old code could get one (both storage areas under the old key, the
 * `#access_token=` fragment, and the session reply), then read every value in
 * both storage areas. The first assertion of the first test is the positive
 * control: the scan does see a planted value.
 */

const SECRET = 'AT-SECRET-must-never-be-stored';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const ME = {
  id: 'user-1',
  email: 'ada@example.com',
  tier: 'connected',
  display_name: 'Ada',
  completed_onboarding: true,
  location_consent: true,
};

function storedValues(): string[] {
  const out: string[] = [];
  for (const store of [localStorage, sessionStorage]) {
    for (let i = 0; i < store.length; i++) out.push(store.getItem(store.key(i)!) ?? '');
  }
  return out;
}
const holdsSecret = () => storedValues().some((v) => v.includes(SECRET));

type Route = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;
let routes: Route[];
const calls = () => vi.mocked(fetch).mock.calls.map(([u, init]) => ({ url: String(u), init }));

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
  routes = [
    (url) => (url.endsWith('/auth/session') ? json(200, { access_token: SECRET, refresh_token: 'RT' }) : undefined),
    (url) => (url.endsWith('/account/me') ? json(200, ME) : undefined),
  ];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      for (const r of routes) {
        const res = r(url, init);
        if (res) return res;
      }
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
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function render(node: (mods: { App: () => ReactElement }) => ReactElement, path = '/login') {
  const React = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { MemoryRouter } = await import('react-router');
  const { default: App } = await import('../App');
  const { useAuthStore } = await import('../store/authStore');
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await React.act(async () => {
    root.render(<MemoryRouter initialEntries={[path]}>{node({ App })}</MemoryRouter>);
  });
  unmount = () => root.unmount();
  return { store: useAuthStore, container };
}

/** Render the real App on a page that needs no data, and return its auth store. */
const renderApp = async () => (await render(({ App }) => <App />)).store;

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

describe('the member app keeps the access token out of browser storage (audit F6-04)', () => {
  it('restores the session from the cookie, deletes the old stored token and stores nothing', async () => {
    localStorage.setItem('ev_token', SECRET);
    sessionStorage.setItem('ev_token', SECRET);
    window.history.replaceState(null, '', `/#access_token=${SECRET}`);
    expect(holdsSecret()).toBe(true); // positive control

    const store = await renderApp();
    await waitFor(() => expect(store.getState().isAuthenticated).toBe(true));
    expect(store.getState().accessToken).toBe(SECRET);
    expect(store.getState().user?.email).toBe('ada@example.com');
    const session = calls().find((c) => c.url.endsWith('/auth/session'));
    expect(session?.init?.credentials).toBe('include');
    expect(holdsSecret()).toBe(false);
    expect(localStorage.getItem('ev_token')).toBeNull();
    expect(sessionStorage.getItem('ev_token')).toBeNull();
    expect(window.location.hash).toBe(''); // the fragment is stripped, never used
  });

  it('a token planted under the old key is never used: the session cookie decides', async () => {
    localStorage.setItem('ev_token', 'PLANTED-by-another-script');
    routes.unshift((url) => (url.endsWith('/auth/session') ? json(401, {}) : undefined));
    const store = await renderApp();
    await waitFor(() => expect(store.getState().isLoading).toBe(false));
    expect(store.getState().isAuthenticated).toBe(false);
    expect(store.getState().accessToken).toBeNull();
    expect(localStorage.getItem('ev_token')).toBeNull();
    const sent = calls().map((c) => (c.init?.headers as Record<string, string> | undefined)?.Authorization);
    expect(sent).not.toContain('Bearer PLANTED-by-another-script');
  });

  it('shows no signed-out state until the session check answers', async () => {
    let answer!: (r: Response) => void;
    routes.unshift((url) =>
      url.endsWith('/auth/session') ? new Promise<Response>((r) => (answer = r)) : undefined,
    );
    const store = await renderApp();
    await waitFor(() => expect(answer).toBeTypeOf('function'));
    expect(store.getState().isLoading).toBe(true);
    expect(store.getState().isAuthenticated).toBe(false);
    answer(json(200, { access_token: SECRET }));
    await waitFor(() => expect(store.getState().isAuthenticated).toBe(true));
    expect(holdsSecret()).toBe(false);
  });

  it('a server error loading the account at start-up keeps the token (no sign-out)', async () => {
    routes.unshift((url) => (url.endsWith('/account/me') ? json(503, {}) : undefined));
    const store = await renderApp();
    await waitFor(() => expect(store.getState().isLoading).toBe(false));
    await new Promise((r) => setTimeout(r, 50));
    expect(store.getState().accessToken).toBe(SECRET);
    expect(calls().some((c) => c.url.endsWith('/auth/logout'))).toBe(false);
    expect(holdsSecret()).toBe(false);
  });

  it('a server error from the session check at start-up does not sign out, and asks again when the network returns', async () => {
    let down = true;
    routes.unshift((url) => (down && url.endsWith('/auth/session') ? json(503, {}) : undefined));
    const store = await renderApp();
    await waitFor(() => expect(store.getState().isLoading).toBe(false), 5000);
    expect(calls().some((c) => c.url.endsWith('/auth/session'))).toBe(true);
    expect(calls().some((c) => c.url.endsWith('/auth/logout'))).toBe(false);

    down = false;
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(store.getState().isAuthenticated).toBe(true));
    expect(store.getState().accessToken).toBe(SECRET);
    expect(holdsSecret()).toBe(false);
  });
});

describe('member app API calls (audit F6-04)', () => {
  it('a 401 gets a new token from the cookie and retries once, storing nothing', async () => {
    const { apiFetch } = await import('./api');
    const { useAuthStore } = await import('../store/authStore');
    useAuthStore.setState({ accessToken: 'stale' });
    routes.unshift((url, init) => {
      if (!url.endsWith('/thing')) return undefined;
      const sent = (init?.headers as Record<string, string>)?.Authorization;
      return sent === `Bearer ${SECRET}` ? json(200, { ok: true }) : json(401, {});
    });
    await expect(apiFetch('/thing')).resolves.toEqual({ ok: true });
    expect(useAuthStore.getState().accessToken).toBe(SECRET);
    expect(holdsSecret()).toBe(false);
  });

  it('a 401 while the session check is down keeps the token', async () => {
    const { apiFetch } = await import('./api');
    const { useAuthStore } = await import('../store/authStore');
    useAuthStore.setState({ accessToken: 'still-good', isAuthenticated: true });
    routes.unshift((url) => (url.endsWith('/auth/session') ? json(503, {}) : undefined));
    routes.unshift((url) => (url.endsWith('/thing') ? json(401, {}) : undefined));
    await expect(apiFetch('/thing')).rejects.toThrow(/temporarily unavailable/);
    expect(useAuthStore.getState().accessToken).toBe('still-good');
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
  });

  it('signing in stores nothing', async () => {
    const { useAuthStore } = await import('../store/authStore');
    useAuthStore.getState().setAuth(SECRET, {
      id: 'user-1',
      email: 'ada@example.com',
      tier: 'connected',
      displayName: 'Ada',
      completedOnboarding: true,
      locationConsent: true,
    });
    expect(useAuthStore.getState().accessToken).toBe(SECRET);
    expect(holdsSecret()).toBe(false);
  });

  it('a 401 from the community posts API refreshes and retries instead of signing out', async () => {
    const { useAuthStore } = await import('../store/authStore');
    useAuthStore.setState({
      accessToken: 'stale',
      isAuthenticated: true,
      isLoading: false,
      user: { id: 'user-1', email: 'a@b.c', tier: 'connected', displayName: null, completedOnboarding: true, locationConsent: true },
    });
    routes.unshift((url, init) => {
      if (!url.includes('fc.empowered.vote')) return undefined;
      const sent = (init?.headers as Record<string, string>)?.Authorization;
      return sent === `Bearer ${SECRET}` ? json(200, { data: [], meta: { cursor: null, hasMore: false } }) : json(401, {});
    });
    const { default: PostHistory } = await import('../components/PostHistory');
    const { container } = await render(() => <PostHistory />, '/');
    await waitFor(() => expect(calls().filter((c) => c.url.includes('fc.empowered.vote')).length).toBe(2));
    await waitFor(() => expect(container.textContent).not.toMatch(/Loading your posts/));
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().accessToken).toBe(SECRET);
    expect(container.textContent).not.toMatch(/Failed to load/);
  });
});

describe('no source file writes a token to browser storage (audit F6-04)', () => {
  // Every non-test source file, as text.
  const sources = import.meta.glob<string>(['../**/*.ts', '../**/*.tsx', '!../**/*.test.ts', '!../**/*.test.tsx'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('reads the source tree (control)', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(20);
    expect(Object.keys(sources)).toContain('../pages/LoginPage.tsx');
  });

  it('has no sessionStorage write and no localStorage write outside the two non-token keys', () => {
    // localStorage keeps only `ev_auth_provider` ('workos', a hint, not a token;
    // lib/workosAuth.ts) and the theme (hooks/useTheme.ts).
    const allowedLocal = ['/workosAuth.ts', '/hooks/useTheme.ts'];
    const offenders: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      if (/sessionStorage\.setItem\s*\(/.test(text)) offenders.push(`${file}: sessionStorage.setItem`);
      if (/localStorage\.setItem\s*\(/.test(text) && !allowedLocal.some((a) => file.endsWith(a))) offenders.push(`${file}: localStorage.setItem`);
    }
    expect(offenders).toEqual([]);
  });
});
