# Earned invite keys — design

Status: **DRAFT, awaiting approval.** Nothing here has been written to the database.
Date: 2026-12-14. Author: session with Chris Cantrell. Surfaces: admin app Referrals tab
(`admin/src/pages/ProfilePage.tsx`), `backend/src/routes/invites.ts`, a new nightly job.

---

## 1. Intent, and the why

Connect accounts are identity-verified by **vouching**, not by a paid identity service. The
operator's words: *"we do it by 'you've gotta know somebody'. When they invite you and you stick
around, they are also (in theory) supposed to be 'vouching' that you are who you say you are."*

An invite code is therefore not a growth lever. It is a claim that the inviter personally knows the
person they are inviting. Scarcity is the product, not a limitation of it.

Today the downside of a bad vouch is built and the upside of a good one is not.
`connect.sanction_invitee` already docks the inviter's `tolerance_rating` by 0.25 when their invitee
is suspended, locks their slot for 60 days, notifies them, and **suspends the inviter outright** when
tolerance reaches zero. Tolerance starts at 1.00, so four bad vouches end an account. Nothing pays an
inviter for a good vouch.

This design adds the upside: members **earn** keys by being active, and earn more by having vouched
for people who are themselves active. Good vouching compounds; bad vouching still costs.

---

## 2. What we found (measured against production, 2026-12-13/14)

| Thing | Fact |
|---|---|
| **The Referrals tab button is dead, for everyone, always** | `POST /api/invites/generate` calls `connect.generate_invite_code_if_allowed`. That function is declared `SET search_path TO ''` and calls `gen_random_bytes(8)`, which exists **only** in the `extensions` schema. Every call raises `42883: function gen_random_bytes(integer) does not exist`. Reproduced directly against production. It has never succeeded. |
| Why nobody noticed | `handleGenerate` in `admin/src/pages/ProfilePage.tsx` has an empty `catch`. The 500 is swallowed and the UI does nothing at all. |
| Why no test caught it | **Zero tests** in the repo reference `/invites/generate`, `generateInviteCodeIfAllowed`, or `/invites/my-invitees`. Verified by grep across `backend/src/**/*.test.ts`. |
| Why the admin panel *does* work | `InvitesPage.tsx` → `createInviteCodes` → the RPC `public.create_invite_codes` (migration `025`), which builds codes in SQL from `random()`. Its `search_path` is `'public'` and `random()` lives in `pg_catalog`, which is always in scope — that is the whole difference between it and the broken function. |
| **Invite codes are minted from a non-cryptographic source** | `create_invite_codes` uses `floor(random() * 32)`. `inviteService.generateInviteCode()` *does* use `crypto.randomBytes` with an unbiased 32-char alphabet — and is **exported and called from nowhere**. Verified by grep. Since a code is the gate on identity vouching, this matters more here than it would elsewhere. |
| `create_invite_codes` cannot carry a label | It inserts `(code, created_by, expires_at)` only. The admin path therefore cannot record who a code is for. |
| **A third invite system exists and is live** | `connected_profiles.referral_unlocked` / `referral_code` / `referral_invite_id`, driven by `connect.unlock_referral_code` and `connect.maybe_refresh_referral_for_invitee`, called from `routes/xp.ts:86-89`, `vq/routes/submissions.ts:605-608` and `vq/jobs/consensusBatchJob.ts:958-961`, and read by `GET /api/referral` (`lib/referralService.ts`) for the **app's** profile page. Rule: unlock a personal code at level 2, refresh when an invitee reaches level 2. |
| It has never produced a code | **Zero** profiles have `referral_unlocked` set or a `referral_code`, including `Kades` at level 4 — the unlock fires only on an XP event, and nobody has had one since it shipped. |
| **`POST /api/invites/send` is ungated** | It checks only "fewer than 5 unclaimed codes" and calls `createInviteCodes`. It is not broken, it ignores the quota entirely, and any verified Connected member can call it today. It is also the **only** invite endpoint with existing tests. |
| Community size | 14 Connect profiles (`deleted_at IS NULL`). 1 at level ≥ 2. 30 invite codes exist, 19 claimed, 13 chain rows. |
| Current cap model | Level-based: L1 = 0, L2–5 = 3, L6–10 = 5, L11–20 = 10, else 15. **13 of 14 members are level 1, so their cap is 0.** Nobody can invite anyone today even if the function worked. |
| Unlimited already exists | `connected_profiles.invite_cap_override = -1` is the unlimited sentinel, honoured by the existing RPCs and admin screens. One member holds it (`Kades`). |
| CTC signal | `connect.xp_transactions`, `source='civic_trivia_championship_score'`. `metadata.correctAnswers` present on **64 of 68** rows; the 4 without are all from on or before 2026-03-08. Mean 3.92 correct per game, max 8. 20 correct ≈ 5 games. |
| Posts signal | `connect.posts`, `author_id`. **Zero posts community-wide in the last 30 days.** |
| Compass signal | `inform.compass_responses` (`deleted_at IS NULL`). 60 promoted topics. |
| Compass staleness is already modelled | `inform.compass_answer_dispositions` → `fresh` (341), `reworded` (66), `moved` (3), `invalidated` (1). A material revision stales an answer automatically. |
| A calibration clock already exists | `runCalibrationLapseJob` (`backend/src/lib/cronService.ts`, job name `calibration-lapse`) warns at 25/30 days and demotes at 31, using `get_calibration_lapsed_users`. **It applies to `empower.empowered_profiles`, not Connect**, and there are currently **0 active Empowered profiles**, so it processes nobody. Its machinery is live, tested and idle. |
| The product's own "required topics" | `inform.compass_required_topic_ids(role)`. For a NULL role it returns 60 — the same as the promoted set today, but it is role-aware and is what the existing lapse job trusts. Answeredness is read from `inform.compass_responses_effective`, not `compass_responses`. |
| Who is fully calibrated today | Exactly one member: `Kades`, 60/60 answered, 0 stale. `chrisandrewsedu` has 42 answered but 22 stale, so is 18 short on answers and 22 short on freshness. |
| What the new rules would pay today | **One key, community-wide** — the operator's own, on the fully-calibrated rule. Every other member fails all four activity tests. |
| Topic growth is lumpy | Promoted topics were created in bursts: Mar 15, Apr 10, May 18, Jun 0, Jul 0, Aug 10, Sep 7, Oct 0, Nov 0, Dec 0. Five of the last seven months added none. |
| Friends-list groundwork | `public.friendships` exists (`user_low`, `user_high`, `status` ∈ {`FRIEND`, `REQ_LOW`}), 4 rows. `connect.invite_chains` already records inviter → invitee. `verification_method` already records `'invite'`. |
| Job pattern | `backend/src/jobs/registry.ts` maps a stable kebab-case name to a run-function; `node dist/jobs/run.js <name>` runs one to completion. Schedules live in **ev-infra's `render.yaml`**, never in this repo. Several jobs are chained as steps of an existing cron rather than taking a new service. |
| One cosmetic data note | One `invite_chains` row has an invitee whose `users.display_name` is NULL. The row is valid (user and profile both exist). The UI already falls back to `label ?? '—'`. |

**Three conclusions drive the design.**

1. **There are three ways to get an invite code today and they do not agree with each other**: the
   level-based quota (`/generate`, broken), the ungated five-pending rule (`/send`, working), and the
   level-2 personal referral code (`/api/referral`, live but never fired). The ledger cannot be the
   truth about how many codes a member may mint while any of the others survives. All three are
   retired or gated — see §8.9.
2. The existing quota counts *active invitees below level 2*. The new model counts *keys held*. These
   are different quantities. Running both would be two caps fighting each other, so the old
   invitee-slot rule is retired, not extended.
3. The rules will be tuned often and a wrong rule is silent — it pays the wrong people rather than
   crashing. That is an argument for putting them where tests run.

---

## 3. Goals

- A Connect member in good standing earns invite keys on a monthly cadence, without an admin acting.
- Keys earned scale with the quality of the member's past vouches, measured by whether those invitees
  are themselves active.
- The Referrals tab generates a code that works, shows the name the member typed against the code, and
  **says what went wrong when something goes wrong**.
- Every threshold is tunable by an admin without a deploy.
- A member can read why they have the number of keys they have.

## 4. Non-goals

- **Friends-list and explicit vouch confirmation.** The operator wants this "soon": invitees populate
  the inviter's friends list, the inviter confirms they know the person. Out of scope here. This design
  must not block it — see §9.
- **Deciding who gets unlimited invites.** The operator: *"many of our current folks shouldn't have a
  cap and get unlimited invites, but that's another project."* The mechanism (`invite_cap_override = -1`)
  already exists and this design honours it. Granting it more widely is a separate piece of work.
- **A staleness clock for Connect compasses.** See §8, open question 1 — the machinery exists but
  pointing it at Connect is a product change with its own consequences.
- Changing XP, levels, gems, tolerance rating, or the suspension flow.

## 5. Anti-goals — things that would make this a failure even if it shipped

- **A key that pays for doing nothing, forever.** A one-off achievement that grants income indefinitely
  turns the ratchet into a pension. This is why the fully-calibrated rule carries a freshness condition.
- **Retroactive tuning.** Changing a threshold must never remove a key a member already holds. A member
  who opens the page and finds two keys gone, with no record they existed, is a support problem and a
  trust problem.
- **Another silent failure.** The defect this project starts from is an error nobody could see. Any new
  failure here must be visible — in the UI, in job health, or in a test.
- **Making vouching feel like a chore.** The cap is 5 for a reason: a member should be choosing who they
  know, not farming slots.

## 6. Constraints

- **Production is Supabase; the API authenticates as `ev_api`.** Data changes run from Chris's Mac; code
  ships through the cloud. See `docs/agent-rules/migrations.md` § "Where database changes run".
- **Migration slots are allocated, never counted:** `npm run steward --prefix backend -- slot CC --purpose "..."`.
  Author is Chris Cantrell → `CC_` namespace.
- **Never create a table or view in `public`.** New tables go in `connect`. On `essentials` RLS is the only
  belt; `connect` is safer but the same file must still grant, enable RLS and add policies.
- **CI's live-DB checks connect as `ev_ci_read`**, a read-only login. Any table a new CI check reads needs
  `GRANT SELECT … TO ev_ci_read` in the same migration.
- **Render schedules live in ev-infra**, not here. A setting changed in the Render dashboard is undone on
  the next sync.
- **Never aggregate the big tables in production.** None of the tables this design touches are on that
  list (`connect.*`, `inform.compass_*` are all small), but the nightly job must stay keyed per member.

---

## 7. Approaches considered

### 7.1 Where keys live

| Approach | Trade-off |
|---|---|
| **Ledger (chosen)** | Every grant is a row: who, when, why, how many. Keys held = grants − keys spent. Auditable; the tab can say *"3 keys — 1 for your own activity, 2 from Explorer and RJ staying calibrated."* Tuning is forward-only: past grants stand. Cost: a scheduled job that can miss a run — but a missed run is visible and re-runnable. |
| Computed fresh on read | Store nothing; derive entitlement from history each time the page loads. No job, no drift. Rejected: changing the cap from 5 to 3 silently rewrites everyone's history and can take back keys a member already holds, which is the anti-goal in §5. "Why do I have 3 keys" also becomes a re-derivation rather than a record. |

**Chosen: ledger.** The deciding factor is the operator's stated intent to tune the numbers often.

### 7.2 Where the rules live

| Approach | Trade-off |
|---|---|
| Extend the SQL function family | Consistent with what exists. Rejected: this is precisely the code path that has been broken in production since it shipped, with no test and no visible error. SQL functions here get no CI coverage. |
| **Rules in the application, database for atomicity (chosen)** | Activity tests, grant arithmetic and tunable numbers live in `backend/src/lib/inviteKeyService.ts` with unit tests that run on every PR. The database keeps only what must not race: spending a key and recording the minted code in one transaction. Cost: two places to look. |
| Everything in the application including minting | Folded into the chosen approach — minting moves to Node — but the spend-and-record step still needs a transaction, so this is not a third option in practice. |

**Chosen: rules in the application.** This also fixes the original defect at the root rather than
patching its search path: the broken function fails because it mints codes with a routine it cannot
reach, and in the new design nothing is minted in SQL at all.

> **Correction to an earlier draft.** That draft justified this as "reuse the proven path the admin
> panel already uses." It is not a reuse. The admin panel mints through the SQL RPC
> `public.create_invite_codes`, and `inviteService.generateInviteCode()` — the correct,
> `crypto.randomBytes`-based minter — has no callers at all. So this is **new code with its own
> collision-retry and its own tests**, and the builder should size it that way. The choice still
> stands, and gains a second reason: it retires `random()` as the source of a credential that gates
> identity vouching.

---

## 8. The design

### 8.1 Vocabulary

- **Key** — an entitlement to mint one invite code. Earned, banked, capped.
- **Code** — a minted `connect.invite_codes` row. Spending a key produces a code.
- **Vouch** — a claimed code, i.e. a `connect.invite_chains` row. Already exists.

### 8.2 The activity test

A member is **active in a month** if **any** of these is true. Each threshold is a tunable setting
(§8.6); the numbers below are the launch values.

| # | Rule | Read from |
|---|---|---|
| 1 | Posted **2** or more times in the window | `connect.posts`, `author_id`, `created_at`. Exclude `moderation_status` values that mean removed. |
| 2 | **20** or more correct CTC answers in the window | `sum((metadata->>'correctAnswers')::int)` over `connect.xp_transactions` where `source='civic_trivia_championship_score'`. **Rows with no `correctAnswers` key contribute 0** — all 4 such rows predate 2026-03-08, but the reader must not assume the key is present. |
| 3 | Answered or changed **1** or more compass responses in the window | `inform.compass_responses`, `deleted_at IS NULL`, `GREATEST(created_at, COALESCE(updated_at, created_at))` inside the window. |
| 4 | Their compass is **fully calibrated** (a standing condition, see below) | §8.3 |

A member is **in good standing** if `account_standing = 'active'` and `tolerance_rating > 0`. A member
not in good standing earns nothing and pays their inviter nothing.

🔴 **What happens to their banked keys depends on WHICH standing, and an earlier draft of this
document got it wrong.** It said the keys "are frozen and become spendable again on reinstatement."
That was superseded by the operator on 2026-12-14. The rule is now a ladder — see §14.2:

| Standing | Banked keys |
|---|---|
| `suspended` | **Lost.** A reinstated member starts from zero. |
| `quarantined` | **Frozen.** Accrual pauses; the balance survives. |

> **Why rule 4 exists.** Without it, finishing the compass *disqualifies* a member from the compass
> signal: at 60 of 60 there is nothing left to answer, so rule 3 can never fire again. Rule 4 makes a
> completed compass keep counting — which is what the operator asked for: *"filling in your own compass
> gets you one, but if the person you invite fully calibrates, that's what keeps paying out."*

### 8.3 Fully calibrated

Reuse the product's existing definition rather than inventing one. A member is fully calibrated when:

- for every topic in `inform.compass_required_topic_ids(cp.candidate_role)`,
- a row exists in `inform.compass_responses_effective` for that member and topic,
- and **no** row in `inform.compass_answer_dispositions` for that member and a required topic has a
  `disposition` other than `'fresh'`.

This predicate was run against production on 2026-12-14 and returns exactly one member (`Kades`, 60/60,
0 stale). The builder should keep that as a fixture expectation, understanding that the number will move.

**The freshness condition is load-bearing.** Without it, rule 4 is a pension: topic creation added
nothing in five of the last seven months, so a member who finished once would have been paid for doing
nothing in each of them. With it, a member keeps the flag only while their answers still match the
current wording.

### 8.4 The monthly grant

On each run, for each Connect member in good standing:

```
granted = (member is active ? base_grant : 0)
        + (count of that member's invitees who are active and in good standing) × invitee_grant
```

Launch values: `base_grant = 1`, `invitee_grant = 1`.

Keys are added to the member's balance, **clamped so the balance never exceeds the cap** (launch: 5).
Surplus above the cap is **not banked** — it is forfeited, and the ledger records it as forfeited so the
tab can say "you were at your cap".

#### What `invite_cap_override` means in the key model

The column keeps both of its meanings, so the existing admin screen (`setInviteCapOverride`,
`getInviteOverrides`) survives unchanged:

| Value | Meaning |
|---|---|
| `-1` | **Unlimited.** No cap, no key check. The member may always mint. They are still *examined* by the job and still accrue ledger rows (see below), but their balance never gates them. |
| positive *n* | **This member's `key_cap` is *n*,** replacing the global setting. Grants and forfeits work normally. |
| `NULL` | The global `key_cap` setting applies. |

**Unlimited holders still accrue a ledger.** An earlier draft of this document said they "are not
granted keys at all." That was wrong, and it produced a contradiction the builder check caught: the
only fully-calibrated member (`Kades`) is also the only unlimited holder, so the same document both
predicted a first-run payout of one key and excluded that member from being paid. Granting them a
ledger row they do not need costs nothing and keeps two things true that matter:

- the first production run pays a non-zero number, which is how we tell a working job from the
  silent-zero failure mode §8.7 warns about; and
- revoking someone's unlimited flag later leaves them with a real, explicable balance rather than zero.

**Expected first run: 14 members examined, 1 granted** (`Kades`, on the fully-calibrated rule), on the
data measured 2026-12-14.

**Invitees are read from `connect.invite_chains`.** An invitee keeps paying for as long as they stay
active — perpetually, per the operator's decision. An invitee who goes quiet simply stops paying.

#### The bad-vouch penalty (operator decision, 2026-12-14)

Today `sanction_invitee` docks the inviter 0.25 tolerance **and locks their slot for 60 days**. Slots
are being retired, which would leave the lock binding nothing and make the first three strikes
invisible — tolerance does nothing a member can feel until it reaches zero and they are suspended.

So the lock is **translated into the new currency**: when an invitee is suspended, the inviter's
**invitee-derived grants pause for 60 days**. They keep their base grant for their own activity. They
stop being paid for vouching while a vouch is under a cloud.

- The existing 0.25 tolerance dock and the suspend-at-zero rule are **unchanged**.
- No key already banked is ever taken back. The penalty suppresses future grants only.
- `invite_chains.slot_locked_until` is **reused as the pause clock**, so `sanction_invitee` and
  `clearSlotLock` keep working as written and the reinstatement path already clears it.
- **The pause is per-inviter, not per-invitee**, as the operator chose: one suspended invitee pauses
  *all* invitee-derived grants for that inviter for 60 days. Be clear that this is a deliberate
  strengthening, not a faithful mirror — today's lock costs the inviter one slot, not all of them.
  The reason to prefer it: a member with eight invitees should feel a bad vouch, and under a
  per-invitee rule they would barely notice one.

### 8.5 Spending, expiry and the cap

- Minting a code **spends one key**, in a transaction that inserts the `invite_codes` row and the
  ledger debit together.
- A code keeps its existing **30-day expiry**.
- **An unclaimed code that expires returns its key** to the member's balance (subject to the cap). The
  member did not successfully vouch for anyone, so they should not be charged. This also removes a
  griefing route where a member burns their own keys by mistake.
  - The refund needs a clock. **It runs as a step of the same job** (§8.7) rather than taking a second
    schedule, so an expired code is refunded on the next run rather than at the exact expiry minute.
    Refunding late is harmless; refunding twice is not, so the refund keys on the ledger debit, not on
    the code's expiry timestamp.
  - 🔴 **The 11 codes that are already unclaimed must be excluded from the refund.** They were minted
    before keys existed and have no matching debit. Refunding them would mint 11 keys out of nothing.
    Keying the refund on the ledger debit (above) excludes them by construction, which is the reason to
    prefer that key over a timestamp scan — but the builder should assert it in a test, because the
    failure is silent and arrives a month after launch.
- The old "an invitee below level 2 consumes a slot" rule is **retired**.
- 🔴 **The cap binds BOTH keys held AND live unclaimed codes — operator ruling, 2026-12-14.** An
  earlier draft said the cap was on keys held *"not on codes outstanding"*. That is superseded, and
  the reason is mechanical: spending a key turns it into a code and frees the slot, so a cap on keys
  alone lets a member mint 5, drop to zero, earn more next month and mint those too — holding more
  than 5 claimable codes at once while never breaking a cap of 5. The operator's words were *"5 is
  the cap"*, meaning **five live invitations**. See §14.3 for where it is enforced. This closes
  §13.5.

### 8.6 Tunable settings

A table in `connect` holding key/value settings with a typed accessor and an admin screen:

| Setting | Launch value |
|---|---|
| `key_cap` | 5 |
| `base_grant` | 1 |
| `invitee_grant` | 1 |
| `posts_required` | 2 |
| `ctc_correct_required` | 20 |
| `compass_answers_required` | 1 |
| `window_days` / cadence | see open question 2 |

Changing a setting takes effect **on the next run**. It never rewrites a past grant. The admin screen
records who changed what and when.

### 8.7 The job

A new entry in `backend/src/jobs/registry.ts` — proposed name `invite-key-grants` — calling a
run-function in `backend/src/lib/inviteKeyService.ts`. It must be:

- **Idempotent per period.** Follow `runCalibrationLapseJob`: take a per-period lock row and skip if the
  period has already been granted. Re-running must not double-pay.
- **Loud on failure.** `runCalibrationLapseJob` carries an explicit warning that a failing RPC returning
  `null` becomes "zero lapsed users" and a healthy-looking log. The same trap applies here: zero grants
  is a legitimate answer *today* (the community is dormant), which makes a broken detector and a correct
  run look identical. The job must record the number of members **examined**, not only the number paid,
  and job-health must alert when examined drops to zero.
- **Scheduled from ev-infra.** Either a new `ev-jobs-*` cron or an appended step on an existing daily
  cron. That is a PR to `EmpoweredVote/ev-infra`, not a change in this repo.

### 8.8 The Referrals tab

- **Show errors.** Replace the empty `catch` in `handleGenerate`. Every failure path — cap reached, no
  keys, not connected, rate limited, server error — gets a message the member can act on.
- **Show the balance and its reasons**: "3 keys. 1 for your activity this month, 2 from Explorer and RJ
  staying calibrated."
- **Show progress toward the next key.** This matters more than it sounds: on today's data 13 of 14
  members earn nothing, so for most people the tab's job is to say *what to do*, not to show a number.
  Name the nearest unmet rule — "7 more correct answers in Civic Trivia" — not a generic nudge.
- **Show the label against the code.** The operator types a name ("Abe") and expects to see it. The data
  path already exists: `invite_codes.label` is written by the generate route and returned by
  `get_my_invitees`.

### 8.9 Retiring the other two ways to get a code (operator decision, 2026-12-14)

A key is only meaningful if it is the *only* way to mint a code.

**`POST /api/invites/send` — gate it on a key.** Not deleted: it is the only invite endpoint with
tests, and an API consumer may be using it. It keeps its shape and its rate limit, but it now spends a
key like `/generate` does. Its "fewer than 5 unclaimed codes" rule is removed, superseded by the cap.
Its existing tests must be updated, not dropped — they are the only regression cover on this family.

**The level-2 personal referral code — retire it.** The operator's decision. It is a second answer to
the question the keys answer, it is wired into three code paths that will drift, and it has **zero
users to migrate**. Retiring it means:

- Stop calling `unlockReferralCode` and `maybeRefreshReferralForInvitee` from `routes/xp.ts`,
  `vq/routes/submissions.ts` and `vq/jobs/consensusBatchJob.ts`. All six call sites are
  fire-and-forget `void … .catch(…)`, so removing them cannot change those routes' behaviour.
- Remove `GET /api/referral` and `lib/referralService.ts`.
- Update the **app's** profile page (`app/src/pages/ProfilePage.tsx`, the "Invite a Friend" panel) —
  this is a different file from the admin Referrals tab and is easy to miss.
- Drop `connect.unlock_referral_code` and `connect.maybe_refresh_referral_for_invitee`, and their
  `1386` grants.
- Leave the three `connected_profiles` columns in place for now, unread. Dropping columns is a separate
  cleanup and they are all NULL/false on every row, so they cost nothing.

⚠ **`referral_code` is not the same thing as an `invite_codes.code`.** Nothing joins them today;
confirm that before dropping anything, because a stale reader of the column would fail silently.

### 8.10 Migration and backfill

- One `CC_` migration, slot allocated from the steward, creating the ledger table, the settings table and
  the job lock table in `connect`, with grants, RLS and policies in the same file, plus
  `GRANT SELECT … TO ev_ci_read` for anything CI reads.
- **Existing unclaimed codes are not retroactively charged.** 11 unclaimed codes exist and their holders
  keep them.
- 🟢 **Opening make-good: every current Connected account starts with 2 keys** (operator decision,
  2026-12-14). The reasoning is the operator's: *"They should have been earning them and haven't been
  able to."* The button has never worked, and the level cap was 0 for 13 of 14 members, so nobody could
  have earned anything however active they were. The backfill writes one ledger credit per member with a
  distinct reason (`opening_grant`), so it is visible on the tab and distinguishable from earned keys
  for ever after.
  - It lands with **Phase 1**, not Phase 0 — there is no ledger to credit until then.
  - 2 is under the cap of 5, so nothing is forfeited.
  - Granted to all 14 profiles with `deleted_at IS NULL`, **including** the unlimited-override holder
    (harmless — they accrue a ledger anyway, §8.5) and **including** the accounts named `TESTING-EMAIL`,
    `TESTING-Info-ev` and the NULL-display-name row. ▶ The builder should list the 14 names in the
    migration header and let the operator strike any before it is applied; guessing which are test
    accounts from their names is exactly the "predicate reads the shape of a value, never what the
    value is" trap.
  - 🔴 This is **member data**, so it runs on Chris's Mac and needs his explicit yes at apply time
    (`docs/agent-rules/migrations.md` § "Where database changes run").
- The broken `connect.generate_invite_code_if_allowed` is **dropped**, not repaired, once the application
  path replaces it. Dropping it also removes the `1386` grant and the `CA_0349` reference, which the
  migration header must record.
- **And they are excluded from the expiry refund** (§8.5) — they have no ledger debit, so refunding them
  would mint 11 keys from nothing. This is the single most likely silent defect in the whole design,
  because it surfaces a month after launch and looks like a generous bug rather than a broken one.
- The two retired referral functions (`connect.unlock_referral_code`,
  `connect.maybe_refresh_referral_for_invitee`) are dropped in the **Phase 3** migration, not this one,
  and only after their six call sites have merged. Dropping a function still referenced by deployed code
  turns every one of those `void … .catch()` calls into a logged error on every XP award.
- Per repo rule: a migration that overwrites a value records the old value in its own header. The retired
  level-cap behaviour and the current `invite_cap_override` values belong in that header.
- 🔴 Repo rule, easy to trip here: **applying a migration before its read-path code merges holds the
  master-only gates red for everyone.** Land each migration together with the code that reads it.

---

## 9. What this leaves open for the friends-list work

Named so the next project does not have to rediscover it:

- `connect.invite_chains` is already the vouch graph; it needs no change to become the friends seed.
- `public.friendships` is keyed `(user_low, user_high)` as **text**, not uuid, with status `FRIEND` /
  `REQ_LOW`. Whoever wires invite → friendship must decide whether a vouch auto-creates a `FRIEND` row
  or a request, and must handle the text/uuid mismatch.
- A confirmation step ("do you actually know this person?") would sit naturally between claiming a code
  and the invitee counting toward the inviter's grant. This design deliberately does **not** gate the
  grant on confirmation, so adding that gate later is a rule change in one service file, not a rebuild.

---

## 10. What is left to the builder

- Table and column names, and whether settings are one row or key/value rows.
- Whether the job is its own Render cron or a step on an existing one — decide from run cost; it is
  small and per-member, so a step is likely enough.
- The exact wording on the Referrals tab.
- How the "reasons" breakdown is stored: a `reason` enum plus a nullable `source_user_id` on each ledger
  row is the obvious shape, but the builder may have better.
- Test fixtures. The predicates in §8.2 and §8.3 have been run against production and their current
  answers are recorded above; use them as a starting expectation, not as a frozen truth.

---

## 11. Phasing

**Phase 0 — fix the dead button (ship first, independently).** Mint in Node through
`generateInviteCode()` — which is written, correct and currently unused — inside a transaction that
inserts the `invite_codes` row with its `label`. Surface every error in the tab. Add the tests that
should have caught this.

> ⚠ **What Phase 0 does and does not give you.** It does not change the cap, and the level cap is 0 at
> level 1. So after Phase 0 the button works **for the operator**, who holds `invite_cap_override = -1`,
> and honestly reports "no keys yet" to the other 13 members until Phase 1 lands. That is the intended
> outcome, not a shortfall — but it should be said out loud before it ships, because "fixed" and
> "everyone can now invite" are not the same claim.

**Phase 1 — the ledger, settings and the job.** Migration, service, job registry entry, ev-infra PR.

**Phase 2 — the tab.** Balance, reasons, progress toward the next key.

**Phase 3 — close the other doors.** Gate `/send` on a key, retire the personal referral code (§8.9),
drop `connect.generate_invite_code_if_allowed` and the level-cap path. Only after Phase 1 is granting:
doing it earlier leaves members with no way to mint at all.

---

## 12. Open questions for the operator

> ✅ **ALL CLOSED as of 2026-12-14.** Question 1 below was answered **No** — see §14.8. Nothing in
> this section is awaiting the operator. Do not reopen any of it.

1. ~~**A staleness clock for Connect compasses.**~~ **ANSWERED: No** (operator, 2026-12-14).
   `runCalibrationLapseJob` stays pointed at `empower.empowered_profiles`. Connect members are **not**
   warned and **not** demoted for a stale compass. A stale compass simply stops satisfying activity
   rule 4, which is the whole of its effect. The original text is kept below for its reasoning.

   **A staleness clock for Connect compasses.** I previously said this would be a new product behaviour
   and a bigger build. That was wrong, and the correction matters: `runCalibrationLapseJob` already
   warns at 25 and 30 days and demotes at 31, using exactly the predicate in §8.3. It is wired, tested,
   and currently processes nobody, because it reads `empower.empowered_profiles` and there are zero
   active Empowered profiles. Pointing it at Connect members is a small change to one query. But it
   would mean a Connect member who stops calibrating gets warned and then demoted, which is a product
   decision about how Connect treats lapsed members, not a detail of this design. **Not assumed. Not
   built. Flagged.**
**Settled, not open** — recorded here so the builder does not reopen them:

2. **Month turnover and expiry.** Grant on the **1st of each calendar month (UTC)**, measuring activity
   over the **previous calendar month**. **Banked keys never expire** — they are capped instead. Minted
   codes keep their 30-day expiry and return the key if unclaimed (§8.5).
3. **Above the cap: forfeit**, and say so on the tab. Banking above the cap makes the cap meaningless.
4. **`/send` is gated, not deleted; the personal referral code is retired** (§8.9, operator decision
   2026-12-14).
5. **A suspended invitee pauses all of that inviter's invitee-derived grants for 60 days** (§8.4,
   operator decision 2026-12-14).
6. **`invite_cap_override` keeps both meanings**, and unlimited holders still accrue a ledger (§8.5).

---

## 13. Addendum — measurements recorded after the Phase 0 review (2026-12-14)

The whole-branch review asked for the production measurements that Phase 0's claims rest on. A
claim nobody can re-run is an assertion, so each one is written down here with the query that
produced it. All were read-only against prod (`kxsdzaojfaibhuzmclfq`).

### 13.1 The broken routine, from its deployed definition

The repo contains only a ONE-argument `connect.generate_invite_code_if_allowed(p_user_id uuid)`
(`20260408000059_phase59_invite_quota.sql`). **Production has drifted from the repo**: the
deployed routine takes two arguments. 🔴 Phase 3 must capture the live body before writing the
drop, because this repo does not record what it is dropping.

```sql
SELECT p.oid::regprocedure::text, p.prosecdef, p.proconfig,
       (pg_get_functiondef(p.oid) LIKE '%gen_random_bytes%')            AS calls_grb,
       (pg_get_functiondef(p.oid) LIKE '%extensions.gen_random_bytes%') AS calls_grb_qualified
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
 WHERE n.nspname = 'connect' AND p.proname = 'generate_invite_code_if_allowed';
```

| Field | Value |
|---|---|
| Signature | `connect.generate_invite_code_if_allowed(uuid, text)` |
| `prosecdef` | `true` (SECURITY DEFINER) |
| `proconfig` | `{search_path=""}` |
| Body calls `gen_random_bytes` | **true** |
| …schema-qualified | **false** |
| `gen_random_bytes` lives in | `extensions` (only) |

Those five rows together ARE the mechanism: an unqualified call, an empty `search_path`, and the
function in a schema that search_path therefore cannot reach. The `42883` is a consequence, not
the finding. `inviteQuota.db.test.ts` now asserts the error message names `gen_random_bytes`,
because the SQLSTATE alone cannot tell "unreachable call" from "function does not exist".

⚠ **Scope of the "never once succeeded" claim.** This measures the routine as deployed TODAY.
Nothing here establishes that the deployed body never differed, and no such record exists. State
it as "every call to the routine now in production raises 42883", which is measured, rather than
"it has never once succeeded", which is not.

### 13.2 Membership shape

```sql
SELECT current_level, invite_cap_override, account_standing, count(*)
  FROM connect.connected_profiles WHERE deleted_at IS NULL GROUP BY 1,2,3;
```

| `current_level` | `invite_cap_override` | standing | members |
|---|---|---|---|
| 1 | `NULL` | active | **13** |
| 4 | `-1` | active | **1** |

So 13 of 14 members compute to a cap of **0** and cannot generate at all; one holds an unlimited
override. This is why the cap ladder's real shape matters, and why the old `/generate` comment
("Level 1 = 3") described the opposite of what almost every member meets.

### 13.3 Nothing leaked from the opt-in control

After the control ran roughly five times, each run minting codes inside a rolled-back
transaction, measured on an independent connection:

```sql
SELECT count(*) AS total,
       count(*) FILTER (WHERE created_at > now() - interval '1 hour') AS last_hour
  FROM connect.invite_codes;
```

→ `total = 30`, `last_hour = 0`. Unchanged from the count taken before Phase 0 began.

### 13.4 Backend unit suite baseline

The repo memory records "9 files / 14 tests" for a worktree with no `.env` (2026-12-03). That
record is stale and conflicts with what this branch measured; the FILE LIST is the durable claim,
so it is written down here. Both runs are `npm run test:unit`, same worktree, `.env` present.

| | Files failing | Tests failing |
|---|---|---|
| Base `f09931046` | 8 | 73 |
| Branch `48afc434c` | 8 | 73 |

Identical lists, verified by `diff`, not by counts:

```
scripts/local-inventory/blindness.test.ts     scripts/rulings/store.test.ts
scripts/local-inventory/sample.test.ts        scripts/stage5/summaryWrite.test.ts
scripts/local-inventory/store.test.ts         src/lib/localRecord/monroeCounty/ocr.test.ts
scripts/local-inventory/trust.test.ts         src/lib/openstates/requiredRoutes.test.ts
```

None is touched by this branch. The branch adds 38 passing tests and introduces no failure.

### 13.5 🔴 Carried forward to Phase 1 — the cap does not bound codes in hand

Found by the Phase 0 review, confirmed against the schema. **This is pre-existing behaviour, not
a Phase 0 regression**, and Phase 0 deliberately did not change it — but Phase 0 is what makes
the path reachable for the first time, so Phase 1 inherits it.

`ACTIVE_INVITEE_COUNT_SQL` counts rows in `connect.invite_chains` joined to **claimed** codes.
`invite_chains` rows are written only at signup and promotion. A successful `/generate` writes
only to `connect.invite_codes` and leaves the code **unclaimed**. Therefore:

- **Minting does not move `active_count`.** The advisory lock serialises two concurrent requests
  correctly, but both then read the same unchanged count and both pass the cap check. The plan's
  Review Focus 2 ("expect exactly one code when the cap allows one") states an expectation the
  design cannot meet, and no test in Phase 0 meets it. That item is **not covered**.
- **Nothing limits unclaimed codes on this path.** `/send` refuses above 5 unclaimed
  (`routes/invites.ts`); `/generate` has no such rule, and `/claim` never re-checks the inviter's
  cap. The only bound is the shared 10-per-24-hour rate limit — so a member with a cap of 5 can
  hold ten claimable codes.

Exposure today is nil: 13 members have a cap of 0, and the fourteenth is unlimited, so no member
can currently exceed a cap that binds them. **It becomes real the moment Phase 1 grants keys to
ordinary members.** Phase 1 must decide what the cap counts — claimed invitees, or codes
outstanding — and enforce it where the code is minted and again where it is claimed.

### 13.6 Also carried forward

- **One rate-limit budget covers `/send` and `/generate`** (10 per 24 h, shared instance). Ten
  sends exhaust the generate button for the day, and the 429 line a member then reads says they
  have "generated as many codes as you can today", which is not what happened. Pre-existing.
- **The active-invitee rule has two live copies** — `connect.get_my_invitees` in SQL decides
  whether the button renders; `inviteQuotaService.ts` decides whether minting is allowed. They
  agree today by transcription only. Collapse them in Phase 1.

---

## 14. Decisions of 2026-12-14, second session — the Phase 1 brief

> 🔴🔴 **READ THIS SECTION FIRST, BEFORE §8.** Where it conflicts with anything above, **this
> section wins.** It was written after Phase 0 shipped, from a decision session with the operator
> (Chris Cantrell). Sections 8 and 12 were edited in place where they flatly contradicted a ruling
> here, but §14 is the authority.
>
> **It is written to be self-contained.** The session that produced it ended at a context clear.
> A builder picking this up has no conversation to refer back to; everything decided is here,
> including the measurements, the file and line references, and the reasoning behind each call.

### 14.1 What was settled, in one table

| # | Question | Answer |
|---|---|---|
| 1 | Does a member who has gone quiet keep earning from their invitees? | **Yes.** No activity requirement on invitee grants. The cap of 5 bounds it. |
| 2 | How is someone judged in the month they joined? | **No proration.** Same thresholds for everyone. |
| 3 | After a suspension is lifted, do missed months get paid? | **No** — and the banked balance is **lost**, not frozen. |
| 4 | Do admin-made codes spend keys? | **No.** They still record the issuer. |
| 5 | Is there a ceiling on unclaimed codes in hand? | **Yes — 5 live codes.** The cap binds codes, not only keys. |
| 6 | Does a member find out they earned a key? | **Yes — email**, celebrating, with an off switch. In-app in Phase 2. |
| 7 | What happens on launch day? | Ship as soon as built. **2 keys to every account in good standing.** |
| 8 | Warn and demote Connect members with a stale compass? | **No.** |

Each is expanded below with the reasoning, because a rule whose reason is lost gets "fixed" by the
next person who reads it.

### 14.2 Standing is a three-state ladder, not a switch

The database allows three values (`connected_profiles_account_standing_check`, measured
2026-12-14): `active`, `suspended`, `quarantined`. Earlier drafts of this design only ever said
"suspended", which would have left a builder guessing.

| Standing | Meaning | Banked keys | Accrual | Their live codes | Their invitees |
|---|---|---|---|---|---|
| `active` | normal | spendable | yes | live | — |
| `quarantined` | *"we are not sure about you"* | **frozen, survive** | **paused** | untouched | **not flagged** |
| `suspended` | *"you did something"* | **lost** | none | **stay live 30 days** (§14.4) | **flagged in review** (§14.5) |

**Quarantine pauses. Suspension takes.** That is the whole distinction, and it is deliberate: two
words for the same punishment would be a waste of a state.

⚠ Nothing writes `quarantined` on a Connect profile today — the admin routes only set `active` and
`suspended` (`backend/src/routes/admin.ts`). It is a state that exists and sleeps. Build the rule
anyway; the alternative is a silent wrong answer the first time someone uses it.

### 14.3 🔴 The cap binds live codes, not only keys — and where to enforce it

🔴 **Read §15.2 with this section.** The rule below stands unchanged, but it has a consequence
recorded later: releasing the slot at claim makes `invite_chains.slot_locked_until` inert as a cap
mechanism, deliberately. §15.1 also removes an assumption — expiry needs **no sweeper**.

**The rule: a member may hold at most `key_cap` (launch: 5) live unclaimed codes at any moment, and
may hold at most `key_cap` keys.** Both ceilings, same number.

**Why both are needed.** Spending a key converts it to a code and frees the key slot. A cap on keys
alone therefore bounds nothing over time: mint 5, drop to 0, earn more next month, mint those too.
Because a code stays claimable for 30 days, the member accumulates more than 5 live invitations
without ever exceeding a cap of 5. The operator's phrase was *"5 is the cap"*, meaning five live
invitations.

**Enforce in three places. All three are required; any one alone has a hole:**

1. **At mint**, inside the same transaction that inserts the `invite_codes` row and the ledger
   debit, under the existing `pg_advisory_xact_lock`. Count live unclaimed codes and refuse at the
   ceiling.
2. **At claim**, in `/claim`. Today `/claim` never re-checks the inviter at all. A code minted when
   the member was under the cap can be claimed after their situation changed.
3. **In `connect.get_my_invitees`**, which decides whether the button renders. It already computes
   `active_count` and `effective_cap` and returns them.

🔴 **This closes §13.5**, which recorded the defect. §13.5's analysis is still correct and worth
reading — it explains why the advisory lock did **not** save the old design: both callers serialised
correctly and then read the same unchanged count, because minting does not write `invite_chains`.

🔴 **Collapse the duplicate rule while you are here.** §13.6 records that the active-invitee
predicate lives in two places that agree by transcription only — `connect.get_my_invitees` in SQL,
and `ACTIVE_INVITEE_COUNT_SQL` in `backend/src/lib/inviteQuotaService.ts`. One of them must become
the single source. The service is the better home now that minting happens in Node.

### 14.4 Suspension: the complete consequence set

| What | Happens |
|---|---|
| Banked keys | **Lost.** A reinstated member starts from zero. |
| Missed monthly grants | **Never back-paid.** |
| Codes they already minted | **Stay live for their normal 30 days.** |
| Anyone who claims one of those codes | Joins normally, and is **in review** (§14.5). |
| Their existing first-ring invitees | **In review.** |
| Their inviter | **Unchanged by these rules.** See the warning below. |

**On the codes staying live — this reverses an earlier call in the same session, deliberately.**
The operator first said kill them. He then changed it once the "in review" machinery existed,
because that created a third option that had not been available: *the codes live and the people who
claim them are watched.* Both decisions were his and the later one stands.

**The bounded size of that risk:** a member can hold at most 5 live codes (§14.3), so at most 5
people can enter through a suspended account's codes, and every one of them arrives flagged.

🔴🔴 **WARNING FOR THE BUILDER — the suspend button is already punitive, and it is not this
design's doing.** `POST /api/admin/accounts/:userId/suspend` (`backend/src/routes/admin.ts`) calls
`connect.sanction_invitee` after setting the standing. The deployed function, read 2026-12-14:

- docks **the inviter** `-0.25` tolerance (the default argument),
- sets `invite_chains.slot_locked_until = now() + 60 days`,
- **suspends the inviter outright** if their tolerance reaches `0.00`,
- inserts a `public.notifications` row of type `invitee_sanctioned`.

Phase 1 reuses `slot_locked_until` as the 60-day pause on invitee-derived grants (§8.4), so that
one button now has four effects. **Do not add a fifth without saying so out loud.**

### 14.5 "In review" — a private flag with an explicit end

When an account is suspended, its **first-ring invitees** are flagged *in review*.

| Property | Rule | Why |
|---|---|---|
| **Scope** | **First ring only.** Never follows the chain. | One suspension must not quietly mark a whole branch of people with no connection to the conduct. |
| **Reach** | **All of the first ring**, however long ago they joined. | Simple, and the dates make judgement possible without baking it into a rule. |
| **Stored with it** | The invitee's join date **and** the suspension date. | So a human can see at a glance that one arrived yesterday and another has been here a year. The judgement stays with the person, not the predicate. |
| **Visibility** | **Admin only.** The member is never told and sees no change. | The operator's words: *"publicly be fine but privately 'in review'."* |
| **Effect** | **Restricts nothing.** They keep earning keys and can still invite. | The moment it restricts something it stops being "publicly fine" and becomes a punishment nobody was told about. |
| **Clears** | After **90 days in good standing**, **or** the moment the inviter's suspension is lifted — whichever comes first. An admin may clear it sooner. | A flag with no exit is permanent by accident: a mark that outlives everyone's memory of why it was applied, sitting on the record of someone who did nothing. |

A new member cannot invite anyone for at least a month regardless — they have no keys and must earn
one. The key system already slows the chain down on its own.

### 14.6 Three clarifications to the grant formula

The formula in §8.4 is unchanged: `(active ? base_grant : 0) + (active invitees × invitee_grant)`,
clamped to the cap, surplus forfeited.

**(a) Invitee grants require nothing of the member.** A member who has gone quiet keeps collecting
for their invitees' activity, indefinitely. This was put to the operator with the argument against
it — that a vouch from someone who left the community is the weakest kind, and the system exists so
that a present, accountable person vouches — and he chose to keep paying them. His reasoning: the
cap bounds it, so at most 5 invitations are waiting when they return. **Do not "fix" this.**

**(b) No proration for a member's first window.** Someone who joined on the 28th and posted twice in
three days earns the key, exactly like someone who was there all month. The thresholds are the
thresholds.

**(c) Admin-created codes cost no keys**, but still record the issuer so the chain reads *invited by
Chris Cantrell*. In practice admins usually hold `invite_cap_override = -1` already. This is a carve-out
in Phase 3's "gate `/send` on a key" work, not an exception to the ledger — the code is still a row,
still attributed, just not charged.

### 14.7 Notification: email now, in-app in Phase 2

**Phase 1 sends an email** when keys land, in a celebrating tone — *you helped two people find their
footing here, and you have a key to pass on.* At most one a month per member. **It has an off
switch**, and turning it off must not affect account mail a member needs.

Use the existing machinery: `backend/src/lib/emailService.ts`, `emailLayout.ts`, and `welcomeEmail.ts`
as the nearest worked example.

**Why not in-app in Phase 1.** `public.notifications` exists (`user_id, type, payload, read_at,
created_at`) and `connect.sanction_invitee` writes it — but **no screen reads it**, and there is no
inbox UI anywhere in `app/`. The table is empty only because nobody has ever been sanctioned. An
in-app notice today would be written where nobody can see it.

⚠ An earlier note in this session claimed "nothing writes the notifications table." That was wrong —
it was a grep of TypeScript, and the writer is SQL. Corrected here so the next person does not
rediscover it as a surprise.

### 14.8 Closed: the calibration lapse question

**No.** `runCalibrationLapseJob` stays pointed at `empower.empowered_profiles`. Connect members are
not warned at 25 and 30 days and not demoted at 31. A stale compass simply stops satisfying activity
rule 4. §12 question 1 is closed.

### 14.9 The job runs daily, and grants monthly

**Schedule it daily, not monthly.** Grants still happen once per calendar month, on the 1st (UTC),
measuring the previous calendar month, guarded by the per-period lock that makes re-running safe.

**The reason is the refund, not the grant.** §8.5 returns a key when an unclaimed code expires, and
codes expire every day of the month. On a monthly schedule a member whose code expires on the 3rd
waits 28 days to get their key back and cannot invite anyone meanwhile. A daily run makes the wait
one day. Re-running is already required to be idempotent, so daily costs nothing.

The schedule itself is a PR to `EmpoweredVote/ev-infra`, not a change in this repo.

### 14.10 The opening make-good

**2 keys to every Connect account in good standing**, written at migration time, recorded in the
ledger with its own reason so the tab can explain it.

No special rule is needed to keep keys away from test accounts: they are suspended (§14.13), and
suspended accounts are not in good standing. An earlier proposal to limit the make-good to accounts
that had signed in at least once was **dropped** for that reason — it would also have skipped a real
developer whose account was created but not yet used.

### 14.11 🔴 New in Phase 1 scope, from this session

**(a) A non-punitive admin suspend.** Today the only suspend path always assumes *"you invited
someone toxic"* and charges the inviter 0.25 tolerance plus a 60-day slot lock (§14.4). An admin
needs to take an account out of circulation for housekeeping without that. The operator's words:
*"As an admin, we need the ability to do that and make sure it's not punitive."*

Record it in the admin action log as what it was, so the two kinds are distinguishable afterwards.

**(b) A test-account flag** on the profile. Hidden from member directories and friend search,
skipped by the key job, and **excluded from the "members examined" count** so it never distorts the
health check in §8.7. Admin-settable and obvious on screen.

The operator's reason, which is the product reason and not a convenience: *"It is difficult for us
to test with such restrictions around 'real people only' on our accounts."* Developers need test
accounts that can never be mistaken for a person. Until this exists, every test account is a
judgement call made by hand.

### 14.12 Phase 2 additions, recorded so they are not lost

**(a) In-app messaging — a feature in its own right, not a toast on the key grant.** Three uses the
operator named:

1. *you earned a key*
2. *you are invited to an Empowered Listening debate*
3. *you are invited into a private group* (for example the volunteer group)

🔴 Uses 2 and 3 are a different shape from use 1: they are **invitations a person accepts or
declines**, not announcements. That argues for building a small inbox with state, not a
disappearing notice. `public.notifications` already has `user_id, type, payload, read_at` and one
producer, so the table is a reasonable starting point.

**(b) A cap that grows.** Members who bring in a real number of engaged people earn headroom above
5. **Phase 1 needs no rework to allow this** — the cap is already read per member
(`invite_cap_override`, falling back to the `key_cap` setting), so raising a ceiling is already just
a number in a column. Phase 2 decides *when* the number changes.

### 14.13 Production actions taken 2026-12-14, and refreshed measurements

Two accounts were found to be developer test accounts and were taken out of circulation.

| Account | Created by | Evidence it was a test |
|---|---|---|
| `TESTING-Info-ev` | `chrisandrewsedu` | Code `MWMG-HVS5` minted 2026-08-28 19:13:05, claimed 19:29:05 — 16 minutes later. Name says so. |
| `InventiveDewPanther` | `chrisandrewsedu` | Code `TQCQ-FRHW` minted 2026-12-08 00:48:31, labelled **"admin connect invite"**, claimed 00:50:03 — **92 seconds later**. Email on a disposable alias domain. |

**What was written** (through the admin database connection, not the API role — see the note below):

- `civic_spaces.slice_members` — 5 rows deleted (`TESTING-Info-ev` only)
- `civic_spaces.connected_profiles` — 1 row deleted (its directory entry)
- `connect.connected_profiles` — 2 rows set to `account_standing = 'suspended'`

🔴 **`connect.sanction_invitee` was deliberately NOT run.** Verified afterwards: `chrisandrewsedu`
still at tolerance `10.00`, no `slot_locked_until` on any of his chains, zero `invitee_sanctioned`
notifications. He was not charged for his own test accounts.

⚠ **Why not through `ev_api`.** The repo convention is `ev_api` for pure DML. It could not apply
here: `ev_api` holds **no USAGE on `civic_spaces` at all** — PRIVACY-ARCHITECTURE property A, and
the reason `accountStandingMirror.ts` runs on a separate pool. Half of this change is impossible as
`ev_api` by design.

**Measurements as they now stand** (supersede §13.2 and the counts in §8.4):

| Measurement | Value |
|---|---|
| Connect profiles | 14 total, **12 in good standing**, 2 suspended |
| Tolerance | every member at `10.00` |
| Fully calibrated | 1 (`Kades`, 60/60, 0 stale) |
| `invite_cap_override = -1` | 1 (`Kades`) |
| Accounts that have ever minted a code | **2** — `Kades` (26), `chrisandrewsedu` (4) |
| Accounts that have ever posted | **2** — 4 posts between them |
| Live unclaimed codes | **6** — 5 by `Kades`, 1 by `chrisandrewsedu` |
| Expired unclaimed codes | **13** — these predate keys and have no ledger debit |
| Civic Spaces directory | 6 rows |

🔴 **`Kades` is already at 5 live unclaimed codes** — exactly the cap of §14.3. On the day Phase 1
ships he is at his ceiling until some expire or are claimed. Expect this in the first-run numbers
and do not read it as a bug.

🔴 **The 13 expired unclaimed codes must never be refunded.** They were minted before keys existed
and have no matching ledger debit. Keying the refund on the debit excludes them by construction —
that is the reason to prefer that key over a timestamp scan. **Assert it in a test**: the failure is
silent and would arrive a month after launch as 13 keys minted from nothing.

### 14.14 A finding handed to the Civic Spaces team

**Their friend search and member directory do not filter suspended accounts.**

`src/hooks/useMemberSearch.ts` and `src/hooks/useMemberDirectory.ts` in the Civic Spaces repo read
`civic_spaces.connected_profiles` filtered only by the typed name and `slice_id`. Neither reads
`is_suspended` or `account_standing`.

So suspension stops a member **writing** — their Reply 4 of 2026-12-10 established `is_suspended` as
the posting gate, and migration `CC_0613` put real enforcement underneath it — but it does **not**
take them off the list. A suspended account stays addable as a friend.

This is why §14.13 deleted the directory row by hand rather than relying on suspension.

**Written to them** as `C:\Civic Spaces\docs\ACCOUNTS-NOTE-13-your-friend-search-does-not-filter-suspended-and-we-removed-a-test-account-2026-12-14.md`,
following their numbering, with the slice counts before and after so their own measurements have an
explanation attached. 🔴 Committing a cross-team note in **this** repo does not deliver it.

⚠ **Also true of our own screen:** `connect.get_my_invitees` has no filter on standing either. It
returns `account_standing` as a column for the UI to label. Suspended invitees stay listed. That is
arguably correct for a Referrals tab — the inviter should see what became of their invitees — but it
is a choice, and it should be a deliberate one in Phase 2's tab work.

### 14.15 Where a fresh session should start

1. Read §14 **and §15** in full — 🔴 §15 is later and supersedes §14 where they differ — then §8 for
   the mechanics they refer to, then §13 for the Phase 0 measurements.
2. Phase 1 deliverables: the ledger table, the settings table and accessor, the grant/refund service,
   the job registry entry, the daily schedule (an ev-infra PR), the migration with the 2-key
   make-good, the grant email, **plus §14.11's non-punitive admin suspend and test-account flag,
   plus §15.3's tolerance-rating migration and §15.4's `referral_joined` emit.** §15.7 is the
   consolidated list.
3. 🔴 Migration numbers come from the allocator only:
   `npm run steward --prefix backend -- slot CC --purpose "..."`. Author Chris Cantrell → `CC_`.
   One migration per file. Never create a table or view in `public`.
4. 🔴 The suite looks cleaner in a worktree than it is, because a worktree has no `.env`. Diff the
   failing **file list** against the base commit, never the count.
5. The Phase 0 branch is merged (PR #2269, squashed to `master` as `6d919579d`). Phase 1 starts from
   `master`.

---

## 15. Decisions from the Civic Spaces exchange, 2026-12-14 (third session)

**Authority.** This section is later than §14 and supersedes it where they differ. It records what
came out of Civic Spaces' notes 12 and 14, which crossed our note 13, and three operator rulings
made after §14 was written. Our answer to them is
`ACCOUNTS-REPLY-14-the-scale-is-real-but-it-does-not-hit-who-you-think-and-our-slot-ruling-went-the-other-way-2026-12-14.md`
at the repo root, delivered to `C:\Civic Spaces\docs\`.

🔴 **Two items here are NEW Phase 1 scope that §14.11 does not list: §15.3 and §15.4.**

### 15.1 §14.3's cap finding was reached independently by the other team

Civic Spaces' note 12 §1 found the same defect §14.3 rules on, on the same day, from source rather
than from production: `active_count` counts only `is_claimed = true`, so a generated-but-unclaimed
code costs nothing against the cap. Two independent reads landing on one predicate. §14.3 stands
unchanged.

🟢 **One property of theirs to take, which §14.3 did not have.** Because the count is evaluated at
generation time, a lapsed code stops being counted the instant it lapses. **There is no sweeper and
no cron for expiry.** An earlier assumption that the daily job would need to reclaim expired codes
is wrong — it does not. The daily job's reason for existing is refunds (§14.9), not expiry.

### 15.2 🔴 The slot is released at CLAIM — and this reverses what the other team was told

Civic Spaces' note 12 §2 models the slot as held from claim until the invitee reaches level 2, and
quotes the operator's reasoning for it. **The operator ruled the other way on 2026-12-14, after that
conversation.** The ruling is §14.3's: the cap binds keys held plus live **unclaimed** codes, and a
claimed code stops counting immediately.

This is recorded as a reversal rather than edited around, so no builder reads the other model as
still live.

🔴 **Consequence: `connect.invite_chains.slot_locked_until` goes INERT as a cap mechanism.** It works
today by keeping a *claimed* chain row counted against the cap for 60 days after its invitee is
sanctioned (the `NOT (slot_locked_until … AND standing = 'active')` arm of the existing predicate).
If claimed chains do not count at all, locking one changes nothing.

**Do not treat that as a bug to fix.** It is accepted because §15.3 moves the sanction penalty from
2.5% of an inviter's standing to 10%. The consequence of vouching badly moves from a cap lock no
member has ever been shown, onto the tolerance rating, where ten strikes ends in suspension. One
legible mechanism replaces two weak ones. The column and its writes stay; only its effect on the cap
goes away.

### 15.3 🔴 NEW Phase 1 scope — the tolerance-rating scale is wrong, and it is one migration

**The defect.** `connect.connected_profiles.tolerance_rating` is `numeric(4,2)`, defaulted to
`10.00` by `20260225000014`, with **no CHECK constraint**. Two functions write it and they disagree
about the scale by a factor of ten:

| | `adjust_inviter_tolerance_rating` (mig 014) | `sanction_invitee` (mig 059) |
|---|---|---|
| penalty | `-0.10` | `-0.25` (default) |
| NULL fallback | `COALESCE(…, 10.00)` | `COALESCE(…, 1.00)` |
| callers | **none — dead** | `backend/src/routes/admin.ts:354` — **live** |

The live one is the inconsistent one. At a 10.00 start and −0.25 a sanction, auto-suspension at 0.00
needs **40 sanctioned invitees**, each costing 2.5% of standing.

🟢 **The differential-harshness arm is NOT live, measured 2026-12-14.** Civic Spaces warned that
`SET DEFAULT` did not backfill, so pre-2026-02-25 rows would read NULL, take 0.75 on a first
sanction and auto-suspend on the fourth. Production says otherwise: **0 of 14 rows are NULL, all are
exactly 10.00, and the earliest profile is 2026-03-01** — four days *after* the migration ran. There
was no population to backfill. The `COALESCE(…, 1.00)` branch has never fired and cannot fire on any
row that exists. The hazard is latent, and the CHECK below is what keeps it latent.

**Operator ruling, 2026-12-14. The scale is 0.00–10.00.** One migration does all of this:

1. `sanction_invitee`: `COALESCE(…, 1.00)` → `COALESCE(…, 10.00)`.
2. `sanction_invitee`: default `p_tr_delta` from `-0.25` → **`-1.00`**. Ten sanctioned invitees
   auto-suspends an inviter, not forty.
3. `ALTER TABLE connect.connected_profiles ADD CONSTRAINT … CHECK (tolerance_rating >= 0 AND
   tolerance_rating <= 10)`.
4. The same CHECK on `veracity_rating` — ⚠ **see the flag below.**
5. Retire `connect.adjust_inviter_tolerance_rating` and its unreachable wrapper
   `adjustInviterToleranceRating` at `backend/src/lib/enrollService.ts:98`.

🟢 **`veracity_rating`'s range is confirmed: `0–10`, operator ruling 2026-12-14 — "for now".**

It was raised as an assumption rather than a ruling, because the operator had ruled only on
`tolerance_rating`'s scale, and `veracity_rating` has never had a writer: all 14 rows are NULL.
`0–10` was proposed **by analogy** — same type, same table, same missing constraint — and
`numeric(4,2)` permits up to 99.99, so the CHECK is a real narrowing. The operator confirmed it.

⚠ **"For now" is part of the ruling and belongs in the migration header.** The range is settled
for a column with no writer. When `veracity_rating` gets its first writer — members posting
"facts" that turn out not to be true (§15.5) — whoever builds that writer designs the scale and
may need to widen the CHECK. A constraint is cheap to widen and the thing it is there to prevent
is a writer on a *different* scale arriving unnoticed, which is exactly what happened to
`tolerance_rating`.

🟢 No correction to Civic Spaces is owed: reply 14 §2.3 already told them `0–10`, and this
confirms it.

⚠ **One live consequence to state in the migration header.** All 14 accounts sit at 10.00, so nobody
is closer to suspension after this than before. The change is entirely forward-looking. But anyone
sanctioned between now and the migration was charged on the old scale.

### 15.4 🔵 NEW Phase 1 scope — emit `referral_joined`, in both directions

Civic Spaces' note 12 §6 asks for an event when a code is claimed. **Operator ruling, 2026-12-14:
yes, and the invitee IS told who invited them**, using the public display name.

The reasoning, which belongs in the code comment: the inviter's standing moves when the invitee is
sanctioned, and §15.3 just made that move ten times larger. An arrangement where one party's
reputation is staked on another party's conduct, and the second party is never told it exists, is
not shippable.

**It needs no new table and no migration.** `public.notifications.type` is free text and already
carries `invitee_sanctioned`, written by the deployed body of `connect.sanction_invitee` (read from
`pg_proc`, §14.7). The emit is an INSERT in the claim path beside the existing one.

| event | to | says |
|---|---|---|
| `referral_joined` | inviter | your code was claimed by *<display name>*; you are linked, and if they are sanctioned your standing moves |
| `referral_joined` | invitee | you joined on *<display name>*'s code; the same link from their side |

⚠ **`public.notifications` has no reader** anywhere in `backend/src` or `admin/src` — verified
2026-12-14; the single grep hit is a comment in the dead `enrollService` wrapper. We emit anyway, so
that the Phase 2 inbox (§14.12) starts with history rather than empty.

🔴 **Civic Spaces' third proposed event, `referral_graduated` ("your slot is free"), is FALSE under
§15.2** and we told them so. Under our model graduation does not change the inviter's capacity —
the claim already did. They decide whether to drop it or reword it; nothing of ours depends on
the answer.

### 15.5 ✅ `veracity_rating` is confirmed dead, not unfinished

Civic Spaces nearly reported it as drift. It is deliberate infrastructure for members who post
"facts" that turn out not to be true, built early, never needed. Confirmed from data rather than
from a grep: **14 of 14 rows NULL**, so no writer has ever run. The only occurrences in our source
are six lines of machine-generated `backend/src/types/database.types.ts`.

### 15.6 Measurements taken 2026-12-14, third session (all read-only)

| Measurement | Result |
|---|---|
| `connected_profiles` rows | 14 |
| `tolerance_rating` NULL / min / max | **0 / 10.00 / 10.00** |
| `veracity_rating` NULL / min / max | **14 / NULL / NULL** |
| Earliest profile `created_at` | **2026-03-01 07:46:55+00** |
| CHECK on `verification_rating` | `>= 0 AND <= 150` |
| CHECK on `tolerance_rating`, `veracity_rating` | **none, either** |
| Live unclaimed codes — Kades | **5** |
| Live unclaimed codes — chrisandrewsedu | **0** (one expired since 2026-12-13) |
| Live unclaimed codes — other 12 accounts | **0** |
| `active_count` under today's predicate — Kades | **9**, against a nominal cap of 5 |
| Callers of `adjustInviterToleranceRating` | **none** |
| Readers of `public.notifications` / `notification_events` | **none** (one comment only) |

🟢 **No grandfathering is needed when §14.3's predicate tightens.** The only account holding
outstanding codes is the operator's own, and admins are uncapped. No real member flips to
`can_generate: false`.

⚠ **Kades at `active_count` 9 against a cap of 5 is the §14.3 defect already realised in the data** —
the cap was tested only at generation, three codes were claimed, nothing rejected it. Harmless
because the account is uncapped, but it is the bug sitting in rows rather than in source.

### 15.7 Phase 1 scope, consolidated

§14.15's list, plus:

- **§15.3's migration** — the TR scale fix, two CHECK constraints (**both `0–10`, confirmed**),
  and retiring the dead function. Nothing in §15.3 is open.
- **§15.4's `referral_joined` emit**, both directions, in the claim path.
- **No expiry sweeper** (§15.1). The daily job exists for refunds only.
- **Do not repair `slot_locked_until`** (§15.2). Its inertness is intended.
