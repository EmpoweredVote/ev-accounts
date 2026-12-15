/**
 * inviteQuotaService.ts — invite quota management for Phase 59 referral code system.
 *
 * Provides quota-aware invite code generation, invitee listing, slot locking,
 * TR adjustment on suspension, and admin cap override operations.
 *
 * All queries use pool.query() — NEVER PostgREST — per critical production pattern.
 */

import { withShownEmails } from './accountEmail.js';
import { pool } from './db.js';
import { generateInviteCode } from './inviteService.js';

/**
 * The unlimited sentinel, as an integer rather than Infinity.
 *
 * 🔴 IT IS 2147483647 BECAUSE THE ADMIN APP RENDERS "Unlimited" ON `cap >= 2147483647`
 * (admin/src/pages/ProfilePage.tsx). It also has to survive JSON, which Infinity does not —
 * `JSON.stringify(Infinity)` is `null`, and a null cap reads as "no cap known", not "no cap".
 */
export const UNLIMITED_CAP = 2147483647;

/**
 * The level → cap ladder, mirroring connect.get_invite_cap_for_level.
 *
 * Phase 0 changes no caps (see the plan's Global Constraints), so this is a transcription,
 * not a decision. Phase 1 replaces the whole ladder with the settings table.
 */
export function inviteCapForLevel(level: number): number {
  if (level <= 1) return 0;
  if (level <= 5) return 3;
  if (level <= 10) return 5;
  if (level <= 20) return 10;
  return 15;
}

interface GenerateResult {
  ok: boolean;
  code: string | null;
  error: string | null;
  active_count: number;
  cap: number;
}

interface InviteeEntry {
  status: 'claimed' | 'pending';
  code: string;
  label: string | null;
  invitee_id: string | null;
  display_name: string | null;
  account_standing: string | null;
  current_level: number | null;
  graduated: boolean | null;
  slot_locked_until: string | null;
  claimed_at: string | null;
  xp_in_level: number | null;
  xp_to_next_level: number | null;
}

interface MyInviteesResponse {
  active_count: number;
  cap: number;
  can_generate: boolean;
  invitees: InviteeEntry[];
}

interface InviteOverride {
  user_id: string;
  display_name: string;
  email: string;
  current_level: number;
  level_cap: number;
  invite_cap_override: number;
  effective_cap: number;
}

/**
 * The invitees that consume a slot, copied VERBATIM from the body of
 * connect.generate_invite_code_if_allowed.
 *
 * 🔴 DO NOT "CORRECT" THIS PREDICATE. It looks inverted at a glance and it is not. The
 * migration states the intent eight lines above the SQL this was copied from
 * (20260408000059_phase59_invite_quota.sql): a slot is freed only for an invitee whose lock
 * has EXPIRED **and** who has returned to active standing — "an expired-lock + suspended
 * invitee still holds the slot". So `slot_locked_until < now()` means the lock has run out,
 * and the NOT(...) around it with `account_standing = 'active'` frees the slot exactly then.
 * Both writers agree: sanctionInvitee sets a lock in the FUTURE, clearSlotLock nulls it.
 *
 * An earlier version of this comment called the line backwards. That was a misreading, and
 * leaving it in place would have invited the very "fix" this paragraph warns against.
 *
 * ⚠ THIS RULE NOW LIVES IN TWO PLACES. connect.get_my_invitees computes active_count and
 * cap in SQL, and that is what decides whether the button renders at all
 * (admin ProfilePage, `inviteesData.can_generate`); this copy decides whether minting is
 * allowed. They agree today by transcription. If one moves without the other, the screen
 * and the service disagree — the button appears and refuses, or hides when minting would
 * work. Phase 1 collapses them into one source.
 */
const ACTIVE_INVITEE_COUNT_SQL = `
  SELECT COUNT(*)::INT AS active_count
  FROM connect.invite_chains ic
  JOIN connect.invite_codes code ON code.id = ic.invite_code_id
  JOIN connect.connected_profiles invitee ON invitee.user_id = ic.invitee_id
  WHERE ic.inviter_id = $1
    AND code.is_claimed = true
    AND invitee.current_level < 2
    AND NOT (
      ic.slot_locked_until IS NOT NULL
      AND ic.slot_locked_until < now()
      AND invitee.account_standing = 'active'
    )`;

const MAX_CODE_ATTEMPTS = 3;

/**
 * Produce a quota-aware invite code.
 *
 * 🔴🔴 THIS REPLACED AN RPC THAT HAD NEVER ONCE SUCCEEDED IN PRODUCTION.
 * `connect.generate_invite_code_if_allowed` is declared `SET search_path TO ''` and calls
 * `gen_random_bytes(8)`, which exists only in the `extensions` schema, so every call since
 * it shipped raised `42883`. The admin app's empty `catch` swallowed the 500 and the button
 * did nothing at all. The function is left in place, unused, and dropped in Phase 3.
 *
 * Minting moved to Node for two reasons. It removes the unreachable call rather than patching
 * its search_path, and `generateInviteCode()` draws on `crypto.randomBytes` with an unbiased
 * 32-character alphabet, where the surviving SQL minter (`public.create_invite_codes`, which
 * the admin panel still uses) draws on `random()`. A code is the gate on identity vouching,
 * so the source of its randomness is not a detail.
 *
 * The transaction keeps exactly what must not race: the advisory lock is taken on the same
 * key the SQL function used (`hashtext(user_id)`), so a half-deployed mix of the old and new
 * paths would still serialise against each other.
 *
 * Returns ok=false with error='CAP_REACHED' when the user is at their limit, or
 * 'NOT_CONNECTED' when they have no connected profile.
 */
export async function generateInviteCodeIfAllowed(userId: string, label: string | null = null): Promise<GenerateResult> {
  const cleanLabel = label?.trim() || null;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [userId]);

    const profileRes = await client.query(
      `SELECT cp.current_level, cp.invite_cap_override
         FROM connect.connected_profiles cp
        WHERE cp.user_id = $1
          FOR UPDATE`,
      [userId],
    );
    const profile = profileRes.rows[0];
    if (!profile) {
      await client.query('ROLLBACK');
      return { ok: false, code: null, error: 'NOT_CONNECTED', active_count: 0, cap: 0 };
    }

    const override: number | null = profile.invite_cap_override ?? null;
    const cap = override === -1
      ? UNLIMITED_CAP
      : Math.max(inviteCapForLevel(profile.current_level), override ?? 0);

    const countRes = await client.query(ACTIVE_INVITEE_COUNT_SQL, [userId]);
    const activeCount: number = countRes.rows[0]?.active_count ?? 0;

    if (activeCount >= cap) {
      await client.query('ROLLBACK');
      return { ok: false, code: null, error: 'CAP_REACHED', active_count: activeCount, cap };
    }

    let code: string | null = null;
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const candidate = generateInviteCode();

      // 🔴🔴 THE SAVEPOINT IS WHAT MAKES THE RETRY A RETRY. A unique violation inside a
      // transaction puts the WHOLE transaction into the aborted state: every later statement
      // raises 25P02 ("current transaction is aborted") until a ROLLBACK or a ROLLBACK TO
      // SAVEPOINT. Without this, attempt 2's INSERT could never run — it raised 25P02, which
      // is not 23505, so it was rethrown as a 500. The loop looked like a retry and was not.
      // Measured against a real database 2026-12-14; the mocked test could not see it,
      // because a stub has no transaction state to get stuck in.
      await client.query('SAVEPOINT mint_attempt');
      try {
        await client.query(
          `INSERT INTO connect.invite_codes (code, created_by, expires_at, label)
           VALUES ($1, $2, now() + interval '30 days', $3)`,
          [candidate, userId, cleanLabel],
        );
        await client.query('RELEASE SAVEPOINT mint_attempt');
        code = candidate;
        break;
      } catch (err) {
        await client.query('ROLLBACK TO SAVEPOINT mint_attempt');
        // 23505 = unique_violation. Anything else is a real failure and must not be retried.
        if ((err as { code?: string }).code !== '23505') throw err;
      }
    }

    if (code === null) {
      throw new Error(
        `generateInviteCodeIfAllowed: could not generate a unique invite code after ${MAX_CODE_ATTEMPTS} attempts`,
      );
    }

    await client.query('COMMIT');
    return { ok: true, code, error: null, active_count: activeCount, cap };
  } catch (err) {
    // A ROLLBACK on a client whose connection already died throws again; swallowing that
    // would hide the ORIGINAL error, which is the one worth reading.
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Fetch the caller's invitee list with quota summary.
 *
 * If the user has no invitees, the RPC returns no rows — we fall back to
 * a direct cap query so we can still return accurate active_count/cap values.
 */
export async function getMyInvitees(userId: string): Promise<MyInviteesResponse> {
  const { rows } = await pool.query('SELECT * FROM connect.get_my_invitees($1)', [userId]);

  let active_count: number;
  let effective_cap: number;

  if (rows.length > 0) {
    active_count = rows[0].active_count;
    effective_cap = rows[0].effective_cap;
  } else {
    // No invitees — compute cap separately so can_generate reflects true quota
    const capRes = await pool.query(
      `SELECT connect.get_invite_cap_for_level(cp.current_level) as level_cap, cp.invite_cap_override
       FROM connect.connected_profiles cp WHERE cp.user_id = $1`,
      [userId],
    );
    const capRow = capRes.rows[0];
    if (!capRow) {
      return { active_count: 0, cap: 0, can_generate: false, invitees: [] };
    }
    const override = capRow.invite_cap_override;
    if (override === -1) {
      // -1 = unlimited sentinel — use max int as effective cap
      effective_cap = 2147483647;
    } else {
      effective_cap = Math.max(capRow.level_cap, override ?? 0);
    }
    active_count = 0;
  }

  return {
    active_count,
    cap: effective_cap,
    can_generate: active_count < effective_cap,
    invitees: rows.map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (r: any): InviteeEntry => ({
        status: r.status,
        code: r.code,
        label: r.label ?? null,
        invitee_id: r.invitee_id ?? null,
        display_name: r.display_name ?? null,
        account_standing: r.account_standing ?? null,
        current_level: r.current_level ?? null,
        graduated: r.graduated ?? null,
        slot_locked_until: r.slot_locked_until ?? null,
        claimed_at: r.claimed_at ?? null,
        xp_in_level: r.xp_in_level ?? null,
        xp_to_next_level: r.xp_to_next_level ?? null,
      }),
    ),
  };
}

/**
 * Call the sanction_invitee RPC to lock the inviter's slot and adjust their TR.
 * Called non-blockingly from the suspend route — failure is logged but not fatal.
 *
 * 🔴 THIS DEFAULT AND THE SQL DEFAULT IN CC_0614 MUST MOVE TOGETHER. This function always
 * passes BOTH arguments, so `connect.sanction_invitee`'s own DEFAULT is never the value the
 * live path uses: changing the migration alone would have been completely inert. The number
 * below is the one that is actually charged. src/lib/toleranceScale.test.ts parses -1.00 out
 * of this file and out of the migration and fails if they ever differ.
 *
 * The scale is 0–10 (connected_profiles.tolerance_rating is numeric(4,2) DEFAULT 10.00), so
 * one sanction costs 1.00 and ten sanctioned invitees auto-suspend an inviter. Before CC_0614
 * this was -0.25 against the same 0–10 column, which took forty.
 */
export async function sanctionInvitee(
  inviteeId: string,
  trDelta: number = -1.0,
): Promise<void> {
  await pool.query('SELECT connect.sanction_invitee($1, $2)', [inviteeId, trDelta]);
}

/**
 * Clear slot_locked_until for a reinstated invitee.
 * Called non-blockingly from the unsuspend route — failure is logged but not fatal.
 */
export async function clearSlotLock(inviteeId: string): Promise<void> {
  await pool.query(
    'UPDATE connect.invite_chains SET slot_locked_until = NULL WHERE invitee_id = $1',
    [inviteeId],
  );
}

/**
 * Set (or clear, when cap=null) the invite_cap_override on connected_profiles.
 * -1 = unlimited; positive int = explicit cap; null = remove override (revert to level cap).
 */
export async function setInviteCapOverride(
  userId: string,
  cap: number | null,
): Promise<void> {
  await pool.query(
    'UPDATE connect.connected_profiles SET invite_cap_override = $2 WHERE user_id = $1',
    [userId, cap],
  );
}

/**
 * Return all users who have an active invite_cap_override, with computed effective_cap.
 */
export async function getInviteOverrides(): Promise<InviteOverride[]> {
  const { rows } = await pool.query(`
    SELECT cp.user_id,
           u.display_name,
           u.email,
           cp.current_level,
           connect.get_invite_cap_for_level(cp.current_level) AS level_cap,
           cp.invite_cap_override,
           CASE WHEN cp.invite_cap_override = -1 THEN 2147483647
                ELSE GREATEST(connect.get_invite_cap_for_level(cp.current_level), COALESCE(cp.invite_cap_override, 0))
           END AS effective_cap
    FROM connect.connected_profiles cp
    JOIN public.users u ON u.id = cp.user_id
    WHERE cp.invite_cap_override IS NOT NULL
    ORDER BY u.display_name
  `);
  // New sign-ups keep a placeholder in Supabase; show the real address from WorkOS (R4).
  return withShownEmails(rows as InviteOverride[], 'user_id');
}
