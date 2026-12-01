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

## 🟢 THE BOOKLET PASS IS DONE: ALL 44 AT-LARGE CHAIRS ARE NAMED

`read-seats-up.mjs` reads the county booklet's OFFICEHOLDER column by coordinates and pairs each
named sitting member with one of our office rows. **44 of 44 chairs identified across 15 boards**,
no unmatched name left. Output: `seats-up-2026-11-30.json`.

Seven of the 44 turn out to be **already seated** by `CC_0456` — Mountain View Elementary (3) and
Santa Monica-Malibu Unified (4), which are the two bodies that already carried dated terms. So the
work left is **13 boards and 37 chairs**: 21 where the sitting member was re-elected and keeps the
chair, 16 where a newcomer takes a departing member's chair.

🔴 **THREE BOARDS STILL NEED A STATED PAIRING RULE, AND NO DOCUMENT WILL SUPPLY ONE.** Where two or
more newcomers arrive into two or more chairs at an at-large board, nothing says which newcomer
sits in which chair, because at an at-large board it is not a fact — the seats are not distinct
offices to the voter. La Puente Valley County Water (2 into 2), Palos Verdes Peninsula Unified
(3 into 3) and Lennox (2 into 2). ▶ Declare the rule in the migration header as `CC_0557` did for
Hermosa Beach, so nobody later reads a tidy row as a sourced one.

### What the pass had to get right, and how it is held

| | |
|---|---|
| the booklet names 119 district blocks | a block is bounded by the document's own structure — a row carrying `N Full Terms`, until the next one or the next section heading |
| the district name is **not** unique | two blocks are called `San Gabriel` and two `La Canada`, in different sections; **section + name** is the key, and a control asserts both names are still ambiguous and still in distinct sections |
| 339 seats stated, 334 officeholders named | the global invariant: summed over every block, names may be **fewer** than seats (a resigned member prints none) and **never more** |
| the names are matched against our own roster | coordinate drift produces real names against the wrong district — and a name from the wrong district does not match that body's five chairs, so the 44/44 match rate is itself the detector |

🔴🔴 **THE GLOBAL INVARIANT WENT RED ON THE FIRST RUN, WHICH IS WHY IT IS IN THE FILE.** Fifteen
blocks named more officeholders than the document said they had seats — the worst, Wilsona, named
32 for 3. The cause was page furniture in the same column band: every page repeats `OFFICEHOLDER`
at x408 and a footer at x486, so a block crossing a page break collected two extra "names", and the
last block of the last content page ran on into the **year calendar on page 15**. ▶ No single
district read would have looked wrong. Only the sum over the whole document could see it.

### The cycle cross-check, and the one thing it caught

Our own `term_start` is a second, independent derivation: a four-year chair filled in 2022 comes up
in 2026. It is **not a vote** — the county says what is on the ballot — but every chair it does not
confirm must have a reason, and all of them now do:

| chairs | |
|---|---|
| 33 | four-year cycle agrees — two sources |
| 7 | already seated for this cycle by `CC_0456` |
| 2 | appointed to a vacancy; the booklet marks them `(A)`, so an early chair is expected |
| 1 | **Baldwin Park, Norma Olmos** — see below |
| 1 | Beverly Hills, Rachelle Marcus — our term carries no start date, so the cycle cannot be checked at all |

**Norma Olmos's chair was the one real disagreement, and the county resolved it.** Her term starts
2024-12-01, which no four-year cycle puts on the 2026 ballot. LA County's own November 5, 2024
results page carries a contest of its own: *"BALDWIN PARK UNIFIED SCHOOL DISTRICT SPECIAL ELECTION —
Governing Board Member (Unexpired term ending December 11, 2026) — NORMA OLMOS 8,332 / ANNALYNN C.
APOLINARIO 6,479"*. She was elected to somebody else's unexpired term, it expires at this handover,
and the chair is up on schedule. The losing candidate was the sitting appointee. Saved as
`raw/la-text-results-2024-general-4324.html`.

### Three names the two sources spell differently

Listed one by one in the script rather than dissolved into a fuzzy matcher, because this is a file
whose whole job is deciding whose chair is whose. **Julio C. Vargas** (Lennox) — the August booklet
still names him; he resigned 2026-08-30, so his chair has no current holder and carries
`is_vacant`, and matching his *last* term is the correct read. **Maria de Los Angeles Gonzalez**
(Lennox) is our *Angeles Gonzalez*, a compound given name. **Rudolph Martinez** (Valle Lindo) is our
*Rudy Martinez*. Each was checked against that body's term history before it was written down.

### Santa Monica is not in this booklet, and that is not a dropped row

Neither **Santa Monica-Malibu Unified** nor **Santa Monica Community College** appears: the Unified
list runs San Marino → Snowline Joint and the Community College list runs Rio Hondo → Santa Clarita.
Two bodies missing together is a pattern, and the booklet's own subtitle says what it covers —
*General and School Districts*. Santa Monica is a charter city that runs its own election. ▶ It
costs us nothing here: those chairs were already dated and are already seated.

## 🟢 THE CERTIFIED READ IS DONE, AND NOT ONE WINNER MOVED

`read-certified-sov.mjs` reads Los Angeles's certified **Statement of Votes Cast**
(`4348_scv_excelv2.zip`, published 2026-11-27 17:43 Pacific) and compares it with the table this
directory built from the live feed on 2026-11-30. Output: `certified-2026-11-27.json`.

| | |
|---|---|
| workbooks in the archive | 409 — 307 candidate contests, the rest measures and judicial retentions |
| contests our table anchors to | 124; **123 read** (the missing one is the San Bernardino Wrightwood slice, another county) |
| candidate totals compared | 332 |
| **races whose winner set moved** | **0** |

🟢 **THE JOIN IS ON THE COUNTY'S OWN CONTEST ID, NEVER ON A TITLE.** Every filename and every
workbook carries it (`cc10541`), and our anchors already hold it. The workbook's id is checked
against the filename's, so a renamed or mis-shipped file cannot pass as the contest we asked for.

🟢 **AND THE EXCEL ARCHIVE SIDESTEPS THE WHOLE PDF FAMILY OF DEFECT**: each workbook names its own
columns in a header row, so there is no coordinate pairing to get wrong.

### What the read had to get right

🔴🔴 **THERE IS NO GRAND TOTAL ROW.** Each precinct prints three rows — `POLLING PLACE`,
`VBM PORTION`, `TOTAL` — so a reader that sums every row counts the county twice. `--control`
proves that filter is load-bearing rather than decorative: summing every row returns **exactly
double** (1,739 votes over 4 rows becomes 3,478 over 12), and the run stops if it does not.

🟢 **THE DOCUMENT CLOSES ITS OWN ARITHMETIC AND IS MADE TO.** For every precinct, `TOTAL` must
equal `POLLING PLACE` + `VBM PORTION`, column by column: **27,441 column totals checked, 0
failed.** That one check covers the row filter, the column mapping and the number parsing at once.

### 🔴 THE PRECINCT FILE IS SHORT ON PURPOSE — DO NOT USE IT FOR A TOTAL

69 of the 123 contests sum BELOW the live feed, by 1 to 33 votes. That is not a discrepancy; it is
the county's disclosure, in its own words on the results page:

> Records containing voter selection in precincts with 1 ballot cast has been redacted to protect
> a voter's right to cast a secret ballot.

▶ **The explanation is tested, not recited.** A ballot carries at most `seats` votes, so the votes
missing can never exceed the ballots missing times the seats — anything more would be a different
defect wearing redaction's clothes. **69 of 69 fit**, over 1,204 absent ballots. The gate fires on
the direction and the arithmetic, not on the size.

### 🟢 WHICH IS WHY IT DOES NOT MATTER HERE: WE STORE NO VOTE COUNTS

`essentials.race_candidates` has **no vote column**. It carries `result` (`won`/`lost`/…),
`result_source`, `result_recorded_at` and `result_certainty`, and the constraint allows
`result_certainty` to be only **`called`** or **`certified`**. So what the certified document has
to settle is the **winner set**, and it settles all 123 identically.

⚠ **AND THE FEED WAS ALREADY THE CERTIFIED COUNT WHEN WE READ IT.** Los Angeles certified on
2026-11-27 and the 2026-11-30 read came three days later, so the SOV is not a replacement for
those numbers — it is a second, independent document that agrees with them. That is worth more
than a fresher copy of the same source.

🔴 **`CC_0456` RECORDED ITS 72 SEATS AS `result_certainty = 'called'`, AND THEY ARE NOW
CERTIFIABLE.** Its own header says so: *"every one of the 72 is `result_certainty = 'called'`;
none is `certified` yet."* Upgrading them, with the SOV as `result_source`, is part of this pass
and not a separate errand.

## `CC_0561` and `CC_0562` — the vacancy flags, and the debt was larger than the ledger said

Written, rehearsed, controlled, **and deliberately not applied: both refuse until their own
morning.** `CC_0561` clears 2 flags on 2026-12-04, `CC_0562` clears 17 on 2026-12-11.

🔴🔴 **THE PROGRAMME HAS BEEN SAYING SIX AND IT IS SEVENTEEN.** `CC_0456`'s header records six
flags owed on 12-11 and `CC_0559`'s records seven of its own. Six more were seated by
`CC_0434` and **nobody ever wrote them down** — Acton-Agua Dulce TA 1 and TA 2, Montebello
Unified TA 1 and TA 3, Paramount Unified TA 1 and TA 5. They have read held-and-vacant ever since.
▶ `CC_0434` is the file whose over-wide flag clearing caused the DEAD_GEOGRAPHY incident, so the
wave that followed it cleared nothing and recorded the debt only for its own seats. **The
correction left a second debt**, and this is the first file to count the whole of it. The number
comes from a derivation over production, not from the ledger.

### Why two files and not one

The flags fall due on two different days. One file gated on the later date would leave 12-04's
two wrong for a week; one gated on the earlier would clear 12-11's seventeen while those seats
are still empty, which is the whole mistake. ⚠ Six further flagged offices carry a future term
and belong to their own dated files — AD 3 and SD 10 (`CC_0480`, 12-07), two Massachusetts
districts (`CC_0486`, 2027-01-06), TX-23 and FL-20 (`CC_0455`, 2027-01-03). **P5 refuses if one
of them leaks in.**

🟢 **P3 ASKS WHETHER THE SEAT IS HELD, NOT WHAT TODAY'S DATE IS.** A date in a file is a claim;
the term rows are the evidence. Same interlock as `CC_0480` and `CC_0486`.

### Rehearsed, because a file that refuses tests nothing behind the refusal

Run against production on 2026-12-01 both files refuse at P3, naming the seat and the day — which
is the interlock **watched working**, and the only control P3 needs. But everything behind P3
would then stay unproven until the morning it runs, which is the one morning nobody wants to be
debugging it. So each was also run with **the clock moved and nothing else changed**: 2 and 17
rows updated, every other gate green. The rehearsal variants live in the scratchpad and are not
committed; they are not migrations.

### Six controls, six gates — and two of them found real defects

A → P1 · B → P2 · D → P4 · F → V2 · G → V3 · H → V4.

🔴🔴 **B CAME BACK `DRY RUN OK` THROUGH EVERY GATE IN THE FILE, AND IT WAS RIGHT TO.** P2 asks
whether a flag is already down — and it was reading the SELECTION TABLE, which captures
`is_vacant` as a value when it is built. A flag lowered after that reads as still raised. The
tamper cleared one flag before the run and the file sailed through: P1 counted the snapshot's 17,
P2 saw the snapshot's `true`, and V2's delta still came to −17 because the tamper had done one
of the seventeen clearings itself. ▶ **P2 now re-reads `essentials.offices`.** The same blindness
is in `CC_0480`, which this file was modelled on.

🔴 **AND H FIRED NOTHING UNTIL IT WAS AIMED PROPERLY.** It manufactures the dead-district shape
after the write, where no count moves and only V4's per-district predicate can see it — but it
picked the lowest office id in the selection, which is a **Lennox** chair, and Lennox is a
five-seat board whose other four members cover the day. **A control that picks an arbitrary row
picks the wrong one.** It now picks a seat that is the only office in its district — sixteen of
the seventeen are. ⚠ It also had to push the term's start forward rather than end it early,
because `term_end` before `term_start` is rejected by the table: a red that tests a constraint
and not the gate.

⚠ **P5 has no control**: giving a selected office a second future term would overlap its
open-ended one and die on `office_terms_no_overlap`, so the fault cannot be built. **V1 has
none** either — every tamper that removes a flag trips an earlier gate first.

🟢 `CC_0561` is `CC_0562` with three constants changed — the date, the count and the digest — so
this suite is evidence about both. Said out loud because it is the kind of claim that rots the
moment somebody edits one of the two.

## `CC_0560` — the Norwalk-La Mirada chain, and it turned out to be one link

Applied 2026-12-01. **Mark Copland seated in Trustee Area 5 at 2026-12-11**, closing Narcis
Brasov's term at 12-10, and his cancelled-election candidacy linked to his person row.

🟢 **THE CHAIN CLOSED ITSELF FROM THE OTHER END WHILE WE WERE WORKING.** This seat was held back
from `CC_0557` because seating Copland in Area 5 obliges a file to close Area 6 the day before,
and in November Area 6's own contested race had no recorded result — closing it would have left
the district with no active holder and no vacant office, verbatim `DEAD_GEOGRAPHY`, the
`CC_0434` mistake. But Area 6 was one of the 60: `CC_0558` recorded it from the certified count
(Malaika Ware won, Christopher Staples lost) and `CC_0559` seated her, closing Copland's
provisional term at 12-10 as part of that wave. ▶ **So the three-step chain became one step**, and
what was left was the half that could never have been done first.

⚠ **BETWEEN THOSE TWO FILES COPLAND HELD NOTHING FROM 2026-12-11**, which is a real gap and the
reason this one should not have waited: his Area 6 term ended because Area 6 elected somebody else.

🔴 **P6 IS THE GATE THIS FILE EXISTS FOR AND IT READS PRODUCTION, NOT THE HEADER.** Both arms:
Copland's Area 6 term must already end 2026-12-10, **and** Area 6 must already carry an elected
successor at 12-11. A header's account of what two earlier files did is not evidence that they did
it.

🔴 **NO RESULT IS RECORDED.** The election was cancelled for insufficiency — the county's final
canceled list names *Norwalk-La Mirada (Trustee Area 5)* — so `result` stays NULL, as on
`CC_0557`'s twelve, and V5 asserts it still is after the write. P3 turns the Educ. Code 5328 limb
into a gate: one nominee, one seat, so the statute seats him and no board act exists to look for.

### Ten controls, nine gates

A → P6 (no successor in Area 6) · B → P6 (Area 6 term ends on the wrong day) · C → P1 · D → P2
(a result on a cancelled election) · E → P3 (the board-appoints limb) · F → P5 · G → V2 · H → V3
· I → V6 · J → V1.

🔴 **TWO OF THEM ARE SHAPED BY FAULTS THIS WAVE ALREADY PAID FOR.** **D** sets `result_source`
along with `result`, because `race_candidates_result_needs_source` would otherwise reject the
tamper itself and report a constraint instead of the gate — `CC_0559`'s unparsed green reds. And
**B** closes Copland's Area 6 term EARLY rather than late, because closing it late would overlap
Ware's term and die on `office_terms_no_overlap`, testing the constraint and not this file.

🟢 **H IS THE REGRESSION ITSELF, ON A SEAT THE FILE NEVER TOUCHES**: it empties Trustee Area 3
after the write, which no pre-flight looks at and neither V1 nor V2 covers, so only V3's
whole-board check can see it. V3 asks that **all seven** areas be covered by exactly one term on
the handover day — not six, not eight.

⚠ **Gates with no control of their own**: P4 (the date is read from `office_swearing_in`), P7
(Copland holding a second seat — unreachable without inventing a term that the overlap constraint
would reject), P8, V4 and V5. P7 and P8 are shadowed: any tamper that would reach them trips an
earlier gate or the constraint first.

### After applying

| | |
|---|---|
| the board | **seven of seven** areas covered by exactly one term on 2026-12-11 |
| `check:reachability` | DEAD_GEOGRAPHY **17** against a baseline of 18 — unchanged, still below |
| `check:seating` | OK, `office_next_term` agrees on 2,106 offices with a pending handover |
| `check:incumbency` | drift rows 0 |
| `is_vacant` | 68, unmoved |

## THE TWO MIGRATIONS — `CC_0558` (results) and `CC_0559` (seating)

Written, dry-run green against production, controlled, **unapplied**.

| | |
|---|---|
| `CC_0558` | 168 certified candidacies across 58 races — 82 won, 86 lost, `result_certainty = 'certified'` |
| `CC_0559` | 82 chairs: 45 single-seat offices, 21 at-large kept, 9 lone newcomers, 7 paired |
| handover dates | 15 on 2026-12-04 · 65 on 2026-12-11 · 2 on 2026-12-14 |

They are two files because the count is one act and the tenure is another — `CC_0377`/`CC_0378`
→ `CC_0456`, the same shape. `CC_0559` **derives** its 45 single seats from the rows `CC_0558`
writes (scoped by that source's own wording, not by `result = 'won'` alone, which would sweep in
winners another wave recorded against another document). Applied in the wrong order it finds 37
rows instead of 82 and P1 refuses — which is how the first dry run went, correctly.

⚠ **NEITHER FILE CAN BE DRY-RUN ALONE**, for that reason. The harness that joins the two bodies in
one transaction lives in the scratchpad and is rebuilt on demand; it is **not** a migration and is
not committed. `build-seating-plan.mjs` emits both pinned blocks and both digests.

### Three things the gates found that no amount of reading would have

🔴🔴 **`office_swearing_in` IS NOT ON EVERY CHAIR — IT IS ON THE OFFICE THE RACE HANGS OFF.**
25 of the 37 at-large chairs carry no row at all. P2 began as "every seat date must equal the
office's own statutory date" and failed on 25 perfectly correct dates. Far worse the other way:
written as `sw.swearing_in_date <> s.seat_date` it would have **passed all 25 vacuously**,
because `NULL <> date` is NULL. It now asks for the statutory date of the **body**, and that the
body publishes exactly one.

🔴 **A CHAIR WITH NO PREDECESSOR IS NOT A CHAIR WITH A CLOSED ONE.** V2 asks that the previous
term end exactly the day before — a gap violates no constraint, which is the whole reason the gate
is written that way (`office_terms_no_overlap` already forbids an overlap, so "no overlap" could
never fire; the `CC_0557` finding). It fired on all seven vacant chairs, where a gap is correct.
V2 now has two arms, each asserting its own row count — 75 must close the day before, 7 must have
been genuinely empty — so neither arm can quietly cover nothing.

🔴 **"THE HOLDER" IS NOT "THE CURRENT HOLDER."** P4 pins who production must still show in each
at-large chair, and Lennox's third chair has nobody: Julio C. Vargas resigned 2026-08-30. Pinning
it as simply empty would match *any* vacant chair on that board, so the pin names him and the gate
reads the open term where there is one and the most recently ended term where there is not.

### Ten controls, ten distinct gates

| | fires on | the fault |
|---|---|---|
| A | `CC_0558` P1 | a pinned candidacy dropped |
| B | `CC_0558` P3 | a loser recorded as a winner, **with the digest repinned** |
| C | `CC_0558` P4 | the rank column no longer the order of the votes |
| D | `CC_0558` P7 | two candidacy ids swapped inside one race, digest repinned |
| E | `CC_0558` V4 | a result recorded in a held contest (Lynwood) after the write |
| F | `CC_0559` P1 | a pinned chair moved to another office of the same board |
| G | `CC_0559` P4 | the wrong departing member named for a chair |
| H | `CC_0559` V2 | a predecessor closed a day early |
| I | `CC_0559` V3 | an `is_vacant` flag cleared outside this file's scope |
| J | `CC_0559` V1 | one of the 82 written terms deleted after the write |

🔴🔴 **TWO OF THEM HAD TO BE REWRITTEN BECAUSE THEY WERE PLANTED AFTER THE GATE THEY TESTED.**
H sat beside V3 and I beside V4 — both runs came back **DRY RUN OK**, because V2 and V3 had
already executed by the time the tamper ran. A tamper planted after its own gate tests nothing and
reads as a pass. They are now planted before the whole post-verify block, so the gates run in
order and the first one that can see the fault is the one that fires.

🔴 **AND B AND D REPIN THE DIGEST ON PURPOSE.** P1 hashes `rc_id|outcome|votes`, so any tamper to
those three is caught by P1 and P3 and P7 are never reached — P1 firing would have looked like
success while the two gates that matter stayed untested. A plan rebuilt from a wrong input carries
a digest that agrees with it, which is the real failure anyway.

⚠ **GATES WITH NO CONTROL OF THEIR OWN, AND WHY.** `CC_0558` P2, P5, P6, P8, V1–V3 and
`CC_0559` P3, P5, P6, P7, V4, V5. **P5 of `CC_0558` (a tie at the last seat) is unreachable by
construction**: making a loser's votes equal the last winner's makes `rank()` tie them, so P3
computes "won" for a row pinned "lost" and fires first — and flipping that row to "won" to satisfy
P3 then trips P6's seat count. It is shadowed by two earlier gates, not untested by neglect.
🟢 Three more were **watched failing for real** during development rather than by a planted
tamper: `CC_0559` P2 (the swearing-in finding), P4 (Lennox) and V2 (the seven vacant chairs).

All five static guards pass: occupancy, office-terms incumbency, answer-delete, numbering,
reservations.

## RULING 2026-11-30 — how a winner is paired with a chair at an at-large board

Settled, and it follows `CC_0557`'s Hermosa Beach paragraph rather than inventing a second
convention. Three rules, in order, and **only the first two are facts**:

1. **A re-elected sitting member keeps the chair they already hold.** A convention with a reason,
   not a source: the alternative invents a seat change that did not happen and breaks a continuing
   member's tenure in two.
2. **Where exactly one newcomer arrives, they take the one remaining free chair.** Forced by
   elimination once rule 1 has run, so for these boards it is a fact and not a choice. 🔴 But
   elimination is a COUNT, not a SOURCE — it is only safe here because the booklet has already
   named which chairs are up. It is what `CC_0437` got wrong at El Monte.
3. **Where two or more newcomers arrive into two or more free chairs, pair them by the arriving
   person's full name ascending against the free office id ascending.** Deterministic, repeatable
   and deliberately meaningless. 🔴 **THE SET IS EVIDENCED; THE PAIRING IS NOT.** Say so in the
   migration header on every such board, so nobody later reads a tidy row as a sourced one.

Rule 3 applies to exactly three boards: **La Puente Valley County Water** (2 newcomers into 2),
**Palos Verdes Peninsula Unified** (3 into 3) and **Lennox** (2 into 2).

### Why no document can settle rule 3, measured rather than assumed

🟢 **THE BOOKLET'S SEAT COLUMN DISCRIMINATES, SO ITS EMPTINESS HERE IS A MEASUREMENT.** Of the 338
officeholder rows in the booklet, **221 carry a seat identity** — `Trustee Area N` 167 (plus 8
lettered areas), `Division N` 43, `Seat N` 3 — and 117 carry none. The county prints a seat's
identity wherever a seat has one. For all three of these boards it prints none, on every row. The
seats are at large: they have no public identity to be right or wrong about, and a voter sees
"Board Member" or "Director" either way.

⚠ **Lennox's third chair is the vacant one** — Julio C. Vargas resigned 2026-08-30 — so one of its
two newcomers lands in a chair with no departing member to close, and that chair's `is_vacant`
flag has to be cleared in the same migration. That is mechanics, not pairing: the booklet says
"3 Full Terms", and Vargas's own term began 2022-12-01, so the chair was up at full term anyway
and there is no short term hiding in it.

## What happens next, in order

> **STATE OF PLAY 2026-11-30, evening.** Steps 1 and the booklet half of step 2 are **done** — the
> certification date is corrected and the certified SOV is read (0 winners moved), and all 44
> at-large chairs are named. What is left, in order:
>
> 1. 🔴 **WRITE THE SEATING MIGRATION FOR THE 60.** 45 single-seat offices are mechanical; 37
>    at-large chairs across 13 boards now have their assignment from `seats-up-2026-11-30.json`,
>    under the three rules ruled on above. ⏳ **Nine of the 60 hand over on 2026-12-04 — four days.**
> 2. **Upgrade `CC_0456`'s 72 rows from `called` to `certified`**, with the SOV as the source.
>    Same pass, same evidence; it needs no new research.
> 3. **Clear the `is_vacant` flags**: the six `CC_0456` owes on 2026-12-11, plus Lennox's third
>    chair (Julio C. Vargas resigned 2026-08-30) and the other flagged offices in this window.
> 4. **Apply `CC_0557`** (written, dry-run green, unapplied) and open its PR.
> 5. **Kern, Ventura and Orange** for the shared contests — Kern first, Antelope Valley CCD TA 2
>    is 49 votes. Each county certifies on its own schedule; the statutory deadline is 2026-12-03.
> 6. **Norwalk-La Mirada**, the whole chain in one migration, now that the count is certified.
> 7. **Lynwood Unified**, the two-vote margin, which the certified count did not move.

### The original list, for the detail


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

## KERN, 2026-11-30 — two of the five cross-county contests are settled

`CC_0563`. Written, dry-run green against production, 15 controls on 15 gates, **unapplied**.
Evidence: `kern-2026-11-30.json`, `raw/kern-results-app-2026-11-30.html`, `controls563.mjs`.

| | |
|---|---|
| Antelope Valley CCD TA 2 | Ortega **10,756** (LA 8,162 + Kern 2,594) · Chelette 10,641 — margin **115** |
| AV Joint Union HS TA 1 | Berk **12,239** (LA 12,220 + Kern 19) · Williams 12,141 — margin **98** |
| neither leader changed | the LA-only margins were 49 and 102 |

🟢 **KERN CERTIFIED ON 2026-11-30**, three days inside the E+30 deadline — Certification of the
County Clerk/Registrar of Voters of the Results of the Canvass, signed by Aimee X. Espinoza under
Elections Code § 15300 et seq. Its unprocessed-ballot report, Final Report Date November 30, reads
**zero in every category** including challenged-and-left-to-cure, over 238,496 processed ballots.
So both counties have now certified and the hold on these two is over.

🔴 **KERN LEADS THE OTHER WAY IN TRUSTEE AREA 1.** Williams takes Kern's 2-precinct sliver 23–19,
which NARROWS Berk's lead from 102 to 98 instead of widening it. That is the case the hold existed
for, and it is why "the other county is tiny" is not a reason to call a contest early.

🔴🔴 **DO NOT SUM `certified-2026-11-27.json` WITH KERN.** That file holds LA's per-PRECINCT SOV,
which is short by design, and for these two contests it reads Ortega 8,155 / Chelette 8,098 and
Berk 12,189 / Williams 12,102 — 7 to 31 votes light. The county totals are what a cross-county sum
needs. ▶ **It changes no outcome and that is measured, not asserted**: on the redacted figures the
margins are 123 and 83 and the same two candidates lead. The answer survives either LA reading.

### How Kern was read, and what blocked it

🔴 **AKAMAI 403s `curl` ON `www.kernvote.com` EVEN WITH THE WHOLE BROWSER HEADER SET** — all of
`Accept`, `Accept-Language`, the three `sec-ch-ua`, the four `Sec-Fetch-*` and
`Upgrade-Insecure-Requests`. That is a TLS-fingerprint rejection, so Playwright is the right
escalation and not a thin-request shortcut. ⚠ **The 403 covers the FILES too**, which is the
inverse of the usual case: the SOV PDF came back as a **408-byte HTML error body**, and a reader
checking only `size_download` would have saved it as a PDF. The magic bytes were checked.
🟢 **`electionsapps.kerncounty.com` IS A DIFFERENT HOST AND IS NOT BEHIND AKAMAI** — plain `curl`
returns the whole 218 KB results page, which gave a second, independent mechanical read.

⚠ **A GREP FOR THE TIMESTAMP FOUND NOTHING AND THE TIMESTAMP WAS THERE.** `Official Final Results
as of 11/30/2026 11:17:54 AM` is split across three tags, so a search for the whole phrase in the
raw HTML returns a false absence. Strip the tags first, then search.

🔴 **THE CERTIFICATE PAGE HAS NO TEXT LAYER AND AN EXTRACTOR RETURNS `[]` FOR IT.** Page 52 is a
scan. The same extractor on page 6 returns 39 clean rows — that positive control is the only thing
separating "this page is an image" from "my reader is broken". The page was rendered at scale 2.0
and read as a picture.

🟢 **THE PDF WAS BOUNDED BY ITS OWN OUTLINE, NOT BY A GUESS.** 1,261 pages; the 14-entry outline
names the Summary Report (6), the Clerk's Certificate (52) and the rest, and a scan of every page
from 151 to 1261 found each contest on exactly ONE page (452 and 496) — so there is no second
tabulation of either contest to sum by mistake.

### What closes the arithmetic

- Kern's percentages match its own counts: 2594/5122 = 50.64%, 23/42 = 54.76%.
- votes + undervotes + overvotes = ballots cast: 5,122+950+2 = 6,074 and 42+24+0 = 66.
- The Summary Report (generated 11:16:42) and the per-district SOV (generated **13:14:43**, a
  different run) agree: 2,079+449 = 2,528 and 2,136+458 = 2,594; 22+1 = 23 and 18+1 = 19.
- Kern prints the **same two candidates** as LA in both contests — which is the detector that the
  right contest was matched at all.
- ⚠ Both contests carry Kern's **"Insufficient Turnout to Protect Voter Privacy"** marker. It
  suppresses the PRECINCT breakdown and withholds no votes; the totals agree across both reports.

### The gate found something nobody was looking for

🟢 **CHARLES HUGHES DID NOT "FAIL TO RUN" — HE WON AN ASSEMBLY SEAT.** The incumbency guard put
**three** race rows in scope rather than the two arrivals, and the third was the sitting TA 1
trustee against an `Assembly Member` race. Read rather than assumed, because a race row on a
different office is also what a namesake merge looks like: the same politician row **won**
California's 2026-11-03 Assembly race and another wave has already seated him from 2026-12-07.
⚠ **He therefore holds two offices for four days**, 12-07 to 12-10, because the board's statutory
handover is 12-11. That is left alone: shortening it would assert a resignation nobody has shown
us, and it changes nothing about who won.

### Still held after this file

**Las Virgenes Unified** (Ventura), **Rowland Unified TA 5** (Orange), **Wrightwood CSD** (San
Bernardino — the state says COMPLETED while the county's own page still reads "Final Unofficial …
Summary Report #5"), and **Lynwood Unified** (two votes, a recount candidate).

## ORANGE, 2026-12-01 — Rowland Unified TA 5, and a county with no certificate to read

`CC_0564`. Evidence: `orange-2026-12-01.json`, `raw/oc-enr-rowland-2026-12-01.html`, `controls564.mjs`.

| | |
|---|---|
| Rowland Unified TA 5 | **Kevin T. Hayakawa 4,259** (LA 4,237 + Orange 22) · Thompson 1,522 (1,507 + 15) |
| margin | **2,737**, from an LA-only 2,730 |
| the seat | 🟢 **A RE-ELECTION** — the only one in this cross-county set |

🟢 **BOTH LOS ANGELES READINGS AGREE EXACTLY HERE.** The county total and the certified
per-precinct file both give 4,237 and 1,507 over 6,588 ballots: this contest has no redacted
single-ballot precinct, so CC_0563's "never sum the precinct file" warning does not bite on this
row. ▶ It is a per-contest property, not a per-county one. Check it, do not assume either way.

### 🔴 Orange has published no certificate, and that had to be handled rather than hidden

Kern could be quoted: a signed Certification of the Canvass under Elections Code § 15300. **Orange
has not published its Statement of Votes for this election.** Its archive stops at the June 2026
primary, and `fileadmin/live/gen2026/sov-web.pdf` is a true 404 — while the June file
(`pri2026/sov-web.pdf`) returns 9.8 MB, so the probe works and the absence is real.

Three things are established instead, each measured:

1. 🟢 **THE ENR'S OWN LABEL FLIPPED, AND IT WAS WATCHED HOLDING THE OTHER VALUE.** The element
   `lblOfficialResults` read **"Unofficial Election Results"** in the Internet Archive's
   2026-11-16 snapshot and reads **"Official Election Results"** now. It is not decorative text
   that always says Official, so its current value is a measurement.
2. Orange's published schedule says results update daily "**until certification**"; updates
   stopped at the 2026-11-25 19:18 posting.
3. The Secretary of State records Orange **0 remaining, 0 to cure, COMPLETED** as of 2026-11-30
   19:00. 🟢 That column discriminates: only **32 of 59** counties read COMPLETED and five still
   hold ballots.

🔴🔴 **AND THE FILE DOES NOT REST ON ANY OF THAT.** Orange contributes **37 votes** against a
**certified Los Angeles margin of 2,730**, so no possible Orange figure changes the winner.
`CC_0564`'s **P6 asserts exactly that in SQL** — the single-county margin must strictly exceed the
other county's whole turnout. ⚠ **It is a claim about this contest and must not be generalised**:
it is false for both Kern contests, where the LA margin was 49 against 5,122. P6 is written so a
later file copying this one onto a closer contest **fails** instead of inheriting the reasoning.
▶ When Orange posts `gen2026/sov-web.pdf`, check it against the 22 and 15.

### Three false leads, all mine

🔴 **A GREP FOR `ROWLAND` OVER THE 4.3 MB PAGE RETURNED NOTHING, AND THE CONTEST WAS THERE.** The
pattern demanded 200 characters before the word on the same line. The positive control — counting
`Unified` (72) and `Trustee` (138) — proved the page held contests, which turned a false absence
into a search for the real reason. ▶ **An empty grep is a claim about the pattern first.**

⚠ **`ocvote.gov` RENDERS ITS NUMBERS IN JAVASCRIPT**, so the static HTML of "Total Ballots Left to
Process" carries the heading and no figure. The count basis had to come from the state instead.

⚠ **THE SOS PAGE `/returns/status` LOOKS LIKE THE RIGHT PAGE AND IS NOT** — its Report Type column
reads `U` for all 60 rows. The one that answers is `/unprocessed-ballots-status`.

🟢 **No WAF on `ocvote.gov` or on the ENR host**: plain `curl` returns everything. Kern's Akamai
block is per-county, not a California rule — probe before escalating.

### The re-election, and what it changes

`seat_officeholder` **refuses** when the person already holds the seat, and that refusal is the
guard on every seat that changes hands. `allow_reelect` is therefore **derived** from
`office_current_holder`, never hard-coded, and **P9's second arm asserts the derivation came out
true** — control K disarms it and is caught. His 2022 term is **closed at 2026-12-10, not
restarted**, so it still covers 2026-11-03 and his `is_incumbent = true` stays correct; writing
2026-12-11 as his tenure start would have been the `CC_0394` mistake.

### 17 controls, 17 gates — and one that moved

`A→P1 · B→P2 · C→P2 · D→P3 · E→P4 · F→P5 · G→P6 · H→P7 · I→P8 · J→P9 · K→P9 · L→V1 · M→V2 · N→V3 ·
O→V4 · P→V5 · Q→incumbency`

🔴 **THE SAME TAMPER FIRED ON A DIFFERENT GATE THAN IT DID IN `CC_0563`.** Reassigning the closed
term to another person reached **V6** there and reaches **V5** here, because this file counts the
member's terms on the seat and that one did not. ▶ **Which gate a tamper reaches is a property of
the FILE, not of the fault.** Re-measure it per file; do not carry the mapping across.

Shadowed and documented rather than skipped: **P10** and **V6** (every route overlaps a term and
dies on `office_terms_no_overlap`), **V7** (caught by V3 and V5 first), and the incumbency drift
arm (the member is re-elected, so no written date crosses the election day).

### Still held after this file

**Las Virgenes Unified** (Ventura — SOS shows 0 remaining, 0 to cure, Next Results Expected N/A)
and **Wrightwood CSD** (San Bernardino — the state says COMPLETED while the county's own page
still reads "Final Unofficial … Summary Report #5"). Plus **Lynwood Unified**, two votes.

## SAN BERNARDINO, 2026-12-01 — Wrightwood CSD, and the numbers on file were stale

`CC_0565`. Evidence: `sanbernardino-2026-12-01.json`, `raw/sb-enr-wrightwood-2026-12-01.html`,
`raw/sb-offices-up-2026-p8.txt`, `controls565.mjs`.

🔴🔴 **THE NEAREST HANDOVER IN THE WAVE — 2026-12-04, not 12-11.** Cal. Gov. Code § 61042(a), the
first Friday in December.

### 🟢 The two-publisher disagreement resolved, and not the way the file assumed

San Bernardino's results system now reads **"Certified Final Results"**. "Unofficial" appears on it
**zero** times and "Summary Report" zero times, where the 2026-11-30 capture in `raw/` reads
*"Final Unofficial Election Night Results … Summary Report #5"*. Its 635,144 ballots match the
state's figure for the county exactly.

### 🔴🔴 EVERY NUMBER FOR THIS CONTEST WAS STALE — RE-READ A HELD CONTEST, NEVER RE-SUM IT

`analysis-2026-11-30.json` summed San Bernardino's **election-night** report with Los Angeles.
That is arithmetically proven, not guessed: its combined DeGroot 624 is exactly **585 + 39**, and
the same decomposition holds for all five rows.

| candidate | SB certified | LA | combined | was |
|---|---|---|---|---|
| Erin C. DeGroot | 969 | 39 | **1,008** | 624 |
| Wes Zuber | 766 | 25 | **791** | 526 |
| Russ Drew | 719 | 35 | **754** | 517 |
| David E. Schoenwetter | 632 | 20 | 652 | 418 |
| Jason Agraz | 508 | 24 | 532 | 364 |

The third-seat margin is **102**, not the 99 on file. 🟢 **The winner set did not move and neither
did the ranks** — the stale numbers happened to give the right answer; they were not the right
numbers. ⚠ A sitting member, **Schoenwetter, lost**.

### 🔴 A candidate the county counts and we do not — why P6 exists

San Bernardino publishes **two extra rows with identical figures**: a generic `Write-in` 457 and a
named `CHAD KEEL` 457 (identical parts `[0,362,95,0]`). Its own percentage base counts both, which
is why its percentages sum past 100. Neither is in `race_candidates`.

▶ **The usual P2 arm asks whether OUR table holds a row we did not pin. This is the opposite fault
— the county counting somebody we never recorded — and P2 is blind to it.** `CC_0565` P6 pins the
highest excluded total and asserts it cannot reach a seat. Control G raises it to 800 and every
other gate still passes.

### Which three chairs are up — sourced, not counted

🔴 *"Seat the oldest `term_start`"* is what `CC_0437` broke at El Monte. **Two sources agree:**

1. **The district's own board page** prints every term: Schoenwetter `08/06/2025 – 12/06/2026`,
   DeGroot `05/07/2025 – 12/06/2026`, Claiborne `12/06/2022 – 12/06/2026` — and Christensen and
   McFauls both `12/06/2024 – 12/06/2028`.
2. **San Bernardino's "List of Offices Up for Election"**, page 8: *3 to be elected, 4-year term*.
   🟢 **Its Short Term column discriminates** — Thunderbird County Water and Yucca Valley Airport
   each carry a separate `(Short Term)` row at 2 years — so Wrightwood having none is a
   measurement: no short term is hiding in the three.

⚠ **SAN BERNARDINO'S OWN ROSTER IS STALE AND IS NOT EVIDENCE OF A VACANCY.** It lists McFauls,
Claiborne, **VACANCY**, Christensen, DeGroot — no Schoenwetter. That is the vacancy he was
appointed to fill on 2025-08-06. The district's page lists him with a term and agrees with our
data. ▶ A county roster showing a VACANCY is not evidence that a seat is vacant.

🔴 **`office_swearing_in` IS ON THE OFFICE THE RACE HANGS OFF, NOT ON EVERY CHAIR** — four of this
board's five Director rows carry no statutory date. P7 asks the **body** for its date and that the
body publishes exactly one; per-office it would pass vacuously on four (`NULL <> date` is NULL).

### The seat assignment

🟢 **Evidenced:** DeGroot was re-elected and keeps her chair. `allow_reelect` is **derived** per
row, never hard-coded, and P10 asserts exactly one re-election came out of the derivation.
🔴 **Not evidenced:** Drew and Zuber are two newcomers into two free chairs, paired by the declared
rule (name ascending against free office id ascending). **THE SET IS EVIDENCED; THE PAIRING IS
NOT**, and the migration header says so on both rows.

⚠ **A date difference left alone:** the district prints its terms ending **12/06/2026** and we seat
on **12/04** because the statute says the first Friday. Our December `term_start`s for this board
(12-01) also differ from the district's 12/06, while both 2025 appointment dates match exactly.
Pre-existing and out of scope — recorded so the next reader does not report it as a finding.

### 20 controls, 18 gates

`A→P1 · B→P2 · C→P2 · D→P3 · E→P4 · F→P5 · G→P6 · H→P7 · I→P7 · J→P8 · K→P9 · L→P10 · M→P10 ·
N→V1 · O→V2 · P→V3 · Q→V4 · R→V5 · S→V3 · T→incumbency`

🔴🔴 **ONE TAMPER HAS NOW FIRED ON THREE DIFFERENT GATES IN THREE FILES.** Reassigning a closed
term to another person hit **V6** in `CC_0563`, **V5** in `CC_0564`, and **V3's count arm** here —
because this file's V3 states how many predecessors it checked, and that number drops from 3 to 2.
▶ **Which gate a tamper reaches is a property of the FILE, not of the fault.** Re-measure per file;
a mapping carried across is wrong. ⚠ V3's *first* arm is blind to it — it joins on `expect_holder`,
so a row that is no longer theirs produces nothing to compare. **The count arm is what saves it.**

🟢 **R is the control for the two chairs that are NOT up.** Christensen runs to 2028; closing his
term moves no count at all — `office_terms` has the same rows, no flag moves, the three seated
chairs are untouched — so only a before/after comparison of the rows this file promised to leave
alone can see it.

Shadowed and documented: P4's tie and winner-count arms (its own first arm fires first), P11 and
V8 (the overlap constraint), V6 and V7 (V2, V3 and V5 reach them first), and the incumbency drift
arm (every closed term ends five weeks after the election).

### Still held

**Las Virgenes Unified** (Ventura) and **Lynwood Unified** (two votes). That is all that is left.

## VENTURA, 2026-12-01 — Las Virgenes Unified, and the cross-county set is closed

`CC_0566`. Evidence: `ventura-2026-12-01.json`, `raw/vc-las-virgenes-detail-2026-12-01.xml`,
`controls566.mjs`. **With this file every cross-county contest in the December pass is settled.**

| | |
|---|---|
| Las Virgenes Unified, 3 seats | **Cutbill 15,443 · Lawrence 13,145 · Edwardsen 11,421** · Pope 10,380 |
| Ventura's slice | 450 · 386 · 346 · 331 |
| margin over 4th | **1,041**, from an LA-only 1,026 |

🟢 **VENTURA CERTIFIED 2026-11-25**, announced by Clerk-Recorder and Registrar of Voters Michelle
Ascencion in a county press release. A named instrument — stronger than Orange, where none had
been published. ⚠ The SOS column reading **N/A** rather than COMPLETED prompted the check and
turned out to mean nothing: the county had certified five days earlier.

### 🔴 The county's own page links a stale results version

Ventura links Clarity version **`web.345435`**; `current_ver.txt` answers **387479**. Reading the
linked one would have repeated exactly the defect `CC_0565` found in San Bernardino — summing a
snapshot the publisher had already superseded. ▶ **On a Clarity host, read `current_ver.txt` first
and build the path from it. Never trust the version in a page link.**

🟢 **Two independent Clarity documents agree** — the summary JSON and the 23 MB detail report —
and the detail report closes completely: each candidate's vote types sum to their total, each vote
type's precincts sum to it, and votes 1,513 + undervotes 1,475 + overvotes 0 = 2,988 = exactly
**3 × 996 ballots**. ⚠ The summary JSON's `TV` and `BC` fields are **0 for every contest**; a
reader that trusted `TV` as the total would read zero.

🟢 **The candidate sets match exactly** — four names in Ventura, four in LA, four in
`race_candidates`, no write-in to reconcile. `CC_0565`'s P6 is therefore **not** repeated here.

### 🟢 The strongest sourcing in the whole cross-county set

LA County's own **List of Offices booklet**, page 9, under Unified School Districts:

```
Las Virgenes^        3 Full Terms       Angela Cutbill
                                        Dallas Lawrence
                                        Lesli Stein
```

and the footnote on page 15: **`^Shared with Ventura County`** — the county's document naming both
the three members whose seats are up *and* the cross-county status. So the assignment falls out of
rules 1 and 2 and **never reaches rule 3**: Cutbill and Lawrence keep their chairs, and with
exactly one newcomer Edwardsen takes Stein's by elimination. 🔴 **Nothing in this file is
unsourced** — unlike `CC_0565`, no name-ordering pairing was needed. P9 asserts the newcomer count
is exactly 1, because with two, elimination stops being a fact.

### 🔴🔴 An undated term, and the two things it forces

**Linda Menges is not up and her term carries NULL in BOTH date columns.**

1. No cycle check over `term_start` could ever have told us whether her chair was up. That is
   precisely why the booklet matters rather than arithmetic over dates.
2. Every coverage gate must read **`term_start IS NULL OR term_start <= D`**. Written as a bare
   `<=`, V6 would call her chair **uncovered** and fail this migration for a reason that has
   nothing to do with it.
3. V5's before/after comparison must use **`IS NOT DISTINCT FROM`**. With `=` the NULLs would
   never match, the gate would count 1 of 2 **on a clean run**, and the file would fail wrongly.

🟢 **Control R is the proof.** It gives her undated term a start date: no count moves anywhere —
same rows, same flags, three seated chairs untouched, and she is still the holder, so V6 and V7
are satisfied too. Only V5 sees it.

### 19 controls, 15 gates, all green first time

`A→P1 · B→P2 · C→P2 · D→P3 · E→P4 · F→P5 · G→P6 · H→P6 · I→P7 · J→P8 · K→P9 · L→P9 · M→P9 ·
N→V1 · O→V2 · P→V3 · Q→V4 · R→V5 · S→incumbency`

**M is the one that keeps rule 2 honest**: relabel a re-election as a newcomer and the count
becomes 2, at which point elimination is no longer forced and the file would owe a declared
pairing rule and a header saying it is unsourced.

Shadowed and documented: P4's tie and winner-count arms, P10 (the overlap constraint), V6 and V7
(V2 and V5 reach them first), and the incumbency drift arm.

### 🔴 A fourth false absence, and it was a truncated display

A search of the booklet for `virgenes` appeared to find only the Municipal **Water** District on
page 5. The Unified School District was on page 9 all along — **`head -40` had cut the output
off**. ▶ *A truncated display manufactures findings*, and this time it manufactured an absence.
Fourth time in this wave that my own tooling, not the source, produced a false negative — after a
too-narrow regex (Orange), a case-sensitive `indexOf` (San Bernardino) and an over-exact grep.

### What is left in the December pass

**Nothing cross-county.** Only **Lynwood Unified**, two votes apart on the certified count and a
recount candidate.
