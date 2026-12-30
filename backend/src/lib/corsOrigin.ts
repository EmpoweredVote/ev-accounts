/**
 * Which cross-origin callers this API answers, and whether it answers them with cookies.
 *
 * Two tiers, deliberately unequal.
 *
 * - `CORS_ORIGIN` holds the production origins and is matched EXACTLY. They keep
 *   `credentials: true`, so the browser sends the `ev_session` cookie and silent SSO works.
 * - Civic Trivia's Render pull-request previews are matched by PATTERN, because Render names
 *   each preview after its PR number, so the hostname cannot be known before the PR exists.
 *   They are allowed WITHOUT credentials.
 *
 * The asymmetry is the whole point. A Render subdomain is first-come across the whole of
 * Render, so the hostname for a PR number that has not been opened yet can be registered by
 * somebody else. Handing that origin cookie access would let such a page make authenticated
 * requests as a signed-in user. Handing it Bearer-only access gives an attacker nothing new:
 * tokens live in the previewed origin's own localStorage, which a different origin cannot read.
 *
 * What this costs a genuine preview: `ssoSessionCheck()` — the ONLY credentialed request the
 * trivia frontend makes — fails and returns null, so a preview does not inherit an existing
 * accounts session. Signing in on the preview itself works; that path is Bearer-only.
 *
 * Keep this module free of imports so it stays testable without env or a database.
 */

/**
 * Render names a static-site preview `<service>-pr-<number>.onrender.com`.
 *
 * Anchored at both ends, https only, digits only. Do NOT relax this to a general
 * `*.onrender.com`: anyone may create a Render service, and that would trust all of them.
 */
const CTC_PREVIEW_ORIGIN = /^https:\/\/civic-trivia-frontend-pr-\d+\.onrender\.com$/;

export interface OriginDecision {
  /** Whether to answer this origin at all. */
  allow: boolean;
  /** Whether to answer it with `Access-Control-Allow-Credentials: true`. */
  credentials: boolean;
}

export function classifyOrigin(
  origin: string | undefined,
  opts: { allowedOrigins: string[]; nodeEnv: string | undefined },
): OriginDecision {
  // Same-origin and server-to-server callers send no Origin header.
  if (!origin) return { allow: true, credentials: true };
  // Dev: allow any origin (Vite proxy + cross-origin testing).
  if (opts.nodeEnv === 'development') return { allow: true, credentials: true };
  // Prod: exact match against CORS_ORIGIN.
  if (opts.allowedOrigins.includes(origin)) return { allow: true, credentials: true };
  // Trivia PR previews: allowed, but never with cookies. See the note above.
  if (CTC_PREVIEW_ORIGIN.test(origin)) return { allow: true, credentials: false };
  return { allow: false, credentials: false };
}
