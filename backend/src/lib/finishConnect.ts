/**
 * finishConnect — the ONE final action for a new Connect sign-up AND an Inform upgrade (sign-up redesign
 * D4, D6, D24, D34). Same code path, same all-or-nothing rule.
 *
 * ORDER (D24): name rules -> address lookup -> SEAL in the vault (fatal) -> one database function that claims the
 * code, makes the Connect profile and creates the pseudonym -> districts (non-fatal) -> welcome email (never throws).
 * If any step before the database function fails, nothing is kept and the code stays unclaimed. If the database
 * function fails, it rolls back as one transaction, so the code stays unclaimed there too. A retry re-seals,
 * which is an upsert and harmless.
 */
import { pool } from './db.js';
import { geocodeAddress, GeocodingError } from './geocodingService.js';
import { isVaultEnabled, upsertSeal } from './idVault.js';
import { checkNameShape, isBlockedName } from './pseudonymRules.js';
import { isOfficialName } from './pseudonymService.js';
import { applyConnectLocation } from './connectLocation.js';
import { sendWelcomeEmail } from './welcomeEmail.js';

export type FinishErrorCode =
  | 'CODE_NOT_FOUND' | 'CODE_USED' | 'CODE_EXPIRED' | 'OWN_CODE'
  | 'NAME_TAKEN' | 'NAME_BLOCKED' | 'BAD_SHAPE'
  | 'ADDRESS_NOT_FOUND' | 'PO_BOX_REJECTED' | 'GEOCODER_UNAVAILABLE'
  | 'ALREADY_CONNECT' | 'VAULT_FAILED' | 'SAVE_FAILED';

export type FinishResult =
  | { ok: true; displayName: string; city: string; state: string; districtsMatched: boolean }
  | { ok: false; code: FinishErrorCode };

export interface FinishInput {
  userId: string;
  legalName: string;
  address: string;
  code: string;
  name: string;
  nameSource: 'generated' | 'chosen';
}

const DB_ERRORS: FinishErrorCode[] = [
  'CODE_NOT_FOUND', 'CODE_USED', 'CODE_EXPIRED', 'OWN_CODE', 'ALREADY_CONNECT', 'NAME_TAKEN', 'BAD_SHAPE',
];

export async function finishConnect(input: FinishInput): Promise<FinishResult> {
  const { userId, legalName, address, code, name, nameSource } = input;

  // 1. The name rules apply to generated and chosen names alike (D13).
  if (checkNameShape(name) !== 'ok') return { ok: false, code: 'BAD_SHAPE' };
  try {
    if (isBlockedName(name) || (await isOfficialName(name))) return { ok: false, code: 'NAME_BLOCKED' };
  } catch (err) {
    console.error('[finishConnect] official-name check failed:', err);
    return { ok: false, code: 'SAVE_FAILED' };
  }

  // 2. The address is looked up here, never trusted from the browser. A lookup done on the previous screen is
  //    cached by geocodeAddress for 24 hours, so this normally does not repeat it.
  let geo;
  try {
    geo = await geocodeAddress(address);
  } catch (err) {
    if (err instanceof GeocodingError) return { ok: false, code: err.code };
    console.error('[finishConnect] geocode crashed:', err);
    return { ok: false, code: 'GEOCODER_UNAVAILABLE' };
  }

  // 3. SEAL FIRST, and a failure stops everything (D24). A vault that is not configured is a failure too:
  //    the new flow never makes a Connect account without sealing the real name and address.
  try {
    if (!isVaultEnabled()) throw new Error('vault not configured');
    await upsertSeal(userId, { name: legalName, address });
  } catch (err) {
    console.error('[finishConnect] seal failed — nothing kept:', err instanceof Error ? err.message : err);
    return { ok: false, code: 'VAULT_FAILED' };
  }

  // 4. One database transaction: claim the code, make the profile, create the pseudonym.
  let displayName: string;
  try {
    const { rows } = await pool.query<{ r: { display_name: string } }>(
      `SELECT connect.claim_connect_with_pseudonym($1, $2, $3, $4) AS r`,
      [userId, code, name, nameSource],
    );
    displayName = rows[0]!.r.display_name;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const known = DB_ERRORS.find((c) => msg === c);
    if (known) return { ok: false, code: known };
    console.error('[finishConnect] database action failed — rolled back:', err);
    return { ok: false, code: 'SAVE_FAILED' };
  }

  // 5. Districts (non-fatal) and the welcome email (never throws, no names in it).
  const loc = await applyConnectLocation({ userId, lat: geo.lat, lng: geo.lng, state: geo.state, city: geo.city });
  await sendWelcomeEmail(userId);

  return { ok: true, displayName, city: geo.city, state: geo.state, districtsMatched: loc.matched };
}
