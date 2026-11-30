/**
 * Start-up sign-in restore (security audit F6-04).
 *
 * ⚠ THE ACCESS TOKEN IS KEPT IN MEMORY ONLY — in the zustand auth store.
 * It used to be copied into sessionStorage as `admin_token`, where any script on
 * the page could read it. The accounts API keeps the session in an httpOnly
 * cookie (`ev_session`, or `ev_wos_session` for a WorkOS sign-in) that no script
 * can read, and `GET /api/auth/session` trades it for a fresh token. So on every
 * page load we ask the cookie, and we write the token nowhere.
 *
 * Only a 401 from that check signs the visitor out. A server or network failure
 * leaves the session alone (the cookie is untouched) and is asked again when the
 * tab comes back into view or the network returns.
 *
 * Local dev: the `/api` proxy in vite.config.ts reaches the live API and stores
 * its cookie for localhost, so the Login page works with no setup.
 */
import { useAuthStore } from '../store/authStore';
import { apiFetch, refreshAccessToken } from './api';

/** Keys older builds stored the token under. Deleted from both storage areas on start-up. */
export const LEGACY_TOKEN_KEYS = ['admin_token'];

export function purgeStoredTokens(keys: string[] = LEGACY_TOKEN_KEYS): void {
  for (const area of ['localStorage', 'sessionStorage'] as const) {
    let store: Storage | undefined;
    try {
      store = (globalThis as Record<string, unknown>)[area] as Storage | undefined;
    } catch {
      continue; // blocked storage: nothing to delete
    }
    if (!store) continue;
    for (const key of keys) {
      try {
        store.removeItem(key);
      } catch {
        // blocked storage: nothing to delete
      }
    }
  }
}

export type BootStatus = 'authenticated' | 'signed_out' | 'unavailable';

interface Me {
  id: string;
  email: string;
  is_admin: boolean;
  tier: string;
  completed_onboarding: boolean;
}

async function restore(): Promise<BootStatus> {
  let token: string | null;
  try {
    token = await refreshAccessToken();
  } catch {
    return 'unavailable';
  }

  if (!token) {
    // No session. A sign-in on this page (Login, EmailConfirmed) may have
    // finished while we asked; never undo it.
    if (!useAuthStore.getState().isAuthenticated) useAuthStore.getState().clearAuth();
    return 'signed_out';
  }

  try {
    const me = await apiFetch<Me>('/account/me');
    // apiFetch may have refreshed the token since we read it.
    const current = useAuthStore.getState().accessToken ?? token;
    useAuthStore.getState().setAuth(current, {
      id: me.id ?? '',
      email: me.email ?? '',
      isAdmin: me.is_admin ?? false,
      tier: (me.tier as 'inform' | 'connected' | 'empowered') ?? 'inform',
      completedOnboarding: me.completed_onboarding ?? false,
    });
    return 'authenticated';
  } catch {
    // apiFetch clears the store only on a 401 the cookie could not fix. Any
    // other failure (5xx, network) keeps the token: the visitor stays signed in.
    return useAuthStore.getState().accessToken ? 'unavailable' : 'signed_out';
  }
}

let boot: Promise<BootStatus> | null = null;
let stopWatching: (() => void) | null = null;

/**
 * Start-up, once per page (React StrictMode runs effects twice; both share
 * this one check). isLoading stays true until it finishes, so the guards and
 * the Login page show nothing signed-out first.
 */
export function bootstrapAuth(): Promise<BootStatus> {
  boot ??= (async () => {
    purgeStoredTokens();
    const status = await restore();
    if (status === 'unavailable') {
      useAuthStore.getState().setLoading(false);
      watchForRetry();
    }
    return status;
  })();
  return boot;
}

/** The accounts API was down at start-up: ask again when the tab returns or the network comes back. */
function watchForRetry(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || stopWatching) return;
  let busy = false;
  const retry = async () => {
    if (busy || document.visibilityState !== 'visible') return;
    if (useAuthStore.getState().isAuthenticated) return stop();
    busy = true;
    try {
      if ((await restore()) !== 'unavailable') stop();
    } finally {
      busy = false;
    }
  };
  const stop = () => {
    window.removeEventListener('online', retry);
    document.removeEventListener('visibilitychange', retry);
    stopWatching = null;
  };
  window.addEventListener('online', retry);
  document.addEventListener('visibilitychange', retry);
  stopWatching = stop;
}

/** For tests: forget the start-up check. */
export function resetBootForTests(): void {
  boot = null;
  stopWatching?.();
}
