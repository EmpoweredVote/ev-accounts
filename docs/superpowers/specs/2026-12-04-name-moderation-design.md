# Public-name moderation: member rename, staff rename, report a name, "renamed recently" tag

Date: 2026-12-04. Owner: Chris Andrews. Repo: `ev-accounts`, plus the `focused-communities` and `civic-spaces` apps.
Follows the sign-up redesign (live 2026-12-04). Decision records: `.planning/todos/signup-redesign-phase-2-decisions.md`
(D13 moderator rename, D14 30-day limit, D15 history + 90-day hold, D16 display, D17 prior names).

## 1. Why

The live sign-up name step promises: *"You can change it once every 30 days. After a change, a 'renamed recently'
tag shows beside it for 30 days."* Neither exists. Chris chose (2026-12-04) to **build it and keep the wording**,
within the first week after launch, while sign-up is invite-only.

Staff also have no way to change a rude, revealing or impersonating name except editing the database by hand, and
members have no way to tell staff about one.

The database rule already exists: `behavior.change_pseudonym(account, name, source, by, reason)` (CA_0451) enforces
the shape, the 30-day member limit (first change free), the moderator reason, the history row and the 90-day hold.

Done before this design (2026-12-04): the old back door that changed a name past every rule is closed —
`PATCH /api/account/me` refuses a name (#1782) and CA_0461 removed members' direct write access to the profile and
users records.

## 2. Goals, non-goals, anti-goals

**Goals**
1. A member can change their public name from the profile page, under the same rules as sign-up, once per 30 days.
2. A staff admin can rename any member, with a required reason, and see the member's past names.
3. Any Connect member can report a name from where they see it in Focused Communities and Civic Spaces.
4. A "renamed recently" tag shows for 30 days after any change, in Focused Communities, Civic Spaces and on the
   profile page.
5. After a rename, **every** place shows the new name, including old posts (D16), so a name that gave too much
   away is really gone from public view.

**Non-goals**
- The tag on the trivia leaderboard (Chris, 2026-12-04: community apps and profile page only). The leaderboard
  reads the name live, so it shows the new name; it just has no tag.
- A report button on the leaderboard (Chris picked the two community apps).
- Mavens (community curators) renaming members. **Staff admins only** (Chris).
- Public prior names (D17 stays: staff only).
- Changing the sign-up wording.

**Anti-goals (a failure even if it works)**
- The old name still visible anywhere public after a rename.
- The tag or a report revealing the old name.
- A rename path that skips any rule (shape, blocklist, official names, uniqueness, limit, history, hold).
- The flag or tag drawing the eye: both must be quiet (Chris: "subtle and not in the way ... not distracting").
- A member able to flood staff with reports.

## 3. What exists today (measured 2026-12-04, read-only)

**Copies of the name.** The rename function updates `behavior.pseudonyms` (the source) and
`connect.connected_profiles`. Other copies it does not touch:

| Copy | Who reads it | Rows |
|---|---|---|
| `public.users.display_name` | `GET /api/account/me` prefers it (`accountMeService.ts`, `firstNonBlank(users, connected)`), so every app that asks "who am I" | 30 users; 12 of 13 Connect members match their pseudonym, **1 differs** |
| `civic_spaces.connected_profiles.display_name` | Civic Spaces reads it directly for posts, member list, friends | 7 Connect members present, all match |
| `connect.posts`, `connect.threads`, `connect.claims` `.author_display_name` | Focused Communities; filled at write time by the `snapshot_author_display_name` trigger | 3 / 1 / 61 rows |

**Where names show, by code base**

| Place | Code | Reads name |
|---|---|---|
| Profile page (accounts site) | this repo, `admin/src/pages/ProfilePage.tsx` | `/api/account/me` |
| Focused Communities posts, threads, claims | server: this repo `backend/src/focused_communities/`; front end: `focused-communities/frontend` | snapshot column |
| Civic Spaces posts, replies, member list, friends, profile card | `civic-spaces/src` (browser reads Supabase directly, `.schema('civic_spaces')`) | `civic_spaces.connected_profiles` |
| Trivia leaderboard | this repo `backend/src/trivia/routes/leaderboard.ts` | `connect.connected_profiles` (live) |

**Hosting.** The Civic Spaces server (`civic-spaces-slice-assignment`) is suspended in Render; Chris says Civic Spaces
is about to go live, so it is in scope. The Focused Communities Render server is suspended because its server code
now runs inside `ev-accounts-api`; its front end is live.

**Staff.** `requireAdmin` = a row in `public.admin_users`.

## 4. Approaches considered (for how apps learn "renamed recently")

- **A. Copy the rename date next to the name the apps already read — CHOSEN (Chris, 2026-12-04).** The rename
  function writes `name_changed_at` on `connect.connected_profiles` and `civic_spaces.connected_profiles`. Apps show
  the tag when it is under 30 days old. No new requests in the apps; same migration as the post rewrite.
- **B. A server question "who renamed recently?"** No database change for the tag, but every page showing names
  makes an extra request, and each app needs new fetch code.
- **C. Read `behavior.pseudonyms.name_changed_at` directly.** Ruled out: that record sits behind the vault link
  (CA_0450); exposing it to the apps weakens the account/name separation.

Old posts (Chris, 2026-12-04): **rewrite the saved name on the member's old posts on rename** (not "leave them").

## 5. Design

### 5.1 Database — two migrations, `CA_` slots reserved with `steward slot CA`, dry run, Chris's go to apply

**Migration 1 — rename reaches every copy.**
- Add `name_changed_at timestamptz NULL` to `connect.connected_profiles` and `civic_spaces.connected_profiles`.
  Backfill from `behavior.pseudonyms.name_changed_at` through the vault link (today all NULL: nobody has renamed).
- `CREATE OR REPLACE behavior.change_pseudonym`, same signature and rules, and in the same transaction also:
  - `public.users.display_name = new` for the account;
  - `connect.connected_profiles`: `display_name`, `name_changed_at = now()`;
  - `civic_spaces.connected_profiles`: `display_name`, `name_changed_at = now()` (row may not exist: fine);
  - `connect.posts`, `connect.threads`, `connect.claims`: `author_display_name = new WHERE author_id = account`.
    🔴 This UPDATE must not count as an edit: it must not fire the claim edit log (`trg_log_claim_edit`), bump
    `updated_at`, or otherwise mark content "edited". The builder reads every UPDATE trigger on the three tables
    first and either scopes the rewrite past them (e.g. a session flag the triggers check) or proves they ignore a
    change to `author_display_name` only.
  - Return also `name_changed_at`.
- Post-verify, inside the migration: a rehearsal rename of a real row inside the dry run's rolled-back transaction
  shows all six copies and the snapshots changed together, the history row, and the hold. Positive control: a
  tamper that drops one mirror line must fail the gate.
- Header records the old function body (it overwrites CA_0451's definition).
- **Realign the one drifted copy** (*my call, from the builder check*). One Connect member's `public.users.display_name`
  differs from their pseudonym, and `/me` shows the `users` copy (Civic Spaces copies it on every assignment). The
  pseudonym is the name the member chose at sign-up and the source of truth (D12), so the migration sets
  `users.display_name` (and any other stale copy) to the pseudonym for every Connect member whose copies differ.
  🔴 The header records each overwritten value as a sha256 hash plus account id, never the name itself; the plain old
  values go to a local, uncommitted rollback file (`backend/data/ca-xxxx-rollback.json`, git-ignored path). The
  post-verify asserts zero Connect members with differing copies afterwards.
- **Which staff member renamed** (*my call, from the builder check*). `behavior.pseudonym_history` holds no account
  ids by design, so the staff id goes in a new `connect.name_moderation_log` (`account`, `staff_account`, `reason`,
  `at`, `report_ids uuid[]`), same lock-down as the reports table, written by the server in the same request.

**Migration 2 — name reports.**
- `connect.name_reports`: `id`, `reported_account uuid` (FK users, CASCADE), `reported_name text` (the name at report
  time), `reporter_account uuid` (FK users, CASCADE), `source text` (`fc_post|fc_thread|fc_claim|cs_post|cs_reply|
  cs_profile`), `source_id uuid`, `created_at`, `status text` (`open|renamed|dismissed`), `resolved_by uuid`,
  `resolved_at`, `resolution_note text`.
- `UNIQUE (reporter_account, reported_account, lower(reported_name))` — one report per reporter per name; a new name
  can be reported again.
- 🔴 RLS on, no policies; `REVOKE ALL ... FROM anon, authenticated` explicitly (default privileges may grant them);
  `ev_api` gets only what the server needs. Never in `public`.
- Why `connect` and not `behavior`: `behavior` holds no account ids by design (CA_0449/0450); a report needs both
  accounts. Activity already keys on account id (CA_0450 "honest limit"), so this adds no new exposure.

### 5.2 Server (this repo)

All name checks reuse `pseudonymRules.ts` and `pseudonymService.ts` (shape, blocklist, official names, taken/held →
"taken", D25). One shared helper, `renameMember(account, name, source, by, reason?)`, runs the checks, calls
`behavior.change_pseudonym`, and maps its error codes; both routes below use it.

- **`POST /api/account/name`** (member; `requireAuth`, `requireConnected`). Body `{ name, source: 'chosen'|'generated' }`.
  Errors: `taken`, `blocked`, `bad_shape` (same as sign-up), `too_soon` with `next_change_at`.
- **`GET /api/account/me`** adds `name_changed_at` and `next_name_change_at` (null when a change is allowed now).
- **Suggest a name**: reuse the sign-up suggestion route if it is reachable by a signed-in member; otherwise expose
  the same generator under `/api/account/name/suggest`.
- **`POST /api/admin/accounts/:userId/rename`** (`requireAdmin`). Body `{ name, source, reason }`; reason required,
  1–500 characters. `by = 'moderator'`; ignores the 30-day limit; same name checks.
- **`GET /api/admin/accounts/:userId/name-history`** (`requireAdmin`): rows of `behavior.pseudonym_history`
  (old, new, when, chosen/generated, member/moderator, reason). Staff only (D17).
- **`POST /api/name-reports`** (`requireAuth`, `requireConnected`): **Connect members only**, so every reporter is
  someone we have verified (Chris, 2026-12-04). Body `{ source, id }`. The server finds the author
  from the content (never trusts a client-sent account id), refuses a report of oneself, inserts with
  `ON CONFLICT DO NOTHING`, and answers 200 either way (a repeat looks the same as a first report). Rate limit per
  reporter (e.g. 20/day) using the existing limiter pattern.
- **Staff alert email**: on a NEW report, one email to `JOB_HEALTH_ALERT_TO` through `lib/signupAlerts.ts`'s sender
  and `lib/emailLayout.ts`. 🔴 The email carries **no member name and no account id** — only "A public name was
  reported" and a link to the admin list. Batch: at most one email per 15 minutes (later reports in the window are
  counted in the next email).
- **`GET /api/admin/name-reports?status=open`** and **`POST /api/admin/name-reports/:id/dismiss`** (`requireAdmin`).
  Renaming from a report uses the rename route and then marks every open report on that account `renamed`.
- **Focused Communities payloads**: posts, threads and claims responses add `authorRenamedRecently: boolean`
  (join `connect.connected_profiles.name_changed_at > now() - 30 days` on `author_id`), and a stable `id` the flag can
  send. Hidden content (`isHidden`) gets neither name nor flag.

### 5.3 Screens

**Look (Chris, 2026-12-04): quiet.** Both the flag and the tag use the muted grey of existing secondary text,
small size, no colour, no badge shape.

- **Tag**: `SwiftCedarOtter · renamed recently` — small grey text after the name. Pointing at or tapping it shows:
  *"This member changed their public name in the last 30 days."* Never the old name.
- **Flag**: a small outline flag icon, muted until hover/focus, placed with the item's other small controls (not
  beside the name). Tap → one short confirm *"Report this name to our staff?"* [Report] [Cancel] → a quiet
  "Reported" note. Accessible label "Report this name". Shown only to Connect members; not on your own content.

**Profile page (`admin/src/pages/ProfilePage.tsx`)**
```
Public name
SwiftCedarOtter · renamed recently        Change
```
- "Change" opens an inline form: text field (same hint and errors as sign-up), "Suggest one", and before saving:
  *"You can't change it again for 30 days."* [Save] [Cancel].
- Inside the 30 days, "Change" is replaced by *"You can change it again on 3 January."*

**Admin account page (`admin/src/pages/admin/AccountDetailPage.tsx`)** — new "Public name" section:
current name, past names (old → new, date, member/staff, reason), and "Rename" (name field, "Suggest one",
required reason field).

**Admin "Reported names" page** — new page in the admin nav: open reports grouped by account (current name, how
many reports, first/last date, which app). Actions: Rename (opens the same form, reason pre-filled "Reported by
members") and Dismiss (optional note).

**Focused Communities front end (`focused-communities/frontend`)** — tag next to author names where
`authorRenamedRecently`; flag on posts, threads and claims.

**Civic Spaces (`civic-spaces/src`)** — add `name_changed_at` to the profile selects; tag next to author names on
posts and replies, the member list, friends and the profile card; flag on posts, replies and the profile card,
calling the ev-accounts `/api/name-reports` route with the WorkOS token it already holds.

**Signed-out Civic Spaces visitors see the tag too (Chris, 2026-12-04).** They read names through four SECURITY
DEFINER reads in `civic-spaces/supabase/migrations/20261030000100_public_read.sql` (`get_public_feed`,
`get_public_post`, `get_public_replies`, and the author projection), which return `author_display_name`. A new
Civic Spaces migration rebuilds them to also return `author_renamed_recently boolean` (computed server-side from
`civic_spaces.connected_profiles.name_changed_at`, so the date itself is not exposed). Changing a `RETURNS TABLE`
needs DROP + CREATE: the migration must re-apply that repo's REVOKE-from-PUBLIC and its anon/authenticated grants
(`20261030000200`), and its existing checks on what anonymous visitors can read must pass. Dry run and Chris's go
before applying, like this repo. Signed-out visitors get no flag (reporting needs an account).

### 5.4 Order of work and release

1. Migration 1 (dry run → Chris's go → apply). Safe before code: the function keeps its signature.
2. ev-accounts server + profile page + admin pages + migration 2, one PR.
3. Focused Communities front end PR. 4. Civic Spaces PR, with its public-read migration (dry run, Chris's go).
Each PR: tests first; push/PR/merge only on Chris's word. Live test with a plus-address of Chris's email and the
cleanup recipe in the go-live run log.

### 5.5 Tests (written first)

- `renameMember`: each rule refuses (shape, blocklist, official name, taken, held → "taken", too soon with date);
  moderator ignores the limit and needs a reason.
- Migration 1, in the dry run: one rename updates all copies and snapshots; history and hold rows; an edit-log or
  `updated_at` change on a post is a FAIL.
- Report route: author resolved from content; self-report refused; duplicate is a silent 200 with no second row;
  alert batching; the email body contains no name.
- Payloads: `authorRenamedRecently` true at 29 days, false at 31; hidden content carries no name.
- Front ends: tag renders only when flagged; flag hidden on own content, when signed out, and for non-Connect
  accounts. Report route: a non-Connect account is refused.

## 6. Left to the builder

Exact component placement within each app's existing card layout; the limiter numbers; file names; whether the
rename and report helpers live in `pseudonymService.ts` or a new module.
