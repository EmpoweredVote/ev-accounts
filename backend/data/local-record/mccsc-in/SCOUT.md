# MCCSC Board of School Trustees, IN — scout notes

Written 2026-12-12 from a cloud session. Every fact here comes from a document downloaded with
`.claude/skills/scout-jurisdiction/scripts/fetch-boarddocs.sh` (or `fetch-public-record.sh` for the district site)
into `.scout-cache/mccsc-in/` and read. **Votes are recorded per member, by full name.** A first pass on 2026-12-12
stopped at BoardDocs' firewall; Chris approved the browser header set for BoardDocs the same day.

## 1. Body

Monroe County Community School Corporation (MCCSC), Board of School Trustees, Bloomington, Indiana.

- **Scope key:** `ocd-division/country:us/state:in/school_district:monroe_county_community_school_corporation`.
  Source: the id our `essentials.districts` row for MCCSC carries (`id 9bdc2b0f-6e27-4480-854b-be820d99013a`,
  `geo_id 1800630`, district_type SCHOOL), written by `backfill-district-ocd.ts` on 2026-07-28: revert log
  `backend/data/coverage/revert-logs/backfill-log-school-in-2026-07-28.json` and `backend/data/coverage/README.md`
  § "IN SCHOOL". The same id is on the three MCCSC rows of the 2026-11-08 export
  (`backend/data/local-tier-2026-results/our-rows-2026-11-08.json`). Not checked against the upstream OCD
  identifier list (opencivicdata/ocd-division-ids): this session may not read other GitHub repositories. The Mac
  lookup (PR description) reads it from production.
- **Level:** school district. **Seats:** 7, one per residence district ("Monroe County Community School Board -
  District 1" … "District 7" in our offices; the board page links "Board Residential Districts"). Who votes for each
  seat (the district or the whole corporation) is not settled: `CA_0286` records sources that disagree and a
  2026-09-24 ruling to put every seat on the whole-corporation district.
- **How our database holds the seats** (Chris's read-only production lookup, 2026-12-12, PR #2220). The migrations
  read in the cloud gave the wrong picture: `CA_0127` put each seat in its own chamber, and `CA_0286` (which moves
  them) says "DRAFT, NOT APPLIED" in its header, but it **was applied**:
  - all 7 offices sit on district `9bdc2b0f-6e27-4480-854b-be820d99013a` (geo_id 1800630, `ocd_id` = the scope key)
    in **one chamber**, slug `monroe-county-community-school-corporation`. The per-seat districts hold no office;
  - `normalized_position_name` is "Local School Board" on D2, D4, D5, D6 and **empty on D1, D3, D7**, so the term
    loader's (chamber, position) filter dropped three seats until the term migration sets them;
  - every term has `term_start` NULL / `start_precision 'unknown'` (`CA_0136`, `CA_0286`), so the loader seated no
    one. `CA_PENDING_mccsc_board_term_dates.sql` (this folder; slot to be taken on the Mac) dates all seven from the
    minutes' oath records;
  - **migration 264 renamed the politician row "Brandon Shurr" to "Aja Jester"** (`UPDATE … SET full_name = 'Aja
    Jester' WHERE full_name = 'Brandon Shurr'`, external_id 437675 kept). Jester's row is Shurr's old row, and Shurr
    had none; the term migration creates his row (`e78cc39a-…`) and his District 7 term;
  - no namesakes: the only other rows with these surnames are different people (Elizabeth A. Grimes, Cole Jester,
    Sammy Wyatt, Scott A. Wyatt).
- **Tenure starts, from the minutes' oath records** (sources quoted in the migration header): Hennessey D2 2021-01-05;
  Cooperman D5 2021-04-27 (court appointment to Klein's vacancy); Grimes D6 2022-01-25 (board appointment
  2022-01-20, Gides' vacancy); Wyatt D1 and Pirani D3 2023-01-01; Iruoje D4 2025-01-07; Jester D7 2025-04-22 (board
  appointment 2025-04-10). Shurr: oath 2019-01-08 for 2019-2022 (district not named) and 2023-01-03 for the term he
  resigned from; last present 2025-03-12; the seat is vacant on 2025-03-25. The minutes give no resignation date.
  News (2025-03-26, quoting the board president): he wrote of his intent to resign on March 13, and the board got
  the county clerk's notice of the filed resignation on March 19 and counted the vacancy from then. The migration
  ends his term on 2025-03-18; the filing day itself is not published.
- **Members on 2026-10-27** (minutes): Erin Cooperman (President), Ross Grimes (Vice President), Ashley Pirani,
  Tiana Iruoje, April Hennessey, Aja Jester, Erin Wyatt. In 2025: Brandon Shurr (District 7) until he resigned in
  March 2025; Aja Jester was chosen for District 7 at the 2025-04-10 special meeting and took the oath on 2025-04-22
  (minutes of 2025-03-25 and of 2025-04-10). The 2025-01-07 oath of office was given to Hennessey, Cooperman, Grimes
  and Iruoje. Hennessey was President in 2025.
- **Committee id** in BoardDocs: `AAL89X1D4770` ("Main Governing Board", the only committee on the Public page).

## 2. Sources

| Kind | How to get it | Format | Range |
|---|---|---|---|
| Meeting list | `fetch-boarddocs.sh meetings in/mccsc AAL89X1D4770` (POST `BD-GetMeetingsList?open`) | JSON: `unique` (meeting id), `numberdate` (YYYYMMDD), `name` | 371 meetings, 2011-07-14 to 2026-12-15 (one empty `{}` entry) |
| Minutes | `fetch-boarddocs.sh minutes … <meeting id>` (POST `BD-GetMinutes?open`) | HTML pasted from a word processor; no vote markup | 28 of the 33 non-executive meetings of 2025-2026 have them |
| Detailed agenda | `fetch-boarddocs.sh agenda … <meeting id>` (POST `PRINT-AgendaDetailed?open`) | HTML; each item has Subject ("3.02 …"), Type, and a "Motion & Voting" block (`div.motion`) | all 33 |
| Approved minutes PDF | attached to the next meeting's consent item ("10272026 Board Meeting.pdf") | PDF | not read |
| Meeting summaries | https://news.mccsc.edu/board-of-school-trustees-news/ | press posts | no member votes (2026-11-17 post read) |
| Video | https://www.youtube.com/@monroecountycommunityschools/streams | video | not read |

Meeting names in 2025-2026: "Regular Meeting", "Executive Session & Regular Meeting", "Executive Session, Budget
Hearing & Regular Meeting", "Hearing & Regular Meeting", "Work Session", "Annual Organizational Meeting", "Special
Meeting", "Executive Session" and a cancelled entry. Executive sessions are closed and take no votes.

## 3. Software

BoardDocs (Diligent), site path `in/mccsc`, page host `go.boarddocs.com`, file host `www.boarddocs.com`. No reader
existed; the new one is `backend/src/lib/localRecord/boardDocs/` (reader `boarddocs-minutes`), written for any
BoardDocs site: site path and committee id are inputs (`cities.json` `boardDocs` block). See its README.

## 4. Vote shape

Every motion in the minutes prints a mover and seconder, a result, and the members by full name:

2026-10-27 minutes (Personnel Report):

```
Motion by Ross Grimes, seconded by April Hennessey
Final Resolution: Motion Carries
Yea: Erin Cooperman, Ross Grimes, Ashley Pirani, Dr. Tiana Iruoje, April Hennessey, Aja Jeser and Dr. Erin Wyatt
```

2021-05-18 minutes (weapons policies 1617, 3217, 4217, 5772, 7217):

```
Motion by Jacinda Townsend Gides, second by April Hennessey
Final Resolution: Motion Carries
Yea: Erin Cooperman, Cathy Fuentes-Rohwer, Jacinda Townsend Gides, April Hennessey, and Brandon Shurr
Nay: Martha K. Street
```

- **Who a list covers:** Yea, Nay and Abstain ("Abstain:" and "Abstained:") name the members who voted. Absent
  members are not on the vote; the minutes' header prints "Members present:" and often "Members absent:". Over all
  345 agenda blocks of 2025-2026 meetings that have minutes, the members named on the vote were exactly the members
  printed present (measured 2026-12-12).
- **No printed tally.** "Final Resolution: Motion Carries" (165 times in 28 minutes) or "Motion to table Carries"
  (2). No failed motion in 2025-2026.
- **No member leaves mid-meeting** in the 2025-2026 minutes (no "left the meeting" line).
- The agenda's "Motion & Voting" blocks print the same lines ("second by" instead of "seconded by") with names from
  BoardDocs' member list (no "Dr.", no typos). Over 2025-2026, 16 blocks carry an Abstain line and 3 a Nay line.

## 5. Budget changes

Not scouted. Resolutions on appropriations and transfers are voted at regular meetings (e.g. 2026-10-27
"Resolution 2026-07: Appropriations and Tax Rates for the 2027 Budgets"; 2026 "Resolution 2026-06 Transfer Funds
from Debt Service Fund to Operations Fund"). The unit on budgetnotices.in.gov was not looked up.

## 6. Lag

On 2026-12-12 the 2026-11-17 minutes were "not available" (HTTP 403, 95 bytes) while its agenda already carried
the votes. Minutes appear after the board approves them at the next meeting (the 2026-10-27 minutes are a consent
item on 2026-11-17), so about one meeting, 3 to 5 weeks.

## 7. Traps

- **The agenda blocks miss votes.** 2026-03-24: the minutes record two votes on the former Herald-Times property
  (start the sale, hire a broker), taken under a discussion item, and five separate votes on early-learning
  provider contracts after the president split the motion. None has an agenda block; the agenda carries one
  contracts vote. Agenda and minutes vote counts differ on 8 of 27 meetings. **The minutes are the record**; the
  blocks are a second document to check against.
- **A name can carry a long note in brackets.** 2026-03-24, "Covenant Christian Early Learning Place": "Abstained:
  Ashley Pirani (Board Secretary Pirani understands that the law states we can't decline to partner with an
  organization even if it is a faith-based organization. …)". The note holds commas and quotes; split names only
  outside brackets. (A first reading of this file cut the line and recorded Pirani as missing; the parser showed the
  abstention. Read the line in full before calling a member missing.)
- **A name list can wrap into the next paragraph.** 2026-01-27: "Yea: … Aja Jester and Erin" then a paragraph
  "Wyatt". The reader does not join them: "Erin" names no one member, so the vote is refused.
- **The result line can come after the names** ("Yea: …" then "Final Resolution: Motion Carries", 2026-03-24,
  2026-04-28, 2026-05-19), or be missing (2026-03-24 "Compass Early Learning Center", 2026-05-19 Anti-Harassment
  Policy). A vote with no printed result is refused.
- **Motion lines with typos:** "Motion Erin Wyatt, seconded by …" (2026-08-25), "Motion: Ross Grimes, seconded by …"
  (2026-09-22), "Motion by Ashley Pirnai" (2026-05-19).
- **Consent items each carry a copy of the one consent vote** (3.01 to 3.09 on 2026-11-17, plus "Approval of Consent
  Agenda"). The minutes print it once. Read it once; refuse if the copies differ.
- **Text pasted into an item's description can contain a vote.** Three "Final Resolution: Motion Carries" lines in
  2025-04-22 and 2026-07-28 agendas sit in item bodies copied with their styles, not in `div.motion`. Read only the
  motion blocks, never the page text.
- **A cancelled meeting's entry can hold another meeting's minutes.** 2025-04-02 ("cancelled … Rescheduled for April
  10, 2025") holds the 2025-04-10 minutes; the 2025-04-10 entry has none. Check the date the minutes print.
- **Header dates:** "held on Tuesday, October 27, at 6:00 p.m." (no year, 2026-10-27); "Thursday, April 29, 2022"
  printed above "Tuesday, April 29, 2025" (2025-04-29). Accept a header date that matches the listed date in full,
  or in month and day when no year is printed.
- **Typed names have typos:** "Aja Jeser" (2026-10-27, one vote), "Ashley Pirnai" and "April Hennesey" in absent
  lines, "Branson Shurr" in a tribute. "Dr." is printed for Iruoje and Wyatt in some files. Two members are named
  Erin (Cooperman, Wyatt): match full names only.
- **Attendance headers vary:** "Members present:", "Board Members present:", "Members absent:", "Board Member
  absent:", "Member absent:", "Absent:".
- **A vote retold as prose:** "The motion was seconded by Board Member April Hennessey. Motion carries 7-0" (2026-03-24)
  repeats the vote printed above it. It names no member; it is not a second vote.
- **Motion to table:** "Second Motion was made by Erin Cooperman to table …, second by Brandon Shurr" then "Final
  Resolution: Motion to table Carries" (2025).
- **Seats on the November 2026 ballot:** Districts 1 (Wyatt), 3 (Pirani) and 7 (Jester) had races (our 2026-11-08
  export). New terms would start in January 2027; the results are not in our data. `cities.json` holds the board from
  2027-01-01.
- **BoardDocs' firewall** answers a plain client with HTTP 403 "Request blocked" (CloudFront), on both hosts. The
  browser header set works (approved by Chris for BoardDocs, 2026-12-12).
- **Minutes not yet posted** answer HTTP 403 with the body
  `<div class="minutes-unavailable" data-minutes-unavailable="1">Minutes are not available.</div>` (95 bytes). That
  is "not yet", not an error. (A first reader matched the sentence alone and missed the element around it; the
  real body is now a fixture.)

## 8. What the reader found reading 2025-01-01 to 2026-12-12 (stand-in run, 2026-12-12)

32 meetings listed (executive sessions left out): 28 with minutes, 4 "not available". 170 votes found, **163
written** (1,134 member rows), 7 refused, 17 exceptions; a second run writes nothing new and its control re-read
agrees. `expected-summary.json` is that run. What the checks refused or reported, each read by hand:

- **The two records disagree on a vote.** 2026-07-28, Resolution 2026-07 (collective bargaining rights): the minutes
  print "Nay: April Hennessey / Abstain: Aja Jester"; the agenda's motion block prints Hennessey Nay and **Pirani**
  abstaining. Refused (agenda_disagrees) until a person reads the video or the approved minutes.
- **A vote the minutes leave out.** 2025-03-25, agenda item 6.05 "Early Literacy Achievement Grant": the agenda block
  records a vote (Grimes / Iruoje, all present Yea); the minutes print none. Reported (agenda_vote_not_in_minutes).
- **Mover and seconder often differ between the two records** for the same vote (2026-06-23 Policy 5136: seconded by
  Hennessey in the agenda, by Wyatt in the minutes; about one meeting in three). Movers are not written, so this is
  no refusal; the check pairs those votes by positions instead.
- **A vote's name list printed with the attendance label:** "Yea: Members present: Erin Cooperman, Ross Grimes, …"
  (2026-07-28, Personnel Report). Refused (unknown name); nothing is guessed.
- **A file can hold two meetings' minutes:** 2026-07-28 prints the executive session's minutes (with its own
  "Board Members present / absent" lines) above the regular meeting's. The reader reads the attendance only when
  every copy agrees.
- **"Motion by second by"** (2026-01-06, both names left blank). Read as no mover.
- **Votes on several items at once:** one motion for 2025-07-22 items 5.01 and 5.02, one for 2026-01-06 items 3.10
  to 3.13. The agenda prints the same block on each item.
- The orphan motion lines of 2025-01-28 and 2025-02-25 are motions superseded by a motion to table; the motion
  typos of 2026-08-25 and 2026-09-22 are reported and their votes still written (the motion line is not a vote).

## 9. Open questions for Chris

1. Who won Districts 1, 3 and 7 in November 2026, and when do the new terms start? Until office_terms holds them,
   the job holds 2027 meetings.
2. Should the weekly job fetch BoardDocs with the browser header set? It is the only way in. The reader does
   (`boardDocs/fetch.ts`, the same set as Monroe County's SharePoint fetch); Node's fetch got through on 2026-12-12.
3. How far back should the job read? The reader reads from `fromDate` in `cities.json`, set to 2025-01-01 (the
   2025-01-07 oath of office; every member since then is in `names.json`). Older minutes go back to 2011.
4. ~~The seats: one chamber per seat.~~ Settled by the production lookup: one chamber; three seats lacked a position
   name, set by the term migration.
5. ~~Shurr's row and resignation date.~~ Created by the term migration; term ends 2025-03-18, the day before the
   board's own vacancy date (migration header).
