import { pool } from '../config/database.js'

/**
 * Mirror an account's standing into the Civic Spaces directory cache.
 *
 * WHY THIS EXISTS, AND WHY IT IS NOT THE GATE
 * -------------------------------------------
 * `connect.connected_profiles.account_standing` is authoritative. Civic Spaces keeps its own
 * copy in `civic_spaces.connected_profiles.account_standing`, written until now only by
 * `upsertConnectedProfile` at slice-assignment time — so an account suspended afterwards still
 * read `active` there for as long as it took the member to reassign, which could be never.
 *
 * 🔴 **Enforcement does not run through this column.** A suspended account is stopped from
 * posting by Civic Spaces' RLS policies, which call `connect.caller_may_write()` (migration
 * `CC_0613`) and read the authoritative row live. This mirror exists so their client can say
 * *your account is suspended* instead of surfacing a bare `42501`. Two layers doing different
 * jobs: the policy decides, the cache explains. A stale cache is a worse message, never an
 * open door — and a cache that said `active` while the policy refused is exactly the shape
 * this write removes.
 *
 * 🔴 **It runs on the `civic_spaces_app` pool, and that is the point.** The caller,
 * `adminService.setAccountStanding`, runs on the engine pool as `ev_api`, which holds no USAGE
 * on `civic_spaces` at all — PRIVACY-ARCHITECTURE property A, measured again on 2026-12-10.
 * Widening `ev_api` to save this indirection would dismantle the wall the split exists for.
 * This pool already writes this exact column through `upsertConnectedProfile`.
 */
export async function mirrorAccountStanding(
  userId: string,
  standing: 'active' | 'suspended'
): Promise<boolean> {
  // 🔴 UPDATE, never upsert. The directory is opt-in: a row exists only because the member
  // went through POST /api/civic-spaces/assign. Suspending an account that never joined must
  // not enter that person into the member directory. Matching no row is the correct outcome
  // and is reported, not thrown.
  const result = await pool.query(
    `UPDATE connected_profiles
        SET account_standing = $2
      WHERE user_id = $1`,
    [userId, standing]
  )
  return (result.rowCount ?? 0) > 0
}
