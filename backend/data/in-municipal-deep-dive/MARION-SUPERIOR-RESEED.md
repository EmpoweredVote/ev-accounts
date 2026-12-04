# Marion Superior Court — re-seed as county-wide seats

**Written 2026-12-04. ✅ EXECUTED 2026-12-03 as `CC_0589`, applied to production and verified
end-to-end against the live address-search endpoint.** The finding behind it is in
[`INDIANAPOLIS-STANCES.md`](INDIANAPOLIS-STANCES.md) § "The 28 … offices are RETENTION BALLOT
QUESTIONS" (merged in #1762); this file was the plan.

---

## ✅ WHAT WAS ACTUALLY LANDED — AND THE FOUR PLACES THIS PLAN WAS WRONG

🔴 **The target is 36 seats, not 35, and the roster below has four corrections.** Read
`backend/migrations/CC_0589_marion_superior_court_36_seats.sql` — its header carries every source.
The plan was written from the court directory alone; reading the Indiana Supreme Court's own orders
moved four rows. In short:

| plan said | truth | source |
|---|---|---|
| 35 seats | **36** (IC 33-33-49-6; and 34 sitting + 2 published vacancies) | statute, plus the count |
| decide whether Freese holds a seat | **he does not** — a Judge Pro Tempore under Trial Rule 63 covers a seat, never holds one | order 26S-MS-343 |
| close Gary L Miller, "not on the bench" | **still a judge**, term ends 2026-12-31 | press release 2026-03-13 |
| reuse Osborn's office for an arrival | **his seat is vacant**, dated 2026-10-02 | order 26S-MS-343 |
| no dates exist for anyone | **Ayers and McMath are dated** (2024-03-15 / 2024-07-13) | orders 24S-MS-110b, 24S-MS-62 |

End state: **36 offices · 1 chamber · 1 county-wide `JUDICIAL` district · 35 seated · 1 vacant.**
From 2027-01-01 that becomes 34 seated and 2 vacant, which is what the state publishes.
The 238 unflagged drift baseline did not move.

🔴 **A JUDGE PRO TEMPORE IS THE COVER FOR A VACANCY, NEVER THE HOLDER OF ONE.** Indiana appoints one
every time a Marion seat empties — Shaheed into Court 4 for Ayers in 2024, Freese into Court 21 for
Osborn in 2026 — and the order ends the moment the real successor is sworn. Seating a pro tem would
have published a Hendricks County senior judge as a sitting Marion judge, and the directory, which
prints him among the judges, would have looked like confirmation.

🔴 **A ROSTER THAT OMITS A NAME IS NOT A DATE.** The 2026-11-30 directory omits Gary L Miller, who
sits until 2026-12-31, and still lists Katie Melnick and Michelle Waymire as magistrates six days
after they were appointed judges. It is authoritative for who sits; it is not a term table.

### ▶ Still open after CC_0589

- 🔴🔴 **`CC_0590` IS MERGED AND UNAPPLIED. APPLY IT ON OR AFTER 2027-01-01.** It refuses to run
  earlier. Gary L Miller's term ends 2026-12-31 and `CC_0589` correctly left his seat unflagged,
  because he still held it. **From 2027-01-01 that seat does not go vacant — it DISAPPEARS from
  address search**, because both queries end `AND (p.is_active = true OR o.is_vacant = true)` and an
  expired term with no flag satisfies neither arm. Measured against prod inside a rollback: the
  court drops to 35 rows, `offices_missing_terms` cannot see it (his closed term row keeps it out of
  the view, so the 238 drift baseline never moves), and `check:reachability` cannot either. A
  control in the same measurement confirmed Osborn's *flagged* vacancy still returns, so it is the
  missing flag that removes the row.
  ```
  node scripts/apply-migration-file.mjs \
    migrations/CC_0590_marion_superior_gary_miller_seat_vacant_2027_01_01.sql
  ```
- **Seat Melnick and Waymire.** Appointed 2026-11-24 to Courts 21 and 20. Neither has taken the
  bench. Wait for the Supreme Court order that gives the day they assume their duties — that is what
  24S-MS-110b did for McMath — then seat them. ⚠ **There is only ONE vacancy flag to clear today**
  (Osborn's), not two; the second appears only when `CC_0590` runs. If a successor is seated before
  2027-01-01, `CC_0590` becomes obsolete and refuses on its own — it checks who holds the seat, not
  merely that a term exists. Delete it in that case.
- ✅ **The Indiana Supreme Court had the SAME defect — DONE, `CC_0592`, applied 2026-12-04.** Five
  districts, `Indiana Supreme Court Justice (Retain Goff?)` and four more, collapsed to one chamber
  and one statewide district. **No `(Retain` district remains anywhere in the database**; that count
  was 33 before `CC_0589`.
  - ⚠ Two findings recorded there and NOT acted on: the Indiana `Chief Justice` title is a rotating
    role modelled as a seat (fixing it also touches California and the United States, the only other
    Chief Justice titles we hold, and both of those ARE separate appointments); and
    `Indiana Appeals Court Judge - District 5` exists as **three** district rows, one office each.
    Read `CC_0592`'s header before acting on either.
- **Eight of the nine arrivals have no `term_start`.** Nothing publishes when they took the bench.
  Do not fill these from an aggregator.

---

## The original plan follows, unedited except for this banner.

---

## The problem, in one line

We hold **28** Marion Superior Court "offices" that are really **retention ballot questions** — one
pseudo-`districts` row per judge, labelled `Marion County Superior Court Judge (Retain Osborn?)`,
with the judge seated into it. The court has **35** sitting judges.

## The target shape

Mirror what already works for Marion's other county-wide offices (measured 2026-12-04):

| | row officers (Assessor, Auditor…) | Circuit Court judge | **target for Superior** |
|---|---|---|---|
| chamber | one per office, named for the office | one | **one chamber, "Marion Superior Court"** |
| district | `district_type COUNTY`, label `Marion County Assessor` | `JUDICIAL`, label `Indiana Circuit Court Judge - 19th Circuit (Marion County)` | **one shared `JUDICIAL` district, county-wide** |
| seats | 1 | 1 | 1 per office, 35 offices |
| `normalized_position_name` | `County Assessor//Property Appraiser` | `State Trial Court Judge - General` | **`State Trial Court Judge - Retention`** (they do face retention) |
| `partisan_type` | partisan | partisan | **nonpartisan** |
| `faces_retention_vote` | false | false | **true** |
| `is_appointed_position` | false | false | **true** |

▶ The retention flags are RIGHT and must be kept — Marion Superior judges really are appointed and
really do stand for retention (HEA 1033 / IC 33-33-49-13.8). What is wrong is modelling the
retention *question* as the *district*.

## 🔴 Reuse the 28 offices; do not delete them

`essentials.office_terms` **cascades on office delete** — deleting an office destroys its term
history. So:

1. **Repoint** all 28 existing offices to the new single chamber and the new shared district.
2. **Create 7 more** offices on that chamber (35 − 28).
3. Only then delete the 28 now-orphaned chambers and 28 pseudo-districts.
   ⚠ `districts` and `chambers.government_id` are two of the three places with **no inbound foreign
   key** — repoint before deleting and gate on the end state.

## The roster: 35 judges

Pull the current side with:

```sql
SELECT p.full_name, p.id AS politician_id, o.id AS office_id, o.chamber_id, o.district_id,
       d.label AS district_label, ot.id AS term_id
FROM essentials.chambers c
JOIN essentials.governments g ON g.id = c.government_id
JOIN essentials.offices o ON o.chamber_id = c.id
LEFT JOIN essentials.districts d ON d.id = o.district_id
LEFT JOIN essentials.office_terms ot ON ot.office_id = o.id AND ot.term_end IS NULL
LEFT JOIN essentials.politicians p ON p.id = ot.politician_id
WHERE g.geo_id='18097' AND c.name='Superior Court Judge'
ORDER BY p.full_name;
```

### Keep as-is — 25 people we already hold (our spelling → directory spelling)

Alicia A Gooden · Amy M Jones · **Angela Davis** · Charles F Miller · Charnette D Garner ·
Christina R Klineman · Clark Rogers · Clayton Graham · Cynthia L Oetjen · **Danielle P Gaughan** ·
David J Certo · Helen W Marchal · James A Joven · Jeffrey L Marchal · Jennifer Harrison ·
John Chavis · Jose Salinas · Kurt M Eisgruber · Linda E Brown · Marc Rothenberg · Marie L Kern ·
Patrick J Dietrick · Stephen R Creason · Timothy Oakes · William Nelson

🔴 **Do NOT rewrite these names to match the directory.** It is authoritative for *who*, not for
spelling — it prints `Patiricia McMath`, and `Hon. Marc T. Rothenberg. Judge` with a period where
the comma belongs. The two that look like mismatches are the same people:
- **Angela Davis** = the directory's `Angela Dow-Davis` (the only Angela in Marion Superior).
  ⚠ This is an inference from uniqueness, not a verified identity — check it before relying on it.
- **Danielle P Gaughan** = the directory's `Gaughen`. Our spelling agrees with indyjudges.org, so
  the directory is the odd one out.

### Close — 3 who are NOT on the bench

`Cynthia J Ayers` · `Gary L Miller` · `James B Osborn`

They appear **nowhere in the entire 47-page Indiana court directory**. Re-use their three office
rows for three of the arrivals; `seat_officeholder` closes the predecessor, which avoids writing a
vacancy span with an unknown start (the rules forbid that, and no departure date is published).

### Create and seat — 10 arrivals

Richard Blaiklock · Marshelle Dawkins Broadwell · Robert Freese *(Pro Tem — decide, see below)* ·
Geoffrey A. Gaither · Ryan K. Gardner · Melanie Kendrick · Patricia McMath *(directory misprints
"Patiricia")* · Tara Melton · Phillip Sheward · James Snyder

⚠ **Robert Freese is listed `Judge, Pro Tem`** — a temporary judge. Decide whether a Pro Tem holds
a seat. If not, the target is 34 and only 6 new offices are needed.

🔴 Check each arrival against the **duplicate-person guard**, which keys on
`(first_name, last_name)` and so cannot see an identical `full_name` split differently. Check both
shapes and include `is_active = false` rows.

## Dates

🔴 **There are none.** The directory publishes no term dates at all. Seat every arrival with
`term_start => NULL` and `start_precision => 'unknown'`. Do not invent a date, and do not copy one
from an aggregator — that is what made `CC_0588`'s dates the weak half of that migration.

## The migration

- Author **Chris Cantrell → `CC_`**. Reserve with
  `npm run steward --prefix backend -- slot CC --purpose "…"`. Never count by hand.
- Take the lease: `npm run steward --prefix backend -- claim county:18097`.
- Record the **prior values** in the header — all 28 office/chamber/district ids and labels — because
  this overwrites them.
- Paste `_templates/office_terms_incumbency_guard.sql` blocks A and B and state
  `-- @incumbency-decision:`. The plan table must name **both sides** of every seating.
  (On `CC_0588` the scope came back "2 planned, 0 with a race", the honest empty case.)
- 🔴 `seat_officeholder` does **not** clear `is_vacant` — clear it in the same file.
- Post-verify: 35 offices on one chamber, 35 seated, 0 offices carrying a `(Retain` district,
  28 pseudo-districts gone, no office left flagged vacant.
- 🔴 **Watch the post-verify fail before trusting it** — tamper one expectation inside the
  `BEGIN; … ROLLBACK;` dry run and confirm it names the right row, then revert.
- Dry-run `backend/scripts/dry-run-migration.mjs`, then `apply-migration-file.mjs`.

## Re-deriving the roster from source

```bash
curl -s -L "https://www.in.gov/dA/73fb234765/court-directory.pdf" -o court-directory.pdf
pdftotext -raw -f 27 -l 32 court-directory.pdf marion-raw.txt     # Marion is pages 28-30
```
- 🔴🔴 **`-raw`, never `-layout`.** The page is two-column; `-layout` puts a Civil Division judge on
  the same line as a Criminal Division magistrate, and splitting those lines on whitespace mis-files
  the whole Family Law block. `-raw` emits each column's block whole, heading first. This build
  (xpdf 4.00) supports neither `-bbox` nor the crop flags.
- 🔴 Match `Hon. … , Judge` only — **magistrates are not judges** and sit in the same blocks.
  ⚠ Tolerate `[.,]` before "Judge", or Rothenberg's typo reads as a heading and swallows the two
  judges after it.
- Expected: **Civil 10 · Criminal 19 · Family Law 6 = 35.** The small-claims township courts, the
  City Court of Beech Grove and the Circuit Court are different offices — exclude them.
