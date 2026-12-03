/**
 * resendKeyCheck — does Resend still accept our RESEND_API_KEY? (ev-cto watchlist #110)
 *
 * Since November 2026 Resend revokes any live key it finds in public (Docker images, packages, public
 * datasets) and emails the team's admins. A revoked key fails quietly here: sendEmail() only logs, by
 * design. And the job-health alarm itself sends through Resend, so the alarm would go silent with it.
 * job-health calls this once a day; a rejected key becomes a problem, the alert email then fails, the
 * job exits non-zero, and Render's own failure email (not Resend) says so.
 *
 * Reads GET /domains, which sends nothing. A sending-only key cannot list domains, and Resend says so
 * with 401 `restricted_api_key`; that answer proves the key is live. Resend's docs disagree on the
 * status codes for a dead key (400, 401 or 403 depending on the page), so every 400/401/403 except that
 * one is read as rejected. A 429, a 5xx, a network error or Cloudflare's 1010 block says nothing about
 * the key: those are `unknown`, logged and not alarmed on.
 */
export type ResendKeyState = 'ok' | 'rejected' | 'unknown' | 'unset';

export interface ResendKeyResult {
  state: ResendKeyState;
  /** One short clause for the log or the alarm line. */
  detail: string;
}

const PROBE_URL = 'https://api.resend.com/domains';

export function classifyResendKeyResponse(status: number, body: string): ResendKeyResult {
  let name = '';
  let message = '';
  try {
    const parsed = JSON.parse(body) as { name?: unknown; message?: unknown };
    name = typeof parsed.name === 'string' ? parsed.name : '';
    message = typeof parsed.message === 'string' ? parsed.message : '';
  } catch {
    // Not JSON: a proxy or Cloudflare page.
  }
  const said = [name, message].filter(Boolean).join(': ') || body.replace(/\s+/g, ' ').trim().slice(0, 120);

  if (status >= 200 && status < 300) return { state: 'ok', detail: `HTTP ${status}` };
  if (status === 401 && name === 'restricted_api_key') {
    return { state: 'ok', detail: 'HTTP 401 restricted_api_key (a live sending-only key)' };
  }
  if (status === 403 && /\b1010\b/.test(body) && !name) {
    return { state: 'unknown', detail: `HTTP 403 Cloudflare block (${said})` };
  }
  if (status === 400 || status === 401 || status === 403) {
    return { state: 'rejected', detail: `HTTP ${status} ${said}` };
  }
  return { state: 'unknown', detail: `HTTP ${status} ${said}` };
}

export async function probeResendKey(
  key: string | undefined = process.env.RESEND_API_KEY,
  fetchImpl: typeof fetch = fetch,
): Promise<ResendKeyResult> {
  if (!key) return { state: 'unset', detail: 'RESEND_API_KEY is not set' };
  try {
    const res = await fetchImpl(PROBE_URL, {
      method: 'GET',
      headers: { Authorization: `Bearer ${key}`, 'User-Agent': 'ev-accounts-job-health' },
      signal: AbortSignal.timeout(15_000),
    });
    return classifyResendKeyResponse(res.status, await res.text());
  } catch (err) {
    return { state: 'unknown', detail: `request failed: ${err instanceof Error ? err.message : String(err)}` };
  }
}
