/**
 * After a Connect profile exists: store the encrypted point, resolve districts, write them to the profile.
 * This is the same sequence POST /api/connect/set-location runs, kept as a separate copy so the old route is
 * untouched while the flag is off (Phase 5 rule). Merging the two is a cleanup for after launch.
 *
 * Every step here is NON-FATAL by design: the profile already exists and the address is already sealed, so a
 * failure leaves a Connect account with empty districts, which the person can fix from their profile. D27 words
 * that case ("We couldn't match your address to a district we cover yet").
 */
import { adminRpc } from './supabase.js';
import { pool } from './db.js';
import { resolvedDistrictCount } from './jurisdictionPayload.js';

export interface LocationResult {
  /** True when at least one district was found. */
  matched: boolean;
}

export async function applyConnectLocation(args: {
  userId: string; lat: number; lng: number; state: string; city: string;
}): Promise<LocationResult> {
  const { userId, lat, lng, state, city } = args;
  let jData: Record<string, string | null> = {};
  try {
    const { error } = await adminRpc('upsert_user_location', { p_user_id: userId, p_lat: lat, p_lng: lng }, 'connect');
    if (error) console.error('[connectLocation] upsert_user_location error:', error.message);

    const { data, error: jErr } = await adminRpc('resolve_user_jurisdiction', { p_user_id: userId }, 'connect');
    if (jErr) console.warn('[connectLocation] resolve_user_jurisdiction:', jErr.message);
    jData = (data ?? {}) as Record<string, string | null>;
  } catch (err) {
    console.error('[connectLocation] location step failed:', err);
  }

  try {
    await pool.query(
      `UPDATE connect.connected_profiles
          SET congressional_geo_id = $2, congressional_district_name = $3,
              state_senate_geo_id = $4, state_senate_district_name = $5,
              state_house_geo_id = $6, state_house_district_name = $7,
              county_geo_id = $8, county_name = $9,
              school_district_geo_id = $10, school_district_name = $11,
              jurisdiction_state = $12, jurisdiction_city = $13,
              city_council_geo_id = $14, city_council_district_name = $15,
              municipality_geo_id = $16, city_geo_id = $17, state_geo_id = $18, nation_geo_id = $19,
              updated_at = now()
        WHERE user_id = $1`,
      [
        userId,
        jData.congressional ?? null, jData.congressional_name ?? null,
        jData.state_senate ?? null, jData.state_senate_name ?? null,
        jData.state_house ?? null, jData.state_house_name ?? null,
        jData.county ?? null, jData.county_name ?? null,
        jData.school_district ?? null, jData.school_district_name ?? null,
        state, city,
        jData.city_council ?? null, jData.city_council_name ?? null,
        jData.municipality ?? null, jData.city ?? null, jData.state ?? null, jData.nation ?? null,
      ],
    );
  } catch (err) {
    console.error('[connectLocation] jurisdiction write error:', err);
  }

  try {
    await pool.query(`SELECT essentials.cache_user_districts($1, $2, $3)`, [userId, lat, lng]);
  } catch (err) {
    console.error('[connectLocation] district cache failed (non-fatal):', err);
  }
  try {
    // The basic districts (inform.account_jurisdictions) are superseded once a Connect address exists.
    await pool.query(`DELETE FROM inform.account_jurisdictions WHERE user_id = $1`, [userId]);
  } catch (err) {
    console.error('[connectLocation] basic jurisdiction cleanup failed (non-fatal):', err);
  }
  return { matched: resolvedDistrictCount(jData) > 0 };
}
