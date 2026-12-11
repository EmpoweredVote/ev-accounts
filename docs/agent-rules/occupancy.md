# Officeholder occupancy — reading, writing and sourcing a seat

Moved verbatim from `backend/migrations/CLAUDE.md` § "Officeholder occupancy" (its Reading, Writing and Sourcing subsections) on 2026-12-01, to cut the tokens loaded by every session that touches `backend/`. That file keeps a one-line headline for each rule and links here; **this page is the full text and the evidence.** Edit rules here, and keep the headline there in step. The `is_vacant` trap and the guard stayed in [`backend/migrations/CLAUDE.md`](../../backend/migrations/CLAUDE.md); references below to them point there.

### Reading

Join the view in whichever direction you need — but 🔴 **the two directions do NOT carry the same
guarantee**, and this line used to say they did:

```sql
JOIN essentials.office_current_holder och ON och.office_id     = o.id   -- who holds this seat
JOIN essentials.office_current_holder och ON och.politician_id = p.id   -- what seat does this person hold
```

The view is **exactly one row per office** (guaranteed by `office_terms`' exclusion constraint), so
the **first** join cannot fan a result set out. **The second one can.** That constraint forbids two
people on one office; it **cannot see one person on two** — and people do hold two, whether a
duplicate row from a discovery sweep or a genuine second seat. So a politician-rooted join returns
one row **per office that person holds**, and needs a `DISTINCT ON (p.id)` or a deliberately chosen
office.

⚠ **This is not hypothetical** — a list query without the `DISTINCT` once returned two Aaron
Freemans. Both politician-rooted reads in `backend/src/lib/essentialsService.ts` now show the two
fixes: the `?q=` list wraps a `DISTINCT ON (p.id)`, and `getPoliticianById` takes `LIMIT 1` under an
`ORDER BY` that prefers a held seat over a sought one. Give a new politician-rooted query one or the
other.

For history, `essentials.office_holders_as_of(date)` answers "who represented me in 2019". It **skips
terms whose `source` carries `| unverified <slot>`** (CA_0171): placeholder terms an audit kept because it
could not disprove them (CA_0156, CA_0159), all with `term_start` NULL — unguarded, they answered every
past date. Read `office_terms` directly to see them. An audit that keeps an unverifiable term should use the
same tag.

🔴🔴 **THE VIEW IS MOSTLY CANDIDATES, NOT OFFICEHOLDERS.** Roughly **84.5k** rows against **~9.7k**
with occupancy evidence (both figures drift). To restrict a read to evidenced holders, filter
`is_placeholder_occupancy = false` on `essentials.politician_occupancy_evidence` — **not** on the
view, which has no such column. ⚠ **Never delete the placeholder people**; they are candidates, and
other subsystems hold them.

🔴 **`office_current_holder` LEFT JOINs FROM `offices`, SO A VACANCY IS A ROW WITH A NULL
`politician_id` — AND `count(*) = 0` PASSES VACUOUSLY.** A gate written as `count(*)` counts the
empty seats too and reports success over a table that seated nobody. **Count `och.politician_id`.**

⚠ **`unaccent` IS NOT INSTALLED ON PROD.** A name comparison that reaches for it works locally and
fails in production; fold accents in the application, or compare on a column you already store.

**Never cache "current" in a column.** No trigger fires merely because the calendar advanced — that
is the whole reason this model exists.

### Writing

An office with **no `office_terms` row is invisible**: no holder, so the official never appears in
Essentials, stance research, coverage or campaign finance — and **nothing errors**. This is the one
failure mode CI cannot catch. Watch `essentials.offices_missing_terms`.

🔴 **IT IS A THREE-PART MEASUREMENT, AND ONLY THE THIRD NUMBER IS THE BASELINE.** The view's own
`count(*)` is NOT the metric. Always measure all three:

```sql
SELECT count(*) AS total,
       count(*) FILTER (WHERE o.is_vacant)     AS flagged,
       count(*) FILTER (WHERE NOT o.is_vacant) AS unflagged   -- ← the baseline
  FROM essentials.offices_missing_terms m
  JOIN essentials.offices o ON o.id = m.office_id;
```

**Measured 2026-10-27: `293 / 55 / 238`** (`CC_0300` seated Cornelius OR and `CC_0301` seated
Caledonia WI; both were in the FLAGGED bucket, so total and flagged each fall and the 238 baseline
does not move; was `295 / 57 / 238` on 2026-10-26, and `433 / 194 / 239` on 2026-10-20; the 136 that left
are all 17 Maine cities being seated — `CC_0282` Augusta, `CC_0283` Westbrook, `CC_0291` Bath,
`CC_0292` the nine all-at-large, `CC_0293` the final five). The Knight trackers report it in
exactly this `total / flagged / unflagged` form — see `.planning/knight-foundation/fl.md`
§"Flagging is load-bearing twice over". **Baseline, LOWERED to 231 UNFLAGGED on 2026-12-10** by `CA_0715`,
which resolved four unflagged Monroe County IN council seats the `CC_0296` way: they were termless duplicate office
rows of four seated seats, and merging them onto the seated rows took them out of the view (235 -> 231; measured
`251 / 16 / 235` before and `247 / 16 / 231` after, gated on the delta in the migration). It was LOWERED to 235 on
2026-12-05 by seating three seats that were unflagged and unseated: `CA_0497` the Polk Township Trustee (238 -> 237)
and `CA_0517` Ellettsville Town Council Wards 4 and 5 (237 -> 235); measured `273 / 38 / 235` after both. (238 from
`CC_0296` on 2026-10-26; 239 from 2026-09-29 before that.) **Treat a count above 231 unflagged as new drift.**
A flagged seat is a *declared vacancy* and is deliberately not drift.

⚠ **ONLY THE UNFLAGGED NUMBER IS A BASELINE — THE OTHER TWO ARE DATED OBSERVATIONS.** Seating a
city moves `total` and `flagged` and must leave the baseline alone. It has, across every Maine
wave: a wave that seats *flagged* seats shrinks the flagged bucket, never the baseline.

🟢 **THE BASELINE FALLS ONLY ONE HONEST WAY: BY SEATING A SEAT THAT WAS UNFLAGGED AND UNSEATED.**
That is what `CC_0296` did — Indiana's real Comptroller office sat empty inside the 239 while a
duplicate office row held the officer, so merging the two seated it and took the baseline to 238.
🔴 **That is the only reason to move it down. Never lower it to match a number you measured, and
never raise it at all** — a lower baseline is a tighter net, and raising one hides the drift it
was put there to catch.

⚠ **THE OTHER TWO NUMBERS MOVE UNDER YOU BETWEEN SESSIONS.** `CC_0295` measured `297 / 58 / 239`
and `CC_0296`, hours later, measured `296 / 57 / 239` before writing anything — another session had
resolved one flagged seat and dated two more in between. Neither migration caused it and neither
was wrong. ▶ **Gate a migration on the DELTA it creates, captured in its own transaction, not on a
total somebody else can move while you write the file.** `CC_0296`'s post-verify shows the shape.

⚠ **READING THE TOTAL AGAINST THE BASELINE RAISES A FALSE ALARM**, and has: on 2026-10-20 a
session reported "433 against a baseline of 239, +194 of drift". The +194 it had found was the
flagged population itself — the metric was intact and nothing was wrong.

The St. Louis city Sheriff seat (`CC_0178`) is unseated and unflagged by ruling and is counted in
that 231; it is not drift. Lower this number whenever a change shrinks it — a stale, high baseline
hides drift, and 🔴 **never raise it to clear a red.**

⚠ **THE FLAGGED BUCKET IS NOT AUDITED, AND IT HIDES THINGS.** Measured 2026-10-26, across every
`is_vacant` office and not just those in the view: **63 flagged, 41 dated, 22 undated** (was
65 / 24 / 41 before `CC_0298`, and 64 / 40 / 24 before `CC_0301`). An undated flag asserts a
vacancy to voters and keeps the row out of the drift metric. **Do not read a stable 231 as
"occupancy is clean".**

🔴 **AN UNDATED FLAG CANNOT TELL YOU WHICH KIND OF THING IT IS, AND THERE ARE FOUR KINDS.**
`CC_0298` classified all 41 undated flags one at a time, and only 16 of them wanted a date:

| kind | n | what it needs |
| --- | --- | --- |
| real vacancy, date citable | 16 + 1 | ✅ `CC_0298`; `CC_0301` added Three Valleys MWD Division 3 |
| real vacancy, date not published | 1 + 1 | **nothing but an explanation in `description`** — Richland County SC SWCD, and now Torrance USD Trustee Area D (`CC_0301`). That is the correct shape |
| ~~not vacant, a holder exists~~ | 2 | ✅ `CC_0300` Cornelius OR, `CC_0301` Caledonia WI |
| **not vacant, awaiting its FIRST election** | 20 | explain it (`CC_0299`), then seat the winner |
| ~~unseeded, emptiness unproven~~ | 3 | ✅ `CC_0301` — and the three came out **three different ways** |

🔴 **"UNSEEDED, EMPTINESS UNPROVEN" IS A QUEUE OF SINGLETONS, NOT A BATCH.** The last three rows
of this triage were checked against their own bodies' rosters and no two wanted the same thing:
Three Valleys MWD Division 3 was vacant **with the date published on the district's page**;
Torrance Area D was vacant with **no date published anywhere**; Caledonia WI Seat 2 **was not
vacant at all**. Check them one at a time, against the body's own roster.

🔴 **READ WHAT A SOURCE'S DATE IS A DATE *OF* BEFORE ADJUSTING IT.** `CC_0298` wrote
departure + 1 because Ballotpedia publishes the member's LAST DAY. Three Valleys publishes
"Vacant Effective June 3, 2026" — the date the vacancy TAKES EFFECT, which is already the first
empty day, so it is written unadjusted. Same field, opposite handling, because the sources
measure different events.

🔴🔴 **A SEAT AWAITING ITS FIRST ELECTION LOOKS EXACTLY LIKE A VACANCY. ASK WHAT IS ON THE BALLOT.**
Eight Los Angeles County bodies carry BOTH legacy `At-Large` office rows and newer by-district
rows, because they are part-way through a **staggered** by-district conversion under the
California Voting Rights Act. The at-large rows are the last holdovers and are still legitimately
in office; the empty district rows are their successors. One set is replacing the other on a
published schedule — Azusa elected Districts 2, 4 and 5 in November 2024 and elects 1 and 3 in
November 2026, which is exactly which of its rows are seated and which are empty.

⚠ **`CC_0298` CALLED THESE "DUPLICATE SEATS" AND THAT WAS WRONG** — wrong in a way that would have
justified deleting real offices. The counting argument it used ("at-large + seated-district = the
body's size") was TRUE and still pointed at the wrong conclusion. 🔴 **A COUNT CAN BE RIGHT AND
MEAN SOMETHING ELSE.** What settled it was one query against data we already held: all 20 empty
offices carry exactly one race, every one dated 2026-11-03, with candidates already filed.
▶ **Before deciding what an empty seat is, read its races.** Then the chamber count tells you
whether the body is whole, which is a different question.

🔴 **A COMPLETE, FULLY-SEATED CHAMBER IS THE SIGNATURE OF A REAL VACANCY.** The 19 non-California
undated flags all sat in rosters that were whole except for exactly the flagged seats (MO House
163 offices / 155 seated / 8 flagged; MA House 160 / 158 / 2). That shape says the loader found
everyone there was to find.

🔴 **DO NOT CLEAR `is_vacant` ON AN UNSEATED OFFICE TO HIDE IT FROM ADDRESS SEARCH.** It works —
unseated and unflagged is invisible — and it turns the **master-only** reachability gate red on
whoever merges next. `check-address-reachability.mjs` reports DEAD_GEOGRAPHY for a district with
`active_holders = 0 AND vacant_offices = 0`, so the flag is the only thing keeping such an office
out of it, and the gate fires on **any new bucket**. Check `address-reachability-baseline.json`
before clearing a flag in bulk.

▶ **December 2026:** seat the 20 winners, retire the at-large holdovers in the bodies whose
conversion completes, and **delete the `CC_0299` descriptions** — they name a past election and
go false the moment a winner is seated.

**Date a vacancy at the moment you establish it**, or the next session re-derives which kind it was.

🟢 **MAINE IS FINISHED AND CLOSED (2026-10-26).** It was the bulk of this bucket: 138 municipal
offices across 17 cities, 100% flagged-undated, none ever seated, plus one real state-level
vacancy. **Not one Maine office at any level — city, school or state — is now flagged without a
date** (`CC_0294` gates that statewide). The three that remain flagged are all dated and real:
Brewer's council seat, South Portland Public Schools', and the Penobscot Nation's tribal seat,
empty since 2015-05-27. Rules, sources and the dated follow-ups:
`backend/data/seed-me-municipal-2026/ROSTERS.md` — **open it before any Maine work.**
▶ **2026-12-02**: the 133rd Legislature convenes and PL 2026 c.705 gives the Mi'kmaq Nation a
fourth tribal seat. Create it then, not before.

🔴 **THE DATED VACANCIES BARELY MOVE WHILE THE UNDATED FELL 181 → 43.** Every seat a wave seats
comes out of the undated pile, so that gap is the Maine backlog draining — not the audited
vacancies being resolved. **Read the two sub-buckets separately, or a falling flagged total will
look like progress on something it has not touched.** (13 → 15 are the two real additions, and
they are different acts: Brewer's At-Large 5, `CC_0292` — a councillor who resigned in July 2026,
so a wave can CREATE a documented vacancy as well as clear undated ones — and the Penobscot
Nation's tribal seat, `CC_0294`, which was not created but **moved out of the undated pile by
being dated**. That second kind changes no total and is the whole point of the sub-buckets.)

🟢 **FIXED 2026-10-26 — A FLAGGED-VACANT OFFICE USED TO COME BACK AS A NAMELESS ROW.**
`office_current_holder` LEFT JOINs from `offices`, so the read path emits an empty seat as a row
whose `p.*` columns are all NULL. `PoliticianFlatRecord.id` was typed `string` and the mapper cast
that NULL through with `as string`, so **the type told every consumer each row is a person** and a
voter got a blank card. Measured live: a Santa Clarita address returned two of them. The row now
says what it is:
- **`id` is `string | null`.** The type no longer lies, and TypeScript found all seven mappers and
  every `imageMap.get(p.id)` that assumed otherwise.
- **`office_id` is on every politician row.** Before this the whole surface carried NO office
  identity: a held row could be keyed on the person and a vacancy could be keyed on *nothing*.
- **`seat_status: 'held' | 'vacant'`** — 🔴 **derived from whether a holder resolved, NEVER from
  `is_vacant`.** Those answer different questions: `is_vacant` is an assertion on the office (see
  **The `is_vacant` trap** below), `seat_status` is "is there a name in this row". ⚠ They agree on
  every row in prod today — measured, zero flagged-and-held offices repo-wide — because the seating
  migrations gate it to zero. That is a reason to keep them separate, not to collapse them: the
  moment one flagged-and-held row appears, the collapsed version is wrong and silent.

⚠ **THE DATA HALF IS STILL OPEN.** 40 of the 57 flagged offices carry no `vacant_since`, so they
render as "vacant, date unknown" — honest about the record and still wrong about the world in most
cases, because `is_vacant` was used to mean "not seeded". 21 of the 40 are Los Angeles County
school boards and special districts; 8 are Missouri House seats. Each needs research, not a
read-path change.
⚠ **A `membership`-basis seat is the exception and is NOT affected** — it has no `geo_id` by
design (ADR 0003) and `check:reachability` fails if one ever acquires geometry, so Maine's
vacant Penobscot tribal seat is never returned for an address at all. Its
`representation_note` is the only place a reader learns it exists.

🟢 **FIXED 2026-10-26 — ADDRESS SEARCH USED TO RETURN AT MOST ONE SEAT PER PERSON.** The shared
district query de-duplicated on `COALESCE(p.id, o.id)` — the PERSON — so someone holding two seats
reachable from one address collapsed to one row and the voter never saw the second. `27` active
people hold two or more current seats. The key is now **`OFFICE_DEDUP_KEY = 'o.id'`** in
`src/lib/districtQueries.ts`: **one row per OFFICE**, which is what the endpoint means.
- 🔴 **The DISTINCT itself is load-bearing and stays.** Several geofence rows can share a `geo_id`
  and map to the same district type, so the join really does return an office twice: measured,
  Indianapolis 129 raw rows for 89 offices. Removing it lets duplicates reach the response.
- 🔴 **The INVERSE still applies to politician-rooted reads** (`?q=` list, `getPoliticianById`,
  everything in `essentialsBrowseService.ts`): those fan out one row per office a person holds and
  need `DISTINCT ON (p.id)`. See **Reading** above — the two join directions do NOT carry the same
  guarantee, and the right key is opposite in each.
- ⚠ **A de-dup keyed on the wrong column LAUNDERS the rows it keeps.** Keyed on the person, two
  duplicate OFFICE rows held by one person showed as one and looked fine: Indiana's Secretary of
  State and Treasurer each existed twice for four years, invisibly. `CC_0295` retired them, and its
  post-verify gates at zero repo-wide the condition that would make this visible again.
  ▶ When you fix a de-duplication, **diff the rows, not the count** — the rows it adds that should
  not be there are the finding.
- 🔴 **A DUPLICATE OFFICE CAN HIDE FOR THE OPPOSITE REASON, AND THE DE-DUP KEY HAS NOTHING TO DO
  WITH IT.** `CC_0295`'s own gate then found a THIRD Indiana duplicate, `Comptroller x2`, split
  the other way: the race-carrying copy was empty and the duplicate held the officer. `CC_0295`'s
  PR reasoned from the de-dup key that both already showed, and **that was wrong** — measured
  against the live endpoint, only one ever did, because `buildStatewideQuery` ends with
  `AND (p.is_active = true OR o.is_vacant = true)` and an unseated, unflagged office satisfies
  neither arm. That is the **Writing** rule above (*an office with no term is invisible*) wearing
  a different hat. `CC_0296` merged it. ▶ **REASONING ABOUT A READ PATH IS NOT MEASURING IT** —
  ask the live endpoint before you write down what a voter sees.
- 🔴 **MERGING TWO OFFICE ROWS IS NOT DELETING ONE.** When the term sits on one copy and the race
  on the other, move the term first, then delete: `office_terms.office_id` is `ON DELETE CASCADE`,
  so deleting the held copy eats the term and silently unseats the officer. And repoint the
  deprecated `politicians.office_id` snapshot in the same migration — **it has NO foreign key**, so
  the delete leaves it dangling without complaint. Both hazards were confirmed by running `CC_0296`
  with each step removed and watching its gates fail.

Use the helpers rather than hand-rolling the two-step:

```sql
-- Seat someone from a date. Closes the predecessor's term the day before. Idempotent.
SELECT essentials.seat_officeholder(office_id, politician_id, term_start, source);

-- Close a term with no successor, as of the first VACANT day. Syncs is_vacant/vacant_since.
SELECT essentials.vacate_office(office_id, first_vacant_day, source);
```

🔴 **THE TWO HELPERS ARE NOT SYMMETRIC ABOUT THE FLAG, AND THE NAMES SUGGEST THEY ARE.**
`vacate_office` SETS `is_vacant`/`vacant_since`. **`seat_officeholder` DOES NOT CLEAR THEM** — it
only writes `office_terms` and never touches `essentials.offices`. So **seating someone into a
flagged seat leaves it held AND vacant**, which is exactly the `is_vacant` trap below: a filter
applied after the match emits a spurious all-NULL office row for the holder you just seated.
Clear the flag yourself in the same migration and assert it:

```sql
UPDATE essentials.offices SET is_vacant = false, vacant_since = NULL WHERE id = <office>;
```

🔴 **`vacant_since` IS THE FIRST DAY THE SEAT WAS EMPTY, NOT THE DAY THE MEMBER LEFT.** The helper
defines it: it writes `vacant_since = p_as_of` and closes the predecessor at `term_end = p_as_of - 1`.
Almost every source publishes the *departure* date instead, so **a date copied straight off a
source is one day early.** Ballotpedia's state-legislative tables head that column "DATE OF
VACANCY", which reads like the same thing and is not: it gives Missouri Senate 10 as 2026-05-15,
and the Missouri Senate's own page says "Senator Fitzwater resigned his seat on 05-15-2026".
Departure + 1 also reproduces five of this repo's nine comparable existing rows exactly.
⚠ **The column is already internally inconsistent** — four other rows (CA Senate 10, CA Assembly 3,
VA House 20, TX Senate 22) disagree with that rule by one or two days, from earlier passes. Known,
not new; do not "fix" one without re-sourcing it.

Seating is a **two-step by design**: an open-ended term (`term_end IS NULL`) is an *infinite* range
that overlaps every future span, so the predecessor must be closed before a successor can be
inserted. That is a feature — it makes "when did the last term end?" a required answer instead of a
silent overwrite.

Honesty rules that the schema enforces:

- **Don't invent dates.** If a source says only "2017", pass `2017-01-01` with
  `start_precision => 'year'`. If the start is genuinely unknown, write an open-ended term with
  `start_precision => 'unknown'` (what the phase-2 backfill did) — not a guess.
- **A candidacy ends on election day.** A term on a `Candidate for …` placeholder office gets
  `term_end` = the election (or runoff) date when it is written, so it closes itself. Build it with
  `candidacyPlaceholderTermSql()` in `backend/scripts/lib/candidacy-placeholder.mjs`. The 52 open-ended
  Senate placeholders had to be closed by hand after 2026-11-03 (CA_0216, CA_0222, CA_0615; task 86).
- **A vacancy is a fact about a span**, so `office_terms.politician_id` is nullable. But do **not**
  write a vacancy span whose start date you don't know — set `offices.is_vacant` and leave the span
  unwritten.
- 🔴 **`politicians.is_incumbent` WAS DROPPED (CA_0378). Incumbency is derived, never stored.**
  It was a cached copy of `office_terms`: it defaulted to `true` until `CA_0188` (1,817 active
  "incumbents" with no seat, cleared by `CA_0181`-`CA_0187`), then went stale on every seeded
  handover date (Reno, 2026-11-13). Reads use `isIncumbentSql()` / `IS_INCUMBENT_SELECT_SQL` in
  `backend/src/lib/incumbency.ts`; seat someone with `seat_officeholder` and nothing else.
  `check:occupancy` fails an INSERT that still names the column — 🔴 **but NOT in this directory.**
  It exempts `backend/migrations/` deliberately, because a migration is a record of SQL that already
  ran and one written before `CA_0378` legitimately names the column; flagging those would block
  merging the record of work already in production (`CA_0374`, #1399). **So a NEW migration naming
  it is caught by nothing until it fails with `42703` at apply time** — which reads as a broken
  migration rather than a stale instruction. ⚠ Confirmed by positive control 2026-11-17: the same
  INSERT fails the guard in `backend/scripts/` (exit 1) and passes it in `backend/migrations/`.
  It cost a tamper control that session: the tamper never applied, the dry run printed **FAILED**,
  and a control that fails to apply looks exactly like one that worked. ▶ **Read what the red
  SAYS.** `race_candidates.is_incumbent` is a different, still-live column.
- **`politicians.valid_from` / `valid_to` are DEPRECATED** — wrong entity (dates belong to a tenure,
  and people hold two offices). Don't read them in new code. `politicians.office_id` is a legacy
  point-in-time snapshot with the same flaw; prefer the view.
- 🔴 **`term_end IS NULL` IS NOT "CURRENT".** An open-ended term can also be a row nobody ever
  closed. Ask for **date containment** against the span, which is what the view does; a
  `term_end IS NULL` filter quietly returns stale tenures beside live ones.
- 🔴 **THREE PLACES HAVE NO INBOUND FOREIGN KEY, SO A DELETE CORRUPTS SILENTLY INSTEAD OF
  ERRORING:** `districts` (deleting one **orphans its offices**), `chambers.government_id`, and
  `politicians.office_id`. **Repoint before deleting**, and gate on the END STATE rather than on
  the delete's own row count.
- 🔴 **AN `external_id` COLLISION SEATS THE WRONG PERSON, AND NOTHING ERRORS.** The upsert finds an
  existing row by that id and writes your term onto it. Assert the id is unseen, or that the row it
  matched carries the name you expect, before you write.

### Sourcing a seat from a roster or an election result

Four rules the municipal seeding waves paid for, each after getting a real seat wrong:

- 🔴 **A CERTIFIED RESULT IS NOT A FACT ABOUT WHO HOLDS THE SEAT.** It records who won an
  election. Taking office is a separate, later event, and people decline, resign, die or are
  appointed in between. Seat from a source about the *officeholder*, not about the count.
- 🔴 **A SOURCE CAN BE AUTHORITATIVE FOR ONE FIELD AND STALE FOR ANOTHER.** A city's own council
  page is the authority on who sits there and can still show term dates that expired two years
  ago. Judge a page field by field, never as a whole.
- 🔴 **"FIRST ELECTED" IS NOT A TERM START.** A roster label like that says how someone ARRIVED,
  not when the current term began. Write an open-ended term with `start_precision => 'unknown'`
  rather than reusing the number that happens to be printed.
- 🔴 **A DEPARTED OFFICIAL'S URL CAN SERVE THEIR SUCCESSOR**, with no redirect and no error.
  Assert that the page NAMES the person before you record it as their source.
- 🔴 **THE CHAMBER'S OWN ROSTER OUTRANKS EVERY AGGREGATOR, AND THEY DO DISAGREE.** On 2026-10-26 a
  web search reported the Missouri House as having five vacancies against our eight, which read
  like stale data on our side; `house.mo.gov`'s member grid listed exactly our eight. For three of
  them Ballotpedia still showed the member *sitting*. **A search summary is a lead. Open the
  roster.**
- 🟢 **WHEN THE AGGREGATORS DISAGREE, THE LEGISLATIVE JOURNAL SETTLES IT.** Those three Missouri
  seats appear in no vacancy table anywhere, and the resignation letters are printed verbatim —
  name, district, and the hour the resignation took effect — in the House Journal for the day they
  were read in (`documents.house.mo.gov/billtracking/bills261/jrnpdf/jrnNNN.pdf`). A Wikipedia
  infobox citation is often the fastest way to find the right journal number. Most chambers
  publish the equivalent; reach for it before recording a date as unobtainable.

- 🔴🔴 **NAMESAKES REACH PRODUCTION, AND NOTHING ERRORS.** A full-name match is not an identity —
  this repo has shipped **Mark Harris as NC-8**, and a 2026-11-02 audit found two more live:
  the portrait on Bell CA's **Ali Saleh** was *Ali Abdullah Saleh, the late President of Yemen*,
  and Manhattan Beach's **Joe Franklin** was *the New York talk-show host*. ▶ Check a person
  against **the body's own roster**, not against a name search, and open the image.
- 🔴 **BALLOTPEDIA PUBLISHES BOTH *APPOINTED* AND *ASSUMED OFFICE*, AND ONLY THE SECOND IS A
  `term_start`.** An appointment date precedes the tenure and sometimes by weeks.
- 🔴 **BALLOTPEDIA'S OWN EXPLANATORY NOTE CAN BE STALE WHILE ITS TABLE IS CURRENT — AND THEY
  CONTRADICT EACH OTHER.** Read the data, not the prose above it.
- 🔴 **"SHALL BE ELECTED" DOES NOT MEAN "ELECTED BY VOTERS".** A charter clause often means elected
  *by the body, from among its members* — a rotating chair, not a seat on the ballot. **Read who
  elects** before creating an office or seating a winner.
- ⚠ **WHAT A BODY PUBLISHES IS A FINDING, NOT A SEARCH FAILURE.** When a roster gives photographs
  for 12 of 28 members, that is the body's practice and the answer to the question. Record it;
  do not keep hunting for a completeness that does not exist.
