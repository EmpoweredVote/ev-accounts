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

/**
 * Admin lists and pages: put the real address in place of a placeholder (new sign-ups), looked up in WorkOS by the
 * row's account id. A placeholder that WorkOS cannot resolve becomes '' — the placeholder is never shown. Rows with
 * a real address are returned as they are, with no WorkOS call. Admin lists are small (tens of accounts).
 */
export async function withShownEmails<T extends { email?: unknown }>(rows: T[], idKey: string = 'id'): Promise<T[]> {
  return Promise.all(rows.map(async (row) => {
    const email = typeof row.email === 'string' ? row.email : null;
    if (!isPlaceholderEmail(email)) return row;
    const id = (row as Record<string, unknown>)[idKey];
    const real = typeof id === 'string' ? await getWorkosEmail(id) : null;
    return { ...row, email: real ?? '' };
  }));
}

/**
 * The account id for a REAL email address. New sign-ups keep only a placeholder in Supabase, so the address is
 * looked up in WorkOS (its list endpoint DOES filter by `email`) and the user's external_id is our account id.
 * Only an exact (case-insensitive) match is accepted. Returns null when nobody has that address.
 */
export async function findAccountIdByEmail(email: string): Promise<string | null> {
  if (!env.WORKOS_API_KEY) return null;
  const wanted = email.trim().toLowerCase();
  try {
    const res = await fetch(`${WORKOS_API}/user_management/users?email=${encodeURIComponent(wanted)}`, {
      headers: { Authorization: `Bearer ${env.WORKOS_API_KEY}` },
    });
    if (!res.ok) {
      console.error('[accountEmail] WorkOS email search failed with status', res.status);
      return null;
    }
    const body = (await res.json()) as { data?: Array<{ email?: unknown; external_id?: unknown }> };
    const hit = (body.data ?? []).find((u) => typeof u.email === 'string' && u.email.toLowerCase() === wanted);
    return hit && typeof hit.external_id === 'string' ? hit.external_id : null;
  } catch (err) {
    console.error('[accountEmail] WorkOS email search failed:', err);
    return null;
  }
}

/**
 * For admin search: the account with this REAL address, and the address Supabase holds for it (for a new sign-up,
 * its placeholder). Searching the admin list by that stored address finds the account with the list's own filters.
 * Returns null when WorkOS has nobody with that address or Supabase has no address for the id.
 */
export async function findStoredAccountByEmail(email: string): Promise<{ id: string; storedEmail: string } | null> {
  const id = await findAccountIdByEmail(email);
  if (!id) return null;
  const storedEmail = await getSupabaseEmailById(id);
  return storedEmail ? { id, storedEmail } : null;
}
