# Earned Invite Keys — Phase 1a: the three corrections — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the tolerance-rating scale, emit `referral_joined` when a code is claimed, and give admins a suspend that does not punish the inviter.

**Architecture:** Three independent corrections that share no state. Two are `CREATE OR REPLACE FUNCTION` migrations against functions whose deployed bodies are quoted below; one is an Express route plus a button. Nothing here touches the key ledger — that is Phase 1b.

**Tech Stack:** Postgres 17 (plpgsql, `SECURITY DEFINER`), Express/TypeScript strict, Vitest, React + Vite (admin app).

**Spec:** `docs/superpowers/specs/2026-12-14-invite-keys-design.md` — **§15.3, §15.4 and §14.11(a) are the binding sections.** §14 and §15 outrank §8; §15 outranks §14.

## Global Constraints

- **Migration slots are already allocated and must not be re-derived:** `CC_0614` (Task 1), `CC_0615` (Task 2). Files go in `backend/migrations/` as `CC_0614_<slug>.sql` and `CC_0615_<slug>.sql`. 🔴 Re-check both slots before COMMIT and again before PUSH.
- 🔴 **One migration per file — never concatenate.** Two slots means two files.
- 🔴 **A migration that overwrites a value records the old value in its own header.** Both migrations replace deployed function bodies; both headers must quote what they replaced.
- 🔴 **Do not apply either migration.** Write it, dry-run it, commit it. Applying is the operator's action, by hand, after merge (`docs/agent-rules/migrations.md`). The `db migration` workflow is inert.
- **Never create a table or view in `public`.** Task 2 replaces an existing `public` function, which is allowed; it creates nothing there.
- **Dry-run tool:** `node backend/scripts/dry-run-migration.mjs <file>`. ⚠ It does not plan-check inside function bodies.
- **Test command for the whole suite:** `npm run test:unit --prefix backend`. 🔴 A worktree has no `.env`, so the suite looks cleaner than it is — diff the failing **file list** against the base commit, never the count. Baseline at the branch point: **9 files / 14 tests failing**.
- **Database tests are opt-in** and gated on `INVITE_DB_TEST_URL`. 🔴 A skipped test is not a passing one: every db test in this plan must be watched failing against the unmigrated database before it is watched passing.
- **Commit with an explicit pathspec:** `git commit -F msg -- <paths>`.
- Attribution on every commit: `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.

## Review Focus

The spec implies these and no task's happy path exercises them. Each has a test pinned to the task that owns the code.

1. **A positive `p_tr_delta` pushes tolerance above 10 and the new CHECK raises** — the function floors with `GREATEST(0.00, …)` but never caps the top. Today that overflows silently; after Task 1's CHECK it is an exception inside the suspend route's `try/catch`, so the admin sees success and the write is gone. Task 1, Step 1.
2. **The TypeScript wrapper's default overrides the SQL default** — `sanctionInvitee(inviteeId, trDelta = -0.25)` always passes both arguments, so Task 1's migration alone changes nothing on the live path. Task 1, Step 9.
3. **An invitee with no `invite_chains` row** (admin-created code) must make `sanction_invitee` return without writing anything — existing behaviour that a rewrite can silently drop. Task 1, Step 1.
4. **A claimed admin code has `created_by IS NULL`** — `referral_joined` must not fire, and must never insert a notification with a NULL `user_id`. Task 2, Step 1.
5. **A party to a claim with no `connected_profiles` row or a NULL `display_name`** — the notification payload must still be written, with a fallback, not skipped and not NULL-propagated. Task 2, Step 1.

---

## File Structure

| File | Responsibility |
|---|---|
| `backend/migrations/CC_0614_connect_tolerance_rating_scale.sql` | Replace `connect.sanction_invitee`, add two CHECKs, drop the dead function |
| `backend/migrations/CC_0615_connect_referral_joined_on_claim.sql` | Replace `public.claim_invite_code` to emit two notifications |
| `backend/src/lib/toleranceScale.test.ts` | Text guard over `CC_0614` and the TS wrapper — runs in CI, no database |
| `backend/src/lib/toleranceScale.db.test.ts` | Real proof of `CC_0614`, opt-in, applies the file inside a rolled-back transaction |
| `backend/src/lib/referralJoined.test.ts` | Text guard over `CC_0615` |
| `backend/src/lib/referralJoined.db.test.ts` | Real proof of `CC_0615`, opt-in |
| `backend/src/lib/inviteQuotaService.ts:280` | Wrapper default `-0.25` → `-1.00` |
| `backend/src/lib/enrollService.ts:98` | Delete `adjustInviterToleranceRating` — the function it calls is dropped |
| `backend/src/routes/admin.ts` | New `POST /accounts/:userId/suspend-housekeeping` |
| `backend/src/routes/admin.housekeepingSuspend.test.ts` | Route test — suspends, logs, does **not** sanction |
| `admin/src/pages/admin/AccountDetailPage.tsx:233,966` | Action union + a second button |

---

## Task 1: `CC_0614` — the tolerance-rating scale

**Files:**
- Create: `backend/migrations/CC_0614_connect_tolerance_rating_scale.sql`
- Create: `backend/src/lib/toleranceScale.test.ts`
- Create: `backend/src/lib/toleranceScale.db.test.ts`
- Modify: `backend/src/lib/inviteQuotaService.ts:280-285`
- Modify: `backend/src/lib/enrollService.ts` — delete the dead wrapper (Step 10)

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: `connect.sanction_invitee(p_invitee_id uuid, p_tr_delta numeric DEFAULT -1.00)` — same name, same return type `void`, same `SECURITY DEFINER`, same `SET search_path TO ''`. `sanctionInvitee(inviteeId: string, trDelta?: number): Promise<void>` keeps its signature; only the default value changes.

**The deployed body this replaces** (read from `pg_proc` 2026-12-14; the header must quote it). Four changes and nothing else:

| # | Today | Becomes |
|---|---|---|
| 1 | `p_tr_delta numeric DEFAULT '-0.25'::numeric` | `DEFAULT '-1.00'::numeric` |
| 2 | `GREATEST(0.00, COALESCE(tolerance_rating, 1.00) + p_tr_delta)` | `LEAST(10.00, GREATEST(0.00, COALESCE(tolerance_rating, 10.00) + p_tr_delta))` |
| 3 | — | unchanged: the 60-day `slot_locked_until`, the suspend-at-zero arm, the `public.notifications` insert |
| 4 | — | the file also adds two CHECKs and drops `connect.adjust_inviter_tolerance_rating(uuid)` |

- [ ] **Step 1: Write the failing text guard**

Create `backend/src/lib/toleranceScale.test.ts`. It reads the migration file and `inviteQuotaService.ts` with `readFileSync` — mocked tests cannot see SQL, so the text is the only thing that can be guarded without a database.

```ts
describe('CC_0614 — the tolerance scale migration', () => {
  it('coalesces a NULL tolerance to 10.00 and never to 1.00', () => { /* sql contains 'COALESCE(tolerance_rating, 10.00)'; does NOT contain 'COALESCE(tolerance_rating, 1.00)' */ });
  it('clamps the top of the range as well as the bottom', () => { /* sql matches /LEAST\(\s*10\.00/ — Review Focus 1 */ });
  it("sets the function's default penalty to -1.00", () => { /* sql matches /p_tr_delta numeric DEFAULT '-1\.00'/ */ });
  it('keeps the early return for an invitee with no chain row', () => { /* sql contains 'IF NOT FOUND OR v_inviter_id IS NULL THEN' — Review Focus 3 */ });
  it('constrains both unconstrained rating columns to 0-10', () => { /* sql contains a CHECK for tolerance_rating and one for veracity_rating, each with >= 0 and <= 10 */ });
  it('drops the dead adjust_inviter_tolerance_rating', () => { /* sql matches /DROP FUNCTION IF EXISTS connect\.adjust_inviter_tolerance_rating/ */ });
});
```

- [ ] **Step 2: Run it and watch every case fail**

Run: `npx vitest run src/lib/toleranceScale.test.ts --root backend`
Expected: FAIL — the migration file does not exist (`ENOENT`).

- [ ] **Step 3: Write `backend/migrations/CC_0614_connect_tolerance_rating_scale.sql`**

Take the deployed body (`SELECT pg_get_functiondef(oid) FROM pg_proc …`), apply the four changes in the table above, and add after it:

```sql
ALTER TABLE connect.connected_profiles
  ADD CONSTRAINT connected_profiles_tolerance_rating_range
  CHECK (tolerance_rating >= 0 AND tolerance_rating <= 10);
ALTER TABLE connect.connected_profiles
  ADD CONSTRAINT connected_profiles_veracity_rating_range
  CHECK (veracity_rating >= 0 AND veracity_rating <= 10);
DROP FUNCTION IF EXISTS connect.adjust_inviter_tolerance_rating(uuid);
```

The header must record, per repo rule: the old `-0.25` default and old `1.00` COALESCE verbatim; that production held **14 rows, 0 NULL, all 10.00, earliest profile 2026-03-01** so both CHECKs validate without a backfill; that `veracity_rating`'s `0–10` is the operator's ruling of 2026-12-14 **"for now"**, to be revisited when the column gets its first writer; and that `adjust_inviter_tolerance_rating` had no caller.

- [ ] **Step 4: Run the text guard to verify it passes**

Run: `npx vitest run src/lib/toleranceScale.test.ts --root backend`
Expected: PASS, 6 tests.

- [ ] **Step 5: Write the failing database test**

Create `backend/src/lib/toleranceScale.db.test.ts`, following `backend/src/lib/inviteQuota.db.test.ts` exactly for its opt-in guard, savepoint sandbox and rollback. Each case runs in one transaction that is rolled back.

```ts
// skipped unless process.env.INVITE_DB_TEST_URL is set
it('CONTROL: before the migration, a sanction from 10.00 lands at 9.75', async () => { /* seed a profile at 10.00 and a chain row; call connect.sanction_invitee(invitee); expect 9.75 */ });
it('after the migration, the same sanction lands at 9.00', async () => { /* same seed; apply the CC_0614 file text; call with no delta; expect 9.00 */ });
it('a positive delta cannot push tolerance above 10.00 and does not raise', async () => { /* seed at 10.00; apply; call with p_tr_delta = 5; expect 10.00, no exception — Review Focus 1 */ });
it('an invitee with no chain row is a no-op', async () => { /* seed a profile, no chain row; apply; call; expect tolerance unchanged and 0 notifications — Review Focus 3 */ });
it('both CHECK constraints reject an out-of-range write', async () => { /* apply; expect UPDATE … tolerance_rating = 11 to raise 23514, same for veracity_rating */ });
```

🔴 The first case is the positive control and it must be **watched failing** after the migration is applied in the same session — if it still reports 9.75 post-migration, the file did not apply and every later case proved nothing. Assert the applied state before asserting behaviour.

- [ ] **Step 6: Run the database test and watch it fail**

Run: `INVITE_DB_TEST_URL=<url> npx vitest run src/lib/toleranceScale.db.test.ts --root backend`
Expected: FAIL — the migration file applies but cases 2–5 fail, because nothing yet proves the replacement took. If every case passes on the first run, the sandbox is not isolating: stop and fix that first.

- [ ] **Step 7: Make the database test pass**

Fix whatever the run showed — most likely the apply step, the savepoint ordering, or a seed that violates a new CHECK.

- [ ] **Step 8: Run it to verify it passes**

Run: `INVITE_DB_TEST_URL=<url> npx vitest run src/lib/toleranceScale.db.test.ts --root backend`
Expected: PASS, 5 tests. Confirm the run reports 5 passed and **0 skipped**.

- [ ] **Step 9: Change the TypeScript wrapper's default**

🔴 **Review Focus 2 — without this the migration is inert.** In `backend/src/lib/inviteQuotaService.ts:282`, change `trDelta: number = -0.25` to `trDelta: number = -1.00`. Add a comment naming `CC_0614` and saying that this default and the SQL `DEFAULT` must move together, because the wrapper always passes both arguments.

Add the pairing assertion to `toleranceScale.test.ts`:

```ts
it('the wrapper default and the SQL default are the same number', () => { /* parse -1.00 out of each file and compare — this is the test that would have caught an inert migration */ });
```

- [ ] **Step 10: Remove the dead wrapper that Step 3 drops the function out from under**

🔴 **Step 3 drops `connect.adjust_inviter_tolerance_rating`. `backend/src/lib/enrollService.ts:98` still calls it by name.** Shipping the migration without this step leaves deployed code pointed at a function that no longer exists — the failure §8.10 of the spec warns about. It is survivable here only because the wrapper has no caller, which is exactly the kind of "harmless" that stops being harmless when someone wires it up later.

Delete `adjustInviterToleranceRating` (`enrollService.ts:98-112`), its doc-comment block at `:43-48`, and the mention in the file header at `:16`. No test references it, so nothing else moves. Confirm with:

Run: `grep -rn "adjustInviterToleranceRating\|adjust_inviter_tolerance_rating" backend/src admin/src`
Expected: no output. 🔴 Blank output is a uniform answer — prove the grep works by running it once against a string you know is present (`sanctionInvitee`) before trusting the empty result.

Add the guard to `toleranceScale.test.ts` so it cannot come back:

```ts
it('no source file still calls the dropped function', () => { /* read enrollService.ts; expect it not to contain 'adjust_inviter_tolerance_rating' */ });
```

- [ ] **Step 11: Run the text guard and the full unit suite**

Run: `npx vitest run src/lib/toleranceScale.test.ts --root backend` → Expected: PASS, 8 tests.
Run: `npm run test:unit --prefix backend` → Expected: no file failing that was not failing at the branch point. Diff the **file list** against the baseline of 9 files / 14 tests.

- [ ] **Step 12: Dry-run the migration**

Run: `node backend/scripts/dry-run-migration.mjs backend/migrations/CC_0614_connect_tolerance_rating_scale.sql`
Expected: no big-table-plan-guard refusal; statements planned. ⚠ It cannot plan-check inside the function body — that is what Step 8 is for.

- [ ] **Step 13: Re-check the slot, then commit**

Run: `npm run steward --prefix backend -- slot CC` and confirm `CC_0614` is still reserved to this author.

```bash
git add backend/migrations/CC_0614_connect_tolerance_rating_scale.sql backend/src/lib/toleranceScale.test.ts backend/src/lib/toleranceScale.db.test.ts backend/src/lib/inviteQuotaService.ts backend/src/lib/enrollService.ts
git commit -F <msg> -- backend/migrations/CC_0614_connect_tolerance_rating_scale.sql backend/src/lib/toleranceScale.test.ts backend/src/lib/toleranceScale.db.test.ts backend/src/lib/inviteQuotaService.ts backend/src/lib/enrollService.ts
```

---

## Task 2: `CC_0615` — emit `referral_joined` on claim

**Files:**
- Create: `backend/migrations/CC_0615_connect_referral_joined_on_claim.sql`
- Create: `backend/src/lib/referralJoined.test.ts`
- Create: `backend/src/lib/referralJoined.db.test.ts`

**Interfaces:**
- Consumes: nothing from Task 1. The two migrations are independent and may be applied in either order.
- Produces: `public.claim_invite_code(p_code text, p_claimant_user_id uuid) RETURNS jsonb` — **unchanged signature and unchanged return shape** (`success`, `error`, `inviter_id`, `code_id`). Callers (`backend/src/lib/inviteService.ts:139`) need no change.

**Where the emit goes.** The deployed body inserts the chain row inside `IF v_row.created_by IS NOT NULL THEN`. Both notifications go **inside that same branch**, after the `INSERT INTO connect.invite_chains`, so an admin code (`created_by IS NULL`) emits nothing — Review Focus 4.

**What each row is.** Two rows in `public.notifications (user_id, type, payload)`, `type = 'referral_joined'`, written in one statement. Display names come from `connect.connected_profiles`; use `COALESCE(display_name, 'A member')` on both sides so a missing profile row or a NULL name still produces a notification — Review Focus 5.

| to | payload keys |
|---|---|
| `v_row.created_by` (inviter) | `role: 'inviter'`, `counterparty_id`, `counterparty_name`, `invite_code_id` |
| `p_claimant_user_id` (invitee) | `role: 'invitee'`, `counterparty_id`, `counterparty_name`, `invite_code_id` |

- [ ] **Step 1: Write the failing text guard**

Create `backend/src/lib/referralJoined.test.ts`.

```ts
describe('CC_0615 — referral_joined on claim', () => {
  it("emits the type the other team asked for", () => { /* sql contains "'referral_joined'" */ });
  it('emits to both parties', () => { /* sql contains both v_row.created_by and p_claimant_user_id as notification user_ids */ });
  it('emits only for user-created codes', () => { /* the referral_joined insert appears AFTER 'IF v_row.created_by IS NOT NULL THEN' and BEFORE its END IF — Review Focus 4 */ });
  it('tolerates a missing or NULL display name', () => { /* sql contains COALESCE over display_name — Review Focus 5 */ });
  it('does not change the function signature or return shape', () => { /* sql contains 'claim_invite_code(p_code text, p_claimant_user_id uuid)' and 'RETURNS jsonb', and still returns success/inviter_id/code_id */ });
});
```

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run src/lib/referralJoined.test.ts --root backend`
Expected: FAIL — `ENOENT`, the migration file does not exist.

- [ ] **Step 3: Write `backend/migrations/CC_0615_connect_referral_joined_on_claim.sql`**

`CREATE OR REPLACE FUNCTION public.claim_invite_code` from the deployed body, adding only the two-row insert described above. Keep `SECURITY DEFINER` and `SET search_path TO 'public'`, and keep every `connect.` reference qualified. Normalise the body's CRLF line endings to LF.

The header records: that it replaces a function in `public` rather than creating anything there; the deployed body it is based on; that `public.notifications` has **no reader in `backend/src` or `admin/src` today** and this writes history for the Phase 2 inbox deliberately; and that Civic Spaces note 12 §6 is the request this answers.

- [ ] **Step 4: Run the text guard to verify it passes**

Run: `npx vitest run src/lib/referralJoined.test.ts --root backend`
Expected: PASS, 5 tests.

- [ ] **Step 5: Write the failing database test**

Create `backend/src/lib/referralJoined.db.test.ts`, same opt-in and sandbox pattern as Task 1.

```ts
it('CONTROL: before the migration, claiming a user-created code writes no notification', async () => { /* expect 0 rows of type referral_joined */ });
it('after the migration, claiming a user-created code writes exactly two', async () => { /* expect 2 rows; one user_id = inviter, one = claimant; both type referral_joined */ });
it('each row names the other party, not itself', async () => { /* inviter's payload counterparty_id = claimant, and the reverse */ });
it('an admin code (created_by IS NULL) writes none', async () => { /* expect 0 rows — Review Focus 4 */ });
it('a claimant with no connected_profiles row still gets a notification', async () => { /* expect 2 rows, counterparty_name falls back — Review Focus 5 */ });
it('the claim still returns success, inviter_id and code_id', async () => { /* the return shape is unchanged */ });
```

- [ ] **Step 6: Run it and watch it fail**

Run: `INVITE_DB_TEST_URL=<url> npx vitest run src/lib/referralJoined.db.test.ts --root backend`
Expected: the control passes and cases 2–6 FAIL. 🔴 If case 2 passes before the file is applied, the sandbox is reading a database somebody already migrated — stop.

- [ ] **Step 7: Make it pass, then run it**

Run: `INVITE_DB_TEST_URL=<url> npx vitest run src/lib/referralJoined.db.test.ts --root backend`
Expected: PASS, 6 tests, 0 skipped.

- [ ] **Step 8: Dry-run, re-check the slot, commit**

Run: `node backend/scripts/dry-run-migration.mjs backend/migrations/CC_0615_connect_referral_joined_on_claim.sql`
Run: `npm run steward --prefix backend -- slot CC` → confirm `CC_0615` still reserved.

```bash
git commit -F <msg> -- backend/migrations/CC_0615_connect_referral_joined_on_claim.sql backend/src/lib/referralJoined.test.ts backend/src/lib/referralJoined.db.test.ts
```

---

## Task 3: The non-punitive admin suspend

**Files:**
- Modify: `backend/src/routes/admin.ts` — new route beside `/accounts/:userId/suspend` (line 338)
- Create: `backend/src/routes/admin.housekeepingSuspend.test.ts`
- Modify: `admin/src/pages/admin/AccountDetailPage.tsx:233` (action union) and `:966` (button row)

**Interfaces:**
- Consumes: `setAccountStanding(userId, standing)` and `logAdminAction(actorId, action, targetUserId, details?)` from `backend/src/lib/adminService.ts:54`. Does **not** consume `sanctionInvitee`.
- Produces: `POST /api/admin/accounts/:userId/suspend-housekeeping` → `200 {ok: true}`. Admin action string **`suspend_account_housekeeping`**, with `details: { punitive: false }`.

**Why a second route rather than a flag on the first.** The existing route's behaviour and its two test files stay untouched, and the admin UI builds its URL as `/admin/accounts/${userId}/${action}` (`AccountDetailPage.tsx:237`), so a new action string reaches it with no plumbing.

**What it must NOT do.** `connect.sanction_invitee` has four effects (spec §14.4): docks the inviter 0.25 — 1.00 after Task 1 — locks `slot_locked_until` for 60 days, suspends the inviter at zero, and writes a `public.notifications` row. The housekeeping route calls none of it.

- [ ] **Step 1: Write the failing route test**

Create `backend/src/routes/admin.housekeepingSuspend.test.ts`. Copy the mock block from `backend/src/routes/admin.selfSuspend.test.ts:14-37` verbatim — it already hoists `h.setStanding`, `h.log`, `h.sanction`, `h.clearLock`.

```ts
describe('POST /api/admin/accounts/:userId/suspend-housekeeping', () => {
  it('suspends the account', async () => { /* 200; h.setStanding called with (target, 'suspended') */ });
  it('does NOT sanction the inviter', async () => { /* expect(h.sanction).not.toHaveBeenCalled() */ });
  it('records the action as housekeeping, distinguishable from a punitive suspend', async () => { /* h.log called with (ACTOR, 'suspend_account_housekeeping', target, { punitive: false }) */ });
  it('refuses when the target is the actor, and nothing is written', async () => { /* 400; neither h.setStanding nor h.log called */ });
});
```

The fourth case is the same lockout guard the punitive route carries (`admin.ts:345`); a new suspend route without it reopens the one-click lockout that `admin.selfSuspend.test.ts` exists to prevent.

- [ ] **Step 2: Run it and watch it fail**

Run: `npx vitest run src/routes/admin.housekeepingSuspend.test.ts --root backend`
Expected: FAIL — 404 on every case, the route does not exist.

- [ ] **Step 3: Add the route in `backend/src/routes/admin.ts`**

`router.post('/accounts/:userId/suspend-housekeeping', …)`, placed directly after the existing suspend route so the two read together. Self-target guard first, then `setAccountStanding(userId, 'suspended')`, then `logAdminAction(actorId(req), 'suspend_account_housekeeping', userId, { punitive: false })`. No `sanctionInvitee` call and no `try/catch` around one. Same 500 handler shape as its neighbour.

A comment must say why it exists and what it deliberately omits, naming spec §14.11(a) and the four effects of `sanction_invitee`.

- [ ] **Step 4: Run the route test to verify it passes**

Run: `npx vitest run src/routes/admin.housekeepingSuspend.test.ts --root backend`
Expected: PASS, 4 tests.

- [ ] **Step 5: Add the button**

In `admin/src/pages/admin/AccountDetailPage.tsx:233`, widen the union to `'suspend' | 'suspend-housekeeping' | 'unsuspend' | 'demote'`. In the button row at `:966`, inside the `account.account_standing === 'active'` branch, add a second button beside "Suspend Account" reading **"Suspend (housekeeping)"**, calling `handleAction('suspend-housekeeping')`, styled as a secondary action rather than the red destructive one, with a `title` saying it does not charge the inviter.

- [ ] **Step 6: Typecheck and build the admin app**

Run: `npm run typecheck --prefix admin && npm run build --prefix admin`
Expected: both exit 0.

- [ ] **Step 7: Grep the built bundle**

🔴 Green tests and a build are not evidence the string shipped — a fix has been tree-shaken out of this repo before.

Run: `grep -c "suspend-housekeeping" admin/dist/assets/index-*.js`
Expected: at least 1.

- [ ] **Step 8: Run the full unit suite, then commit**

Run: `npm run test:unit --prefix backend`
Expected: no file failing that was not failing at the branch point.

```bash
git commit -F <msg> -- backend/src/routes/admin.ts backend/src/routes/admin.housekeepingSuspend.test.ts admin/src/pages/admin/AccountDetailPage.tsx
```

---

## After the last task

1. **Do not apply `CC_0614` or `CC_0615`.** Both are hand-applied by the operator after merge. Say so in the PR body, and list both slot numbers there.
2. **Tell the operator what changes the moment `CC_0614` applies:** a sanction costs 1.00 instead of 0.25, so ten sanctioned invitees auto-suspends an inviter instead of forty. All 14 accounts sit at 10.00, so nobody moves closer to suspension on apply day.
3. **One item is owed to Civic Spaces** and is not ours: their `referral_graduated` copy says "your slot is free", which the release-at-claim ruling (§15.2) makes false. It does not block this plan.
