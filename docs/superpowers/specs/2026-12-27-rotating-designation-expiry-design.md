# Dated expiry for rotating council designations

**Date:** 2026-12-27
**Status:** design, awaiting approval. Operator answered §9.3's three questions 2026-12-28;
answers folded into §6.1, §7.1, §7.2 and the new §7.7. Operator then directed that the
work be built for the **planned** city list rather than the current one → §7.8–§7.10.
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
- Scraping reorganization results. Rows are written by hand from a citable source. §7.7's weekly
  review **raises a hand; it does not go and look.**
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

✅ **DECIDED BY THE OPERATOR 2026-12-28: store it, but flag it.** A projected end date may be
stored precisely *because* `expiry_basis` records that it is projected — the uncertainty travels
with the row instead of living in someone's memory, and a `projected` date can be upgraded to
`sourced` the moment a city publishes its rule. A row never implies more certainty than it has.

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
| `expiry_basis` | text NOT NULL CHECK IN (`sourced`, `projected`) | §6.1. Culver City's two rows are `projected` |
| `holdover` | boolean NOT NULL DEFAULT false | the body's rule says the holder serves **until a successor is chosen**. Changes when the row expires — see §7.2 |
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
-- a holdover designation does not lapse on its projected date: the body's own rule
-- says the holder keeps serving until a successor is chosen. It lapses only at the
-- outer limit, by which point our model is demonstrably wrong.
effective_end := CASE WHEN holdover
                      THEN expires_after + HOLDOVER_GRACE_DAYS
                      ELSE expires_after END

expected := CASE
  WHEN CURRENT_DATE BETWEEN effective_from AND effective_end
    THEN base_title || ' (' || designation || ')'
  ELSE base_title
END
```

⚠ **Why holdover rows do not lapse on the projected date — decided 2026-12-28.** For a city
whose charter says the Mayor serves until a successor is chosen, expiring the title on a *projected*
date would not be understatement, it would be **wrong**: that person is still the Mayor. So the
parenthetical stands, and §7.7's weekly review is what raises a hand. `HOLDOVER_GRACE_DAYS` is a
constant (proposed: **90**) and exists only so that a holdover row cannot become the very
never-expiring parenthetical this work removes — if nothing has resolved in three months, our
model of that city is wrong and the title should come down. No Culver City row sets `holdover`;
this path is for phase 2.

Then, and this is the part that matters most:

> **Before writing, check that the office's current title is one the designation rows for that
> office can explain** — its `base_title`, or any composed title those rows produce. If it is
> none of them, do not touch the office. Count it as a conflict and record it.

That single rule is what keeps the sweep from becoming an adversary. If a human renames an office,
or a future migration changes a seat's identity, the sweep notices that it no longer understands
the office and leaves it alone — loudly. Without this rule the job would quietly overwrite other
people's correct work every night.

Only titles that differ from `expected` are updated, so a steady-state run writes nothing.

#### ⚠ The sweep runs in TWO PASSES, and the order is not a detail

**Amended 2026-12-27 after the builder check found this would fire a false alarm on the first real
handover.** The realistic 2027 rotation is McMorrin moving from Vice Mayor to Mayor. Both
designations sit on **the same `office_id`** — her expiring `Vice Mayor` row ends 2027-12-12 and
her new `Mayor` row starts 2027-12-13, which the inclusive-`daterange` exclusion permits because
the ranges abut without overlapping.

A naive per-row loop breaks on exactly that case. If the new `Mayor` row is evaluated first, the
stored title still reads `Council Member (Vice Mayor)` — which is neither that row's
`base_title` nor that row's composed title — so the office is refused as a conflict and the
assert raises. The sweep would alarm on the one night it is most needed, and it would do so for
**every** seat whose designation changes rather than simply ends.

So the sweep is specified as two passes over the designation rows:

1. **Expire.** For every row whose window has closed, reduce the office to `base_title`.
2. **Apply.** For every row whose window is open, compose `base_title (designation)`.

The conflict guard is evaluated **per office, against the set of titles all of that office's
designation rows can explain**, not per row against one. A handover is then an ordinary expire
followed by an ordinary apply, with no conflict and no alarm, and §8's test 4 is written
against this wording rather than the per-row wording it replaces.

🔑 This also means the operator never has to stage a handover a day apart to keep the job
quiet. Requiring a human convention to prevent a false alarm would have defeated the purpose.

Each run appends one row to `essentials.office_designation_sweeps`:
`run_at`, `applied`, `expired`, `unchanged`, `conflicts`, `details jsonb`.

### 7.3 The assert — `essentials.assert_last_office_designation_sweep_ok()`

RAISEs an exception when the most recent sweep is missing, older than ~36 hours, or recorded any
conflict. Scheduled a few minutes after the sweep, exactly as `frozen-invariant-assert` follows
`frozen-invariant-weekly` and `anon-execute-sweep-assert` follows `anon-execute-sweep-weekly`.

This is what makes a stale mayor loud instead of silent, and it is the reason approach A is
acceptable at all.

🔑 **The daily assert covers JOB HEALTH ONLY** — did the sweep run, did it meet anything it
could not explain. It deliberately says nothing about whether next December's rows have been
written. That is §7.7's job, on a different cadence, because an operational alarm that also
carries a yearly to-do becomes noise and stops being read.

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

### 7.6 The other 33 — and why hand-sourcing them is not the plan

The first draft of this document proposed sourcing the remaining 19 governments by hand, the same
way Culver City was. **That was reconsidered on 2026-12-28 and rejected as the destination**, though
it remains the fallback for any city automation cannot read.

The operator's direction: *"the plan is to keep adding every city, our current list of cities is far
from our complete list of planned cities and I'd like us to build infrastructure serving the
latter."* A per-city hand-sourcing pass is sized for 20 governments and does not survive 200. So
§7.8 onward describes infrastructure, and hand-written rows become the exception rather than the
method.

**The addressable universe, measured 2026-12-28:**

| | |
|---|---|
| City / town / village governments | **312** |
| Have a standalone *elected* Mayor — need none of this | **244** |
| Carry a rotating designation today | **20** |
| No Mayor recorded at all — the likely rotators | **52** |
| **Addressable** | **~72** |

### 7.7 The review queue — raising a hand, weekly

### 7.7 The review queue — raising a hand, weekly

**Added 2026-12-28 at the operator's direction:** *"I don't expect to remember this in a year's
time... but the alarm shouldn't trigger constantly, just when we think the time's up."*

A designation needs human attention when its window has closed and nothing has replaced it. That is
answerable from this table alone, with **no new schema concept** — expired rows are retained, so
the condition is *an office whose most recent designation window has closed and which has no open
row*.

A **weekly** `pg_cron` job reports the open review items. Each carries the office, the government,
the designation that lapsed, its `expiry_basis` and whether it is a `holdover`. Two states enter the
queue:

| state | meaning | what resolves it |
|---|---|---|
| **lapsed, no successor** | the window closed; the site now shows the plain seat title | write next year's row |
| **holdover, past projected date** | the title is still displayed (§7.2) because the body's rule says the holder continues | confirm whether a successor was chosen, then write the row or extend the projection |

**Why weekly and not daily.** The expiry is a yearly event and resolving it takes a human looking at
a city's agenda. A daily reminder for a once-a-year task is noise, and noise gets filtered. Weekly
is frequent enough that nothing is lost for long and rare enough to still be read. It is also the
cadence the operator asked for on the holdover case.

⚠ **This raises a hand; it does not go and look.** The weekly job reports that a designation is
unresolved. It does **not** discover who the new Mayor is — scraping reorganization results stays
a non-goal (§3), because it needs a stable source page per city and its own two-reading agreement
rule, as `leadershipDrift` has for the two bodies it maintains. Automated detection is a separate,
larger piece of work.

🔑 The queue is **separate from the daily assert** and should be able to go unread for a week
without anything breaking. The assert protects the data; the queue protects the calendar.

### 7.8 Phase 2 — the source registry, health and healing

**This, not the scraper, is the durable asset.** Per-city HTML parsing is expensive and transfers
to nothing. "Which page is authoritative for this body, and does it still name our people" is cheap,
lasts, and serves headshots, contacts, vacancies, seat changes and term dates as much as it serves
mayors.

**Why healing is load-bearing, measured 2026-12-28.** Of the 15 council URLs already recorded in
`essentials.chambers.website_url` for addressable cities, **only 4 returned 200**:

| result | n | note |
|---|---|---|
| `200` | 4 | Bainbridge Island, Bangor, Cambridge, Indian Wells |
| `404` | 4 | Brewer, Old Town, Rockland, South Portland — **moved** |
| `403` | 2 | blocked a plain fetch; not proof of death |
| `502` / `000` | 5 | unreachable at fetch time |

At least **27% have definitively moved.** URL rot is the normal state, so a registry without healing
would be stale before it was finished. ⚠ Only the 404s are *proven* moved — a 403 or a
connection failure means "could not read", since Legistar 403s a bare curl and a dead site can still
answer 200. The health check must distinguish the two.

🔑 **The discriminator needs no human knowledge: we already know who sits on each council.**
A candidate page naming **≥3 known sitting members** of that body *is* that body's page. This is
mechanical, in the same spirit as migration 1863's checkable discriminator, and it gives both halves
at once:

- **Health** — a registered page that stops naming our members has moved, or our roster is wrong.
  Both are worth knowing, and the two are distinguishable by whether *any* candidate page names them.
- **Healing** — on failure, search for candidates, score each by known-member hits, promote the
  winner automatically, and queue only when nothing scores.

Phase 2 ships the registry, the health check, the healing search, and **fetch-and-show**: the weekly
queue stops being a bare reminder and instead reports what the page says next to what we hold —
*"Culver City's council page now lists X as Mayor; our row says Y."* It does not write.

### 7.9 Phase 3 — tiered writing, not a binary

A human confirming every city does not scale, and the operator is currently the only human. But
"confirm" here is a **reading task, not a knowledge task** — it asks whether the city's own page
says a thing, never whether the reader knows it independently. The burden is therefore lower than it
looks, and the right answer is to spend it only where it buys something.

**Write automatically only when all four hold:**

1. the registered page still names **≥3 known sitting members** (right page, and current);
2. it labels **exactly one** person Mayor;
3. that name matches **exactly one** sitting member of that body;
4. **two readings ≥6 days apart agree** — Bloomington's existing rule, which needs no second
   source.

Anything else goes to the queue. The human queue becomes the hard cases, not every city.

⚠⚠ **The failure this cannot fix, and must not paper over.** A city page that is simply
never updated reads as truth, and a two-reading rule will *confirm* it. That is exactly the failure
`leadershipDrift/localBodies.ts` already records for LA County's Legistar `OfficeRecords` — stale
since 2022-01-14, never recording three chair years, so *"it could only ever answer 'no change'."*

Therefore: **past the expected reorganization window with the same name still showing is "possibly
stale page", not "confirmed holdover", and it must never auto-write.** Freshness is a separate
signal from agreement, and conflating them would rebuild the exact bug this project has already been
bitten by once.

⚠ Automation also cannot read a charter. Whether a city is `holdover` (§7.2), and what its
reorganization rule is, stays a human reading — but it is read **once per city**, not annually.

### 7.10 Ingest — where this is cheapest to get right

**A city is not fully ingested until it has a validated roster URL in the registry.** Added at
ingest, the cost is minutes and the page is verifiable immediately against the members just seeded.
Retrofitted later it is the research pass §7.6 rejected, at whatever the city count has grown to.

This is the single highest-leverage item in the whole design, and it is also the cheapest — which
is why it belongs in phase 2 rather than waiting for phase 3.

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
5. **A holdover row does not lapse on its projected date.** In a transaction, set `holdover` and
   move `expires_after` a week into the past; assert the title is **still** composed, and that the
   office appears in the review queue. Move it past the grace limit; assert it now reverts.
   `ROLLBACK`.
6. **The review queue finds a lapse.** In a transaction, expire a row with no successor; assert it
   appears in the weekly report exactly once and that the **daily assert still passes** — a
   pending yearly to-do must not look like a broken job. `ROLLBACK`.
7. **The 1,233 are untouched.** Count offices matching `\([^)]*\)` before and after; it must be
   identical.
8. **The Mayor sub-group survives.** Re-run the real `groupIntoHierarchy` over the live Culver City
   payload and confirm `[0] SUBGROUP "Mayor"` still leads, as it did on 2026-12-17.
9. **Row counts, not success messages**, for the migration — and read the privilege/effect back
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

## 9.1 Measured evidence behind this design (2026-12-27, against production)

Three checks were run read-only before this document was finalised. They are recorded because §8
test 1 depends on the first two being true.

**Every live designation decomposes cleanly.** All 35 titles round-trip through
`base_title || ' (' || designation || ')'` with **zero** failures, no nested parentheses and no
undecomposable rows — 4 distinct base titles and 4 distinct designations:

| base title | designation | n |
|---|---|---|
| `Council Member` | `Mayor` | 13 |
| `Council Member` | `Mayor Pro Tem` | 8 |
| `Council Member` | `Vice Mayor` | 7 |
| `Councilmember` | `Mayor` / `Mayor Pro Tem` / `Vice Mayor` | 4 |
| `Council Member` | `Acting Mayor` | 1 |
| `Council Member, Ward 1` | `Vice Mayor` | 1 |
| `School Committee Member` | `Mayor` | 1 |

Cambridge's `School Committee Member (Mayor)` and Tucson's `Council Member, Ward 1 (Vice Mayor)`
were the two expected to break the rule. Neither does.

**The base title is evidenced, not guessed — answering the builder check's question 7.**
For **34 of 35**, another office *in the same chamber* carries exactly the base title. The one
exception is Tucson, whose wards are individually numbered; Wards 2–6 sit plain in the same
chamber and establish the pattern, and Tucson additionally carries a standalone elected `Mayor`
office, which is why only its Vice Mayor is a parenthetical.

⚠ **This does not weaken §4's rule.** `base_title` is still **stored** on the row, and the
sweep still never infers it. Sibling evidence is how the value is *validated when the row is
written*; it is not a run-time fallback. Phase 2 is therefore 33 rows with a mechanically
verifiable base title, and the research in §7.6 is about **expiry dates**, not base titles.

## 9.2 Builder check — calls settled by the author

A fresh reviewer read this document on 2026-12-27 and returned seven questions. Three went back to
the operator (§9.3). These four were settled here:

- **The two-pass sweep (§7.2).** A genuine defect in the first draft, found by the check and
  fixed above. The per-row conflict guard would have false-alarmed on the first real handover.
- **`jobHealth.ts` registration is in scope.** The check found that `ASSERT_RESULT_TABLES` maps an
  assert job to its results table, and that without an entry a hand-fixed conflict keeps alarming
  until `cron.job_run_details` ages out, and `MISSED_RUN_SLACK_MINUTES` is not applied. The assert
  pair is the whole safety argument for approach A, so a pair that does not behave like the others
  is not acceptable. This is a `backend/src/**` change and therefore **its own PR**, landing before
  the schedule is enabled. Note it will fire an API deploy, unlike the migrations.
- **Coexistence with `essentials.legislative_leadership_roles`.** The two answer different
  questions and both stay. That table holds five *undated*, *scraped* municipal rows for the LA
  County Board of Supervisors and the Bloomington Common Council, pinned at exactly 5 by a
  plausibility rule in `jobHealth.ts`. **Neither body appears among the 35**, so there is no overlap
  today. Phase 2 must not write designation rows for those two bodies without first moving that
  pin. The Record Guide's leadership section is unchanged by this work.
- **Detecting a lapse with no successor needs no new schema.** The check judged this would require
  "a notion of a body expected to carry a designation" that the table cannot express. It can: an
  expired row is retained, so "an office whose most recent designation window has closed and which
  has no open row" is answerable from this table alone. Whether we *want* that alarm is §9.3's
  question, but it is cheap either way, and the schema does not need to change to allow it later.

## 9.3 Answered by the operator, 2026-12-28

1. **May a `projected` expiry date be stored?** ✅ **Yes — stored, but flagged**, which is what
   `expiry_basis` is for. The uncertainty travels with the row. → §6.1. Culver City's two rows
   go in as `projected`, and the operator was told plainly that the charter could not be retrieved
   and the date rests on a 4-of-4 observed pattern.
2. **Should a lapse with no successor raise an alarm?** ✅ **Yes, but not constantly** — *"just
   when we think the time's up."* → the weekly review queue, §7.7, kept deliberately separate
   from the daily health assert.
3. **A city whose Mayor serves until a successor is chosen?** ✅ **It gets a row, and that row does
   not lapse on the projected date** — re-checked weekly instead. → §7.2 and §7.7.
   `expires_after NOT NULL` therefore survives contact with phase 2: a holdover city still carries a
   date, and `holdover` changes what that date *means* rather than allowing its absence.

⚠ **One thing the operator should know, stated when the answers were given:** the weekly check
*prompts a human*; it does not detect a successor by itself. Automated detection would be a separate
build.

## 10. Related

- `backend/migrations/1863_ballot_truth_mayor_designation_titles.sql` — the parenthetical rule this
  preserves, including its warning about South Tucson being a wrong attachment
- `backend/migrations/1962_culver_city_2027_mayor_designation.sql` — PR #2306, merged 2026-12-23
- `backend/migrations/1961_culver_city_term_ends_2030.sql` — PR #2303, merged 2026-12-23
- `essentials/src/lib/groupHierarchy.js` — promotes a parenthetical exec title into its own
  sub-group; the "Sahuarita-class" test block pins the behaviour
- `essentials/src/lib/coverage.js` — the "there is no Mayor seat" ruling, unchanged by this
- `2026-12-17-rotating-council-designations-design.md` — superseded; §7.4 preserved in §6 above
