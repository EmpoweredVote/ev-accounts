# Dated designations for rotating council titles (Mayor / Vice Mayor)

> **SUPERSEDED 2026-12-27** by `2026-12-27-rotating-designation-expiry-design.md`.
> Its chosen approach - serve a dated designation as its own field and compose the title at read
> time - was overtaken when migration 1863's parenthetical rule turned out to already solve the
> display problem (migration 1962, PR #2306, merged 2026-12-23). The remaining defect is that a
> parenthetical never expires, and that is what the newer document designs.
> Kept for the record: section 7.4's finding that `Profile.jsx` does not render the title line at
> all, and that an ev-ui tag push moves seven products, still holds and is carried forward.

**Date:** 2026-12-17
**Status:** design, awaiting approval
**Repos:** EmpoweredVote/ev-accounts (schema, API), EmpoweredVote/essentials (render)

---

## 1. Intent and why

Culver City's council elected **Bryan "Bubba" Fish** Mayor and **Yasmine-Imani McMorrin** Vice
Mayor for calendar 2027 at its 2026-12-14 reorganization. We have nowhere to record that, so the
site cannot answer "who is the mayor of Culver City?" — and 94 of 371 city governments in the
database have no Mayor office at all, most of them very likely this same shape.

A rotating mayoralty is **not a seat**. It is a one-year title a council confers on one of its own
sitting members. The project already says so in `essentials/src/lib/coverage.js` for Corte Madera
and Santa Clarita:

> the Mayor and Vice Mayor "are one-year titles the council confers on itself each December, **so
> there is no Mayor seat**"

That ruling stands. This work does not change it; it gives the title somewhere dated to live.

**Why dated.** The operator's standing ruling on transitions is to write them *at certification,
future-dated, never on the day* — because day-of work does not scale across the nation. A
designation that carries its own end date expires on its own and can never display a stale mayor.
A flag that says "current" relies on someone, or something, remembering to turn it off.

## 2. Goals

- Record who holds a dated title conferred by a body on its own member, with a source.
- Show the same string on the **browse row** and the **profile**, by construction, not by
  convention.
- Make a title that has expired display as nothing, never as last year's holder.
- Make the second city a data row, not a code change.

## 3. Non-goals

- Back-filling the other 93 candidate cities. Each needs its own sourcing; that is a deep-seed
  pass, not this feature.
- Scraping Culver City. Rows here are written by hand from a citable source, like a certified
  transition. (Considered and declined — see Approaches.)
- Changing how the five existing local rows (LA County BoS, Bloomington) are maintained.
- Touching `offices`, `office_terms`, or the seat math in any way.
- Historical back-fill of past Culver City mayors. The schema must *permit* it; this work does not
  do it.

## 4. Anti-goals — what would make this a failure even if it shipped

- **A stale mayor on screen.** Showing a 2027 mayor in 2029 is worse than showing nothing. If the
  design cannot guarantee expiry, it has failed.
- **A sixth council member.** If Culver City's browse list ever returns six people, or the seat
  count moves, this has broken the thing 1955 and `coverage.js` were careful about.
- **An inert write.** `role_canonical` already holds 20 `'MAYOR'` values that **no route selects**,
  so Bangor's mayor displays as "Council Member (At-Large 9)". Writing data nothing reads is the
  specific failure this design exists to avoid. Every piece of data this adds must be proven to
  reach a rendered pixel.
- **Two surfaces drifting.** `essentials/src/lib/localTitle.js` exists because two copies of the
  title logic drifted and a fix landed in the tree-shaken one. One composition point, or this
  recurs.

## 5. Constraints

| Constraint | Consequence |
|---|---|
| `role_kind` is `CHECK (role_kind IN ('chamber_office','party_caucus'))` | `'chamber_office'` is reused. The five existing local rows already use it. **No ALTER of the CHECK is needed.** |
| Local rows store `chamber IS NULL` | `leadershipDrift`'s federal path is scoped `chamber IN ('house','senate')` and will not see municipal rows. Its local guard counts `is_current AND chamber IS NULL` — new rows change that count, so the guard's baseline must be re-measured, not assumed. |
| `getLeadershipByPolitician` returns **all** rows for a person and orders `is_current DESC` | It filters by no date today. Serving a designation on dates needs a new, explicitly dated read. |
| `office_title` is built in **more than one service** (`essentialsService.ts` ~576 and ~860, plus browse and profile services) | "Same string in both places" is not free. See §7.3. |
| `legislative_leadership_roles.start_date/end_date` are `timestamptz`; `office_terms` uses `date` | The DB runs **UTC**, so a `timestamptz` boundary turns at 4–5pm Pacific the day before. Designation dates must be compared as **dates**, not instants. |
| The DB is production (`mcp__supabase-local`) | Migration slot from the allocator, applied by hand as `postgres`, verified on row counts. |

## 6. Approaches considered

**A. Extend `essentials.legislative_leadership_roles` — chosen.**
The table already holds dated titles with a `source` and a display-only `public_title`, is served
at `/essentials/politicians/:id/leadership`, is rendered in the Record Guide, and **already holds
five municipal officer rows** for the LA County Board of Supervisors and the Bloomington Common
Council — a council conferring a rotating title on its own members, which is exactly our case.
*Trade-off:* the table is legislature-shaped (`session_id`; `chamber` is free text with no FK), and
its five local rows are **undated** (`start_date` and `end_date` both NULL), kept true by a weekly
re-scrape rather than by dates. Both are addressed below.

**B. A new `office_designations` table mirroring `office_terms`, with a `current_designations`
view split on `CURRENT_DATE`.**
Self-expiring by construction and a clean "a row is a designation" model. *Rejected:* it would be a
second table answering the question the leadership table already answers, for the same kind of
fact, on the same kind of body. The good part of B — expiry by date rather than by flag — is
adopted into A.

**C. Give each rotating city a real one-year Mayor office with its own `office_terms` rows.**
*Rejected:* it adds a sixth row to a five-member council, breaking browse seat math, and
contradicts the `coverage.js` ruling that there is no Mayor seat.

**Decision: A, with two amendments borrowed from B** — a real foreign key for the body instead of
free-text `chamber`, and **serving on dates rather than on `is_current`**.

### 6.1 Staying true over time — decided

The existing local rows are kept true by `leadershipDrift`: a weekly job re-reads an official page
and writes only when two readings agree. Culver City is **not** joining that job.

Rows here are **written by hand from a citable source**, the way a certified election transition is
— and, like one, they are written as soon as the result is known and dated forward. The source for
the first row is the city's own release, `culvercity.gov/News/City-Council-Transition-2026`.

*Why not scrape:* it needs a stable source page, its own two-reading agreement rule, and a
full-body committee Culver City does not have (`legislative_committees` holds one for LA BoS and
one for Bloomington; **none for Culver City**). That is a larger build for a fact that changes once
a year on a known date. A hand-written dated row cannot go stale; it can only go absent.

*The cost, stated plainly:* someone must write next December's row. If nobody does, the title
disappears from the site on 2027-12-13 and the member reads "Council Member" again. That is the
correct failure.

## 7. The design

### 7.1 Schema (ev-accounts migration, slot from the allocator)

Add to `essentials.legislative_leadership_roles`:

- **`government_id uuid NULL REFERENCES essentials.governments(id)`** — the body conferring the
  title. This is the amendment borrowed from B. Free-text `chamber` cannot scope a title to a body,
  and `'Mayor'` alone is ambiguous across 371 city governments. NULL for every existing row;
  required for new municipal designation rows (enforced by the partial CHECK below).
- **`is_designation boolean NOT NULL DEFAULT false`** — marks a row as a *dated designation* served
  on dates rather than on `is_current`. This keeps the five existing local rows, and all 32 federal
  rows, behaving exactly as they do now. No behaviour change to anything already shipped.
- A **CHECK**: when `is_designation` is true, `government_id IS NOT NULL` **and** `start_date IS NOT
  NULL`. A designation with no body or no start is not a designation.
- A **partial unique / exclusion constraint** preventing two overlapping designations of the same
  `title` for the same `government_id`. Culver City cannot have two mayors at once. Use a
  `daterange` exclusion in the same spirit as `office_terms_no_overlap`, but note that column is
  `timestamptz` — see §7.2 on the date boundary.

**Not changed:** `role_kind` (reuse `'chamber_office'`), the party-name CHECK, `session_id`,
`chamber` (stays NULL for municipal rows), and every existing row.

### 7.2 The date boundary — read this before writing the view

`start_date`/`end_date` are `timestamptz` and **the database runs UTC**. A naive
`now() BETWEEN start_date AND end_date` turns over at 4–5pm Pacific the day before, which is how a
future-dated transition went live a day early in migration 1955's apply window.

Serve on **dates**, mirroring `current_office_holders`, which is null-tolerant on both ends:

```
(start_date IS NULL OR start_date::date <= CURRENT_DATE)
AND (end_date IS NULL OR end_date::date >= CURRENT_DATE)
```

⚠ A designation with `end_date IS NULL` therefore **never expires**. For designations that is the
wrong default, so the CHECK above requires a start but the *operator convention* is that a
designation is written with **both** ends. The builder should raise it if an open-ended designation
row is ever written.

### 7.3 API — one composition point

`office_title` is assembled in more than one service, so adding the designation at each call site
guarantees the drift that `localTitle.js` already warns about.

**Serve the designation as its own field, not folded into `office_title`.** Add to the shared
politician projection used by both browse and profile:

```
designation_title  text | null   -- "Mayor"; NULL when none is current
```

resolved by a single helper — one SQL fragment or one function — joined on `politician_id` **and**
`government_id`, filtered by the date predicate in §7.2 and `is_designation = true`. Both the
browse list and the profile read the same field from the same helper. The client never decides
whether a designation applies; it only decides how to print it.

*Why a separate field rather than overwriting `office_title`:* the underlying seat is still
"Council Member", and other consumers (stances, the record guide, election transitions) depend on
the office title meaning the office. Fish is a Council Member who is currently also Mayor.

### 7.4 Render (essentials)

`src/lib/localTitle.js` is the single definition the project already settled on. Extend it there,
and only there, so both surfaces compose identically:

```
Browse row    Bryan Fish        Culver City Mayor
Profile       Bryan Fish        Culver City Mayor
              (today both read "Council Member")
```

When `designation_title` is null, output is byte-identical to today.

#### The profile path — decided 2026-12-17: route it through the shared helper

⚠ **Correcting an earlier reading of this file.** `Profile.jsx` lines 388 and 400 pass
`pol.office_title` raw, but those feed `JudicialCompassSection` and `CompassCard` — they are
*compass section headings*, not the profile's title line. **`Profile.jsx` does not render the
title at all.** It hands the whole politician object to `PoliticianProfile` from
`@empoweredvote/ev-ui` (line 114), which renders the title internally.

That matters, because **an ev-ui tag push moves seven products.** Changing the title inside the
component would make a Culver City mayoralty a seven-product release.

**So compose in essentials, at the call site, and leave ev-ui alone.** Build the display title with
`qualifyLocalTitle` plus the designation in `Profile.jsx`, and pass the composed string on the
object given to `PoliticianProfile`. `Results.jsx` already composes with the same helper. One
definition in `src/lib/localTitle.js`, two call sites that both use it, no ev-ui change, no tag
push.

⚠ This still changes profile titles **beyond Culver City**: a profile that reads "Council Member"
today will read "Culver City Council Member" once it is qualified, because that is what
`qualifyLocalTitle` does and what the browse row already shows. That is the point of "the same
string in both places", and it is a deliberate, operator-approved consequence — not a side effect
to be minimised. Check it against `Profile.termDates.test.js` and `Profile.seatTransition.test.js`
before it ships, and expect snapshot churn.

🔑 The codebase already anticipates this case. `Profile.jsx` carries the comment: *"A council
member elected mayor has both"* — of `arrivingNote` and the seat transition. The mayor case was
foreseen here; it just had nowhere to be stored.

### 7.5 Data (ev-accounts migration)

Two rows, `is_designation = true`, `role_kind = 'chamber_office'`, `chamber = NULL`,
`government_id = 1c63e980-8558-40e4-ba2e-a68e8a30ed6c`:

| person | title | public_title | start_date | end_date |
|---|---|---|---|---|
| Bryan Fish | Mayor | Mayor | 2026-12-14 | the 2027 reorganization, day before |
| Yasmine-Imani McMorrin | Vice Mayor | Vice Mayor | 2026-12-14 | the 2027 reorganization, day before |

`source`: the city's release of 2026-12-15, quoted, plus the Legistar event (6003) and matter
(27-578) for the meeting itself.

⚠ **The end date is not yet knowable.** Culver City's reorganization is "the December meeting",
whose 2027 date the city has not published. Writing a guessed date would store a projection as a
fact, which the standing ruling forbids. **Open for the builder — see §9.**

## 8. Verification — what must be proven, not asserted

1. **It reaches a pixel.** Load a Culver City profile and the Culver City browse list in a browser
   and read the string. Green tests are not evidence here; `role_canonical` has 20 rows and a
   tree-shaken component proved that twice.
2. **Seat math unmoved.** `POST /essentials/browse/by-government-list` for `0617568` returns
   **exactly 5** Culver City members before and after.
3. **Expiry.** With the row's `end_date` moved into the past in a transaction, the profile and
   browse row both read "Council Member" again. Roll back.
4. **No behaviour change to existing rows.** The 32 federal and 5 local leadership rows render in
   the Record Guide exactly as before; `leadershipDrift`'s local guard count re-measured.
5. **Row counts, not success messages**, for every migration, per the house rule.

## 9. Left to the builder

- The **2027 reorganization date**, and therefore both `end_date` values. If Culver City has not
  published it when the data migration is written, raise it rather than guessing — options are to
  write the row with the end date omitted and a note (accepting §7.2's warning), or to hold the
  data migration until the date is published while shipping the schema, API and render.
- Exact constraint spelling for the overlap exclusion on a `timestamptz` column.
- Whether `designation_title` also belongs in the Record Guide's leadership section, where the
  existing five local rows already appear.
- Migration count and split: the schema change is DDL and the data is DML; the house rule is one
  migration per PR.
- Test placement, following the existing `Profile.*.test.js` and `essentialsBrowseService.test.ts`
  patterns.

## 10. Related

- `backend/migrations/1955_culver_city_term_dates_and_2026_transition.sql` — the terms this sits on
- `backend/migrations/1961_culver_city_term_ends_2030.sql` — PR #2303, applied 2026-12-16
- `backend/src/lib/leadershipDrift/localBodies.ts` — the two bodies already maintained
- `essentials/src/lib/coverage.js` — the "no Mayor seat" ruling
- `essentials/src/lib/localTitle.js` — the single title definition and why it is single
