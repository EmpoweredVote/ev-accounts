/**
 * Redirect-target validation for the `?redirect=` parameter on the SSO login.
 *
 * SECURITY: any host accepted here is a host this app will send a logged-in
 * member to. Check the parsed hostname AND the protocol — never a string prefix.
 *
 * Keep in sync with app/src/lib/redirect.ts. The two apps are separate npm
 * projects with no shared package, so the core function is duplicated on
 * purpose; do not let the copies drift.
 */

import { EV_APP_ORIGINS } from './evAppOrigins';

/**
 * Returns `raw` when its origin is one of EV's named apps (evAppOrigins.ts).
 * Returns null for anything else: missing, malformed, non-https, another port, or
 * a host not on the list — including other *.empowered.vote subdomains (F6-02).
 *
 * Pure and side-effect free so it can be unit tested without a DOM.
 */
export function validateRedirectUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null; // malformed, or relative with no base
  }

  // https only. The hostname check alone accepted http:// until 2026-08-26.
  if (url.protocol !== 'https:') return null;

  // The exact origin (scheme, host and port) must be on the named list. Until
  // 2026-11-29 any subdomain of empowered.vote passed, including
  // framer.empowered.vote, which Framer hosts (audit F6-02).
  if (!EV_APP_ORIGINS.includes(url.origin)) return null;

  return raw;
}

/** Reads and validates the `redirect` query parameter from the current URL. */
export function getValidRedirect(): string | null {
  const raw = new URLSearchParams(window.location.search).get('redirect');
  return validateRedirectUrl(raw);
}

/**
 * Extract a human-readable app name from a redirect URL for the callout.
 */
export function getAppNameFromRedirect(redirectUrl: string): string {
  try {
    const hostname = new URL(redirectUrl).hostname;
    const subdomain = hostname.replace('.empowered.vote', '');
    if (subdomain === 'empowered.vote' || subdomain === hostname) return 'Empowered Vote';
    return subdomain.charAt(0).toUpperCase() + subdomain.slice(1);
  } catch {
    return 'Empowered Vote';
  }
}
