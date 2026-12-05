/**
 * The one way an account is deleted (decision 2026-12-04, D40): by an admin (DELETE /api/admin/accounts/:userId)
 * or by the member themself (POST /api/account/me/delete). Both go through deleteAccountCompletely.
 *
 * Order, and why:
 *   1. Read the email address. After step 3 WorkOS no longer has it, so it must be read first.
 *   1b. Look for a row that would stop step 4: id_vault.account_delete_blockers (CA_0462) reads every NO ACTION /
 *      RESTRICT foreign key to public.users or auth.users from the catalog and names the tables that still hold a
 *      row for this account. Any hit throws ACCOUNT_DELETE_BLOCKED (with `tables`) BEFORE anything is erased: the
 *      erase and the WorkOS delete cannot be undone, so they must not run for an account step 4 would refuse.
 *   2. Erase the public name: id_vault.erase_account_pseudonym (CA_0462). 🔴 It must run BEFORE step 4: the vault
 *      link that finds the name cascades away with the account row, after which the name cannot be found.
 *   2b. Erase civic-spaces' own copy: id_vault.erase_civic_spaces_member (CA_0464) removes the member's
 *      civic_spaces.connected_profiles row (which holds the public name), their slice memberships, their friendships,
 *      follows and blocks on either side, and the notifications addressed to them. Their posts and replies stay and
 *      civic-spaces shows the author as "Deleted member". civic_spaces keys on user_id as text with no foreign key,
 *      so step 4's cascade never reaches it. It runs after step 2 so that a civic-spaces visit in between cannot
 *      write the name back (the assign route needs the name, and it is gone).
 *   3. Delete the WorkOS user (found by external_id = our account id). 404 = already gone. When no user carries the
 *      external_id but step 1 found a real address, a WorkOS user with that address is deleted only if it is the
 *      single match and is unlinked or linked to this account (see workosDeleteByExternalId).
 *   4. Delete the Supabase auth user. This cascades to public.users and every child row.
 *   5. Send the confirmation email. Skipped for no address or a placeholder, and for an admin removal
 *      (`notify: false`); a failed send does not fail the deletion.
 *
 * Every step can be run again: the erase returns false when there is no name, the civic-spaces erase removes nothing
 * the second time, WorkOS answers 'absent'. So a run
 * that failed part-way is finished by running it again. A failure in steps 1b–4 throws an error whose `code` is
 * BLOCKER_CHECK_FAILED, ACCOUNT_DELETE_BLOCKED, ERASE_FAILED, WORKOS_FAILED or ACCOUNT_DELETE_FAILED (NOT_FOUND when
 * Supabase has no such user). It is logged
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

export type DeletionErrorCode =
  | 'BLOCKER_CHECK_FAILED'
  | 'ACCOUNT_DELETE_BLOCKED'
  | 'ERASE_FAILED'
  | 'WORKOS_FAILED'
  | 'ACCOUNT_DELETE_FAILED'
  | 'NOT_FOUND';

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

  let workosId: string | null;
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

/**
 * The tables (schema.table) that hold a row for this account under a NO ACTION or RESTRICT foreign key, which would
 * make the Supabase delete fail. Empty when none. Read through id_vault.account_delete_blockers (CA_0462).
 */
export async function findDeleteBlockers(userId: string, db: Queryable = pool): Promise<string[]> {
  const { rows } = await db.query<{ blockers: string[] | null }>(
    'SELECT id_vault.account_delete_blockers($1::uuid) AS blockers',
    [userId],
  );
  return rows[0]?.blockers ?? [];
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

  // 1b. A row that would stop step 4. Nothing has been changed yet, so a failure or a hit here leaves the account whole.
  const tables = await findDeleteBlockers(userId, deps.db).catch((err: unknown) => {
    throw stepFailed('check_blockers', 'BLOCKER_CHECK_FAILED', err);
  });
  if (tables.length > 0) {
    // Table names only: they say which kind of record is in the way, never whose.
    console.error('[accountDeletion] deletion blocked', { tables });
    throw Object.assign(new Error('Account deletion blocked by rows that point at the account'), {
      code: 'ACCOUNT_DELETE_BLOCKED' as DeletionErrorCode,
      tables,
    });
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

  // 2b. civic-spaces' copy of the name, memberships and links. A failure stops here; a second run finishes it.
  try {
    await deps.db.query('SELECT id_vault.erase_civic_spaces_member($1::uuid) AS removed', [userId]);
  } catch (err) {
    throw stepFailed('erase_civic_spaces', 'ERASE_FAILED', err);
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

/**
 * What every member types to confirm, with or without a public name (decision 2026-12-04, after the live test:
 * members did not remember their public name). Compared ignoring case, outer spaces and repeated inner spaces.
 */
export const CONFIRM_PHRASE = 'delete my account';

/** The typed text, normalised the way the dialog normalises it. */
export function matchesConfirmPhrase(typed: string): boolean {
  return typed.trim().replace(/\s+/g, ' ').toLowerCase() === CONFIRM_PHRASE;
}

/**
 * May this member delete their own account with this confirmation? Staff may not: any row in public.user_roles
 * (revoked rows count too: past compass edits hold NO ACTION foreign keys in inform.* that would stop a deletion part-way),
 * or a row in public.admin_users. Their account is removed by an administrator. Everyone else types CONFIRM_PHRASE.
 */
export async function checkSelfDeletion(userId: string, confirm: string, db: Queryable = pool): Promise<SelfDeletionCheck> {
  if (await isStaffAccount(userId, db)) return 'STAFF_ACCOUNT';
  return matchesConfirmPhrase(confirm) ? 'ok' : 'CONFIRM_MISMATCH';
}

/** Any public.user_roles row (revoked too) or a public.admin_users row. */
async function isStaffAccount(userId: string, db: Queryable): Promise<boolean> {
  const staff = await db.query<{ one: number }>(
    `SELECT 1 AS one
      WHERE EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = $1)
         OR EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = $1)`,
    [userId],
  );
  return staff.rows.length > 0;
}

/**
 * The current public name from the vault (null when the account has none). Read through id_vault.names_for_accounts
 * (SECURITY DEFINER, granted to ev_api): ev_api has no privileges on behavior.pseudonyms itself.
 */
async function vaultName(userId: string, db: Queryable): Promise<string | null> {
  const names = await db.query<{ display_name: string | null }>(
    'SELECT display_name FROM id_vault.names_for_accounts(ARRAY[$1::uuid])',
    [userId],
  );
  return names.rows[0]?.display_name ?? null;
}

export interface SelfDeletionStatus {
  /** The account has a public name (Connect): the dialog then says the name is erased and held for 90 days. */
  hasPublicName: boolean;
  /** Staff accounts are removed by an administrator (the POST answers 403 STAFF_ACCOUNT). */
  staff: boolean;
  /** A row would stop the deletion (the POST answers 409 ACCOUNT_DELETE_BLOCKED). */
  blocked: boolean;
}

/**
 * What the delete dialog should ask for, decided by the server so the dialog and the POST cannot disagree.
 * 🔴 Never returns the name, the email or the blocking table names.
 */
export async function getSelfDeletionStatus(userId: string, db: Queryable = pool): Promise<SelfDeletionStatus> {
  const [staff, name, blockers] = await Promise.all([
    isStaffAccount(userId, db),
    vaultName(userId, db),
    findDeleteBlockers(userId, db),
  ]);
  return { hasPublicName: Boolean(name), staff, blocked: blockers.length > 0 };
}
