# The five cancelled-election seats — who departs, who arrives, and on whose authority

96 races handing over on 2026-12-11 had their election cancelled for insufficiency of candidates.
`CC_0437` seated the 91 where **every nominee already sat on the board**, so no seat had to be
assigned. These five have a newcomer. 🔴 **"Seat the oldest `term_start`" is the rule El Monte
broke** — the date does not discriminate, the source does. This file is the source for each.

**Nothing here is written yet.** See "What is still owed" at the end.

> ⚠ **The file name says "appointees" and for these five that word is wrong.** Educ. Code 5328
> has two limbs and only one of them is an appointment. All five fall under the other. The
> statute, and what it means for the evidence, is the section immediately below; it was written
> after the rest of this file and corrects it.

## 🔴🔴 THERE IS NO APPOINTMENT HERE, AND SO NO BOARD RESOLUTION TO LOOK FOR

This file first said the remaining evidence was each district's December board agenda recording
the appointment. **That was wrong, and the statute says so in one sentence.** Educ. Code 5328:

> "If pursuant to Section 5326 a district election is not held, **the qualified person or persons
> nominated shall be seated at the organizational meeting of the board**, or if no person has been
> nominated or if an insufficient number is nominated, **the governing board shall appoint** a
> qualified person or persons … at a meeting prior to the day fixed for the election."

Two limbs, needing opposite evidence:

| | when | who decides | what we must source |
|---|---|---|---|
| **seated** | nominees **=** seats | nobody — it is automatic | that each nominee **qualified** |
| **appointed** | nominees **<** seats | the governing board, by resolution | the board's minutes, because it may appoint *anyone* qualified |

**All five are the first limb.** So there is no appointment act, no resolution, and a December
agenda would not mention them. The thing that actually had to be checked is how many candidates
**qualified** — and `CC_0378` already flagged why that is not the same as how many are in our
rows: *"Azusa Trustee Area 3 is the proof: we hold two candidates for one seat and the county
still cancelled it for insufficiency, so at least one of ours never qualified."*

### The qualification evidence — nomination papers ISSUED is not FILED

LA County RR/CC's **Candidate List** for the 2026-11-03 General carries both dates per candidate.
A candidate who took out nomination papers and never filed them is not a candidate.

| contest | took out papers | **filed** | seats | limb |
|---|---|---|---|---|
| Hawthorne SD Governing Board Member | 5 | **3** — Aguilar, Amador, Krank | 3 | seated |
| Hermosa Beach City SD Governing Board Member | 4 | **3** — Cole, Oakes, Vargas Gardner | 3 | seated |
| Manhattan Beach USD Governing Board Member | 3 | **3** — Rosen, Shivpuri, Weinstein | 3 | seated |
| San Marino USD Governing Board Member | 3 | **3** — Chang, Kelly, Ryan | 3 | seated |
| Norwalk-La Mirada USD Trustee Area 5 | 1 | **1** — Copland | 1 | seated |

🟢 **Hawthorne and Hermosa Beach are the two that could have gone the other way** — five and four
people respectively appear on the county's list, which reads like a contested election until you
look at the filing column. Kenny J. Arroyo and Ozmani Haynes-Lafaurie (Hawthorne) and Vasudev
(Dev) Shah (Hermosa Beach) were **issued** nomination papers and never **filed** them. That is the
whole reason those elections were cancelled, and it is the Azusa shape with the opposite outcome.
🟢 Our own candidate rows match the filed set exactly in all five.
🟢 Independent corroboration of the same column: Norwalk-La Mirada's three **contested** areas
(2, 4 and 6) each show two filers for one seat, and those elections were held.

🔴 **THE CANDIDATE LIST IS A TABLE AND MUST BE READ AS ONE.** Flattening it to text and reading in
document order reported **Ken Chase, Kevin Kim and George Michel Saikali** as San Marino's three
candidates — contradicting the booklet, the district roster and our own data simultaneously. Real
names from the real document, against the wrong contest. The tell was a 661 area code on a 626
district and the address `chase4sssd@gmail.com`, which is Sulphur Springs.
⚠ **And the table itself has a trap**: the data rows carry **one more cell than the header**,
because the candidate's name is printed twice. Mapping headers onto cells positionally puts every
column one to the left and lands "Office" on "NOM File Date" — which did not crash, it reported
`480 candidates across 23 contests`, and those 23 "contests" were 23 distinct filing dates.
`read-candidate-list.mjs` normalises the row, asserts the duplicate really is a duplicate, and
**refuses if more than a tenth of its "office" values look like dates**.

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

## `CC_0557` — written, dry-run green, NOT applied

`backend/migrations/CC_0557_ca_2026_seat_four_cancelled_at_large_boards.sql` seats **12** of the
13 seats described above: the four at-large boards. Norwalk-La Mirada is deliberately excluded
(see below). Dry run green against production and rolled back; `check:occupancy`,
`check:office-terms-guards`, `check:answer-delete-guards`, `check:migrations` and
`check:reservations` all pass.

### Controls — seven, each at its own gate, each watched failing first

🔴 **"It went red" is not the result. WHICH GATE went red is the result**, because gates run in
order and an earlier one firing looks exactly like success at the later one you meant to test.

| variant | fault planted | fired |
|---|---|---|
| A | P5's expected departing holder changed from Joanna Lam to Joshua Sung — a real San Marino member who is **not** up | ✅ **P5** |
| B | Eugene Krank dropped from the keeps-own-seat derivation | ✅ **P1** — 11 rows, expected 12 |
| C | `p_allow_reelection` forced true for every row | ✅ **P6** — 12 re-elections, 0 changes of hands |
| D | each board's seat count widened by one, simulating too few nominees | ✅ **P4** — the Educ. Code 5328 limb |
| E | `is_vacant` cleared on Altadena Library TA 3, an office this file never touches | ✅ **V3** — 67 repo-wide against 68 |
| F | a predecessor closed five days early, leaving a gap | ✅ **V2** |
| G | one of the twelve written terms deleted after the write | ✅ **V1** — 11 of 12 |

🔴🔴 **CONTROL F IS THE REASON V2 EXISTS IN ITS CURRENT FORM, AND THE FIRST VERSION OF BOTH WAS
WORTHLESS.** V2 originally asserted that no earlier term **overlaps** the handover. F tested it by
re-opening Mortara's term — and died on `office_terms_no_overlap`, which is
`EXCLUDE USING gist (office_id WITH =, daterange(term_start, term_end, '[]') WITH &&)`. The
database already forbids precisely what V2 was checking, for any two terms on one office. **The
dry run went red, which reads as a working control, and V2 was never reached.** It could not fire
at all. ▶ V2 now asserts the predecessor ends **exactly** the day before — a gap violates no
constraint, so the gate is reachable and F reaches it.

🟢 **AND THE REWRITTEN V2 IMMEDIATELY CAUGHT A REAL FALSE POSITIVE IN ITSELF.** On the clean run it
reported Manhattan Beach as "previous term ends never". Jen Fenton's term carries
`term_start = NULL`, and `NULL < date` is NULL, not false — so the predicate dropped the very row
`seat_officeholder` had just closed correctly, and the gate accused the write of a gap it had not
made. The same NULL is why the booklet, and not our own cohorts, had to name her seat.

### Gates with no control of their own

Recorded rather than implied, because a file with seven controls can still have untested gates.

- **P2** (the date came from `office_swearing_in`) and **P3** (no recorded result) are reachable
  but untested here.
- **P5b**, **P7**, **V4** and **V5** are **backstops that P1's digest shadows by construction**:
  every tamper that would reach them also changes the selection, so P1 fires first. ⚠ That is the
  Colorado lesson — *a gate coupled to the selection size cannot be tested by filling a gap*. They
  are kept because they cost nothing and would catch a future edit to the derivation itself.

## What is still owed before this can be written

~~The board's own act.~~ **Settled: there is none.** All five are Educ. Code 5328's *seated*
limb, every nominee qualified, and no district resolution exists or is needed. Checked against
the county's own candidate list, above.

1. **Link the Copland candidacy row to the existing politician**, in the same migration, and gate
   on no second Mark Copland being created.
2. **Close the TA 6 term at 2026-12-10** and seat the TA 6 winner on 12-11, as one chain.
3. **Decide and declare the Hermosa Beach pairing rule**, per the section above.
4. Four of the offices behind these five seats are also flagged `is_vacant` elsewhere in this
   window — keep that with the six `CC_0456` already owes on 2026-12-11, and clear them together.

⚠ **These five do not wait on certification.** A cancelled election has no count to certify, so
this migration is independent of the 2026-12-01 Los Angeles certification that the other 60 seats
wait on. It can be written and applied first.

## Seating date

Unchanged: **2026-12-11**, the Educ. Code 5017 term commencement, per Ruling 2 (`CC_0382`) —
*"seat whichever is earliest, everywhere"* — not the § 35143 organizational meeting, which may
fall up to 15 days later. 5328 speaks of the organizational meeting; 5017 commences the term; the
repo already chose the earlier of the two and the other 91 cancelled seats were written on it.
