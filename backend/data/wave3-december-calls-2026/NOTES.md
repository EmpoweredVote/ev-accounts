# The 71 December 2026 California seats that `CC_0456` could not write

Read `../seat-wave3-december-2026/NOTES.md` first — this is its "still open" list, worked against
the **final** county count. Nothing here is applied. No migration is written yet, deliberately;
see "Why nothing is recorded from this count" below.

## What was measured

| | |
|---|---|
| offices dated 12-04 / 12-11 / 12-14 | 19 / 197 / 4 = **220 races** |
| already seated by `CC_0456`, `CC_0434`, `CC_0437` | 149 |
| **not seated** | **71** — 69 with no winner recorded, plus 2 at-large race-carrying offices |
| of the 71: decided on the final count | **60** |
| held | **11** — 5 cross-county, 5 cancelled-election appointees, 1 two-vote margin |

## 🔴🔴 BOTH COUNTIES HAVE FINISHED COUNTING, AND THAT IS WHY THIS FILE CALLS NOTHING

`CC_0377`'s bound was an apportioned share of a published **131,000** outstanding Los Angeles
ballots, times three. Both counties now publish **zero remaining and zero left to cure**
(`count-basis-2026-11-30.json`, with the provenance and the positive control). So the arithmetic
bound is **0**, and a one-vote lead is "safe" by arithmetic.

▶ **A ZERO BOUND IS THE SIGNAL TO STOP CALLING, NOT TO CALL EVERYTHING.** A bound of zero is a
true statement about uncounted ballots and says nothing about a canvass correction, a recount, or
a tie resolved by lot. And it is unnecessary: **Los Angeles had already certified when this pass
ran** — see the corrected date below. The certified count is strictly better evidence than a call
and it arrives before all three handover dates (12-04, 12-11, 12-14). So this pass produces the **expected** result and pins it; the
recording migration is written against the certified numbers, and any row where certification
disagrees with the table below is a finding rather than a surprise.

🔴 **THE READ ITSELF NEEDED A BROWSER.** `electionresults.sos.ca.gov` sits behind an Incapsula
WAF that answers plain `curl` — with the full browser header set — **HTTP 200 and a 212-byte
JavaScript challenge**. A status code or a byte count would have read as success over a page
containing no table. It was read in Playwright.
🟢 **And the column discriminates**: 8 of 58 counties still hold ballots, 45 are not COMPLETED,
46 have ballots left to cure. Los Angeles and San Bernardino reading zero is a measurement, not a
blind detector. ⚠ The statewide figures (5,201 remaining, 42,318 to cure) are nothing to do with
these contests; do not quote them as if they were.

## 🟢 The regression check: `CC_0456`'s 72 seats hold up on the final count

The dump deliberately covers **all** 220 races, not only the unresolved ones. 58 already-seated
races could be re-ranked against the final count and **not one disagrees** with the winner already
recorded. Twenty days of counting moved 1,021 of 1,023 Los Angeles candidate counters and changed
no outcome we had written.

⚠ **THAT CHECK COVERS 58 OF 149 SEATED RACES, NOT ALL OF THEM.** The other 91 are cancelled
elections with no county contest to rank against, so they are **unchecked, not confirmed**. The
regression claim is about the 58.

## The 11 that are held, and what each one actually needs

### Five cross-county contests — another county's slice is missing

A district that straddles a county line is published by each county as its own slice, and a
slice looks exactly like a complete contest. Four carry the county's own warning in the contest
note; Wrightwood carries none and was caught by summing.

| contest | shared with | LA-only margin | state's status for the other county |
|---|---|---|---|
| Antelope Valley CCD Trustee Area 2 | **Kern** | **49** | still counting — next results 11/30 5:00 PM |
| Antelope Valley Joint Union HS TA 1 | **Kern** | 102 | still counting |
| Las Virgenes Unified (3 seats) | **Ventura** | 1,026 | next results N/A |
| Rowland Unified Trustee Area 5 | **Orange** | 2,730 | COMPLETED |
| Wrightwood CSD (3 seats) | San Bernardino — **already summed**, 1,384 ballots | 99 combined | COMPLETED |

🔴 **Antelope Valley CCD TA 2 is 49 votes on the Los Angeles slice alone and Kern has not
finished.** It is the one contest here that could genuinely turn. Do not let the other three
decided-looking margins carry it.
⚠ **Wrightwood is held on a disagreement between publishers, not on arithmetic.** The state
reports San Bernardino COMPLETED with zero remaining; the county's own page still reads **"Final
Unofficial Election Night Results, Summary Report #5"**, as it did on 2026-11-08. Two publishers,
two answers, and the county is the one that will certify.

### Five cancelled elections whose appointee cannot be read off our data

96 races in this window had their election cancelled for insufficiency of candidates (Educ. Code
5328) and all 96 are named on the county's final list — established by `CC_0378`, unchanged here.
🔴 **We know the election was cancelled. We do not know who was appointed**, and naming an
appointee from the September nomination list is guessing an officeholder.

`CC_0437` seated the ones where that guess is not needed: **every nominee already sat on the
board**, so the roster does not change and no seat has to be assigned. These five fall outside
that rule, and the reason is visible in the data:

| board | seats | nominees | why it is not self-mapping |
|---|---|---|---|
| Hawthorne | 3 | Krank ✓, Aguilar ✓, **Amador** | one newcomer, three at-large office rows |
| Hermosa Beach City Elementary | 3 | Cole ✓, **Oakes**, **Gardner** | two newcomers |
| Manhattan Beach Unified | 3 | Shivpuri ✓, Weinstein ✓, **Rosen** | one newcomer |
| San Marino Unified | 3 | Chang ✓, Ryan ✓, **Kelly** | one newcomer |
| Norwalk-La Mirada Unified TA 5 | 1 | **Mark Copland** | single seat, unambiguous — but **no politician row exists** |

(✓ = sits on the board today.)

▶ **The first four need the departing member named from a source**, exactly as `CC_0456` needed
it for Dillon, Staenberg and Blades-Snell. 🔴 **"Seat the oldest `term_start`" is the rule El Monte
broke** (`CC_0437`): the date does not discriminate, the source does. Each board's own roster or
minutes is the evidence.
▶ **Norwalk-La Mirada TA 5 needs no seat assignment at all** — one seat, one nominee. It needs a
politician row created and the district's record that Copland was appointed.

### One contest too close to call

**Lynwood Unified, 2 seats, a margin of 2 votes** between Alma Ruby Andrade (3,857) and the
incumbent Julian Del Real-Calleros (3,855). Correctly held: it is inside any honest floor, and it
is a recount candidate. It waits for the certified count and may wait longer.

## Files

| file | what it is |
|---|---|
| `count-basis-2026-11-30.json` | the remaining-ballot figures, their publisher, how they were read, and the positive control |
| `dump-candidacies.mjs` | every candidacy on the three handover dates, with `already_seated` |
| `our-candidacies-2026-11-30.json` | 452 candidacies across 220 races |
| `analyse-calls.mjs` | derived from `CC_0377`'s analyser; the bound now comes from the basis file, San Bernardino can be bounded, and nothing is called |
| `analysis-2026-11-30.json` | the full ranked table — every row scanned, not only the flagged ones |
| `raw/` | the four raw extracts, retrieved 2026-11-30 |

## What happens next, in order

1. 🔴 **CORRECTED 2026-11-30: LOS ANGELES CERTIFIED ON 2026-11-27, NOT 2026-12-01.** The
   earlier date in this file was wrong, and it was wrong in a way that read as a reason to wait.
   **2026-12-01 is the day the Board of Supervisors declares the election concluded**; the
   Registrar-Recorder's own certification is three days earlier. Both dates are printed in the
   county's `Calendar of Events` (candidate handbook v7, p30, under `DEC. 3 (Th) E+30 —
   COMPLETION OF OFFICIAL CANVASS`): *"On November 27, the Registrar-Recorder/County Clerk is
   tentatively scheduled to certify the election results. On December 1, the Board of Supervisors
   is scheduled to declare the election concluded."* The statutory deadline is E+30 = 2026-12-03
   (E.C. §§ 15301, 15372, 15400, 15401); the Secretary of State's statement of votes cast is
   E+38 = 2026-12-11.
   🟢 **AND THE CERTIFIED STATEMENT OF VOTES CAST IS ALREADY PUBLISHED**, so nothing in this file
   is waiting on a date. Listed under *November 3, 2026 General Election* on the county's
   `past-election-results` page, served from its own CDN with `Last-Modified: Sat, 28 Nov 2026
   01:43 GMT` — 2026-11-27 17:43 Pacific, the evening of the certification day:
   | file | bytes |
   |---|---|
   | `https://content.lavote.gov/docs/rrcc/svc/4348_scv_excelv2.zip` | 17,228,167 |
   | `https://content.lavote.gov/docs/rrcc/svc/4348_final_svc_districts.pdf` | 18,768,768 |
   | `https://content.lavote.gov/docs/rrcc/svc/4348_final_svc_precinct_public.pdf` | (precinct) |
   ⚠ **RE-RUNNING `analyse-calls.mjs` UNCHANGED IS NOT A CERTIFIED PASS.** It reads
   `results.lavote.gov`, which is the same live feed this table was built from — re-running it
   would re-read the unofficial numbers and agree with itself. The certified pass needs a reader
   for the SOV above. ▶ Prefer the **Excel** zip: it is a workbook, so its columns are named by
   the document and need no coordinate pairing. The PDF needs `read-offices-booklet.mjs`.
   Then diff the ranked table against `analysis-2026-11-30.json`; a row that moves is a finding.
2. **Record and seat the 60**, from the certified count. Nine are dated 2026-12-04, forty-nine
   2026-12-11 and two 2026-12-14. 🔴 **THEY ARE NOT ONE JOB — 45 ARE MECHANICAL AND 15 ARE NOT.**
   | | |
   |---|---|
   | single-seat offices (trustee areas and the like) | **45** — one office, one winner, nothing to decide |
   | offices in a multi-seat **at-large** race | **15**, across 15 boards electing **44** members between them |
   | of the 60, flagged `is_vacant` | 6 |
   🔴🔴 **THE 15 AT-LARGE BOARDS HAVE NO SEAT ASSIGNMENT, AND OUR OWN DATA CANNOT SUPPLY ONE.**
   Each board carries the race on exactly **one** office row while electing 2–4 members, so a
   winner list does not say which chair each winner takes. Measured against production
   2026-11-30: every one of these bodies holds **5 offices** (Santa Monica-Malibu holds 7), all
   of them occupied, and **13 of the 15 have no term dated to end 2026-12-10 at all** — only
   Mountain View Elementary (3 of 5) and Santa Monica-Malibu (4 of 7) say which chairs are up.
   So for 13 boards nothing we hold even names the members who are leaving.
   ▶ **This is `CC_0557`'s problem at fifteen times the size, and it is already solved once.**
   The county booklet's OFFICEHOLDER column names the sitting member of each seat up for
   election; `raw/list-of-offices-booklet-8-14-2026-v-2.pdf` is already here and
   `read-offices-booklet.mjs` already reads it by coordinates.
   🟢 **AND IT DOES NOT WAIT FOR ANYTHING.** The booklet is a pre-election document, so this
   pairing can be built before the certified numbers are read, and the certified pass then only
   has to confirm who won. Do it first; it is the long pole, not the counting.
3. **Kern, Ventura and Orange** for the four shared contests. Kern first and carefully — Antelope
   Valley CCD TA 2 is 49 votes.
4. **Research the five appointees.** Independent of certification; can start now.
5. **Lynwood** when it settles.
6. 🔴 **Still owed and dated from `CC_0456`: clear the six `is_vacant` flags on 2026-12-11.**
   Four of the offices in the table above are also flagged vacant and will need the same act.
