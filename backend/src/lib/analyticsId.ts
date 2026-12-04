import crypto from 'node:crypto';

/**
 * The id the EV apps pass to PostHog `identify()` for a signed-in visitor (ev-cto P10-02,
 * decided 2026-12-04). It is NOT the account id: it is an HMAC of the account id under
 * ANALYTICS_ID_SECRET, so PostHog (or anyone holding an export of it) cannot join its
 * events back to an account. Only a holder of the secret can recompute it.
 *
 * - Stable per account, so one person still stitches across apps and visits.
 * - 32 hex characters, deliberately not UUID-shaped, so an audit search for account ids
 *   in analytics never confuses the two.
 * - No secret → null. Apps then skip identify; they must never fall back to the account id.
 * - Rotating the secret starts every signed-in person over as a new PostHog person.
 */
export function analyticsIdFor(
  accountId: string | null | undefined,
  secret: string | null | undefined,
): string | null {
  if (!accountId || !secret) return null;
  return crypto
    .createHmac('sha256', secret)
    .update(`ev-analytics-v1:${accountId}`)
    .digest('hex')
    .slice(0, 32);
}
