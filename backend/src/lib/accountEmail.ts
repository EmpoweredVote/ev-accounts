/**
 * The email address of an account, read from WorkOS first (sign-up redesign D1.2).
 *
 * Why: new sign-ups will stop putting the real email into Supabase's auth.users shadow row (a placeholder goes
 * there instead), so a reader that needs the REAL address must ask WorkOS, which keeps it. WorkOS finds the user
 * by external_id, which is our internal user id. Falls back to the Supabase address while old accounts still hold
 * one. Never throws; returns null when neither knows.
 */
import { env } from './env.js';
import { getSupabaseEmailById } from './authService.js';

const WORKOS_API = 'https://api.workos.com';

export async function getWorkosEmail(userId: string): Promise<string | null> {
  if (!env.WORKOS_API_KEY) return null;
  try {
    // "Get a user by external ID". The LIST endpoint has no external_id filter (WorkOS API reference, checked
    // 2026-12-04): the old `users?external_id=` call got no usable answer in production, so new accounts got no
    // welcome email and a blank email on their profile. Had WorkOS ignored the unknown filter instead, data[0]
    // would have been the newest user — someone else's address.
    const res = await fetch(
      `${WORKOS_API}/user_management/users/external_id/${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bearer ${env.WORKOS_API_KEY}` } },
    );
    if (!res.ok) {
      // 404 = no WorkOS user carries this id (an old account): expected, stays quiet. Anything else is logged
      // (status only, never the address), so a broken lookup is no longer silent.
      if (res.status !== 404) console.error('[accountEmail] WorkOS lookup failed with status', res.status);
      return null;
    }
    const body = (await res.json()) as { email?: unknown };
    const email = body.email;
    return typeof email === 'string' && email.includes('@') ? email : null;
  } catch (err) {
    console.error('[accountEmail] WorkOS lookup failed:', err);
    return null;
  }
}

/** True for the placeholder address new sign-ups will carry in auth.users (not a real mailbox). */
export const PLACEHOLDER_EMAIL_DOMAIN = 'signup-placeholder.invalid'; // .invalid is reserved: never a real mailbox
export function isPlaceholderEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${PLACEHOLDER_EMAIL_DOMAIN}`));
}

export async function getAccountEmail(userId: string): Promise<string | null> {
  const fromWorkos = await getWorkosEmail(userId);
  if (fromWorkos) return fromWorkos;
  const e = await getSupabaseEmailById(userId);
  return e && !isPlaceholderEmail(e) ? e : null;
}

/**
 * The email to SHOW the account holder. Old accounts: the Supabase address, exactly as before. A placeholder
 * address (new sign-ups with the redesign flag on) is never shown: the real one comes from WorkOS, or '' if
 * WorkOS cannot be reached (an empty string, not the placeholder, so nothing fake is displayed).
 */
export async function resolveShownEmail(userId: string, supabaseEmail: string | null | undefined): Promise<string> {
  if (!isPlaceholderEmail(supabaseEmail)) return supabaseEmail ?? '';
  return (await getWorkosEmail(userId)) ?? '';
}
