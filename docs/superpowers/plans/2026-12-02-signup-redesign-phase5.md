# Sign-up redesign, Phase 5 — build behind a flag: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build everything decided in D1–D39 behind one flag that is off by default, with tests and a local preview. Do not flip the flag. Do not apply any migration to production.

**Architecture:** One backend action (`finishConnect`) serves a new Connect sign-up and an Inform upgrade: address check → seal in the vault (fatal) → one database function that claims the code, makes the Connect profile and creates the pseudonym → welcome email. New admin pages sit under `/signup`, `/signup/inform`, `/signup/connect`. The old pages stay untouched and are what runs when the flag is off.

**Tech Stack:** Express + pg + zod + vitest (`backend/`); React 19 + react-router 8 + vitest (`admin/`); Postgres migrations `CA_NNNN_*.sql`; libsodium vault (`idVault.ts`); Upstash-backed rate limiter (`rateLimitStore.ts`); Resend (`emailService.ts`).

**Spec:** `.planning/todos/signup-redesign-phase-{1,2,3,4}-decisions.md` (D1–D39, migration items 1–10) in the main `ev-accounts` checkout. Handoffs 0–4 hold the open questions.

## Global Constraints

- One flag. Off = old behaviour byte-for-byte. A test proves it (Task 1).
- Pseudonym format `AdjectiveAdjectiveAnimal` (e.g. `SwiftCedarOtter`), number suffix only on a clash. Chosen names: 5–24 chars, letters, digits, `-`, `_`; unique ignoring case; one change per 30 days; given-up names held 90 days; "renamed recently" tag 30 days.
- The pseudonym table holds **no account id**; the link lives in the vault schema, readable only through `SECURITY DEFINER` functions (`ev_api` gets EXECUTE, no table privilege).
- Blocked / taken / held names: the blocked message never says why; a held name shows as "taken".
- Seal first; any failure keeps nothing; the code stays unclaimed (D24). A vault failure is fatal in the new flow.
- Code check: rate limited to 10 per 15 minutes per IP (shared Upstash store). D21 wants three distinct messages (not found / used / expired), so the limit is the guard against guessing, not a uniform answer. This departs from the handoff's "same answer for every wrong guess"; Chris should confirm.
- Welcome email has no names in it.
- "Request access" appears on none of the new screens.
- Never create a table in `public`; grant, RLS and policies in the same file; `REVOKE` explicitly. One migration per file. Slots from `steward slot CA`. Dry-run only.
- Do not touch `AccountTypesModal`, `/connect/start` → `/complete`, `/invites/claim` page path.
- Copy comes verbatim from the decision files (draft copy; edits later change strings only).

## Review Focus

- A code arrives in the address bar (`/signup?code=…`): it must be gone from the address and from any analytics page view before first paint. Test reads `window.location` and `history` after mount.
- A signed-in Connect or Empower user opens `/signup`: goes to `/profile`, never sees the cards. A Connect user must not see the "Join Connect" card.
- The final action fails after the seal succeeds (database error): nothing in `connect.*` changes, the code stays unclaimed, a retry works.
- Two people finish with the same code at once, or the chosen name is taken between "check" and "create": the right message, nothing half-made.
- Existing Inform `display_name` is never rendered, including the email-prefix fallback.
- `?redirect=` that is not allowed (another site) is dropped on every new screen.

## File Structure

Backend (`backend/src/…`)
- `lib/signupRedesign.ts` — `isSignupRedesignEnabled()`; reads env `SIGNUP_REDESIGN` (default false).
- `lib/pseudonymWords.ts` — word lists (adjectives ×2 slots, animals), seed from `displayName.ts`.
- `lib/pseudonymRules.ts` — `checkNameShape`, `isBlockedName`, `generateName`.
- `lib/pseudonymService.ts` — `suggestName`, `isNameAvailable`, calls to the SQL functions.
- `lib/finishConnect.ts` — the shared final action.
- `lib/welcomeEmail.ts` — D28 email.
- `routes/signupRedesign.ts` — `GET /api/signup/config`, `POST /api/signup/check-code`, `POST /api/signup/check-address`, `POST /api/signup/suggest-name`, `POST /api/signup/check-name`, `POST /api/signup/finish`. All return 404 when the flag is off.
- Edit `routes/auth.ts` (Inform path stops writing `display_name` when flag on), `lib/workosProvisionService.ts` and `lib/accountMeService.ts` (D1.2 readers), `app.ts`/router registration.

Migrations (`backend/migrations/CA_NNNN_*.sql`, slots reserved when written): six files — (a) pseudonym tables + availability read (items 3, 4, 5, 10); (b) vault link + batch reader (6); (c) `create_pseudonym` / `change_pseudonym` (7); (d) `claim_connect_with_pseudonym` (item 2); (e) `check_invite_code` (9, caller-aware); (f) backfill of the 12 members (8).

Admin (`admin/src/…`)
- `lib/signupFlag.ts`, `lib/stripCodeFromAddress.ts`, `lib/signupApi.ts`.
- `pages/signup/` — `EntryPage.tsx`, `InformEmailPage.tsx`, `InformCodePage.tsx`, `ConnectFlow.tsx` (state machine, screens 1–6, three step counters), plus `StepHeading.tsx`.
- Edit `App.tsx` (routes behind flag), `Login.tsx` (link to `/signup`), `ProfilePage.tsx` (card + heading), `ConnectedExplainerModal.tsx` (button target), `InvitesPage.tsx` (copyable link).

App: edit `app/src/pages/SignupPage.tsx` (flag on → redirect to the entry screen).

---

### Task 1: Flag and the "off means unchanged" proof

**Files:** Create `backend/src/lib/signupRedesign.ts`, `admin/src/lib/signupFlag.ts`; tests beside each; `backend/src/routes/signupRedesign.test.ts`.

**Interfaces:** Produces `isSignupRedesignEnabled(): boolean` (backend, env `SIGNUP_REDESIGN === 'true'`), `signupRedesignEnabled: boolean` (admin, `import.meta.env.VITE_SIGNUP_REDESIGN === 'true'`), and `GET /api/signup/config → { enabled: boolean }` (always answers).

- [ ] Test: with the flag unset, every `/api/signup/*` route except `config` returns 404; `config` returns `{enabled:false}`.
- [ ] Test (admin): flag unset → `/signup` renders the old `Signup` form; `/signup/inform` renders the old `InformSignup`; `/signup/connect` falls through to the default redirect.
- [ ] Implement. Run both suites. Commit.

### Task 2: Migration — pseudonym tables (items 3, 4, 5, 10)

**Files:** Create `backend/migrations/CA_<slot>_pseudonym_tables.sql`. Schema `behavior` (new). Tables `behavior.pseudonyms`, `behavior.pseudonym_history`, `behavior.pseudonym_holds`; function `behavior.name_is_available(p_name text) returns boolean` (checks `lower()` against names and live holds, never says who).

**Interfaces:** Produces the table and column names in D-record items 3–5 exactly. No account id column. History and holds have no grant to `anon`/`authenticated`; RLS on all three in this file; `REVOKE ALL … FROM PUBLIC, anon, authenticated` stated explicitly.

- [ ] Reserve slot: `npm run steward --prefix backend -- slot CA --purpose "pseudonym tables"`.
- [ ] Write the file with a post-verify `DO $$` gate: unique index on `lower(display_name)` exists; RLS on; `anon` and `authenticated` hold no privilege; no column named like `%user%|%account%`.
- [ ] Dry-run: `node backend/scripts/dry-run-migration.mjs <file>` from `backend/`. Expected: rolled back, gate passes.
- [ ] Commit with explicit pathspec.

### Task 3: Migration — vault link and batch reader (item 6)

Create `id_vault.pseudonym_links(account_id uuid primary key references public.users(id) on delete cascade, pseudonym_id uuid unique not null)`; functions `id_vault.link_pseudonym(uuid, uuid)`, `id_vault.pseudonym_for_account(uuid)`, `id_vault.pseudonyms_for_accounts(uuid[]) returns table(account_id uuid, pseudonym_id uuid)`. `ev_api`: EXECUTE only. Same gate style as `CA_0118`: `ev_api` holds zero table privileges.

- [ ] Reserve slot, write, dry-run, commit.
- [ ] Note for the handoff: the batch reader is the hot-path cost in D9; caching is not built here (open question).

### Task 4: Migration — create and change functions (item 7)

`behavior.create_pseudonym(p_account uuid, p_name text, p_source text) returns uuid` — inserts (claims by insert), on unique violation: for `generated` retries with a number suffix up to 20 times, for `chosen` raises `NAME_TAKEN`; refuses a held name (`NAME_TAKEN`); writes the vault link in the same transaction. `behavior.change_pseudonym(p_account uuid, p_name text, p_source text, p_by text, p_reason text)` — 30-day rule (`CHANGE_TOO_SOON`) unless `p_by = 'moderator'`, hold check under `pg_advisory_xact_lock(hashtext(lower(p_name)))`, history row, 90-day hold on the old name, sets `name_changed_at`.

- [ ] Reserve slot, write, dry-run with a scripted scenario inside the transaction (create, clash, held name, change too soon, moderator override) asserting each outcome; commit.

### Task 5: Migration — claim code + make profile + pseudonym (item 2)

`connect.claim_connect_with_pseudonym(p_user_id uuid, p_legal_name_unused text, p_invite_code text, p_name text, p_name_source text) returns jsonb`. Same row lock and same distinct errors as `claim_invite_code` (`CODE_NOT_FOUND` 404, `CODE_USED` 409, `CODE_EXPIRED` 410, `OWN_CODE` 403). Copies the body of `connect.signup_with_invite` (yellow gem transfer, profile row, invite chain), plus `behavior.create_pseudonym`. Writes `connected_profiles.display_name` from the pseudonym so existing readers keep working. Not callable by `anon`/`authenticated`.

- [ ] Reserve slot, write, dry-run with scenarios: success; used code; expired; own code; name taken (code stays unclaimed); Inform account with gems keeps balance.
- [ ] Commit.

### Task 6: Migration — check-only code function (item 9, amended)

`connect.check_invite_code(p_code text, p_caller uuid default null) returns text` → `'ok' | 'not_found' | 'used' | 'expired' | 'own_code'`. `own_code` only when `p_caller` is not null. No locks, no writes. `ev_api` EXECUTE only.

- [ ] Reserve slot, write, dry-run with all five outcomes, commit.

### Task 7: Migration — backfill of the 12 members (item 8)

Reads `connect.connected_profiles` at apply time and creates one `chosen` pseudonym row plus one vault link per existing member, name unchanged. **The header must list each old and new value; that needs a read of production that this phase may not do.** The file is written and dry-run-ready with the header table marked `TO FILL BEFORE APPLY`; the post-verify gate asserts 12 rows, 12 links, 12 unchanged names, and that no two names collide ignoring case (aborts, writes nothing, if two do).

- [ ] Reserve slot, write, dry-run (the dry run itself proves the header is still empty: the report says so), commit.

### Task 8: Backend — names (word lists, blocklist, shape, suggest, availability)

**Interfaces:** `checkNameShape(name): 'ok'|'bad_shape'`; `isBlockedName(name): boolean`; `generateName(rng?): string`; `suggestName(): Promise<string>`; `isNameAvailable(name): Promise<'available'|'taken'|'blocked'|'bad_shape'>`. Routes `POST /api/signup/suggest-name` and `POST /api/signup/check-name` (require sign-in; rate limit 30 per 15 minutes per IP).

- [ ] Tests: shape table (length 4/5/24/25, `-`, `_`, space, unicode); blocklist (disguised spelling `f4ck`-style, `admin`, `Empowered`, `moderator`, an email-like, a URL-like, a phone-like); `generateName` always passes shape and blocklist across 10,000 seeded draws; word lists have no duplicates and ≥300 per slot **or** the report says exactly how many (not claim 25 million without counting).
- [ ] Elected-official names: blocklist reads names from `essentials.politicians` through `isNameAvailable` only when the DB is up; test with a stub.
- [ ] Implement, run, commit.

### Task 9: Backend — code check and address check routes

`POST /api/signup/check-code {code}` (signed-in optional; passes caller to `connect.check_invite_code`) → `{status}`; rate limit 10/15 min/IP, Upstash store with memory fallback via the existing factory. `POST /api/signup/check-address {address}` (signed-in) → `{ok, city, state, districtsFound}` or the three existing error codes; caches the geocode result for 10 minutes keyed by user id and address hash so `finish` does not repeat it.

- [ ] Tests: each status; the 11th check gets 429; P.O. box → 422 `PO_BOX_REJECTED`; geocoder down → 503; `own_code` appears only when signed in.
- [ ] Implement, commit.

### Task 10: Backend — `finishConnect`, the welcome email and `POST /api/signup/finish`

**Interfaces:** `finishConnect(input: { userId; legalName; address; code; name; nameSource }): Promise<{ok:true; displayName; city; state; districts} | {ok:false; code: 'CODE_NOT_FOUND'|'CODE_USED'|'CODE_EXPIRED'|'OWN_CODE'|'NAME_TAKEN'|'NAME_BLOCKED'|'BAD_SHAPE'|'ADDRESS_NOT_FOUND'|'PO_BOX_REJECTED'|'GEOCODER_UNAVAILABLE'|'VAULT_FAILED'|'SAVE_FAILED'}>`. Order: validate name → geocode (cached) → `upsertSeal` (name + address; failure → `VAULT_FAILED`, nothing else runs) → `claim_connect_with_pseudonym` → district write (reuse the `/set-location` logic, extracted, not copied) → `sendWelcomeEmail` (never throws).

- [ ] Tests (fake pool and vault): vault throws → no database call; database function throws `CODE_USED` → code untouched and the seal retried harmlessly on the next attempt; success for a fresh Inform account carries gems; the email body contains neither the name nor the legal name (assert on the HTML string); email failure does not change the result.
- [ ] Extract district-writing from `routes/connect.ts` into `lib/connectLocation.ts` and make `/set-location` call it; its existing tests stay green.
- [ ] Route returns the matching HTTP status and the error code; requires sign-in and a verified email.
- [ ] Commit.

### Task 11: Backend — Inform path and the two WorkOS readers (D1.2, D2)

- [ ] With the flag on, `POST /api/auth/signup` accepts a body without `display_name`, never writes `public.users.display_name`, and refuses `invite_code` (the new flow uses `finish`). Flag off: today's schema and behaviour (test with today's body).
- [ ] `findInternalUserByEmail` self-repair: with the flag on, link by WorkOS `external_id` only. `accountMeService` reads the email from WorkOS when the shadow email is the placeholder. Placeholder email: **check whether Supabase accepts one first** (D1.2 open); if it does not, stop and ask Chris. Do not write placeholders to `auth.users` in this phase unless that check passes.
- [ ] Check the admin account-detail page's email read and report it.
- [ ] Commit.

### Task 12: Admin — shared pieces and the entry page

`stripCodeFromAddress(): string | null` — reads `?code=`, calls `history.replaceState` without the code **synchronously at module load of the signup route, before React renders**, returns the code. `signupApi.ts` wraps the six routes. `EntryPage` renders D30 copy; "Sign in" link carries `?redirect=` only if it passes `getValidRedirect`.

- [ ] Tests: code gone from `location.search` before first render; redirect from another site dropped; signed-in visitor sent to `/profile` or the redirect; headings and button names per D39.
- [ ] Implement, commit.

### Task 13: Admin — Inform screens (D31)

`InformEmailPage` (Step 1 of 2) and `InformCodePage` (Step 2 of 2); no display-name field; no Connect link; already-started message with in-place sign-in (D22 case 3); goes to redirect target or `/profile` after verify.

- [ ] Tests: no `display_name` in the request body; no text matching `/connect/i` on either screen; counter text is real text "Step 1 of 2".
- [ ] Implement, commit.

### Task 14: Admin — Connect flow, screens 1–6 and the upgrade variant

`ConnectFlow` holds typed values in component state only (never storage). Variants: `new` (counter /5), `upgrade` (counter /3, no email or password, no "Sign in" line). Screen 1 = D20 minus "Request access"; errors D21 plus own-code (D35); screen 4 checks the address on Continue (D24 copy); screen 5 pre-fills a suggestion, "Suggest another", taken/blocked/bad-shape messages, the race panel (D21), vault failure message above the button; screen 6 refreshes account details then shows D27 (upgrade wording per D34). Focus moves to the heading on each step; error text in `role="alert"`.

- [ ] Tests for: the three counters (2, 3, 5 per the brief's wording: Inform 2, upgrade 3, new Connect 5); every error message string; nothing written to `localStorage`/`sessionStorage` (spy); "Back" keeps typed values; "Request access" text absent from all six screens; screen 6 with no districts shows the no-district wording.
- [ ] Implement screen by screen, commit after each pair of screens.

### Task 15: Admin — profile card, heading, explainer button, invites link, login link

- [ ] `ProfilePage`: "Your account" + email under it for Inform; no stored `display_name`, no email-prefix fallback; "Join Connect" card only for tier `inform`; Connect heading shows the public name. Replace the "Ready to participate?" footer.
- [ ] `ConnectedExplainerModal` "I have an invite code →" goes to the upgrade variant when flag on.
- [ ] `InvitesPage`: "Copy link" next to each code (`/signup?code=…`).
- [ ] `Login`: "Create an Account" becomes a link to `/signup?redirect=…` when flag on.
- [ ] Tests for each, including flag off = today's markup for `ProfilePage` footer and `Login` button.
- [ ] Commit.

### Task 16: App — `SignupPage.tsx` (D8)

- [ ] When the flag is on, redirect to `https://login.empowered.vote/signup` (carry `?redirect=`). Flag source for `app/`: build flag `VITE_SIGNUP_REDESIGN`. `app/` has no test runner, so cover with a source-level test from `admin/` (same pattern as `noTokenInAddress.test.ts`) plus a manual check noted in the report.
- [ ] Commit.

### Task 17: Preview and checks

- [ ] `docs/signup-redesign-preview.md`: exact commands to run the backend (`SIGNUP_REDESIGN=true`) and admin (`VITE_SIGNUP_REDESIGN=true npm run dev`) locally, and the URLs of every screen. Add a dev-only screen index at `/signup/preview` (only when `import.meta.env.DEV`) that links to each screen state with canned responses, so Chris can see screens 3–6 without a live database.
- [ ] Run and record: `npm test` in `backend/` and `admin/`; `npm run build` in both; `npm run check:migrations`, `check:reservations`; boot the built backend against `DATABASE_URL=postgres://nobody:x@127.0.0.1:1/none` and confirm it starts and `GET /api/signup/config` answers; drive each screen once in a browser (Playwright) and screenshot.
- [ ] Write `.planning/todos/signup-redesign-phase-5-handoff.md` in the main checkout.

---

## Self-review notes

- Coverage: items 1–10 → Tasks 2–7; backend list → 8–11; admin list → 12–15; D8 → 16; preview → 17.
- Gaps found and handled: the backfill header needs production values (Task 7); placeholder email in `auth.users` may not be allowed (Task 11); there is no analytics hook in the repo, so the code is removed from the address before React renders and analytics wiring is reported as **not verified**.
- Open choices that are Chris's, asked at the slice: flag name and where it lives (Task 1); whether browser progress carries into a new Inform account (Task 13, code first); vault-opening wording and "we never sell" (Task 14, screen 4).
