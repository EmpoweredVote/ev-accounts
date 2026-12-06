# Sign-up redesign — go-live checklist

Written in Phase 6 (2026-12-02). Branch `feat/signup-redesign-phase6` (on top of `feat/signup-redesign-phase5`). The flag
is OFF everywhere. No migration is applied. Nothing is pushed.

**Verdict: ready for a staged go-live once the three blockers below are closed.** Everything else is decided or
deferred with an owner.

## Blockers (close these first)

| # | Blocker | How to close |
|---|---|---|
| B1 | **Supabase may refuse the placeholder email.** Never tested. With the flag on, a refusal makes every new sign-up fail. | Chris decided to test on the live database (section 6, item 3). Do it as one throwaway user: create it with the placeholder email, read it back, delete it, and confirm it is gone. The script refuses the production URL on purpose, so a deliberate change (and Chris's go) is needed first. A staging project is still wanted later. Exit 0 = go. If refused: change `PLACEHOLDER_EMAIL_DOMAIN` in `backend/src/lib/accountEmail.ts` to a domain we control, and re-run. |
| B2 | **No end-to-end run with real services.** Fakes were used for Supabase, WorkOS, Resend, Upstash, geocoder. | Run one full Connect sign-up and one Inform upgrade on staging (WorkOS has a staging environment: `sk_test_`). |
| B3 | **Upstash must be set on `ev-accounts-api`.** Without it the code-guess limit is per server copy, not shared. The log shows `[rateLimitStore] UPSTASH_REDIS_REST_URL/TOKEN not set`. | Check the two variables in the Render dashboard (names are already in ev-infra). After launch, search the logs for that line: it must be absent. |

## 1. Migration order and gate

Order: **CA_0449 → CA_0450 → CA_0451 → CA_0452 → CA_0453 → CA_0454.** One per file. Never concatenate.

1. Merge the code to `master` with the flags OFF. The migrations are not read by anything until the flag is on, so the
   gate ("never apply before the read-path code merges") is met by merging first.
2. Before applying, re-run the rehearsal from `backend/` (always rolled back, 3 s lock timeout):
   `node scripts/dry-run-migration-chain.mjs migrations/CA_0449*.sql migrations/CA_0450*.sql migrations/CA_0451*.sql migrations/CA_0452*.sql migrations/CA_0453*.sql migrations/CA_0454*.sql --verify scripts/signup-redesign-scenarios/chain-scenario.sql`
   It must end `CHAIN DRY RUN OK`. (Phase 6 result: ok. Seven deliberate breakages each made it fail.)
3. **Before CA_0454:** read the 13 member names once and record them in the PR description or a private note (the
   file header gives the query). Do not put them in git. The file refuses to run if the count is not 13.
4. Apply each file: `node scripts/apply-migration-file.mjs migrations/CA_04xx_….sql`.
5. After applying, run `npm run steward --prefix backend -- …` / `check:migrations` as usual, then a read-only check
   that `anon` and `authenticated` hold nothing on `behavior.*`, `id_vault.pseudonym_links` and the nine new functions
   (the scenario file's T1–T3 do this; Phase 6 ran them on the production roles inside a rolled-back run).

Not-yet-decided about migrations: what happens to a pseudonym when an account is deleted (see section 6).

## 2. Flag flip order

One flag, three places. They must change together:

| Where | Name | Value | Notes |
|---|---|---|---|
| Backend (`ev-accounts-api`) | `SIGNUP_REDESIGN` | `true` | Runtime variable. Add the name to `EmpoweredVote/ev-infra` `render.yaml` with `sync: false`; set the value in the Render dashboard. |
| Login site (admin build, `login.empowered.vote`) | `VITE_SIGNUP_REDESIGN` | `true` | Baked into the build: needs a redeploy. Name goes in ev-infra the same way. |
| App (`empowered-vote-app`) | `VITE_SIGNUP_REDESIGN` | `true` | Baked into the build: needs a redeploy. |

**Why together:** with the backend flag on, the OLD sign-up pages break (the old body fields are rejected). With the
front-end flags on and the backend off, the NEW pages get 404. Set all three, then deploy all three in the same
few minutes. During the gap, new sign-ups fail; no data is lost. Pick a quiet hour.

Other callers of `POST /api/auth/signup`: the trivia frontend sends only email and password, so it keeps working
(it will now create an Inform account with a placeholder email).

Variables that must already hold a real value in production (check each in the Render dashboard; never print them):

| Variable | Why | If missing |
|---|---|---|
| `ID_VAULT_PUBLIC_KEY`, `ID_VAULT_KEY_VERSION` | Encrypts the legal name and address | Every Connect finish fails with `VAULT_FAILED` (nothing is saved) |
| `RESEND_API_KEY` | Welcome email | **Silent**: the log says `RESEND_API_KEY not set — skipping email`; sign-up still succeeds |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Shared rate limits | Limits become per server copy (blocker B3) |
| `WORKOS_API_KEY`, `WORKOS_CLIENT_ID` | Account creation, reading the real email | Sign-up fails |

**Smoke test right after the flip (no side effects):** send 11 `POST /api/signup/check-code` calls with the body
`{"code":"zz"}` from one network. Call 11 must be 429. Then send one from a second network (phone): it must be 200.
This proves the limit counts per person behind Render's proxy. (Proven locally: 10 pass, then 429. The Render proxy
part is NOT proven.)

## 3. Rollback

- **Turn the three flags off and redeploy.** The old pages and the old sign-up rules return at once. Tests prove the
  flag-off paths are unchanged.
- **Does NOT roll back:**
  - accounts already created (their Supabase row holds a placeholder email, and WorkOS holds the real one);
  - pseudonyms already created (the names stay taken);
  - Connect profiles and used invite codes;
  - the applied migrations (they stay; nothing reads them with the flag off).
- Accounts made with a placeholder email still sign in with the flag off (login goes through WorkOS), but admin account
  pages show the placeholder (section 5, item R4).

## 4. What to watch after launch (first 48 hours)

| Signal | Where | Worry if |
|---|---|---|
| Error rate on `/api/signup/*` | Render logs / metrics | any sustained 5xx |
| 429s on `/api/signup/check-code` | Render logs | many from one address = guessing; many from many addresses = the proxy is counting wrongly |
| `VAULT_FAILED` count | log line `[finishConnect] encryption failed` | any: the key is wrong or missing |
| `SAVE_FAILED` count | log line `database action failed — rolled back` | any: read the error; nothing was saved |
| Welcome email failures | `[emailService] send failed` / `skipping email` | any |
| Duplicate-account signs | two accounts, one person; a Supabase row with a real email and a WorkOS user with no matching row | any (see R5) |
| Upstash outage | rate-limited routes return 500 | the shared store is fail-closed, like the existing login limiter |
| Disk IO | Supabase / Render dashboard | a rise. New code reads `essentials.politicians` through the trigram index (EXPLAIN, cost under ~730 per name check). No big table is read. |
| `[rateLimitStore] … not set` | logs | present at all |

## 5. Open items from the Phase 5 handoff, and the new ones

Status: **decided**, **deferred** (who, when), or **blocking**.

| # | Item | Status |
|---|---|---|
| 1 | Backfill count 13 | Decided (Chris). Record the names in the PR before CA_0454. |
| 2 | Vault write inside the claim transaction | Decided and **re-proven in Phase 6** (including a failure after the vault write: nothing remains). |
| 3 | Gems on upgrade | Decided: not a concern now (Chris). |
| 4 | Placeholder email vs Supabase | **Blocking (B1).** |
| 5 | Email repair by external_id | Decided. Rolling back a failed `external_id` write is correct. |
| R4 (was 6) | Readers of the Supabase email not moved: admin account pages, invite-quota list, trivia admin | Deferred. Owner: Chris Andrews. When: after launch, before the first non-test member. They show the placeholder for new accounts. |
| 7 | Email prefix shown as a name in nav, leaderboards, apps | Deferred. Owner: Chris Andrews. When: after launch. Not checked. |
| 8 | Word lists give 17.5 M names, not 25 M | Decided: enough. |
| 9 | Account deletion keeps the name | **Decided 2026-12-04** (section 6, item 2): erase the name and its history on every deletion; keep only a scrambled 90-day hold. Members get a guarded "Delete my account" option. Not built yet. |
| 10 | Vault link is not yet a protection | **Open goal, stated in section 7.** |
| 11 | Moderator tools (rename, report a name) | **Decided: after launch** (first week). |
| 12 | "Renamed recently" tag | Deferred with item 11. |
| 13 | Privacy page lists only Supabase | **Decided: update at launch** (section 6, item 4). |
| 14 | Duplicate district-writing code | Deferred. Owner: Chris Andrews. When: after launch. |
| R5 | A legacy Supabase-only account that signs up again now makes a second account (before, it was linked by email). Production had 22 accounts, all imported into WorkOS, so this needs a classic-path sign-up since the import. | Deferred. Low risk. Check at launch: count `auth.users` rows with no WorkOS user. |
| R6 | A name chosen with a separator-free spelling of an official's name was allowed | **Fixed in Phase 6.** |
| R7 | Code check and `/finish` both say whether a code is wrong, used or expired. Together they allow about 30 guesses per 15 minutes per address. | Decided as acceptable: codes are 8 characters of 36, about 2.8 × 10^12 possibilities. |
| R8 | A client can label a free-form name `generated` and get a number added on a clash. The code still enforces the shape. | Deferred. Cosmetic. |
| R9 | Hosted WorkOS sign-up (not our page) still creates a Supabase row with the REAL email | Deferred. Check at launch whether hosted sign-up is disabled for new users. |
| R10 | After a failed code check, keyboard focus drops to the page. The error is still announced. | Deferred. Low. |
| R11 | Public prior names (D17) | **Decided 2026-12-04** (section 6, item 5): staff and moderators only, permanently. Nothing to build. |

## 6. Decisions (Chris, 2026-12-02)

1. **Moderator tools and the "renamed recently" tag: AFTER launch.** Decided. Recommendation kept: build within the first
   week and invite members only until then. The blocklist is a filter, not a wall (`Admln` gets through).
2. **Deleted accounts and their pseudonym: DECIDED (Chris, 2026-12-04).** Replaces the 2026-12-02 "open, leaning
   keep for a time".
   - **Every deletion erases the name**, whoever starts it (member or staff), not only on request: delete the
     `behavior.pseudonyms` row and all its `behavior.pseudonym_history` rows. No readable copy of the name remains.
   - **A 90-day hold remains, scrambled.** Only a one-way hash of the lowercased name is kept, so nobody can take the
     name and pose as the member who left. The hold cannot be read back or listed as a name. (Today's
     `behavior.pseudonym_holds.name_key` stores the plain lowercased name; the deletion hold must not.)
   - **Posts and other activity by a deleted member show "Deleted member".**
   - **Members get a "Delete my account" option.** Deletion is **immediate**: no waiting period, no restore
     (Chris chose this over a 14-day waiting period, "for now"). Because nothing can be undone, the option is guarded
     against accidental use: it sits at the bottom of the profile page, apart from other buttons; it opens a screen that
     says exactly what will be lost; the final button works only after the member types "delete my account"; a
     confirmation email is sent after deletion. (The first build asked Connect members to type their public name;
     the live test on 2026-12-04 showed members may not remember it, so Chris chose one phrase for everyone.)
   - Before: the row stayed forever holding the name text, with the vault link cascaded away. Members had no delete
     option; only staff could delete (`DELETE /api/admin/accounts/:userId`). The hand deletions of pseudonym rows during
     go-live cleanup were not the product behaviour; this decision makes erasure the product behaviour.
   - Not legal advice: GDPR and several US state laws that cover nonprofits (for example Colorado, Oregon) expect
     erasure on request. Immediate erasure of the readable name meets that. The privacy page should say what is erased
     and that a scrambled hold lasts 90 days.
   - **On the Record activity is kept, with the account link cleared** (Chris, 2026-12-04). Six `listening.*` links to
     `auth.users` use the rule "refuse" (`NO ACTION`), so today any account with such a row cannot be deleted at all.
     They change to `ON DELETE SET NULL` and the reader shows "Deleted member". Measured: 6 people linked, 5 of them
     staff; the vote, proposal and speaker-score tables are empty. Staff accounts cannot self-delete.
   - **Also erased:** the WorkOS user (today's admin delete leaves it, so the email stays at WorkOS), and any plain
     90-day rename hold of the member's PRIOR names (moved to scrambled holds).
   - **Built in #1785 (merged 2026-12-04).** CA_0462 and CA_0463 applied to prod first. Deletion checks for rows that
     would block it before anything is erased; staff, admins and blocked accounts are deleted by an administrator.
     Admin deletions send no email. Follow-ups: Empowered-Listening must show "Deleted member" for a NULL account link;
     the rename build (Thread 2) must make the delete dialog read the vault name; the privacy page's older "within 30
     days" line needs a look.
3. **Staging database: use the LIVE database for launch testing.** Decided, with the note that a staging database is
   needed at some point. Few members today. This changes B1 and B2 (below). It needs Chris's explicit go in the go-live
   phase: Phase 6 made no production writes.
4. **Privacy page: update at launch.** Decided. Add WorkOS and Resend; re-check the "no third-party analytics" line
   against the host. Proposed text: "WorkOS: sign-in and email verification. Holds your email address and password.
   Resend: sends our emails to your address."
5. **Public prior names (D17): DECIDED (Chris, 2026-12-04): staff and moderators only, permanently.** The intent to
   make history public later is dropped. The public sees only the current name and the 30-day "renamed recently" tag
   (D16), which never shows the old name. Why: the main reason to rename is a name that gave too much away, and showing
   it defeats the fix. If a real need arises later, the only acceptable form is public history for changes made after
   members are told (the history table keeps dates, so this stays possible). Nothing to build.

## 7. The privacy goal is still open

Activity (XP, answers, posts) still keys on the user id. The pseudonym tables hold no account id, and the account
link sits in the vault, so the SHAPE is right. But anyone who can read the activity tables can already join an
activity row to an account, and the account to its email. **Today the vault link is not a protection.** The goal
(D1, D9) is met only when activity stops keying on the user id. Say this in any launch note.

What the new flow does protect today: the legal name and address are encrypted before the database sees them, are
written inside the same transaction as the account, and no log, API answer or email carries a legal name, address or
public name beside an email (checked in Phase 6).

## 8. Carriers of the invite code (Phase 6 finding)

The code left the address bar before React renders, but the request URL still carried it. Fix: links now use
`/signup#code=ABCD-2345`. The part after `#` is never sent to any server, so Render, the CDN and proxies never log it.
Old `?code=` links still work, with the weaker exposure. Nothing in this repo installs analytics. Referrer policy is
`strict-origin-when-cross-origin`, so the code never leaves in a Referer header. Not checked: what the host's own
access logs or the PostHog snippets on the other sites record.
