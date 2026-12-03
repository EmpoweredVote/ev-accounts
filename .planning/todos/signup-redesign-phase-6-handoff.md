# Sign-up redesign — Phase 6 hand-off (review and go-live plan)

Date: 2026-12-02. Flag OFF everywhere. No migration applied. Nothing pushed, no pull request.
Branch `feat/signup-redesign-phase6` (on `feat/signup-redesign-phase5`), worktree
`~/Documents/GitHub/_worktrees/ev-accounts/signup-redesign-p6`. Checklist: `docs/signup-redesign-go-live.md`.

## Decisions made this phase
- Chris, 2026-12-02: moderator tools AFTER launch; deleted-account pseudonym OPEN (keep for a time, but think through
  the right to be forgotten); test on the LIVE database for now (staging needed later; needs his explicit go, no
  production writes were made); privacy page updated AT launch; public prior names (D17) OPEN. See checklist section 6.
- My calls: invite links use `#code=` (older `?code=` still accepted); official-name rule also catches names with no
  separator; welcome email points to info@empowered.vote because the sender is noreply@.

## Found and fixed (commit 436db7e01)
1. Invite code was in the request URL (server, CDN, proxy logs). Links now use `#`.
2. With the flag on, `takeCodeFromAddress` ran on every page and would have stripped the WorkOS sign-in callback
   `?code=` on `/login`. Failing test first, then restricted to `/signup`.
3. `JoeBiden` (no separator) passed the official-name rule. Fixed; a plain `= ANY(list)` query flipped to a full scan
   of 91k politicians once the list had ~23 forms, so the query now looks each form up separately (EXPLAIN: index, cost
   under ~730).
4. Blocklist: a 205,123-word dictionary run blocked 554 (0.27%), including real words and surnames (Therapist,
   Scunthorpe, Dickson, Heilman, Torpedo, Moderate, Supporter). Allowed. Added `fcuk`, `phuck`, `fvck`.
   Still not caught (by design, a filter): `Admln`, `fuk-you`, `N-word`.
5. Welcome email told people to reply to a `noreply@` address.

## Verified (commands)
- Chain dry run on the production roles, rolled back, all six migrations plus my scenario
  `backend/scripts/signup-redesign-scenarios/chain-scenario.sql` (from `backend/`):
  `node scripts/dry-run-migration-chain.mjs migrations/CA_0449*.sql … CA_0454*.sql --verify scripts/signup-redesign-scenarios/chain-scenario.sql`
  → `CHAIN DRY RUN OK`. Covers: 9 functions (definer, search_path set, `ev_api` only, no PUBLIC), 4 tables (RLS on,
  no grants), refused roles, happy path with vault row, taken name leaves nothing, error order, own code, already
  connect, missing seal, generated clash, 30-day rule, holds, moderator, case-only, check function.
- Controls watched failing: grant to anon, search_path removed, table grant, RLS off, PUBLIC execute, `ev_api` table
  grant, seal call removed — each broke the run with the right test.
- `late-failure.sql` (with 0449–0453): a failure after the vault write rolls back the vault row, code claim and name.
- EXPLAIN (never ANALYZE) of the official-name query on `essentials.politicians` (index `idx_politicians_full_name_trgm`).
- Boot of the built backend against a dead `DATABASE_URL`, production secrets blanked: flag off → config false, `/finish`
  and `/check-code` 404; flag on → config true, `/finish` 401, bad code `not_found`, 10 calls pass then 429.
- Playwright against the fake server: fragment link → no code in the address; labels, focus on heading, alerts and
  `aria-describedby` correct; no overflow at 375 px.
- Suites: backend `test:unit` 7374 passed (2 skipped), `test:static-guards` 261, `tsc` clean, `npm run build`; admin
  `vitest` 219, `tsc` clean, build; app `vitest` 23, `tsc`, build; `check:migrations`, `check:reservations` ok.

## NOT verified
- Supabase accepting the placeholder email (no staging; production writes forbidden). Script ready:
  `backend/scripts/check-placeholder-email.mjs`.
- Real Supabase, WorkOS, Resend, Upstash, geocoder. Render env values (not read, to avoid exposing secrets). Whether
  `UPSTASH_*`, `RESEND_API_KEY`, `ID_VAULT_*` hold real values in production.
- That the rate limit counts per person behind Render's proxy (`trust proxy` is 1). Smoke test in the checklist.
- PostHog or host-level logging of the login URL (I only searched this repo; no analytics code in it).
- The 13 member names (not read; must stay out of git). The privacy page was not edited (decision pending).
- A real screen reader; a physical phone.
- Concurrent finish calls (reasoned from the unique indexes and row lock, not run).

## Left for after launch
Admin pages and the invite-quota/trivia admin readers of the Supabase email; email-prefix names in nav and
leaderboards; moderator tools and the "renamed recently" tag; deleted-account name rule; merging the duplicated
district code; focus after a failed code check; `generated` label trust. See checklist section 5.
