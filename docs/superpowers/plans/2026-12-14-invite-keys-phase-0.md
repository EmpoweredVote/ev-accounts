# Earned Invite Keys — Phase 0 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the admin Referrals tab's "Generate Invite Code" button actually mint a code, carry the label the member typed, and say what went wrong when it cannot.

**Architecture:** Move invite-code minting and the quota decision out of the broken
`connect.generate_invite_code_if_allowed` SQL function and into
`backend/src/lib/inviteQuotaService.ts`, keeping the function's exact external contract
(`{ ok, code, error, active_count, cap }`) so the route and the admin app need no reshaping. Minting
uses the already-written, already-correct `generateInviteCode()` (`crypto.randomBytes`, unbiased
32-character alphabet) instead of SQL's `random()`. The database keeps only what must not race: a
transaction holding `pg_advisory_xact_lock` while the cap is read and the code inserted.

**Tech Stack:** TypeScript (strict), Express, `pg` via `lib/db.ts`'s session pooler, Zod, Vitest +
Supertest, React + Vite (admin app).

**Spec:** [`docs/superpowers/specs/2026-12-14-invite-keys-design.md`](../specs/2026-12-14-invite-keys-design.md) — Phase 0 only. Phases 1–3 are out of scope here.

## Global Constraints

- **Phase 0 changes no caps and no thresholds.** The level ladder stays exactly as
  `connect.get_invite_cap_for_level` defines it: `≤1 → 0`, `≤5 → 3`, `≤10 → 5`, `≤20 → 10`, else `15`.
- **`invite_cap_override` semantics are unchanged in Phase 0:** `-1` = unlimited, positive = taken as
  `GREATEST(level_cap, override)`, `NULL` = level cap only.
- **The unlimited sentinel surfaces as the integer `2147483647`**, because `admin/src/pages/ProfilePage.tsx`
  renders "Unlimited" on `cap >= 2147483647`. Do not change it to `Infinity` — it is JSON.
- **Error `code` strings are append-only.** `backend/src/middleware/tierGuards.ts` carries the rule:
  "Add a code here, never change one: a front end that maps `CONNECTED_REQUIRED` to a message falls back
  to 'something went wrong' the moment the string moves." Existing codes in this family —
  `NOT_CONNECTED`, `CAP_REACHED`, `RATE_LIMIT_EXCEEDED`, `CONNECTED_REQUIRED`, `CONNECTED_UNVERIFIED`,
  `INTERNAL_ERROR` — keep their exact spelling.
- ⚠ **`code` means two different things in this route's responses, and that is pre-existing.** A 201 body
  is `{ code: 'ABCD-1234' }` — the invite code itself. An error body is `{ code: 'CAP_REACHED' }` — the
  error identifier. The admin app depends on both readings. **Do not tidy this in Phase 0**; renaming
  either breaks a live screen. Note it and move on.
- **No new migration.** `connect.generate_invite_code_if_allowed` is left in place, unused, and dropped
  in Phase 3. Nothing in Phase 0 writes DDL.
- **No `supabaseAdmin` in `src/routes/`** — an architecture test enforces it. Service-layer work stays in
  `src/lib/`.
- **`pool` already sets `search_path` to `"$user", public, extensions`** (`lib/db.ts`), which is why Node
  can reach what the broken SQL function could not. Do not add `SET search_path` to any new query.

## Review Focus

Five inputs Phase 0 will meet that the spec does not spell out. Each has a test in the task that owns
the code.

1. **A label longer than the admin app's 50-character `maxLength`.** `invite_codes.label` is unbounded
   `text` and the route does not validate it, so any API caller can store an essay. Expect a 422, not a
   stored essay. — Task 2.
2. ~~**Two generate requests at once from two tabs.** Without the advisory lock both read the same
   `active_count` and both pass a cap check that only one should. Expect exactly one code when the cap
   allows one.~~ — Task 1.

   🔴 **WITHDRAWN AFTER THE PHASE 0 REVIEW. This item was wrong, and Phase 0 does not meet it.**
   `active_count` counts *claimed* invitees via `connect.invite_chains`; minting writes an
   *unclaimed* `invite_codes` row and does not move that number. So the advisory lock serialises
   the two requests correctly and both still pass — the lock guards a count minting cannot change.
   The cap never bounded codes in hand; it bounds invitees who signed up. That is pre-existing
   behaviour, carried over deliberately, and it has no exposure today because 13 of 14 members have
   a cap of 0 and the fourteenth is unlimited. **It becomes real in Phase 1**, which must decide
   what the cap counts and enforce it at mint and at claim. See the design doc §13.5.
3. **A generated code colliding with an existing code.** Expect a retry and a 201, never a 500. — Task 1.
4. **`invite_cap_override = -1` read as a numeric cap of −1.** Expect unlimited, not "refuse everything":
   this is the operator's own account, so getting it wrong looks like the bug being fixed. — Task 1.
5. **A 429 from the rate limiter, or a 403 from `requireConnected`.** The original defect was an error
   nobody could see; a silent screen on any of these is the same failure wearing a different hat. Expect a
   distinct, actionable message for each. — Task 3.

---

## File Structure

| File | Responsibility |
|---|---|
| `backend/src/lib/inviteQuotaService.ts` (modify) | `inviteCapForLevel`, `UNLIMITED_CAP`, and a TypeScript `generateInviteCodeIfAllowed` replacing the RPC call. |
| `backend/src/lib/inviteQuotaService.test.ts` (create) | Unit tests for the above, with `lib/db.js` mocked. |
| `backend/src/lib/inviteQuota.db.test.ts` (create) | Opt-in positive control against a real database, in a transaction that always rolls back. |
| `backend/src/routes/invites.ts` (modify) | Zod-validate `label`; attach a human `message` to every error response. |
| `backend/src/routes/invites.generate.test.ts` (create) | The route tests that should have caught the original defect. |
| `admin/src/pages/profile/inviteFeedback.ts` (create) | Pure mapping from a failed request to the line the member reads. |
| `admin/src/pages/profile/inviteFeedback.test.ts` (create) | Unit tests for that mapping. |
| `admin/src/pages/ProfilePage.tsx` (modify) | Replace the empty `catch`; render the message and the label. |

---

## Task 1: Quota and minting in TypeScript

**Files:**
- Modify: `backend/src/lib/inviteQuotaService.ts` (replace the body of `generateInviteCodeIfAllowed`, currently lines 56-70)
- Test: `backend/src/lib/inviteQuotaService.test.ts` (create)

**Interfaces:**
- Consumes: `generateInviteCode(): string` from `backend/src/lib/inviteService.ts` (exported, currently
  uncalled — this task is its first caller). `pool` from `backend/src/lib/db.ts`.
- Produces:
  - `export const UNLIMITED_CAP = 2147483647`
  - `export function inviteCapForLevel(level: number): number`
  - `export async function generateInviteCodeIfAllowed(userId: string, label?: string | null): Promise<GenerateResult>` — signature and `GenerateResult` shape unchanged from today, so `routes/invites.ts` keeps compiling.

- [ ] **Step 1: Write the failing tests**

In `backend/src/lib/inviteQuotaService.test.ts`, with `vi.mock('./db.js', () => ({ pool: { connect: vi.fn(), query: vi.fn() } }))` and `vi.mock('./inviteService.js', …)` so the minted code is deterministic:

```ts
describe('inviteCapForLevel', () => {
  it.each([[0, 0], [1, 0], [2, 3], [5, 3], [6, 5], [10, 5], [11, 10], [20, 10], [21, 15], [99, 15]])(
    'level %i → cap %i', (level, cap) => expect(inviteCapForLevel(level)).toBe(cap));
});

describe('generateInviteCodeIfAllowed', () => {
  it('returns NOT_CONNECTED with cap 0 when the member has no connected profile');
  it('returns CAP_REACHED with the real active_count and cap when at the cap');
  it('mints a code, inserts it with the label, and returns ok when under the cap');
  it('treats invite_cap_override = -1 as unlimited and mints even at 99 active invitees'); // Review Focus 4
  it('passes the override through GREATEST: level cap 3, override 7 → cap 7');
  it('takes pg_advisory_xact_lock inside the transaction before reading the count'); // Review Focus 2
  it('retries on a 23505 unique violation and returns the second code'); // Review Focus 3
  it('throws after 3 collisions rather than returning ok with no code');
  it('ROLLBACKs and releases the client when the insert throws');
  it('stores a null label when given an empty or whitespace-only label');
});
```

Assert on the SQL text and parameters passed to the mocked client — the repo already does this
(`compassService.test.ts` asserts `expect(sql).toContain(…)`). For the lock test, assert
`pg_advisory_xact_lock` appears in a query issued **after** `BEGIN` and **before** the `SELECT` that
counts invitees.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx vitest run src/lib/inviteQuotaService.test.ts`
Expected: FAIL — `inviteCapForLevel is not a function`, and the generate tests fail on the RPC call.

- [ ] **Step 3: Implement in `backend/src/lib/inviteQuotaService.ts`**

Replace the `pool.query('SELECT ... connect.generate_invite_code_if_allowed(...)')` call with a
transaction on a client from `pool.connect()`:

1. `BEGIN`
2. `SELECT pg_advisory_xact_lock(hashtext($1))` with `userId` — the same lock key the SQL function used,
   so a half-deployed mix of old and new paths still serialises.
3. `SELECT current_level, invite_cap_override FROM connect.connected_profiles WHERE user_id = $1 FOR UPDATE`
   → no row means `{ ok: false, code: null, error: 'NOT_CONNECTED', active_count: 0, cap: 0 }`.
4. Effective cap: `override === -1 ? UNLIMITED_CAP : Math.max(inviteCapForLevel(level), override ?? 0)`.
5. Count active invitees with the predicate copied **verbatim** from the SQL function
   (`invite_chains` ⋈ `invite_codes` ⋈ `connected_profiles`, `is_claimed = true`,
   `invitee.current_level < 2`, and `NOT (slot_locked_until IS NOT NULL AND slot_locked_until < now() AND account_standing = 'active')`).
   Phase 0 changes no rules; copy it exactly, including the odd `<` on the lock.
6. At or over cap → `CAP_REACHED` with the real numbers.
7. Otherwise loop up to 3 times: `generateInviteCode()`, then
   `INSERT INTO connect.invite_codes (code, created_by, expires_at, label) VALUES ($1, $2, now() + interval '30 days', $3)`.
   Catch `err.code === '23505'` and retry; rethrow anything else.
8. `COMMIT`. `ROLLBACK` in `catch`, `client.release()` in `finally`.

`inviteCapForLevel` mirrors the SQL ladder in the Global Constraints. Normalise the label once at the
top: `const clean = label?.trim() || null`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx vitest run src/lib/inviteQuotaService.test.ts`
Expected: PASS, all cases.

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/inviteQuotaService.ts backend/src/lib/inviteQuotaService.test.ts
git commit -m "fix(invites): mint invite codes in Node, not the unreachable SQL routine"
```

---

## Task 2: The route, its validation, and the tests that were missing

**Files:**
- Modify: `backend/src/routes/invites.ts` (the `/generate` handler, currently lines 203-230)
- Test: `backend/src/routes/invites.generate.test.ts` (create)

**Interfaces:**
- Consumes: `generateInviteCodeIfAllowed` from Task 1.
- Produces: `POST /api/invites/generate` responding `201 { code, active_count, cap }`, or an error body
  `{ code, message, active_count?, cap? }` where `code` is one of the strings in Global Constraints.

- [ ] **Step 1: Write the failing tests**

In `backend/src/routes/invites.generate.test.ts`, following the mocking pattern in
`backend/src/routes/admin.promoteInvite.test.ts` (mock `../lib/db.js`, `../lib/supabase.js`,
`../middleware/auth.js` and `../middleware/tierGuards.js` to pass through, mock
`../lib/inviteQuotaService.js`):

```ts
it('201s with the code when the service allows it', …);           // body.code matches /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/
it('passes the trimmed label through to the service', …);          // service called with ('user-1', 'Abe')
it('passes null when the label is empty or whitespace', …);
it('422s a label longer than 50 characters and does not call the service', …);  // Review Focus 1
it('409s CAP_REACHED with a message and the active_count and cap', …);
it('403s NOT_CONNECTED with a message', …);
it('500s INTERNAL_ERROR with a message when the service throws', …);
it('never returns an error body without a message field', …);      // the guard against silence
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && npx vitest run src/routes/invites.generate.test.ts`
Expected: FAIL — the 422 case 201s, and the error bodies have no `message`.

- [ ] **Step 3: Implement in `backend/src/routes/invites.ts`**

Add `const generateBodySchema = z.object({ label: z.string().trim().max(50).nullish() })` beside the
existing `claimBodySchema`, and `safeParse` the body, replying 422 `VALIDATION_ERROR` exactly as
`/claim` already does. Give every error branch a `message` alongside its existing `code`:
`CAP_REACHED` → "You have no invite keys left right now."; `NOT_CONNECTED` → "A verified Connected
account is needed to invite someone."; `INTERNAL_ERROR` → the existing "An unexpected error occurred".
Keep the status mapping as it is (`NOT_CONNECTED` → 403, otherwise 409).

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && npx vitest run src/routes/invites.generate.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/routes/invites.ts backend/src/routes/invites.generate.test.ts
git commit -m "fix(invites): validate the label and give every /generate failure a message"
```

---

## Task 3: The Referrals tab says what happened

**Files:**
- Create: `admin/src/pages/profile/inviteFeedback.ts`
- Test: `admin/src/pages/profile/inviteFeedback.test.ts`
- Modify: `admin/src/pages/ProfilePage.tsx` — `handleGenerate` (currently lines 664-677) and the Referrals tab block (currently lines 1032-1120)

**Interfaces:**
- Consumes: the error object `apiFetch` throws — `Error` with `.status?: number` and `.code?: string`
  attached (`admin/src/lib/api.ts`).
- Produces: `export function inviteFeedbackMessage(err: unknown): string`.

- [ ] **Step 1: Write the failing test**

```ts
describe('inviteFeedbackMessage', () => {
  it('maps CAP_REACHED to a line naming the cap, not a status code');
  it('maps RATE_LIMIT_EXCEEDED to a "try again tomorrow" line');        // Review Focus 5
  it('maps CONNECTED_REQUIRED and CONNECTED_UNVERIFIED to distinct lines'); // Review Focus 5
  it('maps VALIDATION_ERROR to a line about the name being too long');
  it('falls back to the error message when a code is unrecognised');
  it('falls back to a generic line when there is no message and no code');
  it('never returns an empty string');                                   // the guard against silence
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd admin && npx vitest run src/pages/profile/inviteFeedback.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `inviteFeedbackMessage(err: unknown): string` in `admin/src/pages/profile/inviteFeedback.ts`**

A lookup from `code` to a sentence, falling back to `err.message`, then to a generic line. Never returns
`''`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd admin && npx vitest run src/pages/profile/inviteFeedback.test.ts`
Expected: PASS.

- [ ] **Step 5: Wire it into `admin/src/pages/ProfilePage.tsx`**

Add `const [generateError, setGenerateError] = useState<string | null>(null)`. In `handleGenerate`,
clear it at the start and set it from `inviteFeedbackMessage(err)` in the `catch` — **the empty
`catch { /* CAP_REACHED or rate limit */ }` is the defect; it must not survive this task.** Render the
message under the Generate button in the existing error style used elsewhere on the page. In the pending
codes list, show `entry.label` beside the code so the name the member typed is visible.

- [ ] **Step 6: Verify the build and the admin suite**

Run: `cd admin && npm run build && npx vitest run`
Expected: build succeeds; suite passes.

- [ ] **Step 7: Commit**

```bash
git add admin/src/pages/profile/inviteFeedback.ts admin/src/pages/profile/inviteFeedback.test.ts admin/src/pages/ProfilePage.tsx
git commit -m "fix(admin): the Referrals tab now says why a code could not be generated"
```

---

## Task 4: A positive control against a real database

The original defect was invisible to every mocked test — and every test in Task 1 is mocked, so none of
them would have caught it either. This task is the control that would: it runs the real query text
against a real database and fails if anything is unreachable.

**Files:**
- Create: `backend/src/lib/inviteQuota.db.test.ts`

**Interfaces:**
- Consumes: `generateInviteCodeIfAllowed` from Task 1, routed onto the test's own client exactly as
  `backend/src/lib/compassRecalibration.db.test.ts` does (`vi.mock('./db.js', …)` over a hoisted holder).

- [ ] **Step 1: Write the test**

Model it on `compassRecalibration.db.test.ts`, which is the house pattern for this:

- Opt-in only: runs when `INVITE_DB_TEST_URL` is set, never on `DATABASE_URL`, so neither CI nor a
  developer's `npm test` reaches a database by accident.
- One transaction per case, always ending in `ROLLBACK`.
- Creates its own throwaway user and `connected_profiles` row; touches no existing member.

```ts
it('mints a real code against a real database', …);     // ok === true, code matches the format
it('writes the label to connect.invite_codes', …);      // SELECT label back inside the transaction
it('refuses at the cap', …);                            // level 1 → cap 0 → CAP_REACHED
it('mints for an unlimited override at level 1', …);    // invite_cap_override = -1
```

- [ ] **Step 2: Prove the control can fail — watch it fail first**

Temporarily change the `INSERT` in `inviteQuotaService.ts` to name a column that does not exist, then:

Run: `cd backend && INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/inviteQuota.db.test.ts`
Expected: **FAIL** with an undefined-column error. Revert the tamper and confirm it passes.

🔴 Do not skip this step. A control that has never been watched failing is not a control, and this is
the exact rule the repo records as having cost real failures. Assert the tamper is present before
concluding anything from the red.

- [ ] **Step 3: Run the control clean**

Run: `cd backend && INVITE_DB_TEST_URL="$DATABASE_URL" npx vitest run src/lib/inviteQuota.db.test.ts`
Expected: PASS, 4 cases.

- [ ] **Step 4: Confirm the old path is still broken, and that this one is not**

Against the same database, confirm `SELECT * FROM connect.generate_invite_code_if_allowed(<uuid>, 'x')`
still raises `42883`. This is what proves the fix is a replacement, not a coincidence — and it documents
why Phase 3 drops the function.

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/inviteQuota.db.test.ts
git commit -m "test(invites): opt-in positive control for minting against a real database"
```

---

## Task 5: Whole-branch verification

- [ ] **Step 1: Run the backend unit suite and diff the failing file list against the base commit**

Run: `cd backend && npm run test:unit`

🔴 **Compare the failing *file list* to the branch's base, never the count.** This worktree has no
`.env`, so the suite looks cleaner than it is. The recorded baseline is **9 files / 14 tests** failing
under `test:unit` in a worktree (2026-12-03). A file that fails here and not at the base is yours.

- [ ] **Step 2: Run the repo's own guards**

Run: `cd backend && npm run check:occupancy && npm run check:migrations`
Expected: pass. (No migration is added in Phase 0; `check:migrations` is run to prove that.)

- [ ] **Step 3: Confirm the server still boots the built artifact**

Run: `cd backend && npm run build` then start `dist/index.js` against a deliberately dead
`DATABASE_URL`.
Expected: it boots. 🔴 Green CI is not "the server boots" — this is a separate claim and the repo
requires it checked separately.

- [ ] **Step 4: Push and open the pull request**

Body states: the defect and its 42883 root cause; that the fix replaces rather than patches; that the
cap is unchanged, so 13 of 14 members will still see "no keys yet" until Phase 1; and that Phase 0 makes
the button work for the one member holding `invite_cap_override = -1`.

---

## Out of scope for Phase 0 — do not drift into these

- The key ledger, the settings table, the monthly job, the 2-key opening make-good (**Phase 1**).
- Balance and progress on the Referrals tab (**Phase 2**).
- Gating `/send`, retiring the personal referral code, dropping `connect.generate_invite_code_if_allowed`
  (**Phase 3**).
- Pointing the calibration-lapse clock at Connect (**open question, §12 of the spec — not decided**).
