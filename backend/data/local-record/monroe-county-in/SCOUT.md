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
- **About two thirds of the council minutes are scans** (16 of 24 downloaded). The first live run will raise one
  `needs_ocr` exception per scan unless OCR is added or older years are left out.
- **Masthead change.** 2025-01-14 prints six members and "Vacant", with no officer titles. From 2025-01-28 Liz Feitl
  fills that seat and Crossley and Iversen carry titles. Unchanged through 2026-08-25.
- **Our database spells two members differently.** The minutes print "Marty Hawk" and "Peter Iversen"; CA_0124
  seeded "Martha Hawk" and "Peter James Iversen". Link members by politician id, never by name.
- **Each seat is its own chamber row** (CA_0124, CA_0208), so the chamber slug and seat name in `cities.json` are
  marked `unverified` until the lookup in PR #2149 is run.
- **Link text runs together**: "2026-08-11Council Meeting Minutes" has no space after the date.
- **The list is not in date order**, and its menus link to other SharePoint files. Read only inside the year blocks.
- **The 2025-02-11 roll call request reads "roll call vote to table item."**, not "on item X".
- **Agenda packets print the Teams meeting ID and passcode.** Never copy them into our files.

## 8. Open questions for Chris

- Read OCR for the scans, or start from the digital files only (which years)?
- Add county-specific exception causes by migration, or keep the mapping onto existing causes?
- Queue county bills for topic tagging like Bloomington's?
