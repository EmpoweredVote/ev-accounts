# The five cancelled-election seats — who departs, who arrives, and on whose authority

96 races handing over on 2026-12-11 had their election cancelled for insufficiency of candidates.
`CC_0437` seated the 91 where **every nominee already sat on the board**, so no seat had to be
assigned. These five have a newcomer. 🔴 **"Seat the oldest `term_start`" is the rule El Monte
broke** — the date does not discriminate, the source does. This file is the source for each.

**Nothing here is written yet.** See "What is still owed" at the end.

## The answer

| board | departing | arriving | how the pairing was established |
|---|---|---|---|
| **Hawthorne** | Sergio R. Mortara | Yaquelin "Ms. Yaquie" Amador | booklet names the three seats up as Aguilar, Krank, **Mortara**; two of the three were re-nominated |
| **Hermosa Beach City Elementary** | Catherine Barrow **and** Margaret Bove-LaMonica | Belinda L. Oakes **and** Lisa Vargas Gardner | the district publishes term ends: Barrow, Bove-LaMonica and Cole all **12/2022–12/2026**; Cole was re-nominated. ⚠ **which newcomer takes which seat is undetermined — see below** |
| **Manhattan Beach Unified** | Jen Fenton | Nathalie M. Rosen | booklet names the three up as Shivpuri, **Fenton**, Weinstein; two were re-nominated |
| **San Marino Unified** | Joanna Lam | Marisa Kelly | booklet names the three up as **Lam**, Chang, Ryan; two were re-nominated |
| **Norwalk-La Mirada Unified TA 5** | Narcis Brasov | Mark Copland | single seat, single nominee — no assignment needed. But see the chain below |

## The sources, and what each one is good for

**1. LA County RR/CC, *List of Offices to be Filled*, General Election November 3 2026**, prepared
by the Election Coordination Unit, 15 pages, the 8-14-2026 v2 edition — the one issued after the
extended nomination period closed 2026-08-12.
`content.lavote.gov/docs/rrcc/documents/list-of-offices-booklet-8-14-2026-v-2.pdf`

It carries a column headed **OFFICEHOLDER**, naming the sitting member of every seat up. That is
the fact none of our own data holds, and it is the same document `CC_0456` used for Crescenta
Valley.

🔴 **IT IS READ BY COORDINATE, NEVER BY STREAM ORDER.** `CC_0456` recorded that `pdftotext
-layout` interleaves this booklet's columns across adjacent districts. The column we need *is*
the officeholder column, so a one-row drift is the entire defect and it produces real names from
the real document against the wrong districts. `read-offices-booklet.mjs` clusters glyph runs by
`y` and reads each row left-to-right by `x`, after the Racine fix in the root `CLAUDE.md`. Its
controls (page count, and text the document must contain) are **parameters**, because the same
reader is pointed at the 4-page cancelled list, and defaulting to the booklet's controls and then
deleting them would leave the second read with no control at all.

**2. Each district's own board roster** — a second, independent reading.

| district | what it publishes | verdict |
|---|---|---|
| Hermosa Beach City | **term dates per member** | 🟢 the strongest of the five; confirms the booklet exactly |
| Norwalk-La Mirada | member, trustee area and term years | 🟢 confirms, and contributed the Copland finding |
| Hawthorne | the five sitting members, **no term dates** | 🟡 confirms who sits; the booklet carries which seats are up |
| Manhattan Beach Unified | the five sitting members, **no term dates** | 🟡 same |
| San Marino Unified | the five sitting members, **no term dates** | 🟡 same |

⚠ Three of the five rosters name the sitting members and nothing about terms, which is the Santa
Monica CCD shape from `CC_0456`. In those three the booklet is the only source for *which* seats
are up — but it is the **county's** statement, not ours, and our own cohorts agree with it
independently in Hawthorne and San Marino.

**3. The county's final cancelled list** (`CC_0378`, committed at
`../ca-school-boards-2026-results/la-canceled-elections-final-2026-11-08.pdf`). All five are named
on it: Hawthorne (Full Term), Hermosa Beach City (Full Term), Manhattan Beach (Full Term),
San Marino (Full Term), **Norwalk-La Mirada (Trustee Area 5)**.

## 🔴🔴 Manhattan Beach is the one our own data could not have answered

Jen Fenton's term in production carries **`term_start = NULL`, `start_precision = 'unknown'`** from
the phase-2 backfill. Shivpuri and Weinstein are `2022-12-01`; Dohner and Graves are `2024-12-01`.
Elimination says Fenton must be the third seat up — and elimination is a count, not a source.
**The booklet names her**, which is why this row is evidenced rather than inferred.

## 🔴🔴 Norwalk-La Mirada is a handover chain, and Copland is already in our data

Three findings, none of which the race row shows:

1. **Mark Copland already exists** — `essentials.politicians` `b3878eff-8a74-4b63-b945-5970c668da7d`,
   active. ▶ **The TA 5 candidacy row carries `politician_id = NULL` anyway.** The analyser printed
   "no politician row", and that was true of the *candidacy*, not of the person. A new person row
   here would be a duplicate.
2. **He already holds a seat on this board** — Trustee Area 6, `term_start = 2026-03-23`. The
   booklet marks him **"Mark Copland (A)"**, and the district's own roster calls him a
   **"Provisional Board Member", Term: 2026, with no trustee area printed at all.** Three sources,
   three descriptions, one consistent story: a provisional appointment under Educ. Code 5091 that
   runs until the next election fills the seat.
3. **So seating him in TA 5 on 2026-12-11 without closing TA 6 leaves one person holding two
   seats.** The `office_terms` exclusion constraint forbids two people on one office; it cannot
   see one person on two. His TA 6 term must close **2026-12-10** in the same migration.

▶ And TA 6 is itself up in 2026, with a contested two-candidate race that is **DECIDED** in
`analysis-2026-11-30.json`. So 2026-12-11 is: Brasov out of TA 5, Copland TA 6 → TA 5, and TA 6's
own winner in. 🔴 **No count can express a chain** (`PICKUP.md`, Colorado, item 5) — assert it by
name before any write.

## ⚠ Hermosa Beach: two newcomers, two seats, and the pairing is arbitrary

Oakes and Gardner replace Barrow and Bove-LaMonica. **Nothing decides which takes which**, and
nothing can: an at-large board has no numbered seats, so our three office rows for it are, in
`CC_0456`'s words, "an internal fiction". The set is evidenced; the pairing is not.

▶ **The migration must say so.** Pair them by a stated deterministic rule, and write in the header
that the pairing carries no claim about either person — only the set does. Do not let a later
reader mistake a tidy-looking row for a sourced one. It changes nothing a voter sees: both are
"Board Member", at large, from 2026-12-11.

## What is still owed before this can be written

1. 🔴 **The board's own act.** Educ. Code 5328 makes the nominee the appointee, and all 91 seats
   `CC_0437` wrote rest on the cancelled list alone. These five have a newcomer arriving, so the
   stronger evidence is each district's **December board agenda or minutes recording the
   appointment**. None of the five was checked for that here — the December meetings mostly fall
   between now and 2026-12-11. ▶ Check each before writing, and if a district has not met yet,
   say so in the header rather than implying it had.
2. **Link the Copland candidacy row to the existing politician**, in the same migration, and gate
   on no second Mark Copland being created.
3. **Close the TA 6 term at 2026-12-10** and seat the TA 6 winner on 12-11, as one chain.
4. Four of the offices behind these five seats are also flagged `is_vacant` elsewhere in this
   window — keep that with the six `CC_0456` already owes on 2026-12-11, and clear them together.
