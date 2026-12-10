# Monroe County Council, IN — scout notes

Written 2026-12-10 while building the reader on `feat/local-record-monroe-county` (PR #2149). Every fact here comes
from a document downloaded with `fetch-public-record.sh` into `.scout-cache/monroe-county-in/` and read. Sections 5
and 6 were not scouted in this run.

## 1. Body

Monroe County Council, Indiana. Scope key `county:18105`. County level, 7 seats (4 districts, 3 at large). President
Jennifer Crossley, President Pro Tempore Peter Iversen (masthead, 2025-01-28 onward). Member list and history:
`names.json`.

## 2. Sources

| Kind | Listing | File host | Format |
|---|---|---|---|
| Minutes | https://www.in.gov/counties/monroe/Departments/council/county-council-meeting-minutes | monroecounty99.sharepoint.com (guest links) | PDF |

The list page has one block per year (`<p class="title">Meeting Minutes YYYY</p>`): 20 links in 2026, 30 in 2025,
including joint meetings, work sessions and executive sessions. 40 are council or special meetings.

Text layer, all 24 council minutes downloaded (2025-01-14 to 2026-08-25):

| Text layer | Meetings |
|---|---|
| Digital (8) | 2025-02-11, 2025-04-08, 2025-04-22, 2026-05-12, 2026-05-26, 2026-06-23, 2026-07-14, 2026-07-28 |
| Scan, needs OCR (16) | 2025-01-14 (SIGNED), 2025-01-28, 2025-02-25, 2025-03-11, 2025-03-25, 2025-12-09 (SIGNED), 2026-01-13, 2026-01-27, 2026-02-10 (SIGNED), 2026-02-24, 2026-03-10, 2026-03-24, 2026-04-14, 2026-04-28, 2026-08-11, 2026-08-25 |

Scans are Toshiba or Ricoh copier output, 5 to 11 MB each.

## 3. Software

in.gov county page plus a SharePoint document library. Reader: `backend/src/lib/localRecord/monroeCounty/`
(`monroe-county-minutes`); its notes are in that folder's `README.md`.

## 4. Vote shape

Roll calls name every member present, surname only, one per line, followed by a printed tally and a bracket list.

2026-05-12, item 8I (Ordinance 2026-17), page 7 to 8, split by the running header:

```
Crossley asked for a roll call vote.
Shell called the Roll.
Crossley         No
Feitl            No
                                                                                   County Council Meeting Summary Minutes
                                                                                                     Tuesday, May 12, 2026
                                                                                                                    Page 8
Henry          No
Hawk           No
Iversen        Yes
Wiltz           No
Motion Failed; 1-5; Majority [Iversen]
```

2025-04-22, page 4:

```
Crossley asked for a roll call vote.
Shell called the Roll.
Deckard          Yes
Crossley         No
Feitl            No
Iversen          No
Hawk             No
Henry            No
Wiltz            Yes
Motion Failed; 2-5; Majority [Crossley, Feitl, Iversen, Hawk, Henry]
```

The bracket list on a passed motion names everyone who did not vote Yes. On a failed motion it names one side or the
other: the Yes side in the first example, the No side in the second. Members leaving and returning are printed as
notes ("*Hawk joined virtually at 5:57 PM.", "*Hawk left the meeting at 8:03 PM.", "Henry Left the meeting at 8:14 PM", "Hawk leaves the meeting at 8:29 PM.").
Voice votes are printed without names.

## 5. Budget changes

Not scouted in this run.

## 6. Lag

Not measured in this run. The newest minutes on the list on 2026-12-10 are from 2026-08-25.

## 7. Traps

- **"SIGNED" does not predict a scan.** The 2025 signed copies read are digital; most unsigned 2026 copies are scans.
  Prefer the unsigned copy when both exist, but test each file.
- **About two thirds of the council minutes are scans** (16 of 24 downloaded). Chris's ruling (2026-12-10): digital
  files first. Each scan is recorded once by sha256 and never fails the job again, but the first live run fails once,
  on those new records (about 35 on the 2026-12-10 list).
- **Masthead change.** 2025-01-14 prints six members and "Vacant", with no officer titles. From 2025-01-28 Liz Feitl
  fills that seat and Crossley and Iversen carry titles. Unchanged through 2026-08-25.
- **Our database spells members differently from the minutes**, and holds a namesake. Chris's production lookup
  (2026-12-10) gave the ids now in `names.json`. Hawk is `78ab8148-5919-46b1-8de3-74d9467c3357`. The row
  `6972209b-13b7-4595-b7f1-8f6df06de1e9` ("Martha Hawk", the one CA_0124 seeded and typo-fixed) is an empty
  duplicate with no seat: never use it. Henry's row reads "David G Henry". Link members by id, never by name.
- **All 7 seats are in ONE chamber** (`monroe-county-council`), and the seat's `normalized_position_name` is
  "County Legislative Fiscal Authority Board", not "County Council". The first guess, from CA_0124 and CA_0208, was
  per-seat chambers and a "County Council" position; both were wrong, and the `unverified` marker kept that guess
  out of the job and the API until the lookup replaced it.
- **Every member's `office_terms` row has a NULL `term_start`** (2026-12-10). The job's term loader skips those, so a
  real run would place no votes. Chris is writing a sourced migration for the dates; the dry run waits for it.
- **Deckard sits at large and ran for County Commissioner District 1 in 2026** (CA_0124). If he moves seats, his council
  term needs an end date before the next roll call he is not on.
- **A "split the motion" sentence comes between a consent motion and its roll calls** (2026-07-14 item 6A). The roll
  call is on part A of the consent agenda, not on the split.
- **Link text runs together**: "2026-08-11Council Meeting Minutes" has no space after the date.
- **The list is not in date order**, and its menus link to other SharePoint files. Read only inside the year blocks.
- **The 2025-02-11 roll call request reads "roll call vote to table item."**, not "on item X".
- **Agenda packets print the Teams meeting ID and passcode.** Never copy them into our files.

## 8. Open questions for Chris

Answered 2026-12-10: digital files first, scans recorded once and kept out of the job's exit code; exception causes
stay mapped onto the existing ones (no migration); county bills are queued for topic tagging; roll-call labels come
from the motion text, with the sentence kept verbatim.

- OCR for the scans: when, and which years first?
