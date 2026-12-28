# Dated expiry for rotating council designations

**Date:** 2026-12-27
**Status:** design, awaiting approval
**Repo:** EmpoweredVote/ev-accounts (schema, function, schedule, data). **No frontend change.**
**Supersedes:** `2026-12-17-rotating-council-designations-design.md`, whose approach was overtaken
by migration 1863's parenthetical rule actually shipping (migration 1962, PR #2306, merged
2026-12-23). That document's §7.4 finding about the profile title path is preserved in §6 here.

---

## 1. Intent and why

The site now shows Culver City's Mayor and Vice Mayor, because migration 1962 appended a
parenthetical to two council seat titles: `Council Member (Mayor)`. That is migration 1863's
shipped rule — *an office title records the seat as the ballot elects it; a rotating designation is
appended in parentheses and never replaces the seat identity.* It works, it needed no code, and
`groupHierarchy.js` already promotes such a title into its own "Mayor" sub-group that sorts first.

**It has one defect: a parenthetical is plain text in a column, so it never expires.** On
2027-12-13 Culver City's council will choose a new Mayor, and the site will keep showing Bryan Fish
until a human notices and writes a migration.

This is not one city's problem. Measured 2026-12-27 against production:

| | |
|---|---|
| Offices whose parenthetical names an executive role | **35**, every one currently filled |
| Governments holding them | **20** |
| How many carry any end date | **0** |
| Offices whose parenthetical is a *seat identity* (`(At-Large 9)`, `(District 3)`) | **1,233** |

Those 35 are 35 mayors, vice mayors and mayors pro tem that can silently go stale. The 1,233 are
the reason this must be built carefully rather than with a regular expression.

**The purpose of this work is to give a designation a start and an end date, and to let the
database put the parenthetical on and take it off on those dates, with no human acting on the
day.** That is the same discipline already ruled for election transitions: write it at
certification, future-dated, never on the day.

## 2. Goals

- Every rotating designation carries an explicit end date. There is no way to write one without.
- The stored title matches the designation's date window without anyone acting on the day.
- Next December's designation can be written **now**, future-dated, and will apply itself.
- **No read path changes.** Browse, profile, Civic Spaces, the Record Guide, `groupHierarchy`'s
  Mayor sub-group and all 31 backend files that build `office_title` keep working untouched.
- A sweep that stops running, or that meets something it does not understand, is **detected**.
- The mechanism generalises to all 35 without further code.

## 3. Non-goals

- **Changing how a designation is displayed.** Migration 1863's parenthetical rule stands exactly
  as written. This work changes *when* the parenthetical is present, never *what it looks like*.
- Composing titles at read time. Considered and rejected — see §6.
- Scraping reorganization results. Rows are written by hand from a citable source.
- Touching the 1,233 seat-identity parentheticals, or any office without a designation row.
- Back-filling historical mayors. The schema must permit it; this work does not do it.
- Changing `office_terms`, the seat math, or the `coverage.js` ruling that a rotating mayoralty is
  not a seat.

## 4. Anti-goals — what would make this a failure even if it shipped

- **A corrupted seat title.** If the sweep ever strips `(At-Large 9)` from a Bangor seat, or writes
  a parenthetical onto an office that should not have one, that is a data-integrity failure worse
  than the problem it was built to solve. 1,233 offices are one bad predicate away. The sweep must
  touch **only** offices named in the designation table, and must revert to an **explicitly stored**
  base title, never one inferred by pattern.
- **A silently stale mayor.** A job that quietly stops running recreates today's bug while
  advertising that it is fixed. That is worse than today, because nobody is looking any more.
- **Clobbering a human edit.** If someone fixes an office title by hand and the sweep overwrites it
  that night, the sweep has become an adversary. It must refuse what it does not recognise.
- **Seat math moving.** Culver City must still return exactly five members.
- **An open-ended designation.** That is precisely the present bug, so the schema must make it
  impossible rather than merely discouraged.

## 5. Constraints

| Constraint | Consequence |
|---|---|
| The designation is stored in `offices.title`, and 31 backend files read it | Expiry must happen by **writing the column**, not by composing at read time |
| 1,233 offices carry non-executive parentheticals | The base title must be **stored**, never inferred. This is the single most important constraint here |
| The DB runs **UTC**; `CURRENT_DATE` turns over at 4–5pm Pacific the day before | A designation lapses on the evening before its nominal date, Pacific. Same behaviour migration 1955's transition already had; state it, don't fight it |
| `pg_cron` 1.6 is installed, with **19 active jobs**, all `postgres` on database `postgres` | No new infrastructure. Follow the existing job conventions exactly |
| The project's established pattern is a **run + assert pair** (`frozen-invariant-weekly` / `frozen-invariant-assert`, and three more) | The assert job is part of this design, not an optional extra |
| `static guards` CI blocks `essentials.office_terms` writes lacking an `@incumbency-decision:` line | This writes `essentials.offices`, so that gate does not fire. Normal slot-allocator and apply discipline still applies |
| `mcp__supabase-local` **is production** | Slot from the allocator, applied by hand as `postgres`, verified on row counts |
| Migration 1863's rule | The display contract is unchanged and must stay unchanged |

## 6. Approaches considered

**A. A dated designation table plus a nightly sweep that writes `offices.title` — chosen.**
A small table holds the designation, the base title to revert to, and the window. A `pg_cron` job
applies the parenthetical when the window opens and removes it when the window closes.
*Trade-off, stated plainly:* the title remains **stored**, so correctness depends on a job running.
There is a boundary window of up to a day, and a failed job leaves a stale title. The assert job
exists to convert that silent failure into a loud one. Accepted because the alternative costs far
more and this keeps every read path untouched.

**B. Compose the title at read time from a dated designation.**
Correct by construction — a designation cannot be stale if it is never stored. This was the chosen
approach in the superseded 2026-12-17 document.
*Rejected:* `office_title` is assembled across 31 backend files, and the profile title is not
rendered in essentials at all. `Profile.jsx:114` hands the whole politician object to
`PoliticianProfile` from `@empoweredvote/ev-ui`, which paints the title internally — and **an ev-ui
tag push moves seven products**. It would also mean either migrating all 35 existing parentheticals
or running two mechanisms side by side. The cost is an order of magnitude above A for a defect A
addresses adequately.

**C. Date columns directly on `essentials.offices`.**
*Rejected:* it puts three nearly-always-null columns on 1,233+ rows, cannot express a sequence of
designations over time, and offers nowhere to record the source or the basis of the end date.

**D. Reminder only — no mechanism.**
*Rejected:* it is the present situation.

**Decision: A.** Expiry is enforced by data and a scheduled job; display is unchanged.

### 6.1 Why an end date is not a forbidden projection

The standing ruling is to **display** projections and not **store** them as facts — the reason the
11 open LA `term_end` values were left alone.

An expiry date is a different kind of thing, and the design rests on the distinction: it does not
assert that something is true, it **withdraws a claim we are no longer willing to make**. If the
projected date is wrong, the site shows `Council Member` — which remains true, merely less
specific. The failure mode is understatement, never falsehood. That is why the column
`expiry_basis` exists: every row says whether its end date is `sourced` or `projected`, so the two
are never confused, and a projected date can be upgraded when the city publishes one.

**This is the one judgement in this design that is the operator's to confirm, not the builder's.**

## 7. The design

### 7.1 Schema — `essentials.office_designations`

| column | type | note |
|---|---|---|
| `id` | uuid pk | |
| `office_id` | uuid NOT NULL → `essentials.offices(id)` | the seat carrying the designation |
| `politician_id` | uuid NULL → `essentials.politicians(id)` | who holds it, for the record and for later audit |
| `designation` | text NOT NULL | what goes inside the parentheses: `Mayor`, `Vice Mayor`, `Mayor Pro Tem` |
| `base_title` | text NOT NULL | the exact title to revert to: `Council Member`. **Stored, never inferred** |
| `effective_from` | date NOT NULL | |
| `expires_after` | date **NOT NULL** | the point of the whole design |
| `expiry_basis` | text NOT NULL CHECK IN (`sourced`, `projected`) | §6.1 |
| `source` | text NOT NULL | citable origin of the designation |
| `notes` | text NULL | |
| `created_at` | timestamptz NOT NULL DEFAULT now() | |

Constraints:

- `CHECK (expires_after >= effective_from)`
- `CHECK (designation !~ '[()]' AND base_title !~ '[()]')` — neither half may smuggle in a
  parenthesis, so the composed title can always be decomposed.
- An **exclusion constraint** on `office_id` and `daterange(effective_from, expires_after, '[]')`
  with `&&`, in the same spirit as `office_terms_no_overlap`: one seat cannot carry two
  designations at the same time. Inclusive at both ends, matching the existing constraint.
- A second exclusion preventing two live `Mayor` rows in the same government. This needs the
  government reachable from the row — `offices → chambers → government_id` is two joins away, so it
  requires either a denormalised `government_id` column kept honest by a trigger, or an immutable
  helper function. **Left to the builder (§9), with a denormalised column as the suggested answer**,
  since an exclusion constraint cannot call a non-immutable function.

### 7.2 The sweep — `essentials.sweep_office_designations()`

For each designation row, compute what the title **ought** to be today:

```
expected := CASE
  WHEN CURRENT_DATE BETWEEN effective_from AND expires_after
    THEN base_title || ' (' || designation || ')'
  ELSE base_title
END
```

Then, and this is the part that matters most:

> **Before writing, check that the office's current title is either `base_title` or the composed
> title. If it is neither, do not touch the row.** Count it as a conflict and record it.

That single rule is what keeps the sweep from becoming an adversary. If a human renames an office,
or a future migration changes a seat's identity, the sweep notices that it no longer understands
the row and leaves it alone — loudly. Without this rule the job would quietly overwrite other
people's correct work every night.

Only titles that differ from `expected` are updated, so a steady-state run writes nothing.

Each run appends one row to `essentials.office_designation_sweeps`:
`run_at`, `applied`, `expired`, `unchanged`, `conflicts`, `details jsonb`.

### 7.3 The assert — `essentials.assert_last_office_designation_sweep_ok()`

RAISEs an exception when the most recent sweep is missing, older than ~36 hours, or recorded any
conflict. Scheduled a few minutes after the sweep, exactly as `frozen-invariant-assert` follows
`frozen-invariant-weekly` and `anon-execute-sweep-assert` follows `anon-execute-sweep-weekly`.

This is what makes a stale mayor loud instead of silent, and it is the reason approach A is
acceptable at all.

### 7.4 Schedule

Two daily `pg_cron` jobs as `postgres`, at a time not already occupied (existing jobs cluster at
02:00, 02:47, 03:07, 03:22, 03:40, 04:13, 05:30, 06:23, 06:33 and 08:17 UTC). Exact minutes left to
the builder.

⚠ Because the database is UTC, a designation dated `expires_after = 2027-12-12` stops being applied
at the first run after UTC midnight on 2027-12-13 — roughly **4–5pm Pacific on 2027-12-12**. The
reorganization meeting is the evening of 2027-12-13. So the site reads `Council Member` for about a
day before the new Mayor is chosen, and continues to until someone writes next year's row. That is
the intended, correct failure.

### 7.5 Data — Culver City, two rows

| office | base_title | designation | effective_from | expires_after | basis |
|---|---|---|---|---|---|
| `b70b6ff5-…` (Fish) | `Council Member` | `Mayor` | 2026-12-14 | **2027-12-12** | projected |
| `729f178e-…` (McMorrin) | `Council Member` | `Vice Mayor` | 2026-12-14 | **2027-12-12** | projected |

**Why 2027-12-12, and why this is evidence rather than a guess.** The City Clerk's own *Notice of
City Council Reorganization* states that regular meetings are held "the second and fourth Monday of
each month." Reorganization has fallen on the **second Monday of December** in every year we have a
date for:

| year | second Monday | observed reorganization |
|---|---|---|
| 2022 | 2022-12-12 | 2022-12-12 ✓ |
| 2023 | 2023-12-11 | 2023-12-11 ✓ |
| 2024 | 2024-12-09 | 2024-12-09 ✓ |
| 2026 | 2026-12-14 | 2026-12-14 ✓ |

Four for four. The second Monday of December 2027 is **2027-12-13**, so the designation lapses the
day before.

⚠ **What we could not establish.** The Culver City Charter text was not retrievable — both
`codelibrary.amlegal.com` and `library.municode.com` returned HTTP 403. So we do **not** know
whether the charter fixes the reorganization meeting by rule, nor whether a Mayor holds over until
a successor is chosen. One city page still describes an April selection, which the December
practice has evidently replaced. The end date is therefore `projected`, not `sourced`, and
upgrading it is a reason to ask the City Clerk directly.

### 7.6 Phase 2 — the other 33

Out of scope for the first change, in scope for the work. Once the mechanism is live and has
survived one real expiry, the remaining 19 governments get sourced the same way: find the governing
rule or the observed pattern, write the row, mark the basis honestly. A city whose pattern cannot
be evidenced gets **no row** and keeps today's behaviour rather than an invented date.

## 8. Verification — what must be proven, not asserted

1. **Day-one no-op.** With the two Culver City rows written, the first sweep must change
   **nothing**, because the titles already read `Council Member (Mayor)` and
   `Council Member (Vice Mayor)`. Any write on day one means the composition disagrees with what
   migration 1962 wrote, and the design is wrong. This is the single strongest test available.
2. **Expiry works.** In a transaction, move `expires_after` into the past, run the sweep, assert
   both titles read `Council Member`, assert the browse query still returns **exactly 5** Culver
   City members — then `ROLLBACK`.
3. **Application works.** In a transaction, move `effective_from` into the future and back, and
   confirm the parenthetical is removed and re-applied.
4. **The conflict guard holds.** In a transaction, set an office title to something the row does
   not predict, run the sweep, assert the title is **not** modified and `conflicts = 1` — then
   `ROLLBACK`. A sweep that passes tests 1–3 but fails this one is dangerous.
5. **The 1,233 are untouched.** Count offices matching `\([^)]*\)` before and after; it must be
   identical.
6. **The Mayor sub-group survives.** Re-run the real `groupIntoHierarchy` over the live Culver City
   payload and confirm `[0] SUBGROUP "Mayor"` still leads, as it did on 2026-12-17.
7. **Row counts, not success messages**, for the migration — and read the privilege/effect back
   rather than trusting that a statement did not raise.

## 9. Left to the builder

- **The per-government exclusion constraint.** An exclusion cannot call a non-immutable function,
  so reaching `government_id` through `chambers` needs a denormalised column plus a trigger, or a
  different formulation. Suggested answer: denormalise, with a `CHECK` trigger keeping it true.
- Exact `pg_cron` minutes, avoiding the clusters listed in §7.4.
- Retention for `essentials.office_designation_sweeps` — it gains a row a day for ever.
- The staleness threshold in the assert (36 hours is a starting proposal, not a decision).
- Migration split: DDL and DML are separate concerns and the house rule is one migration per PR.
- Whether the sweep should also *verify* `politician_id` still holds the seat, and treat a seat
  that has changed hands under a live designation as a conflict. Probably yes; it is cheap and it
  catches a real error class.

## 10. Related

- `backend/migrations/1863_ballot_truth_mayor_designation_titles.sql` — the parenthetical rule this
  preserves, including its warning about South Tucson being a wrong attachment
- `backend/migrations/1962_culver_city_2027_mayor_designation.sql` — PR #2306, merged 2026-12-23
- `backend/migrations/1961_culver_city_term_ends_2030.sql` — PR #2303, merged 2026-12-23
- `essentials/src/lib/groupHierarchy.js` — promotes a parenthetical exec title into its own
  sub-group; the "Sahuarita-class" test block pins the behaviour
- `essentials/src/lib/coverage.js` — the "there is no Mayor seat" ruling, unchanged by this
- `2026-12-17-rotating-council-designations-design.md` — superseded; §7.4 preserved in §6 above
