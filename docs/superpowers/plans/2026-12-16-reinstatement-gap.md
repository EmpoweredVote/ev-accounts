# Reinstatement Gap Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A reinstated member comes back with usable tolerance, and an automatic suspension leaves an audit row and a correct Civic Spaces mirror.

**Architecture:** `connect.sanction_invitee` keeps the authoritative writes — the tolerance dock and the auto-suspension — inside one transaction, and gains the audit row it never wrote. It stops being silent: it returns the inviter it charged, their new tolerance, and whether it suspended them. The Node caller uses that return to refresh the Civic Spaces display mirror, which is the one thing SQL must not do because the mirror runs on a separate pool by design. `/unsuspend` restores tolerance and standing in a single statement, so the two can never disagree.

**Tech Stack:** Postgres (Supabase), Node 20, Express, TypeScript (strict), vitest, supertest.

**Spec:** `docs/superpowers/specs/2026-12-14-invite-keys-design.md` — §14.2 (the three-state ladder), §14.4 (suspension's complete consequence set), §15.3 (the 0–10 scale). The spec settles what happens to *keys* on reinstatement and is silent on the *tolerance rating*; this plan closes that silence and marks the one value it cannot choose.

---

## ✅ DECIDED 2026-12-16 — there is no `REINSTATE_TOLERANCE` constant

The operator set the alpha restoration model. It replaces the constant this plan was blocked on: **the admin supplies the amount and must supply the reasoning.** Three routes back, and only one of them is in this plan.

| # | Route | Rate / value | Where it is built |
|---|---|---|---|
| 1 | A clean month — no upheld sanction — restores tolerance | **+1.00 per month** | A monthly job. **Not this plan** — see "Deferred" below. |
| 2 | An admin restores manually, with a recorded reason | **operator-supplied, reason required** | **Task 3 of this plan.** |
| 3 | At or below 1.00 ("low"), the restore rate halves | **+0.50 per month** | Arithmetic inside route 1's job. **Not this plan.** |

**What this changes in Task 3:** `/unsuspend` stops being a button that restores a constant. It takes two required inputs — the new tolerance and a free-text reason — and refuses without either. The reason lands in `admin_audit_log.details`, which already exists. No constant is added to `inviteQuotaService.ts`, and the `toleranceScale.test.ts` constant-parity rule therefore does not apply to this work.

### 🔴 STILL OPEN — the posting floor, and it is not a small edit

> *"You cannot post if your rating is below 1."*

This is a **fourth state** the ladder in spec §14.2 does not have: not suspended (keys survive), but unable to write. It is unreachable today — tolerance moves in whole 1.00 steps from 10.00, so nobody can land between 0 and 1 — but **route 3 creates fractions**: a member restoring at +0.50 sits at 0.50, where they are not suspended and cannot post.

Building it means editing `connect.caller_may_write()`, whose predicate is today `account_standing <> 'active'` and nothing else. That function is the single gate for every Civic Spaces write. Its header records two holes closed on 2026-12-11 and a normalisation bug on 2026-12-12, and it is covered by named gates A–I plus control 13. **It is not a casual edit and it is not in this plan.**

Two shapes, for the operator:

- **(a) Move suspension to `< 1.00`.** Keeps three states. ⛔ Not recommended: suspension *takes invite keys* (§14.2), so a half-point dip would confiscate them.
- **(b) A new muted / read-only state between 0 and 1.** Correct, and it needs its own gate branch, its own mirror value, and its own member-facing sentence. Recommended, sequenced after the moderation fix below.

### 🔴🔴 FOUND WHILE CHECKING — the Civic Spaces Suspend button does not suspend anyone

Measured on production 2026-12-16, and it outranks this plan.

`civic_spaces.mod_action`'s `suspend` branch writes:

```sql
UPDATE civic_spaces.connected_profiles SET account_standing = 'suspended' WHERE user_id = …
```

That is the **display mirror**. Enforcement reads `connect.connected_profiles` through `connect.caller_may_write()`. The only trigger on the mirror is `trg_connected_profiles_updated_at`, an `updated_at` setter. **Nothing propagates the mirror back to `connect`,** so a moderator-suspended member keeps full write access.

🟢 **Not reachable today:** `civic_spaces.moderators` holds **0 rows**, `civic_spaces.flags` **0**, `civic_spaces.action_log` **0**. `mod_action` raises `forbidden` unless the caller is a moderator, so the button cannot be pressed. It goes live the day the first moderator is seated.

### Deferred out of this plan, with reasons

- **Route 1 (the monthly clock)** needs two things that do not exist: a timestamp to count a clean month from — `connect.connected_profiles` has **no `last_sanctioned_at`**, and `updated_at` cannot stand in because any profile write moves it — and a scheduled job. The job has a home (`backend/src/jobs/registry.ts`, name → function; the schedule itself is a PR to **ev-infra**, never a dashboard edit). Task 1 of this plan is the right place to *start writing* the timestamp, since it is already replacing `sanction_invitee`.
- **"Downvoted by others" has no signal, and the name matters.** Downvotes are a written v2.0 anti-feature in `C:\Civic Spaces\.planning\milestones\v2.0-REQUIREMENTS.md` — *"Documented harm to civic discourse quality"* — beside public reaction counts. The nearest real signal is a **flag upheld by a moderator** (`mod_action` = `remove` / `warn` / `suspend`, as against `dismiss`). Route 1 should read *upheld sanctions*, not raw flags: a raw-flag clock lets a group freeze someone's recovery by flagging in bad faith, which is the same harassment vector that kept DMs out of v1.

## Global Constraints

- **`mcp__supabase-local` and the Supabase MCP are PRODUCTION.** There is no staging database.
- **Migration numbers come from the allocator only:** `npm run steward --prefix backend -- slot CC --purpose "..."`. 🔴 Claim as `chris@empowered.vote`, never a model name — the `migration reservations` CI job compares `claimed_by` to the commit's `%ae`. Re-check the slot before COMMIT and again before PUSH.
- **One migration per file. Never concatenate.**
- **A migration that overwrites a value records the old value in its own header.**
- **Apply by hand** — the `db migration` workflow is inert. `backend/scripts/dry-run-migration.mjs` first, then `apply-migration-file.mjs`, as `postgres` through the MCP for DDL.
- **Verify on row counts read from a separate connection**, never on a tool's success message. A gate run inside the migration's own transaction proves less.
- **No git operations in `C:/EV-Accounts`.** Create a worktree: `git worktree add -b fix/reinstatement-gap C:/ev-accounts-reinstatement origin/master`, `npm ci` in its `backend/`, and copy `backend/.env` in byte-identically. This plan file is currently untracked in the main checkout — copy it into the worktree and commit it there as Task 0.
- **The scale is 0–10.** `connect.connected_profiles.tolerance_rating` is `numeric(4,2) DEFAULT 10.00`. One sanction costs `-1.00` since `CC_0614`.
- 🔴 **`src/lib/toleranceScale.test.ts` parses constants out of both `inviteQuotaService.ts` and the migration and fails if they differ.** Any constant added in one must be added to the other.

### 🟢 RE-CHECKED 2026-12-27 — every number below still holds, and the plan is still needed

Eleven days passed between writing this plan and starting it. `origin/master` moved **481
commits**, all of them Chris Andrews' stance-research programme; **none touched this area.**
Re-measured on production 2026-12-27 against the 2026-12-16 figures:

| Measurement | 2026-12-16 | 2026-12-27 |
|---|---|---|
| `connect.connected_profiles` rows | 14 | **14** |
| active / non-active | 12 / 2 | **12 / 2** |
| `min(tolerance_rating)` | 10.00 | **10.00** |
| rows below 10.00 | 0 | **0** |
| `civic_spaces.connected_profiles` (mirror) | 6 | **6** |
| `public.notifications` | 0 | **0** |
| `civic_spaces.moderators` / `flags` / `action_log` | 0 / 0 / 0 | **0 / 0 / 0** |
| `connect.connected_profiles.last_sanctioned_at` | absent | **absent** |

Code, re-read on `origin/master` at `91d57962db`:

- `/unsuspend` (`backend/src/routes/admin.ts:416`) still calls `setAccountStanding(userId,
  'active')`, `logAdminAction`, and `clearSlotLock`. **It still restores no tolerance.**
- `connect.sanction_invitee(uuid, numeric)` still writes **no `admin_audit_log` row** and
  **no mirror row** (read from `pg_get_functiondef` on production).
- The spec and every file in the File Structure table are unchanged since `9f204cfcd`
  (Phase 1a), which this plan was already written against.

So the gap is intact and still latent: nobody is below full tolerance, so no real member is
waiting on it.

**Unchanged too: the moderation defect's other half.** `civic_spaces.mod_action` still does
not call `connect.suspend_member`, which `CC_0620` created and which has been live on
production since 2026-12-17. Civic Spaces has made 8 commits since the note was written and
none of them touch `supabase/migrations/` or moderation. The note at
`C:\Civic Spaces\docs\ACCOUNTS-TEAM-NOTE-your-suspend-button-writes-the-mirror-and-suspends-nobody-2026-12-16.md`
is **still untracked in that repo**, so the team has most likely never seen it. Still
unreachable — `civic_spaces.moderators` holds 0 rows — but still unfixed.

## Measured starting state (production, 2026-12-16 — re-measure before applying)

- 14 rows in `connect.connected_profiles`; **minimum `tolerance_rating` is 10.00** and nobody is at or below zero. The defect is latent, not live.
- 2 accounts are `suspended` in `connect`; both are developer test accounts.
- `public.notifications` holds **0 rows** — `sanction_invitee` has never fired in production.
- `civic_spaces.connected_profiles` mirrors **6 of the 14**; both suspended accounts are outside the mirror, one because its directory row was deleted by hand on 2026-12-14. The mirror is a **display cache, not an enforcement path**: Civic Spaces RLS reads `connect` live through `connect.caller_may_write()` (`CC_0613`). A stale mirror shows a bare `42501` instead of a sentence; it never grants access.
  - ⚠ **Corrected 2026-12-16:** that holds for the `connect` → mirror direction only. There is a **second writer going the other way** — `civic_spaces.mod_action` writes the mirror as though it were authoritative, and nothing carries it back. See the moderation finding above. So "the mirror never grants access" is true; "the mirror cannot *withhold* access a moderator intended" is the defect.
- `connect.sanction_invitee(uuid,numeric)` is executable by **`ev_api` and `postgres` only**. No other SQL function references it and no trigger uses it. Its single caller is `backend/src/routes/admin.ts:354`.

## Review Focus

Five conditions the spec implies and no existing test exercises. Each has its test pinned to the task that owns the code.

1. **Reinstating an account that was never suspended** must not raise a healthy member's tolerance — that would erase sanction history through the reinstate button. (Task 3)
2. **Sanctioning an invitee who has no inviter** (`invite_chains` miss) must charge nobody and suspend nobody. The function already returns early; nothing pins it. (Task 1)
3. **A NULL `tolerance_rating`** must not read as zero and suspend someone. `COALESCE(…, 10.00)` exists in the dock; the restore path needs its own answer. (Task 3)
4. **Reinstating a user id with no `connect` profile** must not report success for a row it did not write. (Task 3)
5. **Sanctioning an already-suspended inviter** must stay idempotent: no second audit row claiming a fresh suspension. (Task 2)

---

## File Structure

| File | Responsibility |
|---|---|
| `backend/migrations/CC_XXXX_sanction_returns_and_audits.sql` | Create: replaces `connect.sanction_invitee`. New signature, audit row, returns its outcome. |
| `backend/src/lib/inviteQuotaService.ts` | Modify: `sanctionInvitee` returns the outcome; add `reinstateAccount(userId, newTolerance, reason)`. |
| `admin/src/pages/admin/AccountDetailPage.tsx` | Modify: unsuspend becomes a small form — a tolerance amount and a required reason — and the suspend-confirmation copy at :984 stops saying unsuspend reverses nothing. |
| `backend/src/routes/admin.ts` | Modify: `/suspend` mirrors after an auto-suspension; `/unsuspend` restores tolerance. |
| `backend/src/lib/toleranceScale.test.ts` | Modify: pin the new constant across file and migration. |
| `backend/src/routes/admin.reinstatement.test.ts` | Create: route behaviour, fully mocked. |
| `backend/src/lib/reinstatement.db.test.ts` | Create: opt-in DB proof with a positive control. |

---

### Task 0: Worktree and plan commit

**Files:**
- Create: `docs/superpowers/plans/2026-12-16-reinstatement-gap.md` (copy of this file)

- [ ] **Step 1: Create the worktree from a fetched master**

```bash
git -C C:/EV-Accounts fetch origin --prune
git -C C:/EV-Accounts worktree add -b fix/reinstatement-gap C:/ev-accounts-reinstatement origin/master
cd C:/ev-accounts-reinstatement/backend && npm ci
```

- [ ] **Step 2: Copy `backend/.env` in and byte-compare it**

Run: `cmp C:/EV-Accounts/backend/.env C:/ev-accounts-reinstatement/backend/.env`
Expected: no output (identical). A worktree without it makes the suite look cleaner than it is.

- [ ] **Step 3: Copy this plan in and commit it**

```bash
git -C C:/ev-accounts-reinstatement add docs/superpowers/plans/2026-12-16-reinstatement-gap.md
git -C C:/ev-accounts-reinstatement commit -F msg -- docs/superpowers/plans/2026-12-16-reinstatement-gap.md
```

---

### Task 1: The function returns its outcome and writes its own audit row

**Files:**
- Create: `backend/migrations/CC_XXXX_sanction_returns_and_audits.sql`
- Test: `backend/src/lib/reinstatement.db.test.ts` (Task 4 proves it against a real database; this task's gates prove it at apply time)

**Interfaces:**
- Produces: `connect.sanction_invitee(p_invitee_id uuid, p_tr_delta numeric, p_actor_id uuid) RETURNS TABLE(inviter_id uuid, new_tolerance numeric, auto_suspended boolean)`

🔴 **The return type changes, so this is `DROP FUNCTION` + `CREATE`, not `CREATE OR REPLACE`.** `DROP` takes the EXECUTE grants with it. The migration must re-`GRANT EXECUTE ... TO ev_api` and the post-verify must read the grant back with `has_function_privilege`. A `REVOKE`/`GRANT` that did nothing does not error.

🔴 **All three parameters are required — no defaults.** The existing `p_tr_delta DEFAULT -1.00` was never the live value (the Node caller always passes it explicitly), so a default is a second number that can silently disagree with the one that is charged.

**What changes inside the body, and what must not:**

- **Keep** the early return when `invite_chains` has no row or a NULL `inviter_id` — but 🔴 **write it as `RETURN QUERY SELECT NULL::uuid, NULL::numeric, false; RETURN;`, not a bare `RETURN`.** A `RETURNS TABLE` function that falls out on a bare `RETURN` yields **zero rows**, so the Node caller's `rows[0]` would be `undefined` and `autoSuspended` would read as `undefined` rather than `false`. Task 2's "suspends nobody when the invitee has no inviter" test is what catches this; make the function satisfy it rather than making the caller defensive.
- **Keep** the slot lock, the clamped dock `LEAST(10.00, GREATEST(0.00, COALESCE(tolerance_rating, 10.00) + COALESCE(p_tr_delta, -1.00)))`, and the `public.notifications` insert unchanged. The `COALESCE` on the delta is load-bearing: `GREATEST` ignores NULL arguments, so a NULL delta would zero the rating and suspend outright.
- **Keep** the auto-suspension `IF v_new_tr <= 0.00` **in SQL**, so it cannot separate from the dock that caused it.
- **Add**, inside that same `IF`, an insert into `public.admin_audit_log` with `actor_id = p_actor_id`, `action = 'auto_suspend_tolerance_exhausted'`, `target_user_id = v_inviter_id`, and `details` carrying `invitee_id`, `tr_delta` and `new_tolerance`. 🔴 `actor_id` is `NOT NULL` with an FK to `public.users(id)`, which is why the actor is a parameter and not a synthetic system id.
- **Add**, before anything else, `IF p_actor_id IS NULL THEN RAISE EXCEPTION ...`. An unattributable suspension is the defect being fixed.
- **Add** the `auto_suspended` flag to the return so Node knows whether to refresh the mirror.
- **Add** `ALTER TABLE connect.connected_profiles ADD COLUMN last_sanctioned_at timestamptz`, and set it to `now()` in the same `UPDATE` that docks the rating.

🟡 **That column is built ahead of its consumer, and here is the argument for it.** Route 1 of the restoration model — a clean month restores +1.00 — needs a timestamp to count the month from, and `connect.connected_profiles` has none. `updated_at` cannot stand in: any profile write moves it, so a member who changes their display name would appear freshly sanctioned. The column is one `ADD COLUMN` and one assignment inside an `UPDATE` this task is already rewriting; adding it later means a second migration against the same function. The deciding point is that it **cannot be backfilled** — `public.notifications` holds 0 rows, so no sanction has ever fired and nothing is lost today, but every sanction between now and route 1's build would leave no record to count from. ⚠ A new column on an existing table changes no grants and needs no RLS work here; `connect` has no `ALTER DEFAULT PRIVILEGES` trap of the kind `essentials` carries. If the operator would rather not build ahead, drop this bullet — nothing else in this plan reads the column.

- [ ] **Step 1: Claim the slot**

Run: `npm run steward --prefix backend -- slot CC --purpose "sanction_invitee returns its outcome and audits its auto-suspension"`
🔴 Claim as `chris@empowered.vote`.

- [ ] **Step 2: Write the migration with gates A and B**

Gate A records the pre-image: the deployed function's return type and the current `admin_audit_log` count for the action. Gate B asserts, after the replacement, that `to_regprocedure('connect.sanction_invitee(uuid,numeric,uuid)')` resolves, that the two-argument form no longer does, and that `has_function_privilege('ev_api', …, 'EXECUTE')` is true.

- [ ] **Step 3: Dry run**

Run: `node scripts/dry-run-migration.mjs migrations/CC_XXXX_sanction_returns_and_audits.sql`
Expected: every gate prints ok, then ROLLBACK.

- [ ] **Step 4: Do not apply yet**

Applying before Task 2 merges leaves the live two-argument call site broken. Task 2's code and this migration land together. ⚠ Re-measure the pre-image immediately before the real apply — an intervening apply stales it.

- [ ] **Step 5: Commit**

---

### Task 2: Node reads the outcome, and refreshes the mirror on an auto-suspension

**Files:**
- Modify: `backend/src/lib/inviteQuotaService.ts:290-295`
- Modify: `backend/src/routes/admin.ts:338-365`
- Test: `backend/src/routes/admin.reinstatement.test.ts`

**Interfaces:**
- Consumes: Task 1's three-argument function.
- Produces: `sanctionInvitee(inviteeId: string, actorId: string, trDelta?: number): Promise<{ inviterId: string | null; newTolerance: number | null; autoSuspended: boolean }>`

The route already treats `sanctionInvitee` as non-blocking inside a `try/catch`; keep that. When `autoSuspended` is true it must additionally call `mirrorAccountStanding(inviterId, 'suspended')` through the same dynamic-import pattern `setAccountStanding` uses, and for the same reason: the mirror runs on the `civic_spaces_app` pool, which is the far side of PRIVACY-ARCHITECTURE property A, and a static import drags that pool into every test that touches the admin module.

- [ ] **Step 1: Write the failing tests**

```ts
it('passes the acting admin through to the sanction', async () => {
  h.sanction.mockResolvedValue({ inviterId: 'inv-1', newTolerance: 4, autoSuspended: false });
  await request(app).post('/api/admin/accounts/u-1/suspend').expect(200);
  expect(h.sanction).toHaveBeenCalledWith('u-1', ACTOR);
});

it('refreshes the Civic Spaces mirror when the inviter is auto-suspended', async () => {
  h.sanction.mockResolvedValue({ inviterId: 'inv-1', newTolerance: 0, autoSuspended: true });
  await request(app).post('/api/admin/accounts/u-1/suspend').expect(200);
  expect(h.mirror).toHaveBeenCalledWith('inv-1', 'suspended');
});

it('does not touch the mirror when no auto-suspension happened', async () => {
  h.sanction.mockResolvedValue({ inviterId: 'inv-1', newTolerance: 4, autoSuspended: false });
  await request(app).post('/api/admin/accounts/u-1/suspend').expect(200);
  expect(h.mirror).not.toHaveBeenCalled();
});

it('still returns 200 when the mirror refresh throws', async () => {
  h.sanction.mockResolvedValue({ inviterId: 'inv-1', newTolerance: 0, autoSuspended: true });
  h.mirror.mockRejectedValue(new Error('pool down'));
  await request(app).post('/api/admin/accounts/u-1/suspend').expect(200);
});

// Review Focus 2
it('suspends nobody when the invitee has no inviter', async () => {
  h.sanction.mockResolvedValue({ inviterId: null, newTolerance: null, autoSuspended: false });
  await request(app).post('/api/admin/accounts/u-1/suspend').expect(200);
  expect(h.mirror).not.toHaveBeenCalled();
});

// Review Focus 5
it('writes no second audit row for an already-suspended inviter', async () => {
  h.sanction.mockResolvedValue({ inviterId: 'inv-1', newTolerance: 0, autoSuspended: false });
  await request(app).post('/api/admin/accounts/u-1/suspend').expect(200);
  expect(h.log).toHaveBeenCalledTimes(1); // the invitee's own suspend_account, nothing more
});
```

Mock shape: copy the hoisted-mock block from `src/routes/admin.housekeepingSuspend.test.ts:14-40` and add `h.mirror` with a `vi.mock` of `../civic_spaces/services/accountStandingMirror.js`.

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run src/routes/admin.reinstatement.test.ts`
Expected: FAIL — `sanction` is called with one argument, `mirror` never.

- [ ] **Step 3: Implement**

Change `sanctionInvitee` to `SELECT * FROM connect.sanction_invitee($1, $2, $3)` and map `rows[0]` to the documented object. Update the route's call and add the conditional mirror refresh in its own `try/catch`.

- [ ] **Step 4: Run them and watch them pass**

Run: `npx vitest run src/routes/admin.reinstatement.test.ts src/routes/admin.housekeepingSuspend.test.ts src/routes/admin.selfSuspend.test.ts`
Expected: PASS — including the two existing suspend suites, which must not regress.

- [ ] **Step 5: Commit**

---

### Task 3: Reinstatement restores tolerance in one statement, on an amount and a reason the admin supplies

**Files:**
- Modify: `backend/src/lib/inviteQuotaService.ts`
- Modify: `backend/src/routes/admin.ts:416-433`
- Modify: `backend/src/routes/admin.selfSuspend.test.ts:78` — **expected breakage, not a regression**
- Modify: `admin/src/pages/admin/AccountDetailPage.tsx:984` — **copy that this fix makes false**
- Test: `backend/src/routes/admin.reinstatement.test.ts`

🔴 **Two things outside this task's own files break the moment it lands. Both are intended; neither is optional.**

1. `admin.selfSuspend.test.ts:78` asserts `expect(h.setStanding).toHaveBeenCalledWith(ACTOR, 'active')`. Replacing that call with `reinstateAccount` fails it. Update the assertion to `h.reinstate`. 🔴 Keep the test's *point* intact — its comment says it is a scope control proving unsuspend is deliberately unguarded and cannot lock anyone out. Change what it watches, never what it claims.
2. `AccountDetailPage.tsx:984` tells the operator, in the suspend confirmation, that *"POST /unsuspend reverses none of that."* After this task that sentence is **false** — unsuspend will restore tolerance. Correct it to say what unsuspend now does and does not reverse: it restores tolerance and clears the slot lock; it does not refund banked keys or back-pay missed grants (§14.4). ⚠ This is the same confirmation dialog the queue notes **has never been looked at rendered**. Look at it while you are in there.

**Interfaces:**
- Produces: `reinstateAccount(userId: string, newTolerance: number, reason: string): Promise<boolean>` — true when a row was updated.

🔴 **No constant is added.** Route 2 of the restoration model makes the amount an operator input, not a policy number baked into the code. `inviteQuotaService.ts` gains no new exported number, and the `toleranceScale.test.ts` constant-parity guard is therefore untouched by this task.

**The route validates before it writes, and refuses rather than guesses:**

| Input | Rule | On failure |
|---|---|---|
| `newTolerance` | required; a number; `0.00 <= n <= 10.00` | `400`, no write |
| `reason` | required; non-blank after `trim()` | `400`, no write |

The reason is the paper trail. It goes into `admin_audit_log.details` alongside the amount, through the existing `logAdminAction` call — that table already carries `details`, so no migration is needed for it. ⚠ `admin_audit_log.actor_id` is `uuid NOT NULL` with an FK to `public.users(id)`: the acting admin's real id, never a synthetic one.

🔴 **One statement, both columns:**

```sql
UPDATE connect.connected_profiles
SET    account_standing = 'active',
       tolerance_rating = CASE WHEN account_standing = 'suspended'
                               THEN GREATEST(COALESCE(tolerance_rating, 0.00), $2)
                               ELSE tolerance_rating END
WHERE  user_id = $1
  AND  account_standing <> 'active'
```

— returning the row count.

Four decisions are carried by that one statement:

- `GREATEST(…)` means reinstatement **raises** tolerance and never lowers it, so running it on a healthy member cannot erase their sanction history (Review Focus 1).
- `COALESCE(…, 0.00)` pins the NULL case to the floor rather than letting NULL swallow the comparison (Review Focus 3).
- `WHERE account_standing <> 'active'` makes it a no-op on anyone already active, and the returned count is how the route knows (Review Focus 1 and 4).
- 🔴 **The `CASE` is why the `WHERE` says `<> 'active'` and not `= 'suspended'`.** Standing is a **three-state ladder** (§14.2): `active`, `suspended`, `quarantined`. Today `/unsuspend` lifts a quarantined member too, because it sets `'active'` unconditionally. Narrowing the `WHERE` to `= 'suspended'` would silently remove that, stranding anyone quarantined with no route back. The `CASE` keeps quarantine liftable while restoring tolerance **only** for a suspension — quarantine pauses and never docks, so there is nothing to restore. ⚠ Nothing writes `quarantined` today; build the rule anyway, or the first use of that state is a silent wrong answer.

The route replaces its `setAccountStanding(userId, 'active')` call with `reinstateAccount`, keeps `logAdminAction` and the best-effort `clearSlotLock`, and must still refresh the mirror — `reinstateAccount` does its own write, so it carries the same dynamic-import mirror call `setAccountStanding` has.

- [ ] **Step 1: Write the failing tests**

```ts
it('restores tolerance and standing together on the amount the admin supplied', async () => {
  await request(app)
    .post('/api/admin/accounts/u-1/unsuspend')
    .send({ newTolerance: 3, reason: 'appeal upheld — first offence' })
    .expect(200);
  expect(h.reinstate).toHaveBeenCalledWith('u-1', 3, 'appeal upheld — first offence');
});

// The paper trail is required, not optional
it('refuses a reinstatement with no reason and writes nothing', async () => {
  const res = await request(app)
    .post('/api/admin/accounts/u-1/unsuspend')
    .send({ newTolerance: 3, reason: '   ' });
  expect(res.status).toBe(400);
  expect(h.reinstate).not.toHaveBeenCalled();
});

it('records the reason and the amount in the audit row', async () => {
  h.reinstate.mockResolvedValue(true);
  await request(app)
    .post('/api/admin/accounts/u-1/unsuspend')
    .send({ newTolerance: 3, reason: 'appeal upheld' })
    .expect(200);
  expect(h.logAdminAction).toHaveBeenCalledWith(
    expect.objectContaining({ details: expect.objectContaining({ newTolerance: 3, reason: 'appeal upheld' }) }),
  );
});

it.each([[-1], [10.5], ['x'], [null]])('refuses an out-of-range amount: %s', async (v) => {
  const res = await request(app)
    .post('/api/admin/accounts/u-1/unsuspend')
    .send({ newTolerance: v, reason: 'appeal upheld' });
  expect(res.status).toBe(400);
  expect(h.reinstate).not.toHaveBeenCalled();
});

// Review Focus 4
it('reports no change when the account has no connect profile', async () => {
  h.reinstate.mockResolvedValue(false);
  const res = await request(app).post('/api/admin/accounts/u-1/unsuspend');
  expect(res.body).toEqual({ ok: true, changed: false });
});

// Review Focus 1 — the three-state ladder stays liftable
it('lifts a quarantined member without touching their tolerance', async () => {
  h.reinstate.mockResolvedValue(true);
  await request(app).post('/api/admin/accounts/u-1/unsuspend').expect(200);
  expect(h.mirror).toHaveBeenCalledWith('u-1', 'active');
});

it('refreshes the mirror on a real reinstatement', async () => {
  h.reinstate.mockResolvedValue(true);
  await request(app).post('/api/admin/accounts/u-1/unsuspend').expect(200);
  expect(h.mirror).toHaveBeenCalledWith('u-1', 'active');
});
```

- [ ] **Step 2: Run them and watch them fail**

Run: `npx vitest run src/routes/admin.reinstatement.test.ts`
Expected: FAIL — `reinstateAccount` is not exported.

- [ ] **Step 3: Implement**

- [ ] **Step 4: Run them and watch them pass**

Run: `npx vitest run src/routes/admin.reinstatement.test.ts`
Expected: PASS

- [ ] **Step 5: Run the admin suite and confirm the two expected breakages are the only ones**

Run: `npx vitest run src/routes/admin`
Expected: `admin.selfSuspend.test.ts` fails on the `setStanding` assertion and nothing else does. Fix that one assertion, then re-run to green.

- [ ] **Step 6: Commit**

---

### Task 4: Prove it against a real database, with a control that fails first

**Files:**
- Create: `backend/src/lib/reinstatement.db.test.ts`

Follow the house pattern in `src/lib/toleranceScale.db.test.ts` exactly: opt-in on `INVITE_DB_TEST_URL`, one outer transaction that always ends in `ROLLBACK`, a savepoint per case, a `lock_timeout`, and **no user or profile creation** — `connect.connected_profiles.user_id` is an FK to `public.users(id)` to `auth.users(id)`, so a self-contained fixture would mean inserting into an auth table on production. Read existing members and write only the columns this feature owns.

🔴 **The positive control runs before the migration is applied in-transaction and must FAIL on the fixed code.** Case 1 calls the deployed two-argument function and asserts the old silent behaviour: tolerance driven to 0.00, standing `suspended`, and **zero** `admin_audit_log` rows for `auto_suspend_tolerance_exhausted`. If case 1 ever passes after the migration, the database already has it and every later case is proving nothing.

- [ ] **Step 1: Write case 1, the control, and watch it pass against the unfixed database**

Expected: PASS, reporting 0 audit rows — this is the defect, observed.

- [ ] **Step 2: Apply the migration inside the transaction, then assert the new signature resolves before asserting behaviour**

So that "the file did not apply" can never read as "the fix is wrong".

- [ ] **Step 3: Write the behaviour cases**

One: a sanction that crosses zero writes exactly one audit row with the passed actor and suspends. Two: reinstatement lifts tolerance to the amount passed in and standing to `active` in one statement. Three — **the regression that names the whole plan** — reinstate, then sanction again, and assert the member is **not** immediately re-suspended.

- [ ] **Step 4: Run the file**

Run: `INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/reinstatement.db.test.ts`
Expected: PASS, ending in ROLLBACK. ▶ Run deliberately, once, never during a release.

- [ ] **Step 5: Commit**

---

### Task 5: Apply, verify, open the PR

- [ ] **Step 1: Re-measure the pre-image** — an intervening apply stales it.
- [ ] **Step 2: Re-check the migration slot** before commit and again before push.
- [ ] **Step 3: Apply** with `apply-migration-file.mjs` as `postgres`.
- [ ] **Step 4: Verify from a separate connection** — not from the apply tool's output. Read back: the three-argument signature resolves, the two-argument one does not, `ev_api` holds EXECUTE, and all 14 profiles still carry their expected `tolerance_rating`.
- [ ] **Step 5: Push and open the PR.** 🔴 Check CI after pushing — a SKIPPED job is not a PASSING one, and live-DB jobs never run on PRs. ⚠ `backend/src/**` is **not** in Render's `ignoredPaths`, so merging this **will** fire a deploy of `ev-accounts-api`. This one ships real code, so that is wanted — but watch it reach `live` and smoke-test on content.

---

## Notes carried out of the investigation

- **The stale mirror is a display defect, not a security hole.** Civic Spaces RLS reads `connect` live through `connect.caller_may_write()`. A suspended member is stopped whether or not the mirror caught up; they see a bare `42501` instead of a sentence. Do not describe this fix as closing an access hole.
- **In-app notifications are Phase 2, deliberately.** Spec §14.7: `public.notifications` is written by SQL but no screen reads it and there is no inbox UI in `app/`. This plan adds no notification surface.
- **The suspend button now has five effects**, counting this plan's audit row. §14.4 warned not to add a fifth without saying so out loud. This is that notice.
