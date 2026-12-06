import { describe, it, expect } from 'vitest';
import path from 'path';
import { fileURLToPath } from 'url';
import { listSourceFiles, readCode } from '../helpers/sourceScan.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_SRC = path.resolve(__dirname, '../../backend/src');
const ROUTES_DIR = path.join(BACKEND_SRC, 'routes');

// Files permitted to reference supabaseAdmin (the service-role client).
// Paths are relative to backend/src.
//
// routes/auth.ts is the one route file on this list, and deliberately so:
// Supabase auth-token operations (refreshSession, resetPasswordForEmail,
// verifyOtp) are only available on the service-role client — there is no user
// client to perform them with, since the caller has no valid session yet. These
// calls exchange and mint tokens; they do not read user rows into the response
// body, which is what the dual-client rule exists to prevent.
const ALLOWED = [
  'lib/supabase.ts',
  'lib/authService.ts',
  'lib/connectService.ts',
  'lib/inviteService.ts',
  'lib/enrollService.ts',
  'lib/empowerService.ts',
  'lib/gemService.ts',
  'lib/roleService.ts',
  'lib/socialService.ts',
  'lib/adminService.ts',
  'lib/candidateService.ts',
  'lib/profileService.ts',
  'lib/xpService.ts',
  'lib/cronService.ts',
  // Background job (LegiScan dataset archive, CA_0382): uploads a zip to Storage. No
  // request, no caller, no user rows — a Storage write the user client cannot make.
  'lib/legiscan/archive.ts',
  // Background job (weekly local-record refresh, CA_0432): saves city vote documents to the
  // private local-record-sources bucket. No request, no caller, no user rows — the same
  // Storage-write class as lib/legiscan/archive.ts.
  'lib/localRecord/refresh.ts',
  // Meeting review files (private meeting-review bucket): reviewer routes read/write the
  // review JSON and sign audio URLs. Storage access the user client cannot do; reviewers
  // are gated by requireMeetingReviewer on every route.
  'lib/meetingReview/reviewFiles.ts',
  // supabaseAdmin.auth.admin.createUser — an auth-admin operation the user client
  // cannot perform, same justification as lib/authService.ts. Its own header notes it
  // lives in lib/ *because* of this rule; the author read the routes-only test and not
  // the enumerate-everything one below, which is the same trap requireCompassReviewer
  // fell into. Third occurrence — see the note under ALLOWED.
  'lib/workosProvisionService.ts',
  'middleware/auth.ts',
  'middleware/tierGuards.ts',
  'middleware/requireVerified.ts',
  'middleware/requireAdmin.ts',
  // Same class of use as requireAdmin, and the identical query: a membership lookup
  // against public.admin_users whose result decides a 403 and never reaches the response
  // body. It cannot use a user client — admin_users is not readable as the caller.
  'middleware/requireCompassReviewer.ts',
  'routes/auth.ts',
  // ── trivia/: Civic Trivia, folded into the engine (ev-cto decision 0013; this copy is
  // canonical). Enumerated file by file for the same reason middleware is — a new trivia
  // file that touches the service role must earn its own line. trivia/ defines its own
  // service-role client under the same name; most trivia data goes through Drizzle (`db`),
  // a direct Postgres connection that RLS does not apply to either.
  // The client's definition.
  'trivia/config/supabase.ts',
  // requireAdmin / requireSuperAdmin / resolveAdminContext: admin_users + user_roles
  // lookups that decide a 403 — same class as middleware/requireAdmin.ts.
  'trivia/middleware/auth.ts',
  // /admins endpoints, behind requireSuperAdmin: list, grant and revoke admin_users rows
  // and resolve emails via auth.admin — auth-admin operations no user client can perform.
  'trivia/routes/admin.ts',
  // Public leaderboard: intentionally cross-user (top 25 by XP, pseudonymous display_name,
  // email-shaped names stripped). A caller's user client cannot read other users' rows.
  'trivia/routes/leaderboard.ts',
  // GET /xp/history: get_ctc_xp_history RPC called with p_user_id = req.userId (requireAuth
  // on the router), so it returns only the caller's own rows.
  'trivia/routes/profile.ts',
];

// 🔑 MIDDLEWARE IS ENUMERATED, NOT EXEMPT — the second test below scans ALL of backend/src,
// so a new middleware file that touches supabaseAdmin turns this red until someone adds it
// here. That friction IS the check: it forces one human read of whether the new file is an
// authorisation gate (fine) or something that reads user rows into a response (not fine).
// Do not "simplify" this by excluding src/middleware wholesale.
//
// A stale comment in requireAdmin.ts claiming middleware was excluded by design is what
// left requireCompassReviewer.ts off this list on 2026-08-24, and master's suite was red
// from then until 2026-08-27. That comment has been corrected.

const rel = (file: string) => path.relative(BACKEND_SRC, file).split(path.sep).join('/');

describe('Architecture enforcement: dual-client constraint', () => {
  it('no file in src/routes/ imports supabaseAdmin', () => {
    const violations = listSourceFiles(ROUTES_DIR)
      .filter((file) => readCode(file).includes('supabaseAdmin'))
      .map(rel)
      .filter((file) => !ALLOWED.includes(file));

    expect(
      violations,
      `Architecture violation: the following route files reference supabaseAdmin.\n` +
        `Route handlers must use createUserClient() for data that reaches the response body.\n` +
        `supabaseAdmin is permitted only in src/middleware/ and the files in ALLOWED.\n` +
        `Violations:\n${violations.map((v) => `  - ${v}`).join('\n')}`
    ).toHaveLength(0);
  });

  it('supabaseAdmin exists only in expected files', () => {
    const violations = listSourceFiles(BACKEND_SRC)
      .filter((file) => readCode(file).includes('supabaseAdmin'))
      .map(rel)
      .filter((file) => !ALLOWED.includes(file));

    expect(
      violations,
      `Architecture violation: supabaseAdmin found in unexpected files.\n` +
        `Only permitted in:\n${ALLOWED.map((f) => `  - ${f}`).join('\n')}\n` +
        `Violations:\n${violations.map((v) => `  - ${v}`).join('\n')}`
    ).toHaveLength(0);
  });
});
