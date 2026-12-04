/**
 * The one way an account is deleted (decision 2026-12-04, D40): by an admin (DELETE /api/admin/accounts/:userId)
 * or by the member themself (POST /api/account/me/delete). Both go through deleteAccountCompletely.
 *
 * Order, and why:
 *   1. Read the email address. After step 3 WorkOS no longer has it, so it must be read first.
 *   2. Erase the public name: id_vault.erase_account_pseudonym (CA_0462). 🔴 It must run BEFORE step 4: the vault
 *      link that finds the name cascades away with the account row, after which the name cannot be found.
 *   3. Delete the WorkOS user (found by external_id = our account id). 404 = already gone. When no user carries the
 *      external_id but step 1 found a real address, a WorkOS user with that address is deleted only if it is the
 *      single match and is unlinked or linked to this account (see workosDeleteByExternalId).
 *   4. Delete the Supabase auth user. This cascades to public.users and every child row.
 *   5. Send the confirmation email. Skipped for no address or a placeholder, and for an admin removal
 *      (`notify: false`); a failed send does not fail the deletion.
 *
 * Every step can be run again: the erase returns false when there is no name, WorkOS answers 'absent'. So a run
 * that failed part-way is finished by running it again. A failure in steps 2–4 throws an error whose `code` is
 * ERASE_FAILED, WORKOS_FAILED or ACCOUNT_DELETE_FAILED (NOT_FOUND when Supabase has no such user). It is logged
 * with the step and a status or database code only — never a name, an address or an error message.
 */
import { pool } from './db.js';
import { env } from './env.js';
import { deleteSupabaseAuthUser } from './authService.js';
import { getAccountEmail, isPlaceholderEmail } from './accountEmail.js';
import { sendEmail } from './emailService.js';
import { renderAccountDeletedEmail, ACCOUNT_DELETED_REPLY_TO } from './accountDeletedEmail.js';
import type { Queryable } from './pseudonymService.js';

const WORKOS_API = 'https://api.workos.com';
/** Every WorkOS call gives up after this long; a timeout fails the step (WORKOS_FAILED) and a re-run retries it. */
const WORKOS_TIMEOUT_MS = 10_000;

export type DeletionErrorCode = 'ERASE_FAILED' | 'WORKOS_FAILED' | 'ACCOUNT_DELETE_FAILED' | 'NOT_FOUND';

export interface DeletionDeps {
  db: Queryable;
  /** `email`: the real address read in step 1 (never a placeholder), for the fallback search; null when none. */
  workos: { deleteByExternalId(id: string, email?: string | null): Promise<'deleted' | 'absent'> };
  supabaseDeleteUser(id: string): Promise<void>;
  getEmail(id: string): Promise<string | null>;
  sendConfirmation(to: string): Promise<boolean>;
}

export interface DeletionOptions {
  /** Send the confirmation email. Default true (the member's own deletion); the admin path passes false. */
  notify?: boolean;
}

export interface DeletionResult {
  nameErased: boolean;
  workosDeleted: boolean;
  emailSent: boolean;
}

/**
 * Delete the WorkOS user whose external_id is our account id. 'absent' when WorkOS has no such user, or when
 * WorkOS is not configured (no WORKOS_API_KEY: local and test environments). Throws on any other answer, and on a
 * timeout (WORKOS_TIMEOUT_MS per call).
 *
 * Fallback, for a WorkOS user that was never linked: when no user carries the external_id and `email` is a real
 * address, search WorkOS by email (its list endpoint filters by `email`, as findAccountIdByEmail in accountEmail.ts
 * uses). Delete only when exactly one user matches the address (case ignored) AND its external_id is null or is this
 * account's id. Anything else is left alone ('absent'): a user linked to another account is not ours to delete.
 */
export async function workosDeleteByExternalId(id: string, email?: string | null): Promise<'deleted' | 'absent'> {
  if (!env.WORKOS_API_KEY) return 'absent';
  const headers = { Authorization: `Bearer ${env.WORKOS_API_KEY}` };
  const call = (url: string, init: RequestInit = {}) =>
    fetch(url, { ...init, headers, signal: AbortSignal.timeout(WORKOS_TIMEOUT_MS) });

  let workosId: string | null = null;
  const found = await call(`${WORKOS_API}/user_management/users/external_id/${encodeURIComponent(id)}`);
  if (found.ok) {
    const body = (await found.json()) as { id?: unknown };
    if (typeof body.id !== 'string' || body.id === '') {
      throw Object.assign(new Error('WorkOS lookup returned no user id'), { status: found.status });
    }
    workosId = body.id;
  } else if (found.status !== 404) {
    throw Object.assign(new Error('WorkOS lookup failed'), { status: found.status });
  } else {
    workosId = email ? await findUnlinkedWorkosUserByEmail(id, email, call) : null;
    if (!workosId) return 'absent';
  }

  const deleted = await call(`${WORKOS_API}/user_management/users/${encodeURIComponent(workosId)}`, { method: 'DELETE' });
  if (deleted.status === 404) return 'absent';
  if (!deleted.ok) throw Object.assign(new Error('WorkOS delete failed'), { status: deleted.status });
  return 'deleted';
}

/** The fallback search: the WorkOS id of the single user with this address that is unlinked or linked to `id`. */
async function findUnlinkedWorkosUserByEmail(
  id: string,
  email: string,
  call: (url: string, init?: RequestInit) => Promise<Response>,
): Promise<string | null> {
  const wanted = email.trim().toLowerCase();
  const res = await call(`${WORKOS_API}/user_management/users?email=${encodeURIComponent(wanted)}`);
  if (!res.ok) throw Object.assign(new Error('WorkOS email search failed'), { status: res.status });
  const body = (await res.json()) as { data?: Array<{ id?: unknown; email?: unknown; external_id?: unknown }> };
  const matches = (body.data ?? []).filter((u) => typeof u.email === 'string' && u.email.toLowerCase() === wanted);
  if (matches.length !== 1) return null;
  const [user] = matches;
  const ext = user.external_id;
  if (!(ext === null || ext === undefined || ext === id)) return null;
  return typeof user.id === 'string' && user.id !== '' ? user.id : null;
}

async function sendDeletedConfirmation(to: string): Promise<boolean> {
  const { subject, html, text } = renderAccountDeletedEmail();
  return sendEmail({ to, subject, html, text, replyTo: ACCOUNT_DELETED_REPLY_TO });
}

function productionDeps(): DeletionDeps {
  return {
    db: pool,
    workos: { deleteByExternalId: workosDeleteByExternalId },
    supabaseDeleteUser: deleteSupabaseAuthUser,
    getEmail: getAccountEmail,
    sendConfirmation: sendDeletedConfirmation,
  };
}

/** The status or database code of an error, and nothing else from it (messages can carry names). */
function statusOf(err: unknown): string | number | undefined {
  const e = err as { status?: unknown; code?: unknown } | null;
  if (e && (typeof e.status === 'number' || typeof e.status === 'string')) return e.status;
  if (e && typeof e.code === 'string') return e.code;
  return undefined;
}

function stepFailed(step: string, code: DeletionErrorCode, cause: unknown): Error {
  const status = statusOf(cause);
  console.error('[accountDeletion] step failed', { step, status: status ?? 'unknown' });
  return Object.assign(new Error(`Account deletion failed at step: ${step}`), { code, step, status });
}

export async function deleteAccountCompletely(
  userId: string,
  deps: DeletionDeps = productionDeps(),
  options: DeletionOptions = {},
): Promise<DeletionResult> {
  const notify = options.notify ?? true;
  // 1. The address, before WorkOS forgets it. A failed read only means no email is sent.
  let email: string | null = null;
  try {
    email = await deps.getEmail(userId);
  } catch (err) {
    console.error('[accountDeletion] email lookup failed', { status: statusOf(err) ?? 'unknown' });
  }

  // 2. The public name. Any database error, including a race with a rename, stops the deletion here.
  let nameErased: boolean;
  try {
    const { rows } = await deps.db.query<{ erased: boolean }>(
      'SELECT id_vault.erase_account_pseudonym($1::uuid) AS erased',
      [userId],
    );
    nameErased = rows[0]?.erased === true;
  } catch (err) {
    throw stepFailed('erase_name', 'ERASE_FAILED', err);
  }

  // 3. The WorkOS user.
  let workosDeleted: boolean;
  try {
    const realEmail = email && !isPlaceholderEmail(email) ? email : null;
    workosDeleted = (await deps.workos.deleteByExternalId(userId, realEmail)) === 'deleted';
  } catch (err) {
    throw stepFailed('workos', 'WORKOS_FAILED', err);
  }

  // 4. The account itself (cascades).
  try {
    await deps.supabaseDeleteUser(userId);
  } catch (err) {
    if ((err as { code?: unknown }).code === 'NOT_FOUND') throw stepFailed('supabase', 'NOT_FOUND', err);
    throw stepFailed('supabase', 'ACCOUNT_DELETE_FAILED', err);
  }

  // 5. The confirmation. The account is already gone, so nothing here can fail the deletion.
  let emailSent = false;
  if (notify && email && !isPlaceholderEmail(email)) {
    try {
      emailSent = await deps.sendConfirmation(email);
    } catch (err) {
      console.error('[accountDeletion] confirmation email failed', { status: statusOf(err) ?? 'unknown' });
      emailSent = false;
    }
  }

  return { nameErased, workosDeleted, emailSent };
}

// ---------------------------------------------------------------------------
// The member's own deletion: who may, and what they must type
// ---------------------------------------------------------------------------

export type SelfDeletionCheck = 'ok' | 'STAFF_ACCOUNT' | 'CONFIRM_MISMATCH';

/** The word an account with no public name types to confirm. Case-sensitive. */
export const NO_NAME_CONFIRM_WORD = 'DELETE';

/**
 * May this member delete their own account with this confirmation? Staff may not: any row in public.user_roles
 * (revoked rows count too: past compass edits hold NO ACTION foreign keys in inform.* that would stop a deletion part-way),
 * or a row in public.admin_users. Their account is removed by an administrator. Everyone else must type their current public name (case and outer spaces
 * ignored), or DELETE when the account has no public name.
 *
 * The name is read through id_vault.names_for_accounts (SECURITY DEFINER, granted to ev_api): ev_api has no
 * privileges on behavior.pseudonyms itself.
 */
export async function checkSelfDeletion(userId: string, confirm: string, db: Queryable = pool): Promise<SelfDeletionCheck> {
  const staff = await db.query<{ one: number }>(
    `SELECT 1 AS one
      WHERE EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = $1)
         OR EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = $1)`,
    [userId],
  );
  if (staff.rows.length > 0) return 'STAFF_ACCOUNT';

  const names = await db.query<{ display_name: string | null }>(
    'SELECT display_name FROM id_vault.names_for_accounts(ARRAY[$1::uuid])',
    [userId],
  );
  const name = names.rows[0]?.display_name ?? null;
  const typed = confirm.trim();

  if (name) return typed.toLowerCase() === name.trim().toLowerCase() ? 'ok' : 'CONFIRM_MISMATCH';
  return typed === NO_NAME_CONFIRM_WORD ? 'ok' : 'CONFIRM_MISMATCH';
}
