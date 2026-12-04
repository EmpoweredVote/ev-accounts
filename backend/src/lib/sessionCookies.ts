/**
 * Session cookie names and options, shared by routes/auth.ts (sign-in, refresh, logout) and routes/account.ts
 * (a member deleting their own account clears the same cookies). Set and clear must use the same options, or the
 * browser keeps the cookie.
 */
import { env } from './env.js';

/** Supabase refresh token. */
export const EV_SESSION_COOKIE = 'ev_session';
/** WorkOS refresh token. */
export const WOS_SESSION_COOKIE = 'ev_wos_session';
/** WorkOS pending-authentication token (sign-in in progress). */
export const WOS_PENDING_COOKIE = 'ev_wos_pending';

/** Shared cookie options — used for both set and clear to ensure domain/path match */
export function evSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    domain: env.COOKIE_DOMAIN ? env.COOKIE_DOMAIN : undefined,
    path: '/',
  };
}
