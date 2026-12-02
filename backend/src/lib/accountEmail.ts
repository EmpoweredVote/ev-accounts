/**
 * The email address of an account, read from WorkOS first (sign-up redesign D1.2).
 *
 * Why: new sign-ups will stop putting the real email into Supabase's auth.users shadow row (a placeholder goes
 * there instead), so a reader that needs the REAL address must ask WorkOS, which keeps it. WorkOS finds the user
 * by external_id, which is our internal user id. Falls back to the Supabase address while old accounts still hold
 * one. Never throws; returns null when neither knows.
 */
import { env } from './env.js';
import { supabaseAdmin } from './supabase.js';

const WORKOS_API = 'https://api.workos.com';

export async function getWorkosEmail(userId: string): Promise<string | null> {
  if (!env.WORKOS_API_KEY) return null;
  try {
    const res = await fetch(
      `${WORKOS_API}/user_management/users?external_id=${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bearer ${env.WORKOS_API_KEY}` } },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { data?: Array<{ email?: string }> };
    const email = body.data?.[0]?.email;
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
  try {
    const { data } = await supabaseAdmin.auth.admin.getUserById(userId);
    const e = data?.user?.email ?? null;
    return e && !isPlaceholderEmail(e) ? e : null;
  } catch (err) {
    console.error('[accountEmail] Supabase lookup failed:', err);
    return null;
  }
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
