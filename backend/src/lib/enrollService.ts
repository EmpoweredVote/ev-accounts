/**
 * enrollService — email normalization and onboarding completion.
 *
 * WHY THIS FILE EXISTS:
 * The project architecture test enforces that no file in src/routes/ may
 * reach the database through a service-role client. The writes here need
 * privileges the authenticated role does not hold, so they live in
 * src/lib/, not in src/routes/.
 *
 * 🔴 TOLERANCE-RATING ADJUSTMENT WAS REMOVED FROM THIS FILE BY CC_0614.
 * adjustInviterToleranceRating wrapped connect.adjust_inviter_tolerance_rating,
 * a superseded 0.10-per-sanction penalty that no code ever called. CC_0614
 * DROPs that function; the live penalty is connect.sanction_invitee, called
 * through sanctionInvitee in src/lib/inviteQuotaService.ts.
 *
 * normalizeEmail is a pure utility (no DB calls) that strips plus-addressing
 * so that user+tag@gmail.com and user@gmail.com are treated as the same
 * identity. This is used at signup to prevent duplicate account creation via
 * Gmail subaddressing.
 */

import { pool } from './db.js';

// ---------------------------------------------------------------------------
// normalizeEmail
// ---------------------------------------------------------------------------

/**
 * Normalize an email address for uniqueness comparison:
 * - Lowercase and trim whitespace
 * - Strip plus-addressing (user+tag@example.com → user@example.com)
 *
 * This prevents duplicate accounts via Gmail-style subaddressing tricks.
 */
export function normalizeEmail(email: string): string {
  const [local, domain] = email.toLowerCase().trim().split('@') as [string, string];
  return `${local.split('+')[0]}@${domain}`;
}

// ---------------------------------------------------------------------------
// completeOnboarding
// ---------------------------------------------------------------------------

/**
 * Mark a user's onboarding as complete.
 *
 * Sets completed_onboarding = true on the user's connected_profiles row
 * (only if it is currently false). This write needs the service role:
 * completed_onboarding is not in the column-level UPDATE GRANT for the
 * authenticated role.
 *
 * Returns:
 *   'ok'             — successfully set to true
 *   'already_complete' — was already true (idempotent success)
 *   'not_connected'  — no connected_profiles row exists
 */
export async function completeOnboarding(
  userId: string
): Promise<'ok' | 'already_complete' | 'not_connected'> {
  const { rows: updated } = await pool.query<{ id: string }>(
    `UPDATE connect.connected_profiles
     SET completed_onboarding = true, updated_at = now()
     WHERE user_id = $1 AND completed_onboarding = false
     RETURNING id`,
    [userId]
  );

  if (updated.length > 0) return 'ok';

  // Either already complete or not connected — check which
  const { rows } = await pool.query<{ completed_onboarding: boolean }>(
    `SELECT completed_onboarding FROM connect.connected_profiles WHERE user_id = $1`,
    [userId]
  );

  if (rows.length === 0) return 'not_connected';
  return 'already_complete';
}
