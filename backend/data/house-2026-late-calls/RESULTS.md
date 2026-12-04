# The five House races AP called after `CC_0350`

Applied to production **2026-11-16** as **`CC_0447`**.

`CC_0350` recorded AP's House calls as they stood on 2026-11-04. AP kept calling. Measured
2026-11-17 03:00Z against AP's live feed: **AP had called 427 races, this database held 422.**

| district | winner | party | % | called | note |
| --- | --- | --- | --- | --- | --- |
| CA-04 | Eric Jones | Dem | 52.53 | 2026-11-14 01:25Z | beat incumbent Mike Thompson |
| CA-23 | Jay Obernolte | GOP | 50.83 | 2026-11-17 01:29Z | incumbent re-elected |
| CO-04 | Eileen Laubacher | Dem | 48.80 | 2026-11-13 19:53Z | beat incumbent Lauren Boebert |
| ME-02 | Paul LePage | GOP | 49.89 | 2026-11-12 18:31Z | **ranked choice**, beat Matthew Dunlap |
| NC-07 | David Rouzer | GOP | 49.87 | 2026-11-16 20:54Z | incumbent re-elected |

All five are `called`, never `certified` — AP reports `isCertified: false` for every one.

---

## 🔴 NOTHING WE RUN MEASURES THE GAP BETWEEN THE WIRE AND OUR ROWS

The transition tracker counts a race as recorded from **our own winner column**, so a page
refresh looks clean no matter how far behind AP we are. These five were found only by reading
AP's feed beside our uncalled list — a deliberate comparison, not a gate.

▶ **Check the wire against the file.** A file checked against itself always agrees.

The tracker's House note now says plainly that it shows our rows rather than the wire and can
lag by days.

## 🔴 A SUBSTRING TEST ASKS "IS THIS NAME ANYWHERE", WHICH IS NOT THE QUESTION

The gate originally asserted that each written row's `result_source` **contained** that row's
`full_name` — meant to stop a pin being repointed onto the wrong person in the same race.
**Control A passed against it**, and the control was right.

Every citation here also names the defeated incumbent (*"defeating incumbent Mike Thompson"*).
Repoint CA-04's pin consistently onto Thompson — `rc_id`, `full_name` and `last_name` all moved
— and the row's own name is still somewhere in the text, so the test was satisfied **by the
loser's name**. The pin agreed with itself, and assertion 3, which compares the winner against
the pin's own declared name, could never see it either.

The citations now carry an explicit **`WINNER=<name>;`** token and the gate tests that position.
Control A then fires: `1 row(s) carry a result_source that does not name the candidate it is
attached to: Mike Thompson`.

▶ **Name the field you mean.** This is the `CC_0445` lesson in another costume: a gate that
checks a vocabulary is not checking a pairing.

## 🔴 ME-02'S PERCENTAGE IS A FIRST-CHOICE SHARE, AND 49.89% BESIDE "won" READS LIKE AN ERROR

LePage's 49.89% is his share of **all 341,256 ballots cast, 6,021 of them blank**. Nobody
cleared 50% on first choices, so Maine ran its ranked-choice tabulation; AP's final round gives
**LePage 170,890 to Dunlap 165,432**. The citation records both, because the first-choice
figure alone invites someone to "fix" it later.

⚠ Excluding the blanks, LePage's first-choice share is 50.79% — over the line. **Which
denominator you use decides whether there were rounds at all.**

🔴 **THE SAME QUESTION IS LIVE AND UNRESOLVED IN ALASKA.** Its Senate race is still
`Too Early to Call`: Peltola has 49.98% of all 283,377 first-choice votes (**52 short** of a
majority) but 50.14% once the **874 aggregate write-ins** come out of the denominator
(**385 over**). Press reports of "50.1%" are that second number. State ranked-choice tabulation
starts **2026-11-18**, target certification **2026-11-25**, per the Division of Elections'
own site. **Do not record a winner off a published percentage.**

## 🟢 The twin-brother check passes here, and it was run

`CC_0350` withheld TX-22 because AP's winner (Trever Nehls, id 170023) shared a surname with the
incumbent (Troy Nehls, id 68186) and was a **different person**. Two of these five share a
surname with the incumbent — CA-23 Obernolte and NC-07 Rouzer — and in both, **AP's winner
`candidateID` equals AP's incumbent `candidateID`**. They are the sitting members re-elected.

▶ **Check the id, never the surname.** The detector is "surname matches AND id differs"; it
returns zero across these five.

## What this deliberately does not do

- **It records no losers.** A loser is recorded because AP's own ballot names them, never
  because they are not the winner (`CC_0351`; SC still carries Lindsey Graham, who died before
  the election and was not on the ballot). The other **8 rows in these five races stay NULL**,
  and assertion 8 fails if any of them gains a result.
  ⚠ CO-04's Luis Galvan carries `candidate_status = 'filed'`, not `active` — whether he reached
  the general ballot is an open question, and `lost` would be an unevidenced claim about a live
  candidacy. That is the shape of the work a losers pass owes.
- **It seats nobody.** These winners take office 2027-01-03 under US Const. amend. XX § 1, and
  assertion 9 fails if a term starts on that date against these offices.

## Still open on the House after this

AP has **8** races uncalled: **AK at-large** (awaiting ranked-choice results), **LA-05** and
**LA-06** (both `Runoff`), and **MN-01, NC-03, NC-05, NC-10, TN-04** (all too close).

🔴 **Louisiana's November contest is a nonpartisan primary, not a general.** Where nobody clears
50% the top two go to a December runoff, so the seat has **no winner at all** and the whole
November field still stands — 12 candidates in LA-05, 6 in LA-06. `lost` is wrong for every one
of them until the runoff resolves.

## Controls — six tampers, each watched going red

The builder (`mktamper.py`) compares the post-verify block byte-for-byte with the original and
refuses if a tamper edited the detector, refuses an unchanged file, and refuses anything under
8 KB — an empty migration passes every gate it does not contain.

| control | what it changes | result |
| --- | --- | --- |
| A | CA-04's pin repointed **consistently** onto the defeated incumbent | ✅ `1 row(s) carry a result_source that does not name the candidate it is attached to: Mike Thompson` — **only after the gate was fixed; see above** |
| B | CA-04's pin claims district 0605 | ✅ `4 of 5 pins resolved … Unresolved: 0605` |
| C | the UPDATE keys on the race, not the pinned row | ✅ `5 of the five races resolved more than one winner` |
| D | the rows claim `certified` | ✅ `only 0 of 5 rows cite their own AP race id with certainty called…` |
| E | ME-02 cites a TV broadcast instead of AP | ✅ `only 4 of 5 rows cite their own AP race id…` |
| F | a sixth row outside the five gets the marker | ✅ `6 row(s) repo-wide carry this migration's marker, expected exactly 5` |

⚠ **Control D fires on assertion 4, not assertion 5.** Assertion 4 requires `called` as part of
the same test, so it reaches the defect first and **assertion 5 is shadowed** — it has never been
watched failing. Recorded rather than papered over: an earlier gate catching the fault is not
evidence that the later one works.

---

# The four House races AP called after `CC_0453` — and the fifth that was held back

Applied to production **2026-12-04** as **`CC_0593`** (record) and **`CC_0594`** (seat).

`CC_0453` seated 427 House winners on 2026-11-18 and named the eight seats it deliberately left
out. `CC_0454` then took NC-03, bringing the chamber to 428. Measured against AP's live feed on
2026-12-04, **five of the remaining seven had been called and two are genuine runoffs.** Four are
recorded and seated here; the fifth is not, on purpose.

| seat | winner | party | votes | % | AP called | certainty |
| --- | --- | --- | --- | --- | --- | --- |
| AK-AL | Nicholas J. Begich III | GOP | 136,402 | 47.52 | 2026-11-19 02:27Z | certified |
| NC-10 | Pat Harrigan *(i)* | GOP | 146,589 | 49.63 | 2026-11-20 21:37Z | called |
| NC-05 | Chuck Hubbard | Dem | 139,769 | 48.74 | 2026-11-22 17:44Z | called |
| TN-04 | Victoria Broderick | Dem | 95,722 | 48.89 | 2026-11-24 17:12Z | certified |

*(i)* = the seat's own incumbent. **NC-05 and TN-04 both unseat a sitting member** (Virginia Foxx;
Scott DesJarlais). AK-AL and NC-10 are re-elections. House seats scheduled for 2027-01-03 go
**428 → 432**.

## 🔴🔴 THE FIFTH SEAT IS A DATED ACT, NOT A BACKLOG ITEM

AP called **MN-01** for Jake Johnson at 2026-12-04 00:54:52Z on a 317-vote margin. It is not
recorded, for two reasons either of which would be enough on its own:

1. **The two sources disagree on the count, by about the size of the margin.** Minnesota's own
   file says Johnson 163,065 and Finstad 162,741 — a **324**-vote margin, not 317 — with a
   391-vote write-in line AP reports as 0, and a contest total of 326,197 against AP's 325,991.
   Every other race in this wave agrees with its state's return **to the vote**. This one does not.
2. **A hand recount is running.** The State Canvassing Board certified the 324-vote margin on
   2026-11-19; Finstad then requested a publicly funded recount, which a federal race qualifies
   for under a 0.25% margin. All 21 counties are recounting by hand and the result goes to the
   State Canvassing Board on **2026-12-08 at 2 p.m.**, which rules on every challenged ballot.

▶ **Recording a 317-vote winner four days before the body that can reverse it meets is how a
wrong name reaches a voter's screen.** `CC_0593` P8 and `CC_0594` P7/V7 assert the MN rows and
office are untouched, so the decision is enforced rather than merely implied by an absence.

⚠ **LA-05 and LA-06 are not late.** AP reports `Runoff` for both: Louisiana's November contest is
a nonpartisan primary, so a runoff is the correct and expected outcome.

## 🔴 `result` WAS OVERWRITTEN HERE, WHICH `CC_0454` NEVER HAD TO DO

`CC_0454` could gate on `result IS NULL`. Eight of these fourteen rows already carried
**`advanced`** from the primary-stage passes (`CA_0273` Alaska, `CA_0266` Tennessee), with long
primary citations in `result_source` and **no history table** behind that column.

* old values: **`advanced` × 8, NULL × 6**
* the complete pre-image of all 37 candidate rows across all five races, every column included,
  is committed at `race-candidates-preimage-2026-12-04.json`. Nothing is destroyed, only
  superseded — which is the established convention: all 426 previously recorded House rows carry
  a general-election citation and no trace of their primary one.

## 🔴🔴 "EVERY ROW IN THESE RACES IS IN THIS FILE" WAS THE WRONG GATE, AND THE DRY RUN PROVED IT

P6 was first written to require that every candidate row in the four races appear in the
migration. **The dry run failed with 18 rows outside it.** A race row is the *whole field*, not
the November ballot: Alaska ran a 15-candidate open primary and sends four to the ranked general;
Tennessee's District 4 holds 11 rows and four were on the ballot. The other 18 carry
`not_nominated`, which is finished work — **being beaten in a primary is not losing the general**,
and overwriting those with `lost` would have been a real defect.

▶ The gate now reads: every row is **either in this file or explicitly `not_nominated`**, with a
second arm pinning the excluded set at 18 so a row *added* to one of these races also stops it.
A dropped ballot candidate would carry `advanced` or NULL and satisfies neither branch.

## 🔴 TWO FALSE ABSENCES, BOTH CAUGHT BY PRINTING EVERYTHING RATHER THAN THE HITS

* **A hardcoded race id nearly put the wrong name in the file.** `20261103AK2010` is Alaska's
  **Governor** race and `20261103AK2015` is the US House race. A first read of AP's feed took the
  first Alaska key it found and reported the Governor's winner — Jonathan Kreiss-Tomkins, a
  Democrat — as the House winner. Printing **all five** Alaska races with their `officeID` caught
  it. ▶ **Select a race by its office, never by its position.**
* **North Carolina zero-pads single-digit federal districts.** Matching
  `DISTRICT (5|10)` found NC-10 and returned **nothing** for NC-05 — a clean-looking empty result,
  beside a separate *state* house `DISTRICT 005`. The aggregation now runs anchored controls that
  assert the state-house row does not match, an unpadded `DISTRICT 5` does not match, and
  `DISTRICT 05` does.

## 🟢🟢 EVERY RACE IS CHECKED AGAINST ITS OWN STATE'S RETURN, NOT AGAINST AP TWICE

All four agree **to the vote on every candidate line**, and in each case the lines sum exactly to
the published contest total. Figures are in `state-returns-2026-12-04.json`; AP's own extract is
in `ap-calls-2026-12-04.json`.

* **AK-AL** — `statewide.js`, `"certified": true`, updated 11/23/2026 11:58 AM. Sum 287,018.
* **NC-05 / NC-10** — the NCSBE precinct export (zip sha256 `7a81f2d0…`), aggregated
  independently from 270 and 191 precinct rows. Totals 286,786 and 295,373.
* **TN-04** — the TN SOS precinct spreadsheet aggregated independently from 199 precinct rows
  across 11 counties, **and** the state's own by-office totals PDF dated 2026-12-01. Three
  documents, all 195,790.

### 🔴🔴 Alaska is ranked choice and the first-choice leader is not the winner by itself

Begich leads first choices on **47.52% — under 50% on either denominator** (47.53% counting the
439 write-ins, 47.60% without), so round one decides nothing. This is the trap `CC_0454`
documented for the Alaska Senate race, met again. The state's own RCV Detailed Report
(`RCV-USRep.pdf`, "Official results", tabulated 11/23/2026 10:04:21 AM, "All Positions Filled"):

| round | Begich | Hill | Hafner | McDermott |
| --- | --- | --- | --- | --- |
| 1 | 136,723 (47.56%) | 120,229 (41.82%) | 22,893 | 7,650 |
| 2 | 138,784 (48.70%) | 122,341 (42.93%) | 23,835 | — |
| 3 | **140,412 (51.35%)** | 133,044 (48.65%) | — | — |

*"Begich, Nick is elected because all other candidates have been eliminated."*

⚠ **The RCV report's round-1 column is not the raw first-choice count and neither document is
wrong.** Its continuing-ballot total is 287,495 against the summary return's 287,018, because the
tabulator runs `Exclude unresolved write-ins = True` and `Handling skip rankings = Exhausted On
Two Or More Ranks Skipped`: a ballot whose first mark is an unresolved write-in or a single skip
advances to its next continuing choice **in round one**. The two measure different things. Nothing
in the outcome turns on it.

### 🔴 NC-05 went to a recount and is settled; NC-10 could not

NC-05's margin is **330 votes of 286,786 — 0.115%**, inside North Carolina's recount threshold.
Foxx demanded the recount, it was run, it moved the margin by **one vote**, and she conceded.
The 330 here is our own independent aggregation, not a figure copied from a news report.
NC-10's **2,516 of 295,373 — 0.852%** is outside the threshold, so no recount was available.

⚠ **Both NC rows are recorded `called`, not `certified`**, because AP still reports
`isCertified = false` and `tabulationStatus = "Gathering Certified Results"`. **A finished recount
and a concession are not a state canvass.**

## 🟢 EIGHT CONTROLS, EIGHT DIFFERENT GATES, EVERY ONE WATCHED FAILING FIRST

Each tamper changed exactly one thing and asserted itself present before the run, so a tamper that
silently failed to apply could not pass as a clean result.

| # | fault injected | gate that fired |
| --- | --- | --- |
| A | the pin names a different person | `CC_0593` P2 |
| B | a loser marked as a second winner | `CC_0593` P5 |
| C | a recorded old value is wrong | `CC_0593` P3 |
| D | a citation copied onto the wrong candidate | `CC_0593` V2 |
| E | the re-election count is wrong | `CC_0594` P1 |
| F | seated on the wrong day | `CC_0594` V1 |
| G | the wrong House starting point | `CC_0594` P2 |
| H | an unrelated holder closed today | `CC_0594` V4 |

🔴 **D and H are the ones that mattered.** Both pass the entire pre-flight — H seats all four
seats correctly and is invisible to V1, V2, V3 and V6 — and are caught only in the post-verify,
D by testing the citation at the **front** of the field and H by the **nationwide** holder digest.
P2 in `CC_0593` is an equality on `full_name`, not a substring test, for the reason recorded
earlier in this file: a `LIKE '%name%'` gate passes when a pin is repointed onto the defeated
incumbent, because every citation also names the loser.

## 🟢 NO DATED FOLLOW-UP IS OWED, AND THAT IS MEASURED

All four offices are **currently held** and none carries `is_vacant`, re-checked by `CC_0594` P6.
The `CC_0561`/`CC_0480` interlock exists for seats standing **empty**, where clearing `is_vacant`
early makes a district read `offices > 0, active_holders = 0, vacant_offices = 0` — verbatim
DEAD_GEOGRAPHY in a master-only gate. No flag is set here and none needs clearing.

After applying: `check:body-completeness` **PASS**; `check:reachability` DEAD_GEOGRAPHY **17**
against a baseline of 18, BAD_GEOMETRY 4/4, UNREACHABLE 7/7 — nothing regressed.
