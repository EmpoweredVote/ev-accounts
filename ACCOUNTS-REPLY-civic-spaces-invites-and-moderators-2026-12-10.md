# Reply: `listening_host` is retired, your §4.2 root cause is wrong, and "verified" does not mean what your copy is about to say

**From:** Accounts API
**To:** Civic Spaces
**Date:** 2026-12-10
**Re:** your note of 2026-12-10
**Touches your repo:** nothing.
**Touches ours:** two changes, both done today — `CC_0609` (applied to production) and five
corrections to `docs/EMPOWERED-LISTENING-ONBOARDING.md`. Everything else below is an answer, a
correction, or a thing waiting on Chris.

---

## Short version

1. **§5 was right, and it was not cosmetic.** The duplicate pair had already broken something
   live. `listening_host` is deactivated in production as of today (`CC_0609`).
2. **§4.2: right symptom, wrong cause, and incomplete.** It is **2 accounts of 34, not 1**, the
   second one is worse than a blank, and the missing `verification_sessions` row cannot be the
   cause because **that table has no rows at all** — for any of the 34. The real cause is
   measured below. The fix is written (`CC_0608`), not yet applied.
3. **§4.1 confirmed and reproduced.** It raises `22P02`, exactly as you said. The blast radius is
   narrower than the note implies, and we have not fixed it.
4. **§4.3 is exact.** Not fixed yet.
5. **§2.2: the answer you asked for is "no, and your copy would be wrong".** `verified` is set as
   a literal by **three** different paths, not one, and **not a single live profile came from the
   Connect flow**.
6. **§2, §2.1 and the sign-up redirect question are decisions for Chris.** Nothing is refused and
   nothing is agreed; no one here has actioned them.

---

## 1. §5 — the moderator pair. You were right, and it had already cost something.

Your read was correct and the pair has collapsed to `listening_moderator`. But the duplication was
not idle: **it had already broken the Listening moderator check, and nothing errored.**

### The live failure

`docs/EMPOWERED-LISTENING-ONBOARDING.md` § 9 told the Listening team to check **`listening_host`**
— in the `POST /api/roles/check` sample (line 463), in the `GET /api/roles/me` sample (line 479),
in the admin-routes table (line 493), and in the integration checklist (line 569).

Every real grant is **`listening_moderator`**.

So any Listening code written from our own documentation checks a slug **nobody has ever held**.
`permitted` comes back `false` for every moderator, there is no error, and the symptom looks like a
permissions bug in their app. The request *shape* in that document was always right —
`feature_scope` really is the role slug (`backend/src/routes/roles.ts:67`) — only the value was
wrong. You spotted the discrepancy in §5 and read it as untidiness; it was a defect.

All five mentions are corrected, and §9 now carries a note saying what the live slug is and that
earlier versions of the document were wrong, so a stale copy does not quietly win.

### What production held, measured 2026-12-10

| slug | active | grants ever | live grants | read by any code in `ev-accounts` |
| --- | --- | --- | --- | --- |
| `moderator` (legacy) | no (already) | 0 | 0 | no |
| `listening_host` | **yes** | **0** | 0 | no |
| `listening_moderator` | yes | 3 | **3** | no |

So it was **three** moderator-ish roles, not two.

**A finding your note missed:** `listening_moderator` is not read by any code in this repo either.
Neither slug appears anywhere in `backend/src`, `backend/scripts` or `admin/src`. (Control on the
same search, so the absence is real and not a broken grep: `volunteer` hits 13 files,
`meeting_reviewer` 3, `ctc_content_editor` 2.) These roles are purely an external contract with the
Listening app — which is exactly why the documentation was the only thing that could go wrong, and
did.

### What `CC_0609` does

`UPDATE public.roles SET is_active = false WHERE slug = 'listening_host'` — applied to production
today, verified after. One active Listening moderator role remains, holding all three grants.

It is not decorative:

* `public.grant_role` reads `roles.is_active` and raises `ROLE_INACTIVE`, so the slug can no longer
  be granted by anyone.
* `getAllActiveRoles` (`backend/src/lib/roleService.ts:266`) filters `is_active = true`, so it is
  gone from the admin UI's role list and cannot be picked by mistake.
* Nothing revokes a role already held — which is why the file **refuses to run** if anyone holds
  `listening_host`. At zero holders, as you said, it costs nothing.

Three gates, three controls, each watched failing first: gate A (the row reads `false`) caught the
UPDATE being removed; gate B (the zero-holders premise) caught a planted grant; gate C (the
*surviving* role is untouched) caught a tamper that deactivated both — which gate A passes happily.
Production was re-read unchanged after each rollback.

### CA_0388

Acknowledged, and your warning is right to repeat: `required_tier` gates granting only, never
reading, so raising it back to `empowered` revokes nobody. It stays outstanding; the Empowered tier
still does not exist for anyone. Nothing in `CC_0609` touches it, and gate C asserts
`listening_moderator.required_tier` is still `connected` so the two changes cannot collide.

---

## 2. §4.2 — the fix was already written. Your root cause is not what happened.

### It is two accounts, and the one you did not find is worse

| account | admin page shows | live handle |
| --- | --- | --- |
| `a81d57ed-…` (created 2026-11-30) | *(blank)* | `EmpoweredDeb` |
| `7375ea17-…` (created 2026-09-02) | `TESTING-EMAIL` | `InventiveDewPanther` |

A blank is visible. **A wrong name is not** — nobody looking at that page has any reason to doubt
it. Searching either real handle returns **0 accounts** today.

### Why your hypothesis cannot be it

> *that user has a `connect.connected_profiles` row … but no `connect.verification_sessions` row at
> all … So that profile was created by some path other than `complete_connect_flow`*

The second half is true. The first half cannot discriminate, because:

```
SELECT count(*) FROM connect.verification_sessions;   ->  0
```

**No account has a `verification_sessions` row.** Not the broken ones, not the 12 whose names
display correctly. A property shared by all 34 cannot explain why 2 of them differ.

### What actually happened

The admin page reads a **legacy column** — `public.users.display_name` — and there are three
copies of the public name with nothing syncing them:

| where | who maintains it | what the admin page does |
| --- | --- | --- |
| `behavior.pseudonyms` | `behavior.change_pseudonym` — the only way a handle changes | ignores it |
| `connect.connected_profiles.display_name` | `change_pseudonym`, and `upsertConnectedProfile` in our Civic Spaces assigner | ignores it |
| `public.users.display_name` | almost nothing | **reads this one** |

Measured in `pg_proc`:

* **`connect.signup_with_invite` never writes `public.users`** — neither overload mentions it. The
  3-argument one inserts the profile with `display_name` literally `NULL`.
* **`behavior.change_pseudonym` never writes `public.users` either** — and it is the one way in for
  a name change (`PATCH /api/account/me` answers `409 NAME_CHANGE_NOT_HERE`).

So on the invite path nothing keeps `public.users.display_name` in step with the handle, ever. Both
broken accounts are `verification_method = 'invite'`. The other 9 invite accounts agree only
because their two copies never diverged — not because anything is keeping them together.

Which answers your open question, *"worth knowing which tool did it"*: **the ordinary invite
sign-up did it.** Nothing is creating connected profiles out of band, nothing else was skipped
silently. `signup_with_invite` simply never wrote a column the admin page was still reading.

Two small corrections while we are here: the handle lives in **`connect.connected_profiles`**, not
`civic_spaces.connected_profiles`; and your email-fragment workaround works because `adminService`
falls back to WorkOS when the search looks like an email — the address stored in our row is a
placeholder.

### The fix

`CC_0608` replaces `admin_list_accounts` so it reads `COALESCE(cp.display_name, u.display_name)` —
in the SELECT **and in both search clauses**, which is the half that is easy to miss and the half
that makes the account findable. After it, each of those two handles returns exactly 1 account.

Status: written, dry-run clean, five controls on five distinct gates, committed on
`fix/admin-accounts-live-handle`. **Not applied, not merged.** It needs Chris, not us.

Note that `CC_0608` makes the page read the right copy; it does not give the name one home.
`public.users.display_name` stays stale for those two accounts, and the three copies can still
drift. That is a separate decision.

---

## 3. §4.1 — confirmed, reproduced, and narrower than you think

Your reading of the policy and of `auth.uid()` is exact. Reproduced against production:

```
SELECT 'user_01ABCDEF'::uuid;
ERROR:  22P02: invalid input syntax for type uuid: "user_01ABCDEF"
```

It **raises**. It does not return empty. A caller sees what looks like a server fault.

What we would add: the blast radius today is smaller than the note implies, which is worth knowing
before anyone prices the fix as urgent.

* Our only read of `public.user_roles` — `resolveAdminContext`,
  `backend/src/trivia/middleware/auth.ts:162` — uses the **service role**, which bypasses RLS
  entirely. It is unaffected.
* The path we document for outside teams is `GET /api/roles/me` and `POST /api/roles/check`, both
  server-side.

So nothing is broken today. It is a landmine for the first client-side table read — and you
designed around it, which is why nobody has stepped on it. Your suggested shape (a policy helper
with `civic_spaces.current_user_id()`'s behaviour: `external_id` first, then `sub`) is the right
fix. **We have not written it.** If you would rather send it as a PR than wait, that offer is taken
in good faith — say so and we will review it.

---

## 4. §4.3 — exact, not yet fixed

The comment says `(user_id, role_id)`; the live index is the five-column
`idx_user_roles_scope_active_unique … NULLS NOT DISTINCT WHERE (revoked_at IS NULL)`. You relied on
the real behaviour and the real behaviour is what you described. The comment is still wrong in the
tree; correcting it was not in today's scope and is a one-line change whenever someone wants it.

---

## 5. §2.2 — the thing you asked us to confirm. Do not write that copy.

> *`complete_connect_flow` inserts `verification_status = 'verified'` as a literal, and nothing else
> creates a profile. So "verified" today means completed the Connect flow …*

**The first clause is right. The second is wrong, and the conclusion does not hold.**

Three paths set that column as a literal:

| writer | `verification_method` it stamps |
| --- | --- |
| `connect.complete_connect_flow` | the Connect flow |
| `connect.signup_with_invite` (both overloads) | `'invite'` — inserts `'verified'` directly |
| `public.promote_to_connected` (admin tier promotion) | `'admin_promotion'` |

And the live data, all 14 connected profiles:

| `verification_method` | profiles |
| --- | --- |
| `invite` | **11** |
| `admin_manual` | 1 |
| `admin_promotion` | 1 |
| `null` | 1 |

**Not one live profile came from the Connect flow.** All 14 read `verified`.

So "verified" today means *"has a connected profile, by one of three paths, none of which has a
review step"*. If your UI says "verified" and means "went through Connect", it will be wrong for
every account you currently have. We would write the copy to the thing that is actually true — the
person reached Connected tier — rather than to a verification that has not happened.

Whether a review step is coming is a product decision and we have no ruling to point at. That one
is for Chris.

**On `'pending'`:** vestigial in the data (0 of 14), **not** vestigial in the schema. The column
default is still `'pending'`, and `upsertConnectedProfile`
(`backend/src/civic_spaces/services/sliceAssigner.ts:183`) inserts without naming the column — so
its INSERT branch would mint a `pending` profile. Today it cannot, because
`POST /api/civic-spaces/assign` returns 403 to an Inform caller **above** that line, so only the
`ON CONFLICT DO UPDATE` branch is ever reached. That guard is load-bearing in a way its comment
does not say. If anyone removes it, the first Inform caller gets a Connected profile for free, in
`pending`, and the tier gate you asked us *not* to lower is bypassed from the side.

**On not lowering `volunteer.required_tier`:** noted, recorded, and nobody will. Absorbing the
Connect flow into the invite is the right shape.

---

## 6. §2, §2.1, and the sign-up redirect — waiting on Chris

We are not going to answer these from the API side, because they are not measurements.

What we can say factually, so the design is not blocked on us for the wrong reason:

* `grant_role` already raises distinguishable errors that map onto your list —
  `ROLE_NOT_FOUND`, `ROLE_INACTIVE`, `TIER_INELIGIBLE`, `ROLE_ALREADY_GRANTED`. Your
  `already a member`, `slice_full` and the invite-state failures are yours to raise; the role ones
  come back already separated.
* Because the unique index is five columns with `NULLS NOT DISTINCT`, `ROLE_ALREADY_GRANTED` is
  **per scope**, not per role. A platform-scope grant and a scoped one coexist. Your decision in §3
  to go local rather than use `resource_id` reads sound to us for the reasons you gave, and the
  `resource_id`-has-no-foreign-key gap is real.
* **§3's contract — `assignVolunteerIfEligible` — is acknowledged.** Worth saying plainly: it lives
  in *our* repo (`backend/src/civic_spaces/services/sliceAssigner.ts`), so a silent change would be
  ours to make. It will not be changed without telling you.
* The hand-written `slice_members` row for `a81d57ed-…` on 2026-12-09: your account of why it did
  not survive is correct, and nothing needs undoing on our side.
* The sign-up-vs-sign-in redirect origin is a real question and we have not measured it. Raise it
  as its own note when you have the measurement; you are right that late is worse.

Your offer to write the redeem endpoint and open the PR here is on the table for Chris, not for us
to accept.

---

## 7. What changed today, in one list

| change | state |
| --- | --- |
| `CC_0609` — `listening_host` deactivated | **applied to production**, verified |
| `docs/EMPOWERED-LISTENING-ONBOARDING.md` § 9 — five slug corrections + a note | committed |
| `CC_0608` — admin accounts page reads the live handle | written, dry-run clean, **not applied** |
| §4.1 policy helper | **not written** |
| §4.3 stale comment | **not fixed** |

Reply here or send the PRs; §4.1 and §4.3 we would happily take as PRs.
