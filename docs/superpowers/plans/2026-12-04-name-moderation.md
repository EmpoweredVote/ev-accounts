# Public-name moderation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Members rename themselves (once per 30 days), staff rename anyone with a reason, Connect members report a name, and a quiet "renamed recently" tag shows for 30 days — with every copy of the name updated on rename.

**Architecture:** One database function (`behavior.change_pseudonym`) stays the only way a name changes; it now also mirrors the name and a `name_changed_at` date to every copy and rewrites post snapshots. The ev-accounts server wraps it in one helper used by member and staff routes, adds a report route and admin pages. Focused Communities gets a boolean per author from a SECURITY DEFINER function (its DB role may not read profiles); Civic Spaces reads the date from its own profile table and from rebuilt public-read functions.

**Tech Stack:** Postgres (Supabase), Express + TypeScript + zod + vitest/supertest (`backend/`), React + Vite + Tailwind (`admin/`, `focused-communities/frontend`, `civic-spaces`).

**Spec:** `docs/superpowers/specs/2026-12-04-name-moderation-design.md` (approved 2026-12-04). Read it first.

## Global Constraints

- Name rules come only from `pseudonymRules.ts` / `pseudonymService.ts`: 5–24 characters, letters, digits, `-`, `_`; blocklist; official names; taken and held both read as **"taken"** (D25).
- Member limit: one change per **30 days**; first change free (`name_changed_at` NULL). Staff ignore the limit; **reason required, 1–500 characters**.
- Tag window: **30 days** after `name_changed_at`. Tag text: `renamed recently`. Tooltip: *"This member changed their public name in the last 30 days."* Never the old name.
- Flag: accessible label `Report this name`; confirm text *"Report this name to our staff?"* buttons `Report` / `Cancel`; after: `Reported`. Shown only to **Connect** members, never on own content.
- Profile copy: warning *"You can't change it again for 30 days."*; locked state *"You can change it again on {D MMMM}."*
- Look: muted grey of existing secondary text, small, no colour, no badge shape (Chris: "subtle ... not distracting").
- Staff = `requireAdmin` (row in `public.admin_users`). Reporters = `requireConnected`.
- Alert email: to `JOB_HEALTH_ALERT_TO`; **no member name, no account id**; at most one per **15 minutes**.
- Migrations: slot with `npm run steward --prefix backend -- slot CA --purpose "..."`; one per file; dry run with `backend/scripts/dry-run-migration.mjs`; a tamper control watched failing; **apply only on Chris's go at that moment** with `apply-migration-file.mjs`; record the apply in the header.
- 🔴 New tables: never in `public`; RLS on; explicit `REVOKE ALL ... FROM anon, authenticated`; grant `ev_api` only what the server uses.
- 🔴 `focused_communities_app` must not gain a table grant (privacy wall, `backend/src/focused_communities/config/database.ts`): reach profiles only through a SECURITY DEFINER function.
- Never print member names or secrets in output, logs, commit messages or migration headers.
- Commits: explicit pathspec (`--pathspec-from-file`). Push / PR / merge only when Chris asks.

## Review Focus

1. **Changing only the letter case of your own name** (`swiftotter` → `SwiftOtter`): must succeed. `checkName` reports it "taken" (it is — by you). Test in Task 2.
2. **Double-clicking Save** (two renames in a row): the second gets `too_soon`; the form must show the locked date, not an error. Test in Task 7.
3. **Reporting content whose author is gone or hidden** (deleted account, hidden claim, missing id): silent 200, no row, no email. Test in Task 4.
4. **A rename while a page is cached**: Focused Communities caches thread lists and details for 30 s (`middleware/cache.ts`). Old name may show for ≤30 s; acceptable, but the tag/flag fields must not be served from a cache keyed without them. Test in Task 6 (payload includes `authorRenamedRecently` on the cached route).
5. **A snapshot rewrite marking posts "edited"**: rewriting `author_display_name` must not add edit-history rows or bump `updated_at`. Test in Task 1's post-verify.

---

### Task 1: Migration — rename reaches every copy (ev-accounts)

**Files:**
- Create: `backend/migrations/CA_XXXX_rename_mirrors_every_copy.sql` (slot from steward)
- Create (git-ignored, never committed): `backend/data/ca-xxxx-rollback.json`
- Modify: `.gitignore` if `backend/data/ca-*-rollback.json` is not already ignored

**Interfaces:**
- Produces: columns `connect.connected_profiles.name_changed_at timestamptz`, `civic_spaces.connected_profiles.name_changed_at timestamptz`; `behavior.change_pseudonym(uuid,text,text,text,text) -> jsonb {display_name, name_changed_at}` (same signature); `connect.recently_renamed(p_accounts uuid[]) RETURNS SETOF uuid` (SECURITY DEFINER, `search_path=''`, returns the subset with `name_changed_at > now() - interval '30 days'`), EXECUTE to `ev_api` and `focused_communities_app` only.

- [ ] **Step 1: Read before writing.** Read-only on prod: every non-internal trigger on `connect.posts`, `connect.threads`, `connect.claims` (`pg_trigger` + function body). Decide how the rewrite avoids each UPDATE trigger that logs edits or bumps `updated_at`: preferred `SET LOCAL ev.name_rewrite = 'on'` inside `change_pseudonym`, and each such trigger function returns early when `current_setting('ev.name_rewrite', true) = 'on'` — or prove from its body that it ignores an `author_display_name`-only change. Record the finding in the header.
- [ ] **Step 2: Reserve the slot** — `npm run steward --prefix backend -- slot CA --purpose "change_pseudonym mirrors every name copy; recently_renamed; drift realign"`.
- [ ] **Step 3: Write the migration.** Add the two columns (IF NOT EXISTS); backfill both from `behavior.pseudonyms.name_changed_at` via `id_vault.pseudonym_for_account`; `CREATE OR REPLACE` `change_pseudonym` keeping CA_0451's checks verbatim and adding, after the history/hold inserts: `public.users.display_name`, both `connected_profiles` (`display_name`, `name_changed_at = now()`), and the three snapshot tables `WHERE author_id = p_account`; create `connect.recently_renamed`; REVOKE from PUBLIC/anon/authenticated, grant as above. Drift realign: for every live Connect member, set `public.users.display_name` and `civic_spaces.connected_profiles.display_name` to the pseudonym where they differ. Header: old function body (CA_0451), each overwritten value as `account_id + sha256(old)`, never the name; the plain values go only to the rollback file (written by a small read-only script run before the dry run).
- [ ] **Step 4: Post-verify gate (inside the file):** (a) zero live Connect members whose `users`, `connect` or `civic_spaces` copy differs from the pseudonym; (c) `recently_renamed` executable by `ev_api` and `focused_communities_app`, not by `anon`/`authenticated`. The real apply renames no one.
- [ ] **Step 5: Rehearsal file** `backend/scripts/ca-xxxx-rehearse.sql`, run as the dry run's `--verify` (same transaction, after the migration, then rolled back): a `DO` block that picks one Connect member with ≥1 Focused Communities post if any, records the edit-log row count and those rows' `updated_at`, calls `behavior.change_pseudonym(account, '<fresh generated name>', 'generated', 'moderator', 'rehearsal')`, and RAISEs unless: all copies and that member's snapshots equal the new name; one new history row; one hold row; `name_changed_at` set on both profiles; edit-log count and every `updated_at` unchanged. Ends with `SELECT 'rehearsal ok'`.
- [ ] **Step 6: Dry run + tamper controls** — `node scripts/dry-run-migration.mjs migrations/CA_XXXX_...sql --verify scripts/ca-xxxx-rehearse.sql`. Expected: `DRY RUN OK`, `rehearsal ok`, `ROLLED BACK`. Then two scratch tampers, each asserted present by `grep -c` first: without the `civic_spaces.connected_profiles` mirror line → the rehearsal RAISEs naming that copy; without the edit-trigger bypass → the rehearsal RAISEs on the edit-log check (only meaningful if Step 1 found such a trigger; say so if not).
- [ ] **Step 7: Commit** the migration and rehearsal file (not the rollback file). Ask Chris for the go; on go, apply, read back (a) and (c) separately, record APPLIED in the header, commit.

### Task 2: `renameMember` helper (ev-accounts)

**Files:**
- Create: `backend/src/lib/nameChange.ts`, `backend/src/lib/nameChange.test.ts`

**Interfaces:**
- Consumes: `checkName`, `isOfficialName` (`pseudonymService.ts`); `checkNameShape`, `isBlockedName` (`pseudonymRules.ts`); `behavior.change_pseudonym` (Task 1).
- Produces:
  ```ts
  export type RenameError = 'taken' | 'blocked' | 'bad_shape' | 'too_soon' | 'reason_required' | 'no_pseudonym';
  export type RenameResult =
    | { ok: true; displayName: string; nameChangedAt: string }
    | { ok: false; error: RenameError; nextChangeAt?: string };
  export async function renameMember(
    o: { account: string; name: string; source: 'chosen' | 'generated'; by: 'member' | 'moderator'; reason?: string },
    db?: Queryable,
  ): Promise<RenameResult>;
  export function nextChangeAt(nameChangedAt: string | null, now?: Date): string | null; // null = allowed now
  ```

- [ ] **Step 1: Write the failing tests** (`db` is a fake `Queryable` recording SQL): `refuses bad shape`, `refuses a blocked name`, `refuses an official name as blocked`, `maps NAME_TAKEN to taken`, `maps CHANGE_TOO_SOON to too_soon with nextChangeAt = name_changed_at + 30 days`, `moderator without reason -> reason_required and no SQL`, `reason over 500 characters -> reason_required`, `allows a case-only change of your own name` (checkName says taken; current name, compared case-insensitively, equals the new one → call proceeds), `success returns displayName and nameChangedAt`, `nextChangeAt(null) === null`, `nextChangeAt(29 days ago)` is a date 1 day ahead, `nextChangeAt(31 days ago) === null`.
- [ ] **Step 2: Run** `npx vitest run src/lib/nameChange.test.ts` (from `backend/`). Expected: FAIL, module not found.
- [ ] **Step 3: Implement** in `nameChange.ts`. Shape/blocklist/official checks only for `source = 'chosen'` (generated names come from the generator). The current name is read with `id_vault.pseudonym_for_account` + `behavior.pseudonyms` to allow the case-only change. Map the function's exception messages (CA_0451 list) to `RenameError`.
- [ ] **Step 4: Run** — expected PASS.
- [ ] **Step 5: Commit.**

### Task 3: Migration — name reports and staff log (ev-accounts)

**Files:**
- Create: `backend/migrations/CA_YYYY_name_reports_and_moderation_log.sql`

**Interfaces:**
- Produces: `connect.name_reports` (columns exactly as spec §5.1, `status` CHECK in `open|renamed|dismissed`, `source` CHECK in `fc_post|fc_thread|fc_claim|cs_post|cs_reply|cs_profile`, unique index `(reporter_account, reported_account, lower(reported_name))`, index on `(status, created_at)`); `connect.name_moderation_log (id uuid pk, account uuid FK users CASCADE, staff_account uuid FK users SET NULL, reason text NOT NULL, report_ids uuid[] NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now())`. `ev_api`: SELECT, INSERT, UPDATE on both; nothing else.

- [ ] **Step 1: Slot** via steward.
- [ ] **Step 2: Write** tables, RLS on, `REVOKE ALL ... FROM PUBLIC, anon, authenticated`, the `ev_api` grants, then a post-verify: RLS on both; `anon`/`authenticated` hold no privilege (check SELECT, INSERT, UPDATE, DELETE each); `ev_api` holds exactly SELECT/INSERT/UPDATE and not DELETE; the unique index exists.
- [ ] **Step 3: Dry run**, then a tamper with the anon REVOKE removed (asserted absent) → expect `DRY RUN FAILED`.
- [ ] **Step 4: Commit.** Apply only on Chris's go (can go with Task 1's or separately); record APPLIED.

### Task 4: Report route and staff alert (ev-accounts)

**Files:**
- Create: `backend/src/routes/nameReports.ts`, `backend/src/routes/nameReports.test.ts`, `backend/src/lib/nameReportAlerts.ts`, `backend/src/lib/nameReportAlerts.test.ts`
- Modify: `backend/src/index.ts` (mount `app.use('/api/name-reports', nameReportsRouter)` near `/api/account`)

**Interfaces:**
- Consumes: `connect.name_reports` (Task 3); `requireAuth` (`middleware/auth.ts`), `requireConnected` (`middleware/tierGuards.ts`); `createSharedRateLimitStore` (`lib/rateLimitStore.ts`) with the `limiter()` pattern from `routes/signupRedesign.ts:41`; `sendEmail` (`lib/emailService.ts`), `renderEmailHtml/renderEmailText` (`lib/emailLayout.ts`).
- Produces: `POST /api/name-reports` body `{ source: ReportSource; id: string(uuid) }` → always `200 { ok: true }` on a valid body; `422` on a bad body; `403` for non-Connect. `export type ReportSource = 'fc_post'|'fc_thread'|'fc_claim'|'cs_post'|'cs_reply'|'cs_profile'`. `export function createNameReportAlerter(deps: AlerterDeps, windowMs = 15 * 60 * 1000): { record(): void; idle(): Promise<void> }` (`AlerterDeps` as in `signupAlerts.ts`).

- [ ] **Step 1: Failing route tests:** `resolves the author from an fc_post id and inserts one row` (SQL params contain the author from the lookup, never a client-sent account); `cs_profile id is the profile's user_id`; `refuses a report of yourself silently` (200, no insert); `a repeat is 200 with ON CONFLICT DO NOTHING`; `unknown id / hidden claim / deleted author → 200, no insert, no alert`; `non-Connect → 403`; `bad source → 422`; `records an alert only when a row was inserted`; `20 reports per reporter per day, the 21st is 429`. Lookups: `connect.posts|threads|claims.author_id` (hidden claim = `moderation_status <> 'visible'` → skip), `civic_spaces.posts.user_id`, `civic_spaces.replies.user_id` (confirm exact table names in civic_spaces schema first), `civic_spaces.connected_profiles.user_id`. `reported_name` = the current pseudonym via `id_vault.pseudonym_for_account`.
- [ ] **Step 2: Failing alerter tests:** `three records within 15 min send one email`; `the email body and subject contain no name and no uuid` (regex for uuid shape); `body links to /admin/name-reports`; `no recipients → no send, one warning`.
- [ ] **Step 3: Run both** — expected FAIL.
- [ ] **Step 4: Implement** route and alerter. Email subject `A public name was reported`; body *"{n} new report(s) of a public name. Review them in the admin pages."* plus the link.
- [ ] **Step 5: Run** — expected PASS. **Step 6: Commit.**

### Task 5: Member rename routes and `/me` fields (ev-accounts)

**Files:**
- Modify: `backend/src/routes/account.ts` (new routes), `backend/src/lib/accountMeService.ts` (fields)
- Create: `backend/src/routes/account.name.test.ts`; Modify: the existing `/me` service test or add `accountMeService.nameChange.test.ts`

**Interfaces:**
- Consumes: `renameMember`, `nextChangeAt` (Task 2); `suggestName` (`pseudonymService.ts`).
- Produces: `POST /api/account/name` body `{ name: string, source: 'chosen'|'generated' }` → `200 { display_name, name_changed_at, next_name_change_at }` | `409 { code: 'taken'|'blocked'|'bad_shape' }` | `409 { code: 'too_soon', next_name_change_at }`; `POST /api/account/name/suggest` → `200 { name }`. Both `requireAuth, requireVerified, requireConnected`, name limiter 30/hour. `GET /api/account/me` adds top-level `name_changed_at: string|null` and `next_name_change_at: string|null`.

- [ ] **Step 1: Failing tests** for each response above, plus `the route passes by='member' and never a reason`, and `/me returns next_name_change_at null when never renamed`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** (`/me` reads `connect.connected_profiles.name_changed_at` in its existing select). **Step 4: Run** — PASS. **Step 5: Commit.**

### Task 6: Admin routes and Focused Communities payloads (ev-accounts)

**Files:**
- Create: `backend/src/routes/adminNames.ts`, `backend/src/routes/adminNames.test.ts`
- Modify: `backend/src/index.ts` (mount under `/api/admin` before `adminRouter`, with `requireAuth, requireAdmin`)
- Modify: `backend/src/focused_communities/routes/posts.ts`, `threads.ts`, `claims.ts`, `claimWrites.ts`, `claimCuration.ts` (every place that sets `authorPseudonym`)
- Create: `backend/src/focused_communities/lib/renamedRecently.ts` (+ test)

**Interfaces:**
- Consumes: `renameMember` (Task 2); `connect.name_reports`, `connect.name_moderation_log` (Task 3); `connect.recently_renamed` (Task 1).
- Produces:
  - `POST /api/admin/accounts/:userId/rename` `{ name, source, reason, reportIds?: string[] }` → as Task 5's codes plus `reason_required`; on success inserts one `name_moderation_log` row (`staff_account = req.userId`) and sets every open report on that account to `renamed` (`resolved_by`, `resolved_at`).
  - `GET /api/admin/accounts/:userId/name-history` → `{ current: string, history: Array<{ old_name, new_name, source, changed_by, reason, changed_at, staff_account: string|null }> }` (staff from the log matched by time; null for member changes).
  - `GET /api/admin/name-reports?status=open` → `Array<{ account, current_name, count, first_at, last_at, sources: string[], report_ids: string[] }>` grouped by account.
  - `POST /api/admin/name-reports/:id/dismiss` `{ note?: string }` → dismisses every open report on that account.
  - `export async function renamedRecently(authorIds: string[], db: Queryable): Promise<Set<string>>` — one call to `connect.recently_renamed` per response, through the FC pool.
  - Every FC item that carries `authorPseudonym` also carries `authorRenamedRecently: boolean` (false when hidden) and its existing `id`.
- [ ] **Step 1: Failing tests:** admin — non-admin 403; missing reason 409 `reason_required`; success writes the log and resolves reports; history marks staff changes; dismiss resolves all open on the account. FC — `authorRenamedRecently` true for an id in the set and false otherwise on threads list, thread detail, posts list, claim, curation; hidden claim → `authorPseudonym: null, authorRenamedRecently: false`; exactly one `recently_renamed` query per response (not per item).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5:** run the whole `backend` unit suite (`npx vitest run`); the only failures allowed are the 12 known `tests/integration` env failures (same set as on master). **Step 6: Commit.**

### Task 7: Profile page (ev-accounts `admin/`)

**Files:**
- Modify: `admin/src/pages/ProfilePage.tsx`
- Create: `admin/src/components/RenamedTag.tsx`, `admin/src/components/PublicNameEditor.tsx` (+ tests next to them, matching the folder's test style)

**Interfaces:**
- Consumes: `/api/account/me` fields (Task 5), `POST /api/account/name`, `POST /api/account/name/suggest`.
- Produces: `<RenamedTag changedAt={string|null} />` (renders nothing unless within 30 days); `<PublicNameEditor name nameChangedAt nextChangeAt onSaved />`.

- [ ] **Step 1: Failing tests:** tag hidden at 31 days, shown at 1 day with the exact tooltip text; editor shows `Change` when allowed and the exact locked sentence when not; Save shows the 30-day warning first; a `too_soon` answer switches to the locked sentence (Review Focus 2); `taken` / `blocked` / `bad_shape` show the sign-up error strings from `admin/src/pages/signup/copy.ts` (`name.errors`).
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement** using the sign-up name step's hint and errors. **Step 4: Run** — PASS; `npm run build` in `admin/` passes. **Step 5: Commit.**

### Task 8: Admin pages (ev-accounts `admin/`)

**Files:**
- Modify: `admin/src/pages/admin/AccountDetailPage.tsx` (new "Public name" section above "Actions")
- Create: `admin/src/pages/admin/ReportedNamesPage.tsx`; Modify: `admin/src/App.tsx` (route `name-reports`), `admin/src/pages/admin/AdminLayout.tsx` (nav item "Reported names")

**Interfaces:**
- Consumes: Task 6 routes.

- [ ] **Step 1: Failing tests:** rename form refuses submit with an empty reason; history renders member vs staff; reported list groups by account and Rename pre-fills reason `Reported by members` and sends `reportIds`; Dismiss calls the dismiss route.
- [ ] **Step 2–4:** Run FAIL → implement → run PASS, `npm run build` passes. **Step 5: Commit.** Then: whole branch review; push / PR / merge on Chris's word.

### Task 9: Focused Communities front end (`focused-communities` repo)

**Files (repo `~/Documents/GitHub/focused-communities`, own worktree `_worktrees/focused-communities/name-moderation`):**
- Modify: `frontend/src/types.ts` (`authorRenamedRecently: boolean`), `frontend/src/components/ThreadListItem.tsx`, `ReplyItem.tsx`, `claims/ClaimCard.tsx`, `pages/ThreadPage.tsx`, `mocks/demoThreads.ts`, `mocks/demoClaims.ts`
- Create: `frontend/src/components/RenamedTag.tsx`, `frontend/src/components/ReportNameFlag.tsx` (+ tests)

**Interfaces:**
- Consumes: Task 6 payload fields; `POST {EV_API}/api/name-reports` with `{ source: 'fc_post'|'fc_thread'|'fc_claim', id }` using the app's existing authenticated fetch.
- Produces: `<RenamedTag show={boolean} />`, `<ReportNameFlag source id isOwn isConnect />`.

- [ ] **Step 1: Failing tests:** tag renders the exact text and tooltip only when `show`; flag hidden when `isOwn`, signed out, or not Connect; confirm → POST body exact; then `Reported`.
- [ ] **Step 2–4:** FAIL → implement (find how the app learns tier from `/me`; use it) → PASS, frontend build passes. **Step 5: Commit.** PR only on Chris's word, after Task 8 is deployed.

### Task 10: Civic Spaces (`civic-spaces` repo)

**Files (own worktree `_worktrees/civic-spaces/name-moderation`):**
- Create: `supabase/migrations/<timestamp>_public_read_renamed_recently.sql`
- Modify: hooks that select from `connected_profiles` (`src/hooks/useFeed.ts`, `useProfile.ts`, `useProfileById.ts`, `useThread.ts`, `useMemberDirectory.ts`, `useMemberSearch.ts`, `useFriends.ts`, `useMutualFriends.ts`, `useBoostedFeed.ts` — add `name_changed_at`), `src/lib/publicProjection.ts` (`author_renamed_recently`), `src/types/database.ts`, components `PostCard.tsx`, `ReplyCard.tsx`, `ThreadView.tsx`, `MemberDirectory.tsx`, `FriendsList.tsx`, `ProfileFriends.tsx`, `UserProfileCard.tsx`, `ProfilePage.tsx`
- Create: `src/components/RenamedTag.tsx`, `src/components/ReportNameFlag.tsx` (+ tests)

**Interfaces:**
- Consumes: `civic_spaces.connected_profiles.name_changed_at` (Task 1); `POST {EV_API}/api/name-reports` with `cs_post|cs_reply|cs_profile`.
- Produces: the four public reads return `author_renamed_recently boolean` (computed in SQL; the date is not returned).

- [ ] **Step 1: Read** `supabase/migrations/20261030000100_public_read.sql` and `...000200` (grants) in full; list every function whose `RETURNS TABLE` carries `author_display_name`.
- [ ] **Step 2: Write the migration:** DROP + CREATE each, identical bodies plus the new column; re-apply the REVOKE-from-PUBLIC right after each CREATE and the anon/authenticated grants from `000200`; post-verify: each function's EXECUTE holders equal the pre-change set (read them first and pin them in the file); the column exists.
- [ ] **Step 3: Dry run** against prod (ev-accounts `backend/scripts/dry-run-migration.mjs` with an absolute path) and a tamper that omits one REVOKE → must fail. Apply only on Chris's go.
- [ ] **Step 4: Failing component tests** (as Task 9, sources `cs_*`; signed-out visitors see the tag, never the flag). **Step 5:** implement → PASS, `npm run build` passes, and that repo's existing public-read checks pass. **Step 6: Commit.** PR on Chris's word.

### Task 11: Live check and close-out

- [ ] **Step 1:** After deploys, with a plus-address test account of Chris's email: sign up, post in Focused Communities and Civic Spaces, rename from the profile page; confirm the new name and tag on the profile, old posts in both apps, signed-out Civic Spaces view; confirm a second rename is locked with the date. From a second Connect test account: report the name; confirm one email with no name, the admin list entry, staff rename with reason, report marked renamed, history shows staff. Every step needs Chris's go (production writes).
- [ ] **Step 2:** Clean up the test accounts with the recipe in the go-live run log (pseudonym row → WorkOS user → Supabase admin delete); also delete their `name_reports`, `name_moderation_log`, history and hold rows.
- [ ] **Step 3:** Update `docs/signup-redesign-go-live.md` §6–7 (thread 2 done) and the `memory/signup-redesign-live.md` note. Remove each worktree after its PR merges (`node_modules` link scan + `npm run check:deletable --prefix backend -- <abs path>`).
