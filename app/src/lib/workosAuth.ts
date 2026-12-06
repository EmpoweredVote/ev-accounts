/**
 * workosAuth — WorkOS AuthKit login path (Supabase → WorkOS migration,
 * decision 0002). Compiled in only when VITE_WORKOS_CLIENT_ID is set at build
 * time; without it workosEnabled is false and the classic flow is untouched.
 *
 * Session model:
 * - Sign-in is the embedded form (VITE_EMBEDDED_AUTH): the hub (login.empowered.vote) posts to
 *   /api/auth/workos/authenticate, and the API sets the httpOnly
 *   `ev_wos_session` cookie on `.empowered.vote`. Feature apps read that
 *   cookie, so one sign-in signs the visitor in everywhere.
 * - The hosted AuthKit redirect (signIn + a `?code=` return leg) was removed
 *   on 2026-11-30 (audit F6-05): its session lived only in the AuthKit SDK and
 *   set no API cookie, so once the hub stopped putting the token in the
 *   address (`#access_token=`) a visitor would have reached the app signed
 *   out. The SDK client stays only to refresh or end a session an older build
 *   started (refreshWorkosToken, workosSignOut).
 * - localStorage['ev_auth_provider'] = 'workos' is a HINT that the active
 *   session is a WorkOS one, so bootstrap and the 401-refresh path ask the
 *   SDK instead of the ev_session cookie. It grants nothing by itself.
 *
 * NOTE: keep this file in sync with admin/src/lib/workosAuth.ts (same
 * do-not-drift policy as lib/redirect.ts).
 */
import { createClient } from '@workos-inc/authkit-js';

type Client = Awaited<ReturnType<typeof createClient>>;

const clientId: string | undefined = import.meta.env.VITE_WORKOS_CLIENT_ID;

export const workosEnabled = Boolean(clientId);

/**
 * AuthKit-only mode (decision 0002 cutover). When set AND WorkOS is enabled,
 * the app/ login page hides its classic Supabase form and forwards to the
 * hub's sign-in page instead. Gated on workosEnabled so a misconfiguration
 * (flag on, client id absent) can never hide the only working path. The
 * break-glass route /login/classic ignores this and always shows the form.
 */
export const authkitOnly = workosEnabled && import.meta.env.VITE_AUTHKIT_ONLY === 'true';

// VITE_EMBEDDED_AUTH turns on our own headless form instead of the hosted
// AuthKit redirect. Requires VITE_WORKOS_CLIENT_ID (workosEnabled) so we never
// lock everyone out of a build that has no WorkOS at all.
export const embeddedAuthEnabled =
  workosEnabled && import.meta.env.VITE_EMBEDDED_AUTH === 'true';

const PROVIDER_KEY = 'ev_auth_provider';

export function hasWorkosSession(): boolean {
  return localStorage.getItem(PROVIDER_KEY) === 'workos';
}
function markWorkosSession(): void {
  localStorage.setItem(PROVIDER_KEY, 'workos');
}
function clearWorkosSession(): void {
  localStorage.removeItem(PROVIDER_KEY);
}

let clientPromise: Promise<Client> | null = null;

/**
 * Lazily create the SDK client. createClient() also completes a pending
 * ?code= redirect callback, so the login page calls this on mount.
 */
export function getWorkosClient(): Promise<Client> {
  if (!clientId) {
    return Promise.reject(new Error('WorkOS login is not enabled in this build'));
  }
  clientPromise ??= createClient(clientId, {
    // Must be registered as a redirect URI in the WorkOS dashboard for every
    // deployed origin of this app.
    redirectUri: `${window.location.origin}/login`,
  });
  return clientPromise;
}

/**
 * SDK-side token refresh for the 401 path in api.ts and for bootstrap
 * restore. Null = no restorable WorkOS session (fall back to logged-out).
 */
export async function refreshWorkosToken(): Promise<string | null> {
  if (!workosEnabled) return null;
  try {
    const client = await getWorkosClient();
    return await client.getAccessToken({ forceRefresh: true });
  } catch {
    clearWorkosSession();
    return null;
  }
}

/** Ends the WorkOS session without navigating away. Safe to call always. */
export async function workosSignOut(): Promise<void> {
  if (!workosEnabled || !hasWorkosSession()) return;
  clearWorkosSession();
  try {
    const client = await getWorkosClient();
    await client.signOut({ navigate: false });
  } catch {
    // No SDK session — nothing to end on the WorkOS side.
  }
}
