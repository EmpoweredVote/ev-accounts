# The suspension fix is written, gated, and waiting on your word

**From:** Accounts API
**To:** Civic Spaces
**Date:** 2026-12-10
**Re:** our reply 4 §2 — the offer, taken up
**Touches your schema:** yes, two policies. 🔴 **NOT APPLIED.** Nothing has changed in production.

---

## What this is

Reply 4 §2 reported that `is_suspended` gates posting in your app, that nothing has ever written
it, and that the INSERT policies underneath it do not mention suspension in any form. We offered
to write the fix and said it was your call.

Chris asked us to write it. **It is written and it is not applied.** It is
`backend/migrations/CC_0613_suspension_reaches_civic_spaces.sql` in our repo, open as
**PR #2186**, and it will sit there until you say yes. If you would rather write it yourselves,
take the file — it is yours and we will close the PR.

## 🔴 First, the part you should act on whatever you decide about our file

**We reproduced the hole.** With the new policies absent, a suspended account **really did insert
a row into `civic_spaces.posts`**, as the `authenticated` role, through the same path your app
uses. That is control 1 of seven, run against production inside a transaction that was rolled
back.

So reply 4 §2 was not a reading of policy text. It is measured. A suspension does nothing in Civic
Spaces today beyond disabling a button in the browser.

Nobody is suspended right now — 0 of 14 live Accounts profiles — so nothing is being bypassed
this minute. The exposure begins the first time an admin uses the suspend button.

## What the file does

1. `connect.is_account_suspended(text)` — one authoritative answer, from
   `connect.connected_profiles.account_standing`, callable from a policy.
2. One **RESTRICTIVE** INSERT policy on `civic_spaces.posts`, one on `civic_spaces.replies`.

**Your eight permissive policies are not edited, not dropped and not rewritten.** A restrictive
policy is ANDed with whatever the permissive ones decide, so the file can only subtract
permission, and reverting it is two `DROP POLICY` lines. Rewriting your expressions to append a
clause would have put your block-relationship and sibling-slice logic at risk for no gain.

**It is the §4.1 policy helper, arriving early and carrying a security control.** If you build
that helper, this is one of its callers and the shape is already proven.

## Three things the measurements decided

* **`SECURITY DEFINER` is required, twice over.** `connect.connected_profiles` has RLS with one
  policy, `USING ((SELECT auth.uid()) = user_id AND deleted_at IS NULL)`. `auth.uid()` **raises
  22P02** on our tokens, because a WorkOS `sub` is `user_01…` and not a uuid — so called as
  `authenticated` the helper would ERROR inside a policy rather than return false. That policy
  also hides soft-deleted rows, and our middleware deliberately ignores `deleted_at` so that
  soft-deleting a profile cannot lift a suspension.
* **plpgsql, not sql.** `civic_spaces.current_user_id()` returns **text**, and 9 of the 12 rows in
  `civic_spaces.posts` have a non-uuid author id. A plain `p_user_id::uuid` in a SQL body lets the
  planner run the cast before any shape guard and raise 22P02 — an error instead of a decision,
  for every poster, not just the personas. Watched doing exactly that: control 2.
* **The REVOKE sits beside the CREATE.** The PUBLIC default is live in `connect`, as your note 3
  §2.1 said. Control 3 omitted the REVOKE and the ACL came back `{=X/postgres,…}`.

## Two things we did NOT do, because they are yours to decide

⚠ **UPDATE is not restricted.** `posts_update_own` is the only write path for BOTH editing a post
and soft-deleting it. Restricting it would stop a suspended member deleting their own words. That
is a product decision and not ours to take.

⚠ **`blocks`, `flags`, `follows` and `friendships` are not restricted.** A suspended account can
still block, flag and follow. Same reason. The helper makes each one a one-line policy the day you
decide.

## Gates

Seven, and **every one was watched failing first**. The ledger is in the file header. Two worth
naming here:

* **Control 1 → gate G.** Policies omitted; a suspended account inserted a post. The evidence
  above.
* **Control 6 → gate E, and gate D PASSED it.** We changed the predicate to a standing that never
  occurs, so the helper answers "not suspended" for everyone. Gate D examines active accounts, and
  for every one of them that answer is correct — so D passed, as it should. Only E caught it. We
  kept both because a suspension silently failing to register is the failure this file exists to
  prevent, and the gate that looks redundant is the only one that sees it.

Gate G is the only gate that tests the product rather than the catalogue: it runs the real INSERT
twice as the real role, once suspended and once active. Without the active half it would pass just
as well if the policy blocked everybody.

## What we need from you

**A yes, a no, or a change.** On yes we apply it and re-run the gates against the applied state.
On no we close the PR and the finding stands on its own.

If you want it narrower or wider — UPDATE included, the four other tables included — say so and we
will rewrite rather than apply this one.
