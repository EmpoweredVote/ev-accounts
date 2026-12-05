# Deleted-account name erasure and "Delete my account" — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every account deletion erases the public name and its history, leaves only a hashed 90-day hold, removes the
WorkOS user, and members can delete their own account through a guarded screen.

**Architecture:** Two migrations: (1) a hashed-hold table, one shared hold check, and an erase function, and (2) the
On the Record links to accounts changed to `ON DELETE SET NULL`. One backend module, `lib/accountDeletion.ts`, runs
the steps in a fixed, retry-safe order and is used by both the admin route and a new member route. The profile page
gets a guarded delete screen.

**Tech Stack:** Postgres 17 (Supabase), Express + TypeScript, Vitest, React (admin/ app = accounts.empowered.vote),
WorkOS user-management REST API, Resend via `lib/emailService.ts`.

**Spec:** `docs/signup-redesign-go-live.md` section 6, item 2 (PR #1780), and decision D40 in
`.planning/todos/signup-redesign-phase-4-decisions.md`. Chat decisions 2026-12-04: deletion is immediate; On the Record
activity is kept with the account link cleared (option A).

## Global Constraints

- Migrations: `npm run steward --prefix backend -- slot CA --purpose "..."` for each number; author prefix `CA_`; one
  migration per file; dry run with `backend/scripts/dry-run-migration.mjs` before asking Chris to apply; **no
  production apply without Chris's go at that moment**. Read `backend/migrations/CLAUDE.md` first.
- A migration that changes a rule records the old rule in its header (here: the old FK rule `NO ACTION`, and the
  CA_0451 function bodies it replaces).
- `behavior` holds no account column (D9). The CA_0449 post-verify regex `(user|account)` must still pass.
- Hold length: **90 days**. Hash: `sha256(convert_to(lower(btrim(name)), 'UTF8'))`, stored as `bytea`.
- No readable copy of a deleted member's current OR prior names may remain anywhere in `behavior`.
- Never print member names, emails or invite codes in logs, test output or PR text.
- Self-delete is refused for accounts that hold any `public.user_roles` row (staff).
- Copy is fixed by this plan (Tasks 4–5); do not rewrite it.

## Review Focus

1. **A rename hold of a deleted member's PRIOR name still stores the plain name** (CA_0451 writes plain `name_key`).
   Erase must move every live plain hold for that pseudonym's history names into hashed holds. Test in Task 1.
2. **A step fails midway** (WorkOS down, Supabase error). A second attempt must finish the job, not crash on a
   missing name or missing WorkOS user. Test in Task 3.
3. **An Inform-tier account has no public name** to type. It types `DELETE` instead. Test in Task 3.
4. **Case and spaces in the typed name** (`" Blue-Otter "` vs `blue-otter`) must match, the way names compare
   everywhere else. Test in Task 3.
5. **A held name re-offered by "Suggest one for me"** or typed by a new member during the 90 days must read as
   "taken". Test in Task 1 (`name_is_available` returns false for a hashed hold).

---

### Task 1: Migration — hashed holds, one hold check, erase function

**Files:**
- Create: `backend/migrations/CA_<slot>_erase_pseudonym_on_account_delete.sql`

**Interfaces:**
- Produces: `behavior.erased_name_holds (name_hash bytea PRIMARY KEY, held_until timestamptz NOT NULL)`, RLS on,
  no grants (same access model as CA_0449).
- Produces: `behavior.name_is_held(p_name text) RETURNS boolean` — true when the lowercased name has a live plain hold
  in `pseudonym_holds` OR a live hashed hold in `erased_name_holds`.
- Produces: `behavior.erase_pseudonym(p_pseudonym uuid) RETURNS void` — for the current name and every `old_name` in
  its history: upsert a hashed hold for 90 days from now (`GREATEST` on conflict) and delete any plain hold row with
  that `name_key`; then `DELETE FROM behavior.pseudonyms` (history and vault link cascade). Takes the same
  `pg_advisory_xact_lock(hashtext(lower(name)))` per name as CA_0451.
- Produces: `id_vault.erase_account_pseudonym(p_account uuid) RETURNS boolean` — resolves the link, calls
  `behavior.erase_pseudonym`, returns true; returns false when the account has no pseudonym (idempotent).
  `ev_api` gets EXECUTE on this one only; `behavior.erase_pseudonym` is not granted to anyone.
- Replaces: `behavior.name_is_available`, `behavior.create_pseudonym`, `behavior.change_pseudonym` with bodies
  identical to CA_0449/CA_0451 except that each hold check calls `behavior.name_is_held`. Header says so.

- [ ] **Step 1: Reserve the slot.** `npm run steward --prefix backend -- slot CA --purpose "erase pseudonym on account delete (D40)"`
- [ ] **Step 2: Write the post-verify self-test first** (in the file's final `DO $$` block, inside the transaction):
  insert a fixture pseudonym `zzErTest_<random>`, a history row with old name `zzErOld_<random>`, and a plain hold
  for the old name. **Assert the fixture is present** (row count 1, plain hold 1). Call `behavior.erase_pseudonym`.
  Assert: the pseudonym row and history rows are gone; no plain hold for either name; two hashed holds exist with
  `held_until` between now()+89 days and now()+91 days; `behavior.name_is_available` returns false for both names,
  in mixed case with spaces around them. Then delete the two fixture hashed holds. Also re-run the CA_0449 checks
  (RLS on every `behavior` table, no table grants, no account column) and assert `anon`/`authenticated` cannot
  execute either new function.
- [ ] **Step 3: Run the dry run with an empty body first** and watch the self-test FAIL (function missing).
  Run: `node backend/scripts/dry-run-migration.mjs backend/migrations/CA_<slot>_...sql` — Expected: error from the DO block.
- [ ] **Step 4: Write the table, functions and grants.**
- [ ] **Step 5: Dry run again.** Expected: `DRY RUN OK` (rolled back).
- [ ] **Step 6: Commit** with an explicit pathspec. Do not apply.

### Task 2: Migration — On the Record links clear instead of blocking a deletion

**Files:**
- Create: `backend/migrations/CA_<slot>_listening_fk_set_null_on_account_delete.sql`

Six foreign keys to `auth.users` with rule `NO ACTION` (measured 2026-12-04): `listening.debate_speakers.user_id`,
`listening.debates.created_by`, `listening.speaker_performance.user_id`, `listening.topic_proposals.proposed_by`,
`listening.transcript_entries.edited_by`, `listening.votes.voter_id`. Staff-owned `inform.*`, `admin_audit_log` and
`role_audit_log` links stay as they are (staff cannot self-delete).

- [ ] **Step 1: Reserve the slot** (`--purpose "listening FKs SET NULL on account delete (D40 option A)"`).
- [ ] **Step 2: Write the post-verify first:** for each of the six columns, assert the FK rule is `n` (SET NULL) and
  the column is nullable; assert the count of FKs checked is exactly 6. Dry run; watch it fail.
- [ ] **Step 3: Write the change.** Find each constraint name from `pg_constraint` (do not guess names); drop and
  re-add it with `ON DELETE SET NULL`; `DROP NOT NULL` on any of the six columns that has it, and list in the header
  which ones did. Header records the old rule `NO ACTION` for all six.
- [ ] **Step 4: Dry run.** Expected: `DRY RUN OK`.
- [ ] **Step 5: Commit.** Do not apply.
- [ ] **Step 6: Note for Empowered-Listening** (separate repo, separate PR, before the first non-staff deletion):
  readers of `debate_speakers.user_id` and `debates.created_by` must show "Deleted member" (or the politician link)
  when the account id is null. Write it as a task file in that repo's planning folder; do not change that repo here.

### Task 3: Backend — one deletion module, admin route and member route

**Files:**
- Create: `backend/src/lib/accountDeletion.ts`, `backend/src/lib/accountDeletion.test.ts`
- Modify: `backend/src/lib/adminService.ts` (`deleteAccount` calls the new module; keeps `SELF_DELETE`, `NOT_FOUND`)
- Modify: `backend/src/routes/account.ts` (new route), test `backend/src/routes/account.deleteMe.test.ts`

**Interfaces:**
- Consumes: `id_vault.erase_account_pseudonym(uuid)` (Task 1); `getAccountEmail`, `isPlaceholderEmail`
  (`lib/accountEmail.ts`); `sendEmail` (`lib/emailService.ts`); the email renderer from Task 4.
- Produces: `deleteAccountCompletely(userId: string, deps?: DeletionDeps): Promise<{ nameErased: boolean; workosDeleted: boolean; emailSent: boolean }>`
  with `DeletionDeps = { db: Queryable; workos: { deleteByExternalId(id: string): Promise<'deleted' | 'absent'> }; supabaseDeleteUser(id: string): Promise<void>; getEmail(id: string): Promise<string | null>; sendConfirmation(to: string): Promise<boolean> }`.
  Order: read email → erase name → delete WorkOS user (GET `/user_management/users/external_id/{id}`, then DELETE
  `/user_management/users/{workosId}`; 404 = `'absent'`) → Supabase `auth.admin.deleteUser` → send email (skip when
  null or placeholder; a failed email does not fail the deletion). A failure in steps 2–4 throws an error with
  `code` = `ERASE_FAILED` | `WORKOS_FAILED` | `ACCOUNT_DELETE_FAILED`, and is logged with the step and status only.
- Produces: `POST /api/account/me/delete`, body `{ confirm: string }`. 403 `STAFF_ACCOUNT` if any `user_roles` row;
  400 `CONFIRM_MISMATCH` unless `confirm` equals the current public name ignoring case and outer spaces, or, for an
  account with no public name, equals `DELETE` (case-sensitive). On success: 200 `{ deleted: true }` and clear the
  `ev_session` and WorkOS session cookies (same options as `routes/auth.ts` logout).

- [ ] **Step 1: Write failing tests in `accountDeletion.test.ts`:** `runs the steps in order` (spy call order equals
  `getEmail, erase, workos, supabase, send`); `a second run after a WorkOS failure completes` (first run: workos
  throws → `WORKOS_FAILED`, supabase not called; second run: erase returns false, workos `'absent'`, supabase called,
  result `{ nameErased: false, workosDeleted: false, emailSent: true }`); `no email for a placeholder address`;
  `a failed email still returns success`.
- [ ] **Step 2: Run** `npm test --prefix backend -- accountDeletion` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `deleteAccountCompletely` with production defaults for `deps`.
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Write failing route tests in `account.deleteMe.test.ts`:** staff → 403; wrong name → 400 and the
  module is not called; `" BLUE-otter "` against name `Blue-Otter` → 200; Inform account with `DELETE` → 200, with
  `delete` → 400; success clears both cookies; unauthenticated → 401. Also `admin.test.ts`: admin delete calls
  `deleteAccountCompletely`; self-delete still 400.
- [ ] **Step 6: Run** — FAIL. **Step 7: Implement.** **Step 8: Run** `npm test --prefix backend` — Expected: all PASS.
- [ ] **Step 9: Commit.**

### Task 4: Confirmation email

**Files:**
- Create: `backend/src/lib/accountDeletedEmail.ts`, `backend/src/lib/accountDeletedEmail.test.ts`

**Interfaces:**
- Produces: `renderAccountDeletedEmail(): { subject: string; html: string; text: string }` built with
  `renderEmailHtml` / `renderEmailText` from `lib/emailLayout.ts`. Holds no name and no address.

Copy (fixed):
- Subject: `Your Empowered Vote account has been deleted`
- Body: `Your account has been deleted, as you asked. We have erased your public name, your sign-in details and the
  private details you gave us. Your public name stays reserved for 90 days so nobody else can use it, then it is
  released. If you did not ask for this, reply to this email.`

- [ ] **Step 1: Failing test:** subject equals the copy; `text` contains `90 days`; output contains no `@` other than
  in the layout footer, and no `{{`.
- [ ] **Step 2: Run** — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS. **Step 5: Commit.**

### Task 5: Profile page — guarded "Delete my account"

**Files:**
- Modify: `admin/src/pages/ProfilePage.tsx` (a section at the very bottom, below Sign out, separated by a rule)
- Create: `admin/src/pages/profile/DeleteAccount.tsx`, `admin/src/pages/profile/DeleteAccount.test.tsx`

**Interfaces:**
- Consumes: `POST /api/account/me/delete` (Task 3); `workosSignOut` (`admin/src/lib/workosAuth`).
- Produces: `<DeleteAccount publicName={string | null} isStaff={boolean} />`. Staff see the text `Staff accounts are
  deleted by an administrator.` and no button.

Copy (fixed):
- Link: `Delete my account`
- Screen heading: `Delete your account?`
- Body: `This cannot be undone. We will erase your public name, your answers, your activity, your sign-in details and
  the private details you gave us. Your public name stays reserved for 90 days so nobody else can use it.`
- Field label: `Type your public name to confirm` (Inform: `Type DELETE to confirm`)
- Final button: `Delete my account forever` (red; disabled until the field matches under the Task 3 rule)
- After success: sign out and show `Your account has been deleted. We sent a confirmation to your email.`

- [ ] **Step 1: Failing tests:** the final button is disabled until the typed value matches (case and outer spaces
  ignored for a name; exact `DELETE` for Inform); Escape and "Cancel" close the screen without a request; a 400
  shows `That doesn't match your public name.`; a success calls sign-out and shows the goodbye text; staff see no
  button.
- [ ] **Step 2: Run** `npm test --prefix admin -- DeleteAccount` — FAIL. **Step 3: Implement.** **Step 4: Run** — PASS.
- [ ] **Step 5: Commit.**

### Task 6: Privacy page line and go-live doc

**Files:**
- Modify: `admin/src/pages/PrivacyPage.tsx`, `docs/signup-redesign-go-live.md` (section 6 item 2: "Built in PR #…")

Copy (fixed), added to the section on deleting data: `You can delete your account from your profile page. Deletion
is immediate and cannot be undone. We erase your public name, sign-in details and private details. To stop anyone
taking your public name, we keep a scrambled code made from it for 90 days. The code cannot be turned back into the
name. Debate records you took part in stay, shown as "Deleted member".`

- [ ] **Step 1:** Add the copy; update the existing privacy page test if it snapshots the page. **Step 2:** `npm test
  --prefix admin` — PASS. **Step 3: Commit.**

### Task 7: Live check (needs Chris's go for each production write)

- [ ] **Step 1:** Chris applies Task 1 then Task 2 migrations (`apply-migration-file.mjs`), after the PR merges or
  together with it, per `backend/migrations/CLAUDE.md`.
- [ ] **Step 2:** With Chris's go, sign up a plus-address of Chris's email, choose a name, delete the account from
  the profile page. Check: the confirmation email arrived; no WorkOS user with that email; no `public.users` row;
  `behavior.name_is_available(<name>)` is false; no `behavior.pseudonyms` / `pseudonym_holds` row holds the name
  text; one `erased_name_holds` row has `name_hash = sha256(...)` of it. Print booleans only, never the name.
