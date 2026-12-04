# Marion Superior Court — re-seed as 35 county-wide seats

**Written 2026-12-04.** Everything needed to execute this cold. The finding behind it is in
[`INDIANAPOLIS-STANCES.md`](INDIANAPOLIS-STANCES.md) § "The 28 … offices are RETENTION BALLOT
QUESTIONS" (merged in #1762); this file is the plan.

🔴 Nothing below has been applied. No slot has been reserved yet.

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
