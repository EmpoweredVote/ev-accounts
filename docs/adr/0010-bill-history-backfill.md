---
status: accepted
---

> **Decided 2026-12-04.** Placement and the former-member rule were decided by Chris Andrews on
> 2026-12-04 (Task 1.2, `.planning/research/bill-history/backfill-size.md`, local planning folder).
> Chris also ruled on 2026-12-04 that **Open States is the preferred source because it is open source**;
> § 3 follows from that. (The task brief had said the opposite: LegiScan rows never overwritten.)
> The rest was written as Task 1.3 of the bill-history build-out
> (`.planning/todos/2026-12-03-bill-history-00-INDEX.md`) and is accepted when this file merges.
> The Open States importer (Task 3.1), the WA overlap check (3.2), the loads (3.3, 4.x) and the
> legislature roll calls (5.x) carry it out; none of them is built yet. Schema facts below were read from
> the production catalog on 2026-12-04. Re-read before relying on one.
>
> **Amended 2026-12-05 (Chris Andrews, Task 3.5): a record follows the official.** A former legislator who
> still holds an elected office we track, at any level, gets their legislative votes and sponsorships
> loaded, through a trusted id like anyone else (§ 5). "Former members we do not hold" below now means
> people with no politician row we track in office.
>
> **Amended 2026-12-09 (Chris Andrews, follow-ups run 2 decision 1): no rows for former members; auto-fill on add.**
> A former legislator who holds no office we track gets no politician row. The votes and sponsorships the loaders skip
> for them are kept in `backend/data/bill-history/skipped-people.tsv` (per state, session and loader, with the source
> person ids; built by `scripts/bill-history/skipped-people.ts` from the loaders' reports). When a migration or the
> seat sync later links one of those ids, `scripts/bill-history/fill-on-add.ts` loads their past votes (Open States
> `--only-people` first, then the LegiScan supplement or disk `--only-people`), and the weekly `member-ids` step counts
> anyone linked whose votes have not loaded (`skipped_votes_not_loaded`; job-health rule (j) emails on a rise). See
> `backend/src/lib/billHistory/skippedPeople.ts`. Sessions the weekly LegiScan job owns are not in the list.

> **Amended 2026-12-05 (Chris Andrews, task 4.IN-b): LegiScan from disk where it holds more.** Where a LegiScan
> dataset already saved on disk holds clearly more than Open States for a closed session (Indiana 2017–2023: 2–15
> times the roll calls), that session is loaded from the dataset folder, not from Open States. See § 3,
> "Sessions loaded from LegiScan datasets on disk".
>
> **Amended 2026-12-05 (Chris Andrews, task 5.b): a legislature's own roll calls fill a session, behind a two-source
> gate.** `<st>-legislature` never holds a session or writes a bill; it fills only the roll calls the session's
> holder lacks. Every load is gated by a second source, chosen in a ruled order, and any disagreement stops that
> session until the legislature's own page settles it. See § 4, "Loading a legislature's roll calls".

> **Amended 2026-12-07 (Chris Andrews, task 35 item 2): Open States is the base of every session; LegiScan
> supplements it.** LegiScan adds only what Open States lacks: committee roll calls, and members' votes missing
> from an Open States roll call. This replaces "a session belongs to exactly one source" (§ 3). The ruling "a swap
> never loses data we hold" (2026-12-05) still stands. See § 3a. Details decided the same day (Chris: keep the LegiScan
> bill rows and their tags; the proposals otherwise as written).

> **Amended 2026-12-07 (Chris Andrews, task 4.x SD 2018–2020): a dump vote with no person id may link through the
> legislature's own member list for the session.** Open States' South Dakota votes of 2018–2020 mostly carry a printed
> label and no person id (66,879 votes). Such a vote links when the legislature's machine-readable member list for that
> session names exactly one member by that label, and that member's name and district fit exactly one Open States
> person. Then the trusted id map decides, as for every row. Any legislature that publishes such a list may use it;
> South Dakota is first. See § 5, "A vote with no person id". Options and measurements:
> `.planning/research/bill-history/4-sd/sd-2018-2020-measure/adr-0010-amendment-options.md` (local planning folder).

# Bill history from Open States: where it lives and how it meets LegiScan

Season 3 research needs each sitting state legislator's record for as long as they have served. The
database holds only the two LegiScan sessions per state that the weekly job loads (about 2023–2026, 32
states). The rest of the history comes from the free Open States bulk dump.

Two sources now describe the same bills. They name them differently, they number sessions differently,
and they sometimes disagree. This record says where the history goes, how a bill from one source is
recognised in the other, which source wins, and how votes reach the right person.

We decided: **the history goes into the existing tables with `source = 'openstates'`; a session belongs
to exactly one source** (superseded 2026-12-07: Open States is every session's base and LegiScan supplements it, § 3a)**; Open States is the preferred source and LegiScan fills only what it lacks;
the two never mix inside one session; votes and sponsors attach only through a trusted
Open States person id; former members we do not hold are not stored; party is never read.**

## 1. Where history lives

- The same production tables: `essentials.legislative_sessions`, `legislative_bills`,
  `legislative_bill_cosponsors`, `legislative_votes`.
- Window: every Open States session from **2017** that starts before the first session LegiScan holds
  for that state. For the 14 annual-session states (AZ CO FL HI ID IN KY MD MS MO OR SD UT VA) that
  includes 2023–24. The sessions LegiScan holds then move to Open States state by state (§ 3).
  Going back further is a per-state decision for Task 2.8's target list, not a change
  to this record.
- Every bill in a loaded session is stored. Votes and cosponsorships are stored only for people we hold
  (§ 5).
- Expected size: about **4.4 GB** (464k bills, 669k cosponsor rows, 7.95M member votes). The database
  was 39.9 GB on 2026-12-04, against a 50 GB guide for Small compute.

Rejected: a separate history schema (same disk cost, and every reader must know two places), and files
only (the local disk is 98% full, one machine only, and the database never holds the record).

## 2. Ids and the cross-source key

### Ids each source writes

| Table | Column | LegiScan writes | Open States writes |
|---|---|---|---|
| `legislative_sessions` | `external_id` | the LegiScan session id, bare (`2037`) | **`openstates:<identifier>`** (`openstates:2017-2018`, `openstates:2019s1`) |
| `legislative_bills` | `external_id` | `legiscan-<bill_id>` | the Open States bill id, `ocd-bill/<uuid>` |
| `legislative_votes` | `external_vote_id` | `legiscan-<roll_call_id>` | the Open States vote id, `ocd-vote/<uuid>` |
| all three | `jurisdiction` | lowercase state name (`washington`) | the same |

The session prefix is required. Both unique keys are `(external_id, jurisdiction)`, and LegiScan session
ids are four-digit numbers that look like years (California 2023–24 is `2016`). A bare Open States
identifier `2016` would collide with it.

Never the made-up numbers from `convert.py` (ADR 0009 § 5).

### Recognising one bill in both sources

LegiScan and Open States give the same bill different ids, so the unique key cannot see a duplicate.
**The cross-source key is: state + matched session + normalised bill number.**

- **Normalised bill number:** upper case; remove spaces, dots and hyphens; split into the letter prefix
  and the number; drop leading zeros from the number. `HB 1234`, `HB1234` and `H.B. 1234` all become
  `HB|1234`. LegiScan writes some states with padded numbers (Florida `S0580`), which becomes `S|580`.
- **Prefix spellings differ between sources in some states** (for example `S` against `SB`). A
  per-state alias list lives in the importer's code. An alias enters it only when the overlap check
  for that state (§ 3) shows the pairs it creates are one-to-one. It is never guessed.
- The key is computed in code, after reading one session's bills by `session_id` (§ 7). No column or
  expression index holds it.

### Matching sessions

The two sources split sessions differently, and our LegiScan session rows hold no dates: only a name of
the form `2023-2024 Washington Regular Session` and the LegiScan id.

- **Sessions are matched in a reviewed file, not at run time.** `backend/data/bill-history/session-crosswalk.tsv`
  holds one row per Open States session the backfill touches: state, Open States identifier, its
  classification (primary or special), start and end year, the LegiScan session id it matches (or
  `none`), and which source holds the session in the database (`openstates` or `legiscan`, with a note
  saying why when it is `legiscan`).
- A row is matched when the state, the start and end years, and the primary/special class agree. A
  special session also needs the same ordinal (first, second …) or the same dates. Anything else is
  `none` with a note.
- Each state's load PR adds its rows to the file. The importer refuses a session that has no row.
- A date or class the dump has wrong is corrected in the row's note, with the page it was read from:
  `[date-fix end_date <dump's> -> <right> source <url>]`, `[class-fix special -> primary source <url>]` (Arizona's
  2022 Second Regular Session is classed special in the dump). The importer refuses a fix the dump no longer needs.
- Special sessions are sessions in their own right. They are never folded into the regular session of
  the same year.
- **A special session inside a regular dataset (amended 2026-12-10, 9x TN item 3).** Tennessee's LegiScan General
  Assembly dataset also holds the assembly's extraordinary sessions as bill-number series (7001+, 8001+, 9001+). Where
  Open States holds no such special (TN 112S1), its row may name the regular row's dataset with a `[series FROM-TO]`
  token in the note: held_by `legiscan`, class special, one dataset per whole row plus disjoint series. The disk loader
  (`legiscan-disk-import.ts --series FROM-TO`) loads only those bills, into a session of its own whose external_id is
  `<id>:<FROM>-<TO>`, dated by the series' roll calls. It refuses unless the state's regular supplement refuses the series
  (`SPECIAL_SERIES_FROM`), so no roll call is stored in both sessions, and unless no planned bill is stored elsewhere.

## 3. Precedence

**Open States is the preferred source** (Chris, 2026-12-04). It is open source: its data and code are
public, anyone can check or correct them, and it carries no query cap. LegiScan is a closed service
capped at 10,000 queries a month, shared with production, and its links to people were made by name
(ADR 0009). ADR 0009 already makes the Open States person id the primary id for state legislators.

**A session belongs to exactly one source.** Rows of two sources never mix inside one session, so a
reader never has to choose between two copies of one bill or one vote.

- **Sessions LegiScan does not hold** (everything before 2023, and 2023–24 in the annual-session
  states): Open States, from the start.
- **Sessions LegiScan holds today (about 2023–2026):** they move to Open States one state at a time.
  For each state:
  1. The overlap check (Task 3.2 for WA, then once per state) compares the two sources for that
     session and writes a report: bills matched, bills in only one source, and for matched bills each
     member vote that differs (same person, same bill, same date, different position). Differences are
     logged and counted, never resolved by picking a value row by row.
  2. If the check shows Open States holds the session as well as LegiScan does, or better, one
     migration deletes that session's LegiScan bills, votes and cosponsors and records their counts in
     its header; the Open States importer then loads it. The crosswalk row is marked `openstates`.
  3. If Open States is clearly worse for that session (for example no member votes: MO, PR, MA before
     2025), the session stays LegiScan and the crosswalk row says why.
  - 🔴 **A swap never loses data we hold** (Chris, 2026-12-05). "As well as LegiScan, or better" means
    every LegiScan roll call and member vote of the session is also in what replaces it: in Open States,
    or filled from the legislature's own site (`<st>-legislature`, § 4), or fixed upstream in Open
    States. Until then the session stays LegiScan, even when Open States also holds rows LegiScan lacks.
    WA 2023-24 is the first case: Open States lacks 3,463 committee votes and has no person id for 4
    members' votes; it holds 87 floor votes and 7 members' votes LegiScan lacks (Task 3.2).
- **Sessions loaded from LegiScan datasets on disk** (amendment 2026-12-05, task 4.IN-b). Research saved real
  LegiScan dataset ZIPs, unzipped, under `.planning/research/legiscan-cache/datasets/<ST>-<session_id>/`. Where
  one holds clearly more than Open States for a closed session, the session is LegiScan's, from that folder:
  - `scripts/bill-history/legiscan-disk-import.ts` loads it. **No LegiScan API call and no counted query.** It
    refuses a folder whose LegiScan `hash.md5` differs from the saved dataset list, a made-up session id, a
    session with no crosswalk row held by `legiscan`, and a session the weekly job owns (it has a
    `legiscan_dataset_state` row). It never writes that table, so the weekly job never sees these sessions; the
    weekly job only ever picks a state's two newest regular sessions anyway.
  - Rows are the weekly importer's rows (`source = 'legiscan'`, `legiscan-<bill_id>`, `legiscan-<roll_call_id>`,
    bare session id), written by the same writer as Open States (one transaction per session, read back before
    COMMIT). No committees: the weekly importer's committee upsert would move current committees onto the old
    session.
  - People attach only through a trusted `legiscan` row already in the id map. The loader never pairs or writes
    ids; it lists the people it skipped and whether our seat history could pair them. That list is a lead for a
    reviewed migration, never a link: in Indiana it offered two namesakes (a father matched to the son, and to
    the daughter, who hold his old seat now), refused in `CA_0524`.
  - Look-alike roll calls (§ "One roll call listed twice by one source"; 2026-12-08, TX 85th Regular): the loader
    reads `roll-call-copies.tsv`. A listed copy is not planned; a group the file has not decided (one bill, date,
    chamber, totals and question, each with a voter) is refused whole and listed. `--chamber lower|upper` plans one
    chamber's roll calls only (bills, sponsors and subjects stay whole): LegiScan files many Texas Senate record votes
    under the wrong bill (668 of 3,428 checked on 104 Senate Journal days carry another bill's tally and named nays),
    while its House roll calls matched the House Journal 440 of 440, so TX 85R loads its House roll calls only.
  - Before a load, the session is compared with Open States (`overlap-check.ts --legiscan-emit`), and every
    disagreement is settled on the official roll call (Chris, 2026-12-05: check them all before loading). Indiana
    2017–2023: 2,639 roll calls in both, 71,978 member votes compared, 20 disagree; comparing every member on the
    34 roll calls where the sources differ found 40. All 34 official House roll calls, read as page images,
    agree with Open States in all 40, not LegiScan (as 4 of 4 did on Indiana 2025).
  - A value the official roll call contradicts is corrected from it, never from the other source:
    `backend/data/bill-history/legiscan-corrections.tsv` lists each one (roll call, member, LegiScan's value, the
    official value and tally, the official PDF). The loader applies it with `--corrections` and refuses a row
    that no longer matches its dataset or matches nothing. The rows keep `source = 'legiscan'`. A third kind,
    `wrong_person` (2026-12-08, disk-gaps W4), drops a member vote where LegiScan names someone the official roll call
    shows is another member (MI 2021: a senator's id on two House roll calls); no person is swapped in. A fourth,
    `wrong_bill` (2026-12-08, TX Senate), drops a whole roll call the official journal shows is another bill's
    record vote (LegiScan files a neighbouring bill's tally and named nays under this bill); the row names the
    dataset's bill and date and is refused if the dataset no longer files the roll call there. The supplement
    reports stored rows of such roll calls apart ("left for the clean-up"), so they do not make `--apply` refuse.
  - The weekly LegiScan job reads the same file, and `roll-call-copies.tsv`, for every session it loads (2026-12-09,
    Chris: "fix the job first, then delete"; `src/lib/legiscan/weeklyGuard.ts`). A `wrong_bill` roll call or a listed
    copy is never written; a `member`, `tally` or `date` row is written as the record has it; `wrong_person` leaves the
    member out; `not_a_bill` is never created. So a refresh does not write LegiScan's value back over a corrected row
    or re-add a roll call a clean-up deleted. Where a row no longer matches the dataset, the job still refuses (it does
    not throw: one state would fail every week) and lists the row in its log row's `guard_stale`.
    `legiscan-member-fill.ts` reads them the same way.
    ⚠ A Senate motion naming several bills (a Motion In Writing) is one record vote filed under each bill: that is
    LegiScan's right filing, not `wrong_bill`; and an overnight sitting is filed under the day it convened.
  - ⚠ The check reaches only roll calls both sources hold. In Indiana 2017–2023, 1.3% of paired roll calls
    (34 of 2,639) carried a LegiScan error, all in the House; most LegiScan roll calls have no Open States
    twin and are unchecked.
- **The current session stays on LegiScan's weekly feed for now.** The Open States dump is monthly, so
  it lags the live session by up to a month. Whether to replace the weekly LegiScan job with an Open
  States feed is a separate decision; until it is made, the current session is LegiScan's and moves to
  Open States after it closes, by the steps above.
- **Special sessions come from Open States, never from the weekly LegiScan job** (Chris, 2026-12-07,
  bill-history 4.x CO). The weekly job loads regular sessions only, to stay inside LegiScan's query cap; a
  special session is short, so a month's wait for the dump costs little. So none is missed, the weekly job
  lists every special session in the years it covers that no crosswalk row names by its LegiScan id
  (`specialsNotInCrosswalk`, from the `getDatasetList` answer it already reads: no extra query), in its log and in
  `ops.job_run_log.metrics.specials_not_in_crosswalk`. Each one is loaded from Open States once a dump holds it,
  and its crosswalk row records that LegiScan id (held by `openstates`), which takes it off the list.
- **The LegiScan importer never loads a session the crosswalk marks `openstates`.** Task 3.1 adds that
  check to `src/lib/legiscan/refresh.ts`, so the weekly job cannot re-create rows the swap deleted.
- **Each importer changes only its own rows.** Upserts conflict only on the importer's own ids, and
  every `DO UPDATE` carries `WHERE <table>.source = '<its source>'`. A swap is done by a migration,
  never by one importer overwriting the other's rows.
- **Disk IO of a swap.** Deleting a session's LegiScan votes reads them by `session_id`
  (`idx_leg_votes_session`). One state's two sessions at a time, with a size and IO check after each
  (§ 7).
- Cosponsor rows have no `source` column. They take their source from their bill. Each importer writes
  cosponsors only on its own bills, so the bill is a reliable record of where a cosponsor row came from.

## 3a. Open States base, LegiScan supplement (amendment 2026-12-07)

**Rule (decided, Chris Andrews, 2026-12-07).** For state bill history, Open States is the base of every session.
LegiScan adds only what Open States lacks:

- **committee roll calls** (and any other roll call Open States does not hold), and
- **members' votes missing from an Open States roll call** (a member Open States prints with no person id, or
  leaves out).

This replaces "a session belongs to exactly one source" and "the two never mix inside one session" (§ 3). It does
not replace "a swap never loses data we hold": every LegiScan roll call and member vote of a session must still be
in the database after it moves to this rule. Open States still never reads party (§ 6), and every person still
attaches through a trusted id (§ 5).

Why: the overlap checks show neither source is complete. In WA 2023-24 (Task 3.2) LegiScan holds 3,463 committee
votes Open States lacks; Open States holds 87 floor votes and 7 members' votes LegiScan lacks. In the 8 sessions of
task 35 item 2 (dry run, 2026-12-07, table below), only one session could move to Open States alone without losing a
vote; under this rule all 8 can, and 7 of them gain votes.

### Details (decided 2026-12-07)

Chris Andrews, 2026-12-07: keep the LegiScan bill rows and their tags; otherwise the proposals as written. Where a
proposal left a question open, the answer below is the conservative one, chosen so the no-loss rule holds by
construction; Chris can overrule it. Carried out by `scripts/bill-history/openstates-merge.ts`
(`src/lib/openstates/mergeHeld.ts`).

1. **Matching roll calls.** Only the exact pass of `rollCallPairing.ts` pairs (bill key + date + chamber + yea and nay
   totals; a collision is paired by fewest member disagreements and reported). A looser candidate (same totals within
   3 days, or same date with other totals) is **listed, not paired**: the Open States roll call is held back and the
   LegiScan copy stays whole. So does any unpaired Open States roll call within 3 days of an unpaired LegiScan roll
   call of the same bill (a possible second copy). A wrong pair could delete a real roll call; a held-back one only
   delays a gain. Where LegiScan names no chamber (NV, ME), pairing runs without it (`--no-chamber`).
2. **Disagreements.** Open States wins. The LegiScan row is deleted (saved whole in the run's rollback file) and the
   value is listed in the run's report. Not settled one by one before a load.
3. **Bills.** The cross-source key of § 2, with a per-state alias that must pair one to one (the merge refuses
   otherwise). Nevada: Open States `AB 160-82` = LegiScan `AB160A` (a bill carried over from the previous session).
   **The LegiScan bill row stays the one row** (Chris): its subject tags, record class, question links and queue rows
   hang off its id, `ON DELETE CASCADE`, so it is never deleted. Open States votes point at it. An Open States bill
   with no LegiScan twin is inserted with `source = 'openstates'` into the same session. Primary sponsor: a null
   LegiScan `sponsor_id` is filled from Open States; a different one is kept and listed. Missing cosponsor links are
   added.
4. **Person ids.** Unchanged (§ 5). Open States rows through trusted `openstates` ids; LegiScan rows through trusted
   `legiscan` ids. A LegiScan member vote on a paired roll call is deleted only when the same politician has an Open
   States vote on it; otherwise it stays as the supplement.
   - **Keep-LegiScan form (Chris Andrews, 2026-12-09, TN 113).** "Open States as base, LegiScan's stored rows kept, no swap, no
     deletes of LegiScan rows to load Open States instead." `openstates-merge.ts --keep-legiscan` (`mergeHeld.ts keepLegiScan`)
     makes the same plan and then deletes no LegiScan row: an Open States vote is left out when LegiScan holds that member on
     the paired roll call (a disagreement keeps LegiScan's value, so the overlap disagreements are settled on the record
     first, a correction going into `legiscan-corrections.tsv` and a migration), or on the same bill and day (the
     `--only-people` guard of task 4x TN item 2). It writes the roll calls LegiScan lacks and the members Open States adds to a
     paired roll call; a LegiScan twin group stays as stored and no longer blocks the run (nothing is replaced). An unpaired
     Open States roll call is also not written when it has an Open States twin (same bill, day, chamber, tally: TN's dump lists
     ~1,400 roll calls twice, "Passed" / "Passed (1)") or when LegiScan holds that day a roll call with its tally and the same
     member votes under another bill (a companion bill: SB 217 = HB 563, 2023-04-03). TN 113 (2026-12-09): of 632,162 planned
     Open States votes, 63 written (two Senate roll calls LegiScan lacks, 8 members it leaves out), each checked on the bill
     pages; six wrong-chamber namesake links (Powers, Stevens, White) moved by `chamber-person-fixes.tsv` first.
     MS 2026 (2026-12-10, Chris: the 14 sitting members with no LegiScan id get their votes from Open States): 13,344 Open
     States votes written, 0 LegiScan rows deleted. First the overlap disagreements were settled on the vote sheets (CA_0663,
     CA_0702), 50 LegiScan tallies set to the sheets (CA_0701; the exact pass pairs only on equal totals), and 8 House-surname
     links moved. 17 roll calls stay held back (the sheet equals LegiScan; Open States' count is wrong), and 89 Senate
     confirmation roll calls (unanimous, LegiScan holds no nominations) are left out by the companion-bill rule, because
     LegiScan holds a bill vote that day with the same tally and member votes: both need a second keep-LegiScan pass, which
     this one-shot form refuses (4x MS follow-ups).
     **Second pass (follow-ups run 4, 2026-12-10):** `--keep-legiscan --second-pass` plans the session as the first pass did,
     requires every stored Open States row to be in the plan, and writes only the rest, on the stored bill rows, votes only
     (`mergeHeld.ts planSecondPass`). A pair read on the record goes into `roll-call-pairs.tsv` and is made although the totals
     differ (bill, day, chamber and every member both hold must agree; the votes carry LegiScan's totals, which the sheet shows
     are the record's). The companion-bill rule skips a bill kind no LegiScan bill of the session has (SN): LegiScan cannot hold
     a nomination vote under a companion it does not have.
5. **The weekly LegiScan job.** Add only what is missing, never overwrite. A plain reload would re-create the LegiScan
   rows the merge deleted, so the weekly refresh loads a session marked `openstates+legiscan` in add-only mode (below;
   built 2026-12-08, task 49). `legiscan-member-fill`, the disk loader and the legislature loader still refuse such a
   session.
   - **Add-only for people linked after the merge (built 2026-12-07, task 37).** `openstates-merge.ts --add-only <LegiScan
     people ids> --from-disk <datasets root>` writes, for named people only, the LegiScan rows the merge would have kept
     had they been linked when it ran: it re-plans the merge against the original LegiScan rows (database + every earlier
     rollback file) with their dataset rows added, and writes an added row only where the merge would not delete it (a
     roll call Open States lacks or held back, or a member Open States leaves out of a paired roll call). It never
     deletes or overwrites, and refuses if the added rows would change any decision on rows already held, if the merge
     has work left, or if a named person already holds LegiScan rows in the session. Control (`--control`): linked
     colleagues taken out and added back must get back exactly the rows the merge kept for them (UT 2026: 50 of 50).
     **Sponsorships (2026-12-08, task 48):** with `--sponsors` the same run writes the named people's LegiScan
     cosponsorships the bill does not list yet and their lead where the bill has no sponsor (`planAddOnlySponsors`). A link
     already held is left; the bill's lead is never added as its cosponsor; a fill whose person is already a cosponsor is
     refused. It never deletes a link or overwrites a sponsor. Control: linked colleagues' stored links must be exactly
     LegiScan's (their own leads hidden and planned back as fills) plus the Open States links the merge added (UT 2026:
     50 of 50). UT 2026: 238 cosponsorships and 13 leads for 46 people; Thomas W. Peterson left out (Open States links
     his 2024–2026 sponsorships to Karen M. Peterson's person id).
   - **The weekly job's add-only mode (built 2026-12-08, task 49).** `src/lib/legiscan/addOnly.ts` decides each roll call
     of the session's LegiScan dataset; `importer.ts importAddOnly` writes the ones it allows. The job has no Open States
     dump, so it pairs against the roll calls the session **holds** (read by `session_id`, one row per roll call, every
     source) with the merge's own keys (`mergeBillKey`, `questionSansRc`, `lsChamber`). The first rule that fits decides:
     - `held`: the session holds a LegiScan row of the roll call. Never re-written, never extended (people linked later
       go through `openstates-merge.ts --add-only`, above).
     - `no_date`, `bill_not_held`: no date to pair on; or the bill has no LegiScan row in the session. **Add-only mode
       writes votes only: no bill, sponsor, cosponsor, status, subject or summary,** because a new LegiScan bill could be
       the twin of an Open States bill the merge inserted, and add-only means nothing stored changes. Such roll calls
       wait, listed in the run's log row.
     - `listed_copy`: `roll-call-copies.tsv` lists it.
     - `os_same_key`: a stored roll call of another source has its bill, date, yea and nay: **Open States holds it.** The
       merge's exact pass without the chamber (stored Open States rows carry none), so it refuses at least everything the
       merge pairs, and a collision is refused rather than settled by member votes.
     - `os_near`: a stored roll call of another source on the same bill within 3 days, not taken by another LegiScan roll
       call (a collision-free exact pair). The merge would have held that Open States roll call back and kept the
       LegiScan one; here the Open States one is already written, so this could count a vote twice. It covers the
       merge's loose passes too.
     - `ls_twin`: another LegiScan roll call (stored or in the dataset) agrees on bill, date, chamber, totals and
       question, and `roll-call-copies.tsv` has not decided the pair `real` (LegiScan re-adds roll calls under new ids).
     - `write`: otherwise. Every member the job's bridge links, a carry-over repeat still left out (`carryOver.ts`),
       `ON CONFLICT DO NOTHING`.

     Every doubt refuses: a refusal only delays a gain, a wrong write counts a vote twice. As a second check the merge's
     own `pairRollCalls` (every pass, no chamber) runs over the same roll calls, and the session fails if it pairs one the
     rule would write. LegiScan-only sessions are unchanged: on the same datasets the job sends byte-identical writes
     before and after (UT 2025: 107 statements; CA 2023-24: 567 statements, 613,922 member votes). `LEGISCAN_ADD_ONLY=0`
     on a manual run skips merged sessions as before. The run's `ops.job_run_log` row adds `add_only_sessions`,
     `add_only_roll_calls`, `add_only_votes`, `add_only_refused` (by rule), `add_only_refused_list` (the `no_date`,
     `bill_not_held`, `os_near` and `ls_twin` ones) and `add_only_written_list`.

     Dry run (`scripts/bill-history/legiscan-add-only-dry-run.ts`, the job's own function, no LegiScan call), 2026-12-08:
     | Session | Source | held | Open States same key | listed copy | Open States within 3 days | write |
     |---|---|---:|---:|---:|---:|---:|
     | UT 2026 (2214) | dataset on disk (= the loaded hash) | 2,145 | 1,904 | 0 | 0 | 0 |
     | UT 2026 (2214) | replay | 2,145 | 1,904 | 0 | 0 | 0 |
     | NV 82 (1981) | replay | 4 | 1,327 | 267 | 0 | 0 |
     | NV 83 (2144) | replay | 1 | 1,332 | 0 | 0 | 0 |
     | OH 135 (2033) | replay | 191 | 1,014 | 0 | 1 | 0 |
     | ND 68 (1848) | replay | 1,115 | 965 | 9 | 0 | 0 |
     | ME 131 (2013) | replay | 555 | 607 | 4 | 0 | 0 |
     | ME 132 (2181) | replay | 1,576 | 0 | 4 | 0 | 0 |
     | HI 2025 (2175) | replay | 846 | 1,977 | 3 | 0 | 0 |
     | SD 2025 (2170) | replay | 129 | 1,475 | 0 | 0 | 0 |

     Only UT 2026's dataset is on disk or in the `legiscan-datasets` bucket; the others were loaded before the bucket
     existed. For them, **replay** sends the session's LegiScan rows as loaded (stored rows plus every rollback file's)
     as if LegiScan sent them again: each must be held, or refused because Open States holds it or it is a listed copy,
     and none was written. The OH 135 `os_near` is HB 399's incomplete LegiScan listing, which the merge paired with the
     full roll call through the `partial` decision (totals differ, so the exact key cannot). Controls, each watched
     failing first: 200 stored Open States roll calls copied as new LegiScan ones are refused in every session, and the
     partner-free ones a day later too (planner rules off: 1,974 HI 2025 roll calls, 8,861 votes, would be written); held
     LegiScan roll calls taken out as if new are written with exactly their stored member rows (UT 100, OH 88, ND 16, ME 131
     7, HI 2, NV 1 + 1; ME 132 and SD 2025 have none on a bill Open States leaves alone); a carry-over replay (HI 2026's
     1,225 repeat roll calls, task 46) writes 0 of 6,939 member votes (filter off: 6,939).
6. **The current session.** LegiScan leads while a session is live (§ 3). After it closes and a monthly dump holds
   it, it moves to this rule.
7. **The 2023–26 sessions we hold from LegiScan.** One session at a time, each on Chris's yes: dry run (0 LegiScan
   votes lost, asserted), rollback file, one transaction, read back by `session_id` before and after COMMIT, crosswalk
   row `openstates+legiscan`. No migration file: the rollback file and the index log carry the record.

### One roll call listed twice by one source (2026-12-07, task 35 item 2 double-count check)

Readers (member pages, Stage 5) count every row, so a roll call a source lists twice counts twice. Found after the 7
merges: LegiScan re-added 267 Nevada 2023 roll calls under new ids (and 9 in North Dakota 2023, 8 in Maine); Open States
kept three scrapes of most Ohio 135th roll calls. The merge paired one LegiScan copy and kept its twin whole, and wrote
every Open States copy.

- **A copy is decided from the legislature's record, never from the data.** Two real roll calls can agree on bill,
  date, chamber, motion, totals and every member's vote (Nevada AB 525 on 2023-06-05, the 1st and the 2nd reprint; Ohio
  SB 163 and HB 308 in the 133rd; Utah HB 115 on 2026-02-24). A copy needs the legislature to list fewer roll calls than
  the source holds, or both rows to cite one roll call of the legislature.
- Each decision (`copy` or `real`) is a row of `backend/data/bill-history/roll-call-copies.tsv` with the page it was
  read from (`src/lib/openstates/rollCallCopies.ts`). The Open States planner never plans a listed copy; the merge takes
  a listed LegiScan copy out before pairing and deletes its rows, and deletes the stored rows of a listed Open States
  copy, each replaced by the same member's row on the roll call it copies (asserted, saved in the rollback file).
- An undecided group stops a write where it would double-count: the importer and the merge refuse `--apply` while
  Open States rows from several scrapes, or a LegiScan twin kept whole beside a paired one, are undecided. A roll call
  that lists no voter is never part of a group (2026-12-08, bill-history 4.x AZ): it writes no member vote, so it cannot
  count twice. Arizona's dump holds voice votes and committee tallies as 0-0 roll calls, some scraped days apart.
- **No database rule.** A unique index cannot tell a copy from the real pairs above, so it would refuse real roll calls.
- **An incomplete listing (`partial`, amended 2026-12-07).** A source can also hold one roll call twice with different
  totals: once whole and once with some members left out. Ohio's website vote page drops members who have since left,
  and Open States re-scraped it (135th: HB 269 Senate 2024-02-28 journal 32-0, website 30-0 without Johnson and Kunze;
  SB 211 Senate 2024-06-26 journal 30-1, website 27-1; HB 399 House 2024-06-26 journal 82-11, an early scrape and
  LegiScan 82-10). The copy test cannot see these (the totals differ). The witness is the **journal**, not the website:
  it lists one roll call there, with the full one's tally and members. The row's decision is `partial`; the planner
  checks the same bill, date, chamber and motion and that every member the partial names voted the same on the full one,
  which names more; then it is acted on as a copy. In the merge, the full roll call may pair with a LegiScan roll call
  of its bill, date and chamber that is itself incomplete (every member LegiScan names voted the same on it).
  - 🔴 A different total beside the passage vote is often a real vote: Ohio HB 187 (2023-10-11, 52-31, tabling an
    amendment) and SB 58 (2024-12-11, 62-29, an amendment) are listed `real` from the House Journal. Open States calls
    them "Passed", and the website lists only the passage vote.

### One bill under two bill objects (2026-12-08, task 75)

Open States can hold one bill as two bill objects of one session. Indiana 2024: a re-scrape on 2024-11-01 added each of
the session's 79 resolutions again under its short identifier ("SJ 19", "HC 2") beside the 2023-24 object ("SJR 19",
"HCR 2"). Both objects cite one page of the legislature, with the same title and sponsors, and iga.in.gov files SJR 19
as "SJ0019". Loaded as they were, each resolution was stored twice (586 cosponsor links twice), and five roll calls both
objects carry were stored twice (SJR 19 and SCR 17 Senate; HJR 3, SCR 7, SCR 10 House: 270 member votes). Four House
roll calls only the short object carries (HC 2–5, 2024-01-16: 272 member votes) are real.

- **A pair is decided from the legislature's page, never from the data alone,** and is a row of
  `backend/data/bill-history/bill-copies.tsv` (`src/lib/openstates/billCopies.ts`). A rule "two objects that cite one
  source page are one bill" was measured over every extract we load and refused: it also matches Mississippi (2,112
  groups: the source there is an author's page), ND 68/69 and NV 84 (a list page) and SD 2022 HJR 1 / HJR 5001.
- The planner plans only the kept bill, with its own fields (the long form: the convention of IN 2021–2026 and of
  LegiScan). Each roll call of the copy moves to the kept bill; one that is the same roll call as a kept one (same
  roll-call source page, date, chamber, motion, counts and every voter by name and person id) is left out; one that cites
  a kept roll call's page but differs stops the plan. A row stops the plan unless the extract holds one object of each
  identifier with the same title, source page and person sponsors, or when it names a bill the extract lacks.
  `roll-call-copies.tsv` could not express this: its copy key includes the bill.
- **Clean-up** (`scripts/bill-history/bill-copies-cleanup.ts`, rollback file, one transaction, the session read back
  against the plan before COMMIT): IN 2024, 79 bills (with 99 subject rows, 79 record classes, 15 subject tags), 586
  cosponsor links and 270 member votes deleted; 272 member votes moved to the kept bill. Nothing outside the bill tables
  names a bill id (inform.* scanned).

### LegiScan's second-year session repeats the first year (carry-over states; 2026-12-08, task 46)

Hawaii's LegiScan 2026 session (2245) lists each bill carried over from 2025 again, with its 2025 roll calls under new
ids: 1,227 roll calls dated 2025 (6,949 member votes). It is the LegiScan side of the carry-over rule the Open States
importer already applies (`CARRY_OVER_STATES`, Chris 2026-12-07). Decided overnight under Chris's blanket permission.

- **A repeat is decided from the data, unlike a copy above,** because the date settles it: a roll call dated the year
  before a session began is not a vote of that session. A member's vote is a repeat when the previous session holds
  THAT member's vote on a roll call of the same bill number, date, chamber and yea/nay totals, from either source
  (`src/lib/legiscan/carryOver.ts`). Question text is not compared: since task 45 the 2025 twin is mostly an Open
  States row. A member the earlier listing lacks keeps the row, so nothing is lost by construction.
- **Clean-up** (`scripts/bill-history/legiscan-carry-over-cleanup.ts`, rollback file, one transaction): 6,939 member
  votes on 1,225 roll calls. Two roll calls are kept (SB416 2025-02-10 and SB263 2025-01-28: LegiScan's 2026 listing
  has one member voting no where the 2025 listing has that member absent or voting yes). Settled 2026-12-08 (task 51)
  on the record (archive.org copies of the measure status page and the committee report's Record of Votes): Sen.
  Brenton Awa voted no on both, and on HB235 2025-04-01 JDC too. `CA_0597` corrects the three 2025 LegiScan roll calls
  (old values in its header); the two 2026 copies, now repeats under the rule, were then removed by the clean-up
  (10 member votes, rollback file).
- **The weekly job** leaves the same votes out (`importer.ts` `carryOverFilterFor`, reading the previous session by
  `session_id`), so the delete stays done. `ops.job_run_log` counts them as `carry_repeats_skipped`.
- **Other states:** none shows the pattern (2026-12-08). AZ, FL, IN, KY, MO, UT, VA read from the datasets on disk;
  CO, ID, MD, MS, OR, SD from the database: no 2026 roll call dated 2025 (with HI 2245 in the same query as the
  control: 1,227). FL and IN hold December 2025 interim-committee votes in their 2026 sessions; none matches a 2025
  roll call, and neither is a carry-over state.

### Dry run under this rule: the 8 sessions of task 35 item 2 (2026-12-07)

`openstates-merge.ts` dry runs. Member votes for people we hold. Work files: `.planning/research/bill-history/35-os/merge/`.

| LegiScan session | Today | LegiScan rows replaced | LegiScan rows kept | Open States written | After | Change | Held back (Open States votes) | Disagree |
|---|---|---|---|---|---|---|---|---|
| UT 2137 (2025) | 57,438 | 0 | 57,438 | 0 | 57,438 | 0 | 0 | 0 |
| UT 2214 (2026) | 59,339 | 39,421 | 19,918 | 75,287 | 95,205 | +35,866 | 316 roll calls (14,750) | 0 |
| NV 1981 (2023) | 21,598 | 17,937 | 3,661 | 29,945 | 33,606 | +12,008 | 1 (16) | 0 |
| NV 2144 (2025) | 22,621 | 22,620 | 1 | 38,574 | 38,575 | +15,954 | 1 (20) | 0 |
| OH 2033 | 30,292 | 27,834 | 2,458 | 79,831 | 82,289 | +51,997 | 51 (2,408) | 0 |
| ND 1848 | 118,684 | 102,636 | 16,048 | 107,414 | 123,462 | +4,778 | 82 (5,206) | 10 |
| ME 2013 | 73,503 | 69,957 | 3,546 | 74,519 | 78,065 | +4,562 | 18 (1,963) | 0 |
| ME 2181 | 140,129 | 121,281 | 18,848 | 128,385 | 147,233 | +7,104 | 0 | 0 |

UT 2137 stays `legiscan`: Open States holds no roll call for it, and the le.utah.gov loader (task 33) needs it.

### LegiScan supplement from disk (2026-12-08, task 91)

This applies § 3a's existing rule to the sessions Open States holds; it changes no policy. The Phase 4 sessions (2017
on) are Open States-held, and many of their roll calls carry no person id, totals only, or none at all. Where the
session's LegiScan dataset is on disk (`.planning/research/legiscan-cache/datasets/<ST>-<id>/`), LegiScan adds what Open
States lacks, from that folder: `scripts/bill-history/legiscan-supplement.ts` (also `openstates-merge.ts
--supplement-from-disk <datasets root>`), planner `src/lib/openstates/supplementFromDisk.ts`. **Add-only, every doubt
refuses, no swap.** No LegiScan API call and no counted download.

- **Roles reversed from the merge.** The session's stored rows of every source but LegiScan are fixed; the dataset's
  rows (the disk loader's plan: trusted `legiscan` id-map rows and `legiscan-session-person-routes.tsv` only,
  `legiscan-corrections.tsv` applied) are candidates. Pairing is the merge's own (`rollCallPairing.ts`, `mergeBillKey`,
  `lsChamber`, `--no-chamber` where LegiScan names none, as for NV and ME; Wisconsin too). Stored Open States rows give
  their chamber by the stored question's first word.
- **Roll calls**, the first rule that fits: `listed_copy` (roll-call-copies.tsv); `no_date`; `ls_twin` (an undecided
  LegiScan twin, as the weekly add-only mode); an **exact pair** keeps the Open States roll call and writes LegiScan rows
  only for members with no stored vote on it (a coarse difference is a disagreement: Open States wins, listed);
  `os_disagree` (disk-gaps run W5, 2026-12-08): an exact pair on which two or more members disagree gets no member added,
  because the pair may be the wrong one of a same-tally group (Texas 86th, SB 21 on 2019-04-09, Senate 20-11: 9 of the 15
  members Open States lists hold the opposite of LegiScan's "Read 3rd time", the values of another roll call that day);
  one member's difference stays a listed disagreement on a kept pair;
  `os_loose` (the merge's loose passes) and `os_near` (an unpaired stored roll call of the same bill within 3 days) refuse,
  because the merge would have held the Open States roll call back and here it is already stored; otherwise the roll call
  is written whole. A row the session already holds, and a carry-over repeat (Hawaii), is not written.
- **Stored totals unknown** (`--stored-totals-unknown`, opt-in; combined follow-ups run, 2026-12-08, task 9x KY). The
  Open States dump gives no counts for Kentucky 2020RS–2024RS and the 2021 and 2022 specials, so every stored roll call
  there is 0-0 although its members voted, and the exact pass can pair none of them. With the flag, such a roll call
  (`totalsUnknown`) is paired first on its members (`rollCallPairing.ts` `pairUnknownTotals`): same bill, date and chamber;
  no member held by both sides differs; LegiScan holds at least half its members; its yeas and nays fit inside LegiScan's
  totals; its members LegiScan does not hold fit among the members LegiScan's vote file lists with no trusted id; and the
  match is unique both ways in its same-day group (else `ambiguous`, refused — a refusal only delays a gain). The pair is
  then an exact pair for every rule above. Control: `overlap-check.ts --zero-os-totals` on KY 2026RS (Open States totals
  set to 0-0) reproduced 855 of the 886 exact pairs, none paired differently, 31 refused as ambiguous; swapping members
  between same-bill roll calls fails it, swapping across bills is refused. It also refused the 450 House roll calls on which
  the 2026RS dump files six senators of House members' surnames, which the exact pass had paired by totals.
  A same-day group the members cannot separate (two Senate votes minutes apart with the same members) is decided on the
  record in `data/bill-history/roll-call-pairs.tsv` (follow-ups run 2, 2026-12-09): the stored roll call's Open States
  `start_date` carries the record roll call's clock time, LegiScan's description its RCS#/RSN#. A listed pair is made only if
  it still passes every member check above, and `--apply` is refused while a listed pair of the session is not made.
- **Storage** is the merge's for a kept LegiScan vote: `source = 'legiscan'`, external_vote_id `legiscan-<roll_call_id>`,
  LegiScan's question, date, totals and result, on the session's bill row. On a paired roll call the members Open States
  holds keep their Open States rows and the members it lacks get LegiScan rows; one row per member, never two.
- **Bills** pair one to one on the cross-source key or the session is refused. A LegiScan bill with no stored twin is
  inserted (`source = 'legiscan'`, `legiscan-<bill_id>`, its LegiScan subjects, the disk loader's queue reason), as the
  merge inserts an Open States bill with no LegiScan twin. Wisconsin 2017: the dump stops at AB 872; LegiScan holds 417
  bills more (AB 873–1073 and the rest). Florida (disk-gaps run, 2026-12-08): LegiScan files a Senate committee's
  proposed bill that was never filed as an SB under the SB's number (`S7104` = SPB 7104 in 2019, `S7022` = SPB 7022 in 2018);
  where the session holds `SPB <n>` and no `SB <n>`, that LegiScan bill is refused (`spb_shadow`, listed), and the session is
  refused if it carries a roll call. Pennsylvania (disk-gaps run, 2026-12-08): LegiScan holds `HR2332` (2019-2020) with no
  history and the title and sponsors of HB 2332; a LegiScan-only bill with no history whose title is that of a paired bill of
  the same number is refused (`type_shadow`, listed). South Carolina (disk-gaps run, 2026-12-08): LegiScan holds `S1579`
  (2019-2020) with the summary and introduction date of S 1079 ("Suits and Sneakers Day", 2020-02-05); scstatehouse.gov holds
  no S 1579 that session. A LegiScan-only bill with the summary and introduction date of exactly one paired bill of the same
  type is refused (`summary_shadow`, listed). Tennessee (disk-gaps run, 2026-12-08): LegiScan's 110th dataset holds HB2728-HB2819,
  numbers the General Assembly's bill search does not know; 72 are refused by `summary_shadow`, and the 20 whose twin's summary
  was rewritten are listed in `legiscan-corrections.tsv` as kind `not_a_bill` (dropped from the dataset plan; refused if it carries a
  roll call).
  Virginia (disk-gaps run, 2026-12-08): LegiScan writes a joint resolution `HJR1`,
  Open States and LIS `HJ 1` (state alias; LegiScan never writes HJ/SJ, Open States never HJR/SJR). LegiScan's 2017 dataset
  carries 242 bills of the 2016 session (introduced 2015-2016, all 344 roll calls 2016); Virginia numbers a biennium's bills
  in one series, so they pair nothing. A LegiScan-only bill introduced before the row's first year and before the earliest
  paired bill's introduction (so not a prefiled bill of the session) is refused with its roll calls (`prior_session`, listed).
  Virginia's second-year datasets (2019, 2021, 2023, 2025) also repeat the first year's roll calls on carried bills under new
  ids (2019: 349 of 353 roll calls dated 2018); `--carry-over` refuses every LegiScan roll call dated before the row's first
  year (`prior_session`) and applies the carry-over member filter (`carryOver.ts`, keyed through the alias; its chamber word now
  reads LegiScan's "House:" as House) for such a run, without adding the state to `CARRY_OVER_STATES`. A null stored sponsor is filled and missing cosponsor links added
  (`planAddOnlySponsors`: a fill whose person is already a cosponsor is refused, listed); a different sponsor is kept.
- **Write:** one transaction per session, `ON CONFLICT DO NOTHING` with every statement's row count checked, read back by
  `session_id` before COMMIT and after. Never deletes, never updates anything but a NULL `sponsor_id`. The `--out` file,
  written first, lists every inserted row's id: the rollback is a keyed delete. `--apply` needs the crosswalk row
  `openstates+legiscan` naming the LegiScan session (the state's PR sets it) and an Open States session row. Refused: a
  session the weekly job owns (a `legiscan_dataset_state` row, or one of its two newest regular sessions in the saved list),
  a folder whose hash differs from the saved list, a dataset whose years differ from the crosswalk row (a special's may lie
  inside them: PA 2023-2024S1 is LegiScan 2045, 2023-2023, while the row keeps the dump's 2023-2024; `datasetYearsFit`). A
  regular LegiScan dataset one year longer than a one-year row fits only when every roll call in it falls in the row's
  year: Texas meets in odd years, so LegiScan's 86th is 2019-2020 (all 7,257 roll calls 2019) while the dump's row is 2019
  (disk-gaps run W5, 2026-12-08).
- **After a supplement** the session row is still Open States' (`openstates:<identifier>`), unlike a merged one. The Open
  States importer skips it (held by `openstates+legiscan`). `openstates-merge.ts --add-only` refuses it: "the original
  LegiScan rows" are the dataset itself, so the add-only for people linked later is a **re-run of the supplement**, which
  writes only rows the session does not hold (`held`) and refuses `--apply` while it holds LegiScan rows the dataset plan
  does not name. The weekly add-only planner, should it ever pick such a session, refuses every roll call on an Open States
  bill row (`bill_not_held`) and every held one (test in `supplementFromDisk.test.ts`); the tool refuses the weekly job's
  sessions anyway. ⚠ `openstates-import.ts --sessions before-legiscan` counts an `openstates+legiscan` row as LegiScan-held,
  so after a 2017 supplement it selects no session of that state from 2017 on: name sessions explicitly.
- **Control (UT 2026, the § 3a-merged session; dataset on disk = the loaded hash).** Its 21,370 stored LegiScan rows are
  hidden and planned back from the dataset: of the 20,349 rows of people with a trusted id on roll calls no stricter rule
  refuses, **20,349 planned back exactly** (roll call, member, bill, position, date, totals, question), 0 extra. Left out
  of the comparison, by rule: 858 rows of 3 people linked only by `name` id-map rows (never candidates here) and 163 rows on
  14 roll calls `ls_twin` refuses (the merge kept those twins whole). With `os_holds` off: 87,107 extra rows. The merged
  session cannot exercise `os_near`, `os_loose` or the members-missing path (the merge held those Open States roll calls
  back; no UT 2026 member was missing), so three tampers do (`--control-tamper`): 200 written-whole roll calls given a
  stored Open States roll call a day later with other totals → 200 `os_near`; with the same totals → 200 `os_loose`; one
  Open States member vote hidden on 200 paired roll calls → exactly those 200 LegiScan rows added; nothing else moves.
  Each fails with its rule off (`os_near` off: 200 written; `os_loose` off: 200 fall to `os_near`; `members_missing` off:
  0 of 200 added).
- **Dry runs** (2026-12-08, nothing written; the state workers apply):

  | Session | LegiScan | Bills paired / new | Roll calls written whole / paired / refused | Member votes added | Sponsor fills (refused) / cosponsor links | People skipped (votes) |
  |---|---|---|---|---|---|---|
  | GA 2017_18 (no person id in the dump) | 1404 | 4,562 / 0 | 2,026 / 0 / 0 | 96,216 | 260 (1,285) / 980 | 150 (141,892) |
  | WI 2017 (bills only), `--no-chamber` | 1432 | 1,819 / 417 | 537 / 0 / 0 | 15,200 | 188 (460) / 7,683 + new bills' own | 85 (23,471) |

  Neither session holds an Open States vote, so nothing pairs and nothing is refused; the skipped people (no trusted
  `legiscan` id; our seat history pairs none of them) are the larger gap and a lead for reviewed id-map migrations, never a
  link. Georgia's refused fills: Open States lists the LegiScan lead as a cosponsor there.

## 4. The `source` values

| Value | Written on | Meaning |
|---|---|---|
| `openstates` | sessions, bills, votes | loaded from the Open States bulk dump |
| `<st>-legislature` (`wa-legislature`, `ut-legislature`) | votes only | read from the legislature's own site (Task 5.x), for roll calls the session's holder lacks (Task 5.b) |

- `<st>` is the lowercase two-letter state code, the same form as the state member id types in
  ADR 0009 (`mn-lrl`, `ga-member`).
- A `<st>-legislature` roll call attaches to the bill of the source that holds the session. Its
  `external_vote_id` is the legislature's own vote address, prefixed `<st>-legislature:`.

### Loading a legislature's roll calls (amended 2026-12-05, task 5.b)

The reader (`fetch-legislature-rollcalls.ts`) writes a supplement per session; the loader is
`scripts/bill-history/legislature-import.ts` (`src/lib/openstates/legislatureHistory.ts`).

- **A legislature never holds a session.** Each session has one holder in `session-crosswalk.tsv` (`openstates` or
  `legiscan`), loaded first by its own importer. Each supplement roll call is paired with the holder's roll calls
  (bill, date, chamber, tally: `rollCallPairing.ts`, the overlap check's passes). A paired roll call is compared and
  never written; the holder's row stays the stored row. A roll call the holder lacks is written as
  `<st>-legislature` votes on the holder's bill: a **fill**. No session row, bill or cosponsor is ever written, and a
  supplement bill the holder does not have exactly once is refused and listed. This keeps "one copy of each roll
  call" (§ 3) while letting the official record add what the holder lacks.
- **The gate (Chris, 2026-12-05): every load is checked against a second source, and any disagreement stops that
  session's load** until the legislature's own page settles it. It stops on: a member voting differently on a paired
  roll call; a member one side lists and the other lacks when both sides know that person; a pair found only by
  "totals differ"; a fill within 3 days of an unpaired holder roll call of the same bill and chamber (a possible
  second copy). A settled value is recorded in `backend/data/bill-history/legislature-settled.tsv` (roll call,
  member, both values, the official value, the page, the date read). The official value being the supplement's lets
  the session go on (a LegiScan value loaded from disk is then corrected in `legiscan-corrections.tsv`); its being the
  holder's means our reader is wrong, and the session stays stopped until the reader is fixed. An unused settled row
  stops the gate too.
- **The second source, in this order (Chris, 2026-12-05):** (1) the state's own structured data, read by machine
  (Utah's per-bill data file, South Dakota's `/api/`, California's PUBINFO, Mississippi's history XML); (2) the
  state's own pages or PDFs, through our readers; (3) LegiScan only where neither exists, each disagreement settled
  on the official page by hand. In practice: Utah's data file holds tallies only, so its member-level check is the
  holder's LegiScan rows; Massachusetts publishes no member votes in structured form, so its member-level check is
  the LegiScan dataset on disk. Both official documents of each roll call (the bill's vote list and the roll call's
  own page) must already agree on the tally before the reader keeps it (Task 5.x).
- **A roll call no second source holds at member level** loads when the two official documents agree on its tally,
  and the run lists it (Chris, 2026-12-05).
- **People never link by name.** `convert.py --labels-only` writes, beside each supplement, how each printed label
  is linked to an Open States person, with the supplement's and `name_overrides.json`'s sha256 (a stale file is
  refused). The loader accepts only: a hand-checked override; Open States' own link of the label in that session
  (`dump_link`); the roster rule (family name and initial fit exactly one roster member); and (Chris, 2026-12-06) a
  `bridge`, Open States' link of the same label in the sessions either side, only when the roster rule on its own
  names the same person (Utah 2025: the dump holds no votes, so every label is a bridge; 101 of 104 also pass the
  roster rule, the other 3 are overrides). `dump_link`, roster and bridge links also need a membership seating the
  person in that chamber during the session. No label is accepted when
  another label of the session and chamber gives the same person. Then the Open States id goes through a trusted
  `openstates` row of the id map (§ 5). Every other label is skipped and counted.
- ⚠ **The gate is not the person check.** Both sides reach a politician by different ids, so a wrong link shows
  whenever the two people ever voted differently on a paired roll call, but not between two members who voted
  alike every time. The run reports, per label, whether a wrong link could have shown.
- Re-runs upsert on the table's unique key, and the writer's `DO UPDATE` carries `WHERE source =
  '<st>-legislature'`. `--apply` writes one session in one transaction and reads it back before COMMIT and after:
  `<st>-legislature` rows and roll calls equal the plan, every other source's rows and the session's bills are
  unchanged, and no `<st>-legislature` row of the session is outside the plan (such a row is refused, not deleted).
  The holder importers' read-backs count their own rows and accept a legislature's fill beside them.
- **Texas Senate Journal (follow-ups run 2, 2026-12-09; Chris's decision 4).** The 85th Regular Session's Senate votes come
  from the Senate Journal itself (`scripts/bill-history/tx-senate-journal.ts`, parser `src/lib/openstates/txSenateJournal.ts`):
  no source we trust holds them (the Open States dump holds the session empty; LegiScan files about a quarter of its Senate
  record votes under another bill). The journal prints the ayes only on a divided vote; otherwise the ayes are **inferred**:
  the session's roster less the named nays, absentees (Absent, Absent-excused) and present-not-voting (Chris: inferred ayes
  count as votes). Every vote, printed or inferred, must give exactly the journal's printed tally, or it is refused and
  listed; "(Same as previous roll call)" copies the page's previous record vote only when the tallies agree; a viva voce
  vote is not a record vote. A vote's bill is the one bill named in its own context or its section heading; several
  bills, none, or a disagreement are refused, never guessed. Labels reach a person through a hand-checked map
  (`data/bill-history/tx-senate-labels.tsv`: the Legislative Reference Library's member record for the seat, the one Open
  States senator of that district), then the trusted id map as everywhere. A roll call's address is the journal page plus
  its order on the page (`…/85RSJ04-18-F.HTM#rv3`); its date is the sitting's (the page title), so a vote after midnight
  keeps the day the sitting began. Second source: LegiScan's 512 roll calls the journal already confirms (tally and nays on
  the right bill, no unsettled look-alike group) paired 511, and all 6,891 member positions both sides link agreed.
- **Seats (2026-12-09).** A holder roll call of unknown chamber whose yeas and nays exceed the supplement chamber's seats
  (`CHAMBER_SEATS`, Texas only so far) is not a possible copy: the 85th Regular's LegiScan House questions name no chamber,
  and without this every House vote near a Senate Journal vote on the same bill stopped the gate (92 of 2,539).
- **Alaska House and Senate Journals (follow-ups run 2, 2026-12-09; Chris's ruling on 9x AK 34 item B).** In the 34th
  Legislature (2025-2026, LegiScan 2171, LegiScan-held) LegiScan holds as many roll calls per bill and day as the Journal, but
  some slots repeat a neighbouring vote, so the vote that belongs there is missing. Those roll calls come from the Journal
  (`scripts/bill-history/ak-journal.ts`, parser `src/lib/openstates/akJournal.ts`) as `ak-legislature` fills. The reader reads
  saved Journal windows (the bill's part of one day), asserts every member list against its printed total, and reads a name
  only as the one label of `data/bill-history/ak-journal-labels.tsv` seated in that chamber that day (seat dates; Rep. Frier
  was printed "Burke" in 2025; plain "Nelson" is David Nelson until Garret Nelson's oath on 2025-12-30). Two rules the gate
  needed: (1) party-line amendment votes share tally and members, so for Alaska the pairing ranks a holder roll call with the
  same caption first (`CAPTION_KEY_STATES`; without it a fill would carry the twin amendment's caption); (2) a roll call whose
  caption names no bill (a motion to adjourn LegiScan files under a bill) is `pairOnly`: paired and compared, never filled.
  Every LegiScan holder roll call within 3 days of a fill was read on the Journal too, so the near check pairs it.
- The values already in use stay as they are: `legiscan`, `house-clerk`, `voteview` and others. No
  CHECK constraint lists the values. Code that filters by source names the values it reads.

## 5. Member matching

- Votes, the primary sponsor (`legislative_bills.sponsor_id`) and cosponsors attach to a politician
  **only through an `openstates` row in `essentials.legislative_politician_id_map` with a trusted
  `match_method`** (`seat`, `id_crosswalk`, `manual`), read through `loadMemberIds()`
  (`backend/src/lib/memberIds.ts`). The weekly `member-ids` step fills the map. ADR 0009 is the rule.
- **Never by name.** The surname matching inside `convert.py` is for the disk folders only. The
  database importers do not use it, with one bounded exception (task 5.b, § 4 "Loading a legislature's roll
  calls"): a legislature's printed label may reach an Open States person through a hand-checked override, Open
  States' own link, the roster rule, or a bridge the roster rule confirms, each with a seating membership and no
  other label giving that person. A second bounded exception: a dump vote with no person id, through the
  legislature's own member list (below). From the
  Open States id on, the trusted id map is the only link, as for every other row.
- **A vote with no person id (amended 2026-12-07, Chris Andrews).** Open States' dump vote that carries a printed
  label and no person id is read as tied to a person only through the legislature's own machine-readable member
  list for that session (South Dakota: `sdlegislature.gov/api/SessionMembers/Session/<id>`). Any legislature whose
  per-session list prints the same label its roll calls print may use it; a state is added by naming its list in
  `convert.py`. The rules live in `convert.py --override-routes`, which writes each such row with `by:
  "official_list"`; the importer applies them as it applies `name_overrides.json` (no rule is copied into the
  importer). A row is linked only when all of these hold:
  1. **One list row.** The label equals the printed label (`UniqueName`) of exactly one row of the list, in the
     roll call's chamber when the chamber is known (when it is not, as for South Dakota's 2018 committee votes, in
     the whole list). When no row prints the label and the label reads `Surname (First)` (Open States adds a first
     name the list leaves out: `Otten (Ernie)` for the list's `Otten`), the row is found by last name and first
     name, letters only, exactly one row in the chamber. The routes file records which of the two matched.
  2. **One Open States person.** That row's first and last name (letters only) fit exactly one Open States person,
     and the row's district is one Open States gives that person in some membership. The chamber comes from the
     list, not from Open States' memberships (wrong for South Dakota: openstates/people#4346). Two Open States
     records for one member (South Dakota holds eight such pairs) fit twice and are refused; a hand-checked
     `name_overrides.json` entry may still settle them.
  3. **No shared person.** No other label of the session gives the same person by this rule.
  4. **Hand-checked entries first.** A row `name_overrides.json` already moves keeps that entry's person; the list
     never overrides it. A disagreement between the two is printed.
  5. **The same bytes.** The routes file records each list's address, path and sha256; the importer re-reads the
     file and refuses the routes when a list is missing or its bytes changed.
  6. **Votes only.** Sponsorships with no person id are not linked this way.
- **Colorado, Hawaii, Minnesota: a list that prints no label (extended 2026-12-08, task 43; decided overnight under
  Chris's blanket permission, for his review).** These legislatures' roll calls print a family name, with initials
  when two members share it (`McCluskie`, `Valdez A.`; `Fevella.`, `K. Rhoads`, `Lee, C.`; `Olson`, `Johnson, C.`),
  and their member lists print full names. The list is the one the record reader (`stateRollCallEvidence.ts`)
  already reads for the session: Colorado `leg.colorado.gov/legislators?sess=<session>` (one list for both chambers;
  its titles are the members' present ones, so it is read whole), Hawaii
  `data.capitol.hawaii.gov/legislature/legislators.aspx?chamber=<H|S>&year=<year>`, Minnesota's Legislative Reference
  Library list per Legislature and chamber. Rules 2 and 4–6 stand. Rules 1 and 3 read instead:
  1. **One list row.** The label, less spaces and the sentence's period Hawaii's text leaves on a name (`Fevella.`),
     is a family name with any initials printed before or after it. The family name (letters only) and every
     initial fit exactly one row, in the roll call's chamber (the whole list in Colorado, or when the chamber is
     unknown). A family name two rows share, with no initial to tell them apart, links no one. A cut (`Fevell`,
     `McDermot`) or joined (`J.Keohokalole`) label fits no row and links no one; only a hand-checked
     `name_overrides.json` entry, with its evidence, moves it. The routes file records `surname` or
     `surname_initials`, and names every list of the session (one per chamber) by its bytes.
  2. (as above) For Minnesota the row's district is the one its service line gives for that Legislature.
  3. **No shared person.** No label of another family name gives the same person in the session (`Rhoads` and
     `K. Rhoads` are one member printed two ways).

  Never by name across sessions or chambers; a member we do not hold is still skipped. The record check for these
  states: the legislature's floor votes for a sample of each session's bills (the bills whose roll calls carry the
  most links, plus a random set), each paired with the one dump roll call of the same bill, day, chamber and Yea/Nay
  totals; every linked vote on a paired roll call must stand under the same vote in the record, whose names reach a
  person through the labels file's full-name rule, not through this one (two Open States records the id map gives
  one politician count as one person). § 4's gate cannot be used here: it accepts no full-name (`ms_rule`) label, so
  it compares nothing. A trade of two linked people on one paired roll call must stop the check, and a member list
  of another session or year must stop `--override-routes`. Hawaii's links are almost all on committee votes, which
  no record prints by full name, so no roll call pairs there; Hawaii is checked instead against Open States' own
  links of the same label, chamber and session (`check_official_list_own_links.py`: its linker does not use the
  list), where it holds them, and the cross-session print for the rest. A trade of two labels' people must stop it.
- **Oregon: a list that prints the full name (added 2026-12-08, 4x OR follow-ups item 2; decided under Chris's blanket
  permission, for his review).** The dump prints the Oregon voters it left without a person id by their full name
  (`Kate Lieber`, `Sara Gelser Blouin`; 2021 Regular Session 21,964 votes). The list is the Legislature's Open Data
  Service, `Legislators?$filter=SessionKey eq '<key>'` (FirstName, LastName, Chamber, DistrictNumber), the one the record
  reader (`stateRollCallEvidence.ts`) already reads. Rules 2 and 3–6 stand (as for CO/HI/MN: one Open States person by
  names and district, no shared person, hand-checked entries first, same bytes, votes only). Rule 1 reads instead:
  1. **One list row.** The label, letters only, is exactly one row's `FirstName LastName`, in the roll call's chamber
     (the whole list for a roll call filed under the whole legislature: 2017, 2018, joint committees). The routes file
     records `full_name`. A code label (`Rep Leif`, `Sen Winters`) fits no row and links no one. The list gives a
     member's name of today and holds only the members seated at the session's end, so a renamed member, or one who left
     during the session, fits no row and stays unlinked.

  Record check (`check_official_list_links.py`, OLIS floor votes for 20 + 10 + 10 sampled bills fetched into a scratch
  work folder): 2021 Regular Session 366 linked votes, 2023R1 18, 2024R1 106, 2022R1 2, all agree; the swap control
  stops 2021 and 2024R1 (2023R1: too few people on a paired roll call to swap). 2017 pairs nothing (its roll calls are
  filed under the whole legislature, which the check cannot pair); every 2017 and 2022R1 link is a person we do not hold.
  A 2023R1 list read for 2021R1 stops `--override-routes`. Open States' own links compare nothing in Oregon (it never
  links these labels), so that check was not used.
- **North Dakota: the CO/HI/MN form (added 2026-12-09, 4x ND follow-ups item 3; decided under Chris's blanket permission,
  for his review).** The 65th Assembly's (2017) dump votes with no person id (27,683) carry the journal's family name, with
  an initial where two members of a chamber share it (`Anderson, B.`, `Nelson, J.`, `Klein`). The list is the Assembly's
  member list by district, `ndlegis.gov/assembly/65-2017/regular/members/members-by-district` (one page, both chambers:
  `Representative` / `Senator`, full name, district), the one the record reader (`stateRollCallEvidence.ts`) already reads.
  Rules 1–6 as for CO/HI/MN, in the roll call's chamber. The family name is the full name's last word (a suffix dropped),
  so a two-word family name (`Shannon Roers Jones`) fits no label; a list whose title names another Assembly stops
  `--override-routes`. Record check (`check_official_list_links.py` against the supplement's 39 journal roll calls of the
  65th): 456 linked votes compared, all agree; trading two linked people on one roll call stops it. Linked 19,764 votes of
  23 people, 10,366 of them for the 12 we hold. Labels left: `Becker, Rich S.` / `Becker, Rick C.` (a given name, not an
  initial), `Speaker Bellew`, `Schreiber- Beck`, one garbled label (4 votes), and `Hatlestad`, `Davison`, `Keiser`,
  `Trottier`, `Roers`, `Johnson, M.`, whose member has two Open States records (rule 2 refuses them; a hand-checked `name_overrides.json`
  entry may settle them).
- **Idaho: the CO/HI/MN form, both chambers' lists read whole, from archived copies (added 2026-12-09, 4x ID follow-ups
  item 4; decided under Chris's blanket permission, for his review).** The dump's Idaho votes with no person id (2017–2024)
  carry the journal's family name (`Anthon`, `Den Hartog`, `Harris`, `Mr. Speaker`). The list is the Legislature's House and
  Senate membership pages (`legislature.idaho.gov/house/membership/`, `/senate/membership/`): a card per member with the name
  (parts two spaces apart: `Lori  Den Hartog`), the chamber's e-mail address, `District 14` linked as `?yr=<year>`, and a
  representative's `House Seat A` (Open States' post `14A`). The site serves only the current year, so the list is the
  Wayback Machine's raw (`id_`) capture of each page during that year's session; `convert.py` names the captures
  (`ID_CAPTURES`) and the routes file records their bytes. Rules 2 and 4–6 as for CO/HI/MN; rule 1 reads the year's two lists
  **whole**, as Colorado's, because the dump files many Idaho roll calls under the wrong chamber (2021: Sen. Kevin Cook's
  votes on "lower" roll calls), so a family name a representative and a senator share (`Harris`) links no one. A page of
  another year, of the other chamber (e-mail domain), or a House card with no seat stops `--override-routes`. Special
  sessions (2020spcl, 2022spcl) get no list. Open States never links these labels in the same session, so neither the record
  check nor the own-links check compares anything (the latter prints only "no own link"); the record pages print the same
  family names. Checks used instead: the cross-session print (four labels, each another member of another year: `Bayer`
  Clifford 2017–18 / Regina later, `Davis`, `Hill` Brent 2017–20 / Ted 2023); and a term check — every linked vote falls in an
  Open States membership of the linked person (29,406 of 29,831; the 425 outside are Sue Chew 2024 and one Regina Bayer vote,
  people we do not hold, so nothing is written for them); moving 2023 `Hill`'s 406 votes to Brent Hill stops it. Linked
  29,831 votes; 17,135 of them for 27 people we hold.
- **Tennessee: a list per assembly and chamber, and the Speaker's label (added 2026-12-09, 4x TN follow-ups item 2; decided
  under Chris's blanket permission, for his review).** The dump prints the Tennessee voters it left without a person id as
  the journals print them: a family name, with the first initial when two members of the chamber share it (`Sexton C`,
  `Hill T.`, `Johnson G`), and the presiding officer as `Mr. Speaker Sexton C`, `Madame Speaker Harwell`, `Mr. Speaker
  McNally` (110th-112th and their specials: about 230,000 votes). The lists are the General Assembly's own, per chamber:
  `capitol.tn.gov/{house,senate}/archives/<GA>GA/members/index.html` for the 110th-112th and
  `wapp.capitol.tn.gov/apps/LegislatorInfo/Directory?chamber=<H|S>&ga=113` for the 113th ("Family, Given", district, the
  Speaker marked in the name: `Sexton, Cameron Speaker`, `McNally, Lt. Gov. Randy`). A special session reads its assembly's
  lists. Rules 1-6 as for CO/HI/MN, plus: a `Mr./Madam(e) Speaker <family name>` label is read as that family name, and when
  two rows of the chamber share it the row the list marks Speaker is taken (`speaker`); a vacancy row is skipped; the 113th
  directory lists the Lieutenant Governor with no district, so his row links no one. The lists are taken at the assembly's
  end: a member who left during it fits no row. Record check (`followups/tn/tools/check_tn_routes.py`): every linked vote
  on a roll call the LegiScan supplement paired (110: 40,521; 111: 34,430; 112: 30,805) has LegiScan's own member, reached
  through LegiScan's people id and the trusted id map, as the same politician, 0 of another politician of the family
  name, 0 positions differ; a swap of two people of one family name stops it (thousands of disagreements). Every linked vote
  of a held person inside the session's years falls in that person's Open States membership of the chamber. No person is
  linked twice on a roll call. 🔴 **On a session with a LegiScan supplement these links are the members the supplement
  already added** (it filled exactly the votes Open States left without a person id on paired roll calls), so
  `openstates-import.ts --only-people` leaves out a named person's planned vote when the session holds a LegiScan row of
  that person on the same bill and day (`dropVotesLegiScanHolds`, onlyPeoplePlan.ts; a vote already stored as an Open
  States row is kept). Two roll calls of one bill and day both go: a refusal only delays a gain. **Within 3 days, not the
  same day (amended 2026-12-10, 9x TX Birdwell):** one vote can carry two dates (Texas 87R HB 558: LegiScan dates the
  Senate's third reading 2021-05-25, Open States 2021-05-26; the supplement refused that pair as `os_loose`, so a same-day
  key let a newly linked senator's Open States vote through as a second row). The window is the supplement's own `os_near`
  window (`NEAR_DAYS`).
- **Utah: the CO/HI/MN form, one list a year for both chambers, and the seat when a nickname hides the name (added
  2026-12-10, 4x UT no-person-id follow-up; decided under Chris's blanket permission, for his review; Chris 2026-12-10: the
  Legislature's own pages before any LegiScan route).** The dump gives no person id to any Utah voter of 2017–2020 (about
  395,000 votes) and to some of 2021–2024, and prints each as the roll calls print them: a family name and initials
  (`Kennedy, M.`, `Buxton, D. G.`, `Maloy, A.C.`, `Strong M.A.`, `Kyle, J`), once with a given name (`King, Brian S.`). The
  list is the Legislature's "Legislators By Year" page, `le.utah.gov/asp/roster/roster.asp?year=<year>` (robots.txt allows
  it; read at its 10-second crawl delay): both chambers, "Family, Given M.", Representative / Senator, district. It holds
  everyone who sat that year, a mid-year successor beside the member they replaced, except members seated late in the
  year (2018S2 `Judkins, M.`, 2019S1 `Christiansen, S.`: they fit no row and link no one); 2018's "Citizen Initiative"
  row (District 99) is no member and is skipped. A session reads its year's list. Rules 3–6 as for CO/HI/MN. Rule 1: the
  family name and every initial fit exactly one row, in the roll call's chamber for a floor vote (its address says
  `house=H|S`) and in the **whole list for a committee vote** (`mtgvotes.jsp`: the dump files it under the bill's chamber,
  not the committee's); `Kyle, J` is read as `Kyle, J.`; `King, Brian S.` fits the row whose family name and first given
  name are those (`surname_given`). Rule 2 as for CO/HI/MN, the given name after an initial counting as a given name
  (`Maloy, A. Cory`), plus: **when no Open States person fits by name**, because Open States stores the name a member goes
  by (`Mike Kennedy` for `Kennedy, Michael S.`, `Gregg Buxton` for `Buxton, David G.`, `Jay Cobb` for `Cobb, James F.`),
  the row's seat decides — exactly one Open States person of the family name has a membership in the row's chamber and
  district during the list's year, and that person's given name starts with an initial of the row's given names (routes
  record `person_by: "seat"`). Two Open States records for one member still refuse (`Owens, D.`, `Coleman, K.`: a
  hand-checked `name_overrides.json` entry may settle them). Checks (no record pairs by person: the floor-vote pages,
  `svotes.jsp`, are disallowed by robots.txt): Open States' own link of the same label and chamber in any other session,
  by politician — 311,578 linked votes agree, 0 differ, 115,686 have no other link; trading two labels' people stops it;
  a term check (every linked vote of a person we hold falls in an Open States membership; the 5,598 outside are three
  people we do not hold); no person twice on a roll call; and a sample of 25 committee pages (`mtgvotes.jsp`, allowed),
  whose names and positions equal the dump's and whose committee's chamber is the linked person's. Linked 427,264 votes
  of 171 people, about 192,000 of them for the 80 we hold.
- **Kansas: South Dakota's printed-label rule, from archived member pages, and the seat for the person (added 2026-12-10,
  bill-history follow-ups run 4, 9x KS member list; decided under Chris's blanket permission, for his review).** The dump
  leaves some Kansas voters of 2017-2018 … 2021S1 with no person id (25,574 votes) and prints each as the Legislature's
  member list prints the member: the family name (`Thompson`, `Ryckman`), with an initial where two members of a chamber
  share it (`Smith, A.`), once a short form (`Lee` for Rep. Lee-Hahn). Where the printed label carried an initial, the dump
  kept only the initial (`A.`, `W.`, `V.`: 7,519 votes); such a label fits no row and links no one. Measured: a bare
  initial follows a no-id family name in voter order 1,054 times, always an alphabetical neighbour (`Ryckman` then `A.`
  for Smith, `Carlson` then `B.` for Carpenter), never the same member split in two. The list is the biennium's members
  page, `kslegislature.org/<li>/<biennium>/members/`: both chambers, each member printed `Rep. <label>` / `Sen. <label>`
  and linked to the member's page `…/members/<rep|sen>_<family words>_<given>_<n>/`; no district. The host no longer
  serves past bienniums (kslegislature.gov answers 404), and the newer captures load the names from a data file the
  Wayback Machine holds only for 2017-2018, so the list is the Wayback Machine's raw (`id_`) capture of the page taken
  just after each biennium (`KS_CAPTURES`: 2019-01-18, 2021-01-17, 2023-01-17); it holds the members seated at the
  biennium's end, so a member who left during it fits no row (`Estes` on the 2021 Senate's roll calls before Ron Ryckman
  took the seat). A special session reads its biennium's list. Rules 3–6 as for South Dakota. Rule 1: the label is one
  row's printed label, in the roll call's chamber, and in the **whole list** for a roll call filed under the whole
  legislature (all of 2017-2018), so `Kelly` (Rep. Jim and Sen. Laura) links no one there. Rule 2, the list printing no
  district: the row's family name (the page address's family words, a suffix dropped: `ryckman_jr`) and given name fit
  exactly one Open States person **who holds a seat in the row's chamber during the session**; when no person fits by
  name (`kenneth` Collins, `ronald` Ryckman, `suzi` Carlson for Open States' `Ken`, `Ron`, `Suzan`), exactly one person
  of the family name with such a seat whose given name starts with the row's initial (routes record `person_by:
  "seat"`). Two Open States records for one member refuse. A page of another biennium, a `Rep.` printed on a senator's
  page, or an address of another form stops `--override-routes`. Left unlinked: `Owens` (Open States holds no House seat
  for Stephen Owens), `Highberger` (Open States' `Boog`, the list's `dennis`), `Sutton`, `Weber`, `Wolfe` (Wolfe Moore),
  `Clifford`. Checks: the Legislature's own vote page for RECORD_PAGES sampled roll calls (per session and chamber the two
  with the most links and two at random), which links every voter to the same member page as the list: RECORD_VOTES
  linked votes compared, all stand in the dump's group; trading two labels' people, and flipping one vote, each stop it.
  A term check (every linked vote falls in a seat of the person in the roll call's chamber) and a twice check (no person
  twice on a roll call) find nothing. Open States' own link of the same label and chamber in other sessions: 27 labels
  agree; 11 differ, each a namesake of another term (`Esau` Keith 2017-2018 / Charlotte later; `Thompson` Kent in the
  House, and Rep. Mike Thompson of 2023-2026, whom Open States also gives the 2025-2026 Senate's `Thompson`) or Open
  States' own slip (2021S1's Senate `Ryckman` linked to the House Speaker). Linked 13,172 votes of 28 people, 3,347 of them
  for the 10 we hold.
- **California: a list that prints the label (added 2026-12-08, bill-history 4.x CA; decided overnight under Chris's
  blanket permission, for his review).** The Legislature's PUBINFO download holds LEGISLATOR_TBL: each member of a
  two-year session by the label its roll calls print (`author_name`: `Fong`, `Gonzalez Fletcher`), with first and last
  name, house (A / S) and district (AD51 / SD32). `ca_pubinfo.py` keeps it as `pubinfo:<first year>/legislators.json`,
  the document the record reader already reads. Rules 1–6 apply as written for South Dakota (label, one Open States
  person by names and district, no shared person, hand-checked entries first, same bytes, votes only). A row that names
  no one is a vacancy and is skipped; any other unreadable row, or a row of another session, stops `--override-routes`;
  a special session uses its two-year session's list. ⚠ The list is a snapshot of each seat's label: in 2021-2022
  `Weber` is Shirley Weber, and her successor Akilah Weber is `Akilah Weber`; the dump's `Weber` votes all fall before
  Shirley Weber left (2021-01-28). So the record check also reads each linked vote's date against the person's Open
  States term in that chamber. Record check (every link to a person we hold, not a sample; 2017–2022 and the specials,
  46,192 votes): each dump roll call paired with the one PUBINFO roll call of the same bill, Pacific day, chamber and
  Aye/No totals (45,857 votes paired; 83 on roll calls that pair with none or several; 252 in special sessions, whose
  bills PUBINFO files elsewhere); every paired vote has the record's value for the label, and the record's member
  (first and last name) is the name our own politician row gives the person the link reaches. A member swap on one
  roll call stopped it (2 votes), and so did one flipped value (1). Term dates: every linked vote of a person we hold
  falls in that person's term; the only votes outside were of two people we do not hold, whose earlier Assembly
  service Open States lacks (Brian Dahle, Lorena Gonzalez).
- **Controls for these links (ruled 2026-12-07).** Each `--override-routes` run prints, per linked label, Open
  States' own link of the same label in other sessions; a difference is printed for a person to read, not refused
  (South Dakota's "Nelson" is Stace Nelson in 2017–2019 and Kameron or Lauren Nelson later: the list is right, a
  bridge would not be). Before a session's `--apply`: the unit tests for every refusal above, watched failing first;
  the legislature's own per-member floor votes for the session (the floor-vote supplement) run through the gate of
  § 4 with these links, with a member-swap tamper that must stop it; and a dry run per session.
- **A record follows the official** (Chris, 2026-12-05). A former legislator who now holds another
  elected office we track (a statewide office, Congress, a county or city seat) is held: give them a
  trusted `openstates` id and, for a LegiScan session, a trusted `legiscan` id, and load their rows. A
  seat match is impossible for them (they no longer hold the seat), so the id is `manual`: its `source`
  names an official page that states the legislative service, read on a date (ADR 0009). A name match is
  only a lead: in WA, 3 of 13 name matches were other people. First done for WA in `CA_0495` (Hobbs,
  Kuderer, Rolfes, Pellicciotti, Randall, Baumgartner), loaded with `openstates-import.ts --only-people`
  and `legiscan-member-fill.ts`.
- **A person we do not hold is skipped** (Chris, 2026-12-04). No vote or cosponsor row is written for
  them, with or without a printed name. This includes:
  - a former member with no politician row;
  - a person whose Open States id is only in a `name` row of the map;
  - a vote Open States left without a person id (about 5.2M member votes from 2009 on), unless the
    legislature's member list links it (above).

  The bill itself is still stored. A primary sponsor we do not hold leaves `sponsor_id` null.
- **A dump link to the right name in the wrong chamber** (task 71, 2026-12-08). Open States' HI 2025 dump splits
  "Lee, C." into "Lee" + "C." and ties "Lee" to Rep. Mike Lee on 771 Senate committee roll calls (and "Lee, M." to Sen.
  Chris Lee on one House roll call). Fixed by reviewed rows of `backend/data/bill-history/chamber-person-fixes.tsv`
  (`src/lib/openstates/chamberPersonFixes.ts`): a member vote of one session, on one chamber's roll calls, tied to
  `from_person` is planned under `to_person`, with the legislature's record cited. `planOpenStatesImport` applies it, so
  `openstates-import.ts` and `openstates-merge.ts` both do; a row that moves nothing is refused as stale. Stored rows:
  `CA_0602`. **A general rule ("refuse a vote whose person sits in the other chamber") was measured and rejected:** its
  dry run over every loaded session (membership on the roll call's date) would refuse 52,905 held votes: HI 2025's 772
  (wrong) and WA 29,759, SD 21,969, IN 313, OH 92. The WA and SD ones are members who changed chamber, whose Open States
  memberships are missing or wrongly dated, so their votes are right. Script: `.planning/research/bill-history/71/guard_dry.py`.
  Task 72 checked the other two on the legislature's record: **IN 2024 was wrong** — the dump ties the bare "Johnson" of
  every House bill roll call to Sen. Tyler Johnson (309) and of two Senate resolutions to Rep. Blake Johnson (4); two
  rows in the fixes file, stored rows `CA_0604`. **OH 135 is right** — Al Cutrona voted in the House on 2024-06-26 and took
  the Senate oath that evening (both journals of that day); Open States ends his House membership on 2024-06-13.
- **A roll call that leaves out a whole side** (bill-history 4.x ID, 2026-12-08). Idaho's dump lists Senate ties with the
  record's AYES as "no" and no nays (2024 S 1323, veto override, 17-17-1: the 17 "no" voters are the Journal's AYES), and the
  totals repeat one side. In a state of `TALLY_CHECKED_STATES` (`billHistory.ts`), a roll call whose totals count a side no
  listed voter takes is left out with its member votes (7 roll calls in 2017–2024). A list off by one from its totals is kept.
- **A dump link to the wrong person of the same family name, for one printed name** (task 80, 2026-12-08). Open
  States' Utah dump ties every sponsorship printed "Peterson, Thomas W." in 2024, 2025 and 2026 (49 rows) to Karen M.
  Peterson's person; her own rows and his votes are tied right. le.utah.gov's bill data names him on every one. Fixed
  by a named person entry in `name_overrides.json` (`"UT:<session>:person:<Karen's id>:Peterson, Thomas W."`, convert.py),
  so `convert.py --override-routes` lists those rows under him and the importer and the merge plan them so. Stored
  rows: `CA_0610` (UT 2026 only; UT 2025 is LegiScan's and already right; UT 2024 is not loaded). 🔴 UT 2026 now holds
  routed sponsorships: a merge run on it without `--override-routes` would add Karen back as cosponsor of his four
  Senate floor sponsorships.
- Skipping is safe to undo. The dump keeps every person id. If a politician row and a trusted id are
  added later, re-running the importer for that session adds their rows, because every write is an
  upsert on the source's own ids.
- Each run reports, per session, how many votes and sponsorships it skipped and why. A count that rises
  for a sitting member is a gap in the id map, and Task ID-6's health check is where it gets fixed.
- A reason not to store rows without a politician, beyond size: `legislative_votes` is unique on
  `(politician_id, bill_id, session_id, external_vote_id)`. Postgres treats each null as distinct, so a
  null-politician row would never conflict, and a re-run would duplicate it.

## 6. Party

The importer never reads or stores party. Open States carries party on people and memberships; the
importer does not select those columns, and no table this record touches has a party column. This is
the antipartisan rule.

## 7. Disk IO

`legislative_votes` is on the "never aggregate" list, and the backfill grows it by about 69%. Any job or
script that reads these tables after the backfill reads by an index that **leads** with the column it
filters on. On 2026-12-04 those are:

| Table | Read by | Index |
|---|---|---|
| `legislative_votes` | `politician_id` | `idx_leg_vote` |
| | `session_id` | `idx_leg_votes_session` |
| | `roll_call_id` | `idx_leg_votes_roll_call_id` |
| `legislative_bills` | `(external_id, jurisdiction)` | `uq_leg_bills_ext_juris` |
| | `sponsor_id` | `idx_leg_bills_sponsor_introduced` |
| | **`session_id`** | **none yet: Task 3.1 adds it** |
| `legislative_bill_cosponsors` | `bill_id` | `uq_leg_bill_cosponsors` |
| | `politician_id` | `idx_leg_bill_cosponsors_politician` |
| `legislative_sessions` | `(external_id, jurisdiction)` | `uq_legislative_sessions_external_jurisdiction` |

- A filter on `source` alone has no index and reads the whole table. Combine it with `session_id` or
  `politician_id`.
- The importer reads one session at a time. The overlap check reads each source's rows of one session
  by `session_id`.
- Row counts and sizes come from the catalog (`reltuples`, `pg_total_relation_size`), never from
  `count(*)`.
- `EXPLAIN` (never `ANALYZE`) before any new read on these tables. After adding a job that reads them,
  run it once and check `extensions.pg_stat_statements`.
- Before the first load, drop the two duplicate indexes: `idx_cosponsor` (same as
  `uq_leg_bill_cosponsors`) and `idx_bill_ext` (same as `uq_leg_bills_ext_juris`). Together they hold
  about 150 MB.
- Load one state at a time, with a size check after each. If the database passes 45 GB before the
  backfill ends, move to Medium compute rather than cut history.

## Consequences

- Task 3.1 builds the importer to these rules, with a migration that adds the `legislative_bills
  (session_id)` index and drops the two duplicates, starts `session-crosswalk.tsv` with WA, and makes
  the LegiScan refresh skip sessions the crosswalk marks `openstates`.
- Moving the 2023–2026 LegiScan sessions to Open States adds per-state swap work (check, delete, load)
  to the Phase 4 template. The swap roughly replaces rows rather than adding them, so it changes the
  4.4 GB estimate little; the index churn from the delete is reclaimed by autovacuum, not returned to disk.
- A later decision may replace the weekly LegiScan job with an Open States feed. That would end the
  LegiScan query cap problem; this record does not decide it.
- Readers that show a member's record (Stage 5 from Task 3.4, profiles) see both sources in one place.
  They do not need to know which source a row came from, except to show it.
- A sitting member's history is only as complete as the id map. A member with no trusted `openstates`
  id has no backfilled record until the map is fixed.
- Votes of former members who hold no office we track are absent, so a roll call's stored rows are not its full tally. The tally
  lives in `yea_count` and `nay_count`, not in a count of rows.
- Subject tags for the old bills are Task 1.4's decision, not this one.
