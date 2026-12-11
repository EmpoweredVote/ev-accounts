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

All 40 council and special meeting minutes on the 2026-12-10 list, downloaded 2026-12-11 and classified by what
their pages draw (`scanDetect.ts`), not by whether text comes out. The 2026-12-10 table here said 8 digital and 16
scans out of 24 downloaded; it counted the copier scans that carry a text layer as digital.

| Kind | Meetings |
|---|---|
| Digital (12) | 2025-02-11, 2025-04-08, 2025-04-22 (pages 1-14; pages 15-33 are an attached slide deck with no text layer), 2025-05-13, 2025-05-27 (Creator TOSHIBA, but typed text and no page image), 2025-06-10, 2025-06-24, 2026-05-12, 2026-05-26, 2026-06-23, 2026-07-14, 2026-07-28 |
| Scan, no text layer (19) | 2025-01-14, 2025-01-28, 2025-02-25, 2025-03-11, 2025-03-25, 2025-08-12, 2025-08-26 (special), 2025-12-09, 2025-12-16, 2026-01-13, 2026-01-27, 2026-02-10, 2026-02-24, 2026-03-10, 2026-03-24, 2026-04-14, 2026-04-28, 2026-08-11, 2026-08-25 |
| Scan with the copier's OCR as a text layer (9) | Adobe Paper Capture (invisible text): 2025-07-08, 2025-07-22. Toshiba SECnvtToPDF (text behind the image): 2025-09-23, 2025-09-30, 2025-10-08, 2025-10-14, 2025-10-28, 2025-11-10, 2025-11-18 |

Every 2025 entry on the list is a SIGNED copy.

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
- **28 of the 40 minutes files are scans**, and 9 of those carry the copier's own OCR as a text layer, so a
  text-layer test calls them digital. Their layer reads "Jennife r Cross ley", and roll calls in it were dropped or
  misread. From 2026-12-11 the job OCRs every file `scanDetect.ts` calls a scan (see the reader README). Chris's
  ruling (2026-12-10), still how a run without OCR behaves: digital
  files first. Each scan is recorded once by sha256 and never fails the job again, but the first live run fails once,
  on those new records (about 35 on the 2026-12-10 list).
- **Masthead change.** 2025-01-14 prints six members and "Vacant", with no officer titles. From 2025-01-28 Liz Feitl
  fills that seat and Crossley and Iversen carry titles. Unchanged through 2026-08-25.
- **Our database spells members differently from the minutes**, and holds a namesake. Chris's production lookup
  (2026-12-10) gave the ids now in `names.json`. Hawk is `78ab8148-5919-46b1-8de3-74d9467c3357`. The row
  `6972209b-13b7-4595-b7f1-8f6df06de1e9` ("Martha Hawk", the one CA_0124 seeded and typo-fixed) was a duplicate
  with no seat: never use it. CA_0716 (PR #2169, applied 2026-12-10) merged it into `78ab8148` and deleted it. Henry's row reads "David G Henry". Link members by id, never by name.
- **All 7 seats are in ONE chamber** (`monroe-county-council`), and the seat's `normalized_position_name` is
  "County Legislative Fiscal Authority Board", not "County Council". The first guess, from CA_0124 and CA_0208, was
  per-seat chambers and a "County Council" position; both were wrong, and the `unverified` marker kept that guess
  out of the job and the API until the lookup replaced it.
- **Term dates** were NULL until CA_0708 (PR #2159, applied 2026-12-10). Starts: Hawk 1999-01-01, Wiltz 2019-01-01,
  Deckard 2019-01-13, Iversen 2019-11-14, Crossley 2021-12-19, Henry 2025-01-01, Feitl 2025-01-19; no end dates.
  `names.json` keeps a copy (`termStart`, `termEnd`) for the stand-in run; the job reads office_terms.
- **Feitl starts 2025-01-19, so the 2025-01-14 masthead prints her seat "Vacant".** The reader counts "Vacant" as an
  empty seat, and the roster check passes six printed against six seated. That file is a scan, so today it is
  recorded as `needs_ocr` and the check is exercised only on a test copy.
- **Deckard leaves the council on 2027-01-01 to become a county commissioner** (last meeting 2026-12-08). His term is
  still open in office_terms, so the database would still seat him in 2027. `cities.json` holds the county from
  2027-01-01 (`holdFrom`): those meetings are recorded once as `held` and not read. Remove the hold after his term is
  closed and his replacement seated. The roster check is the second guard: a 2027 masthead without him is refused.
- **2025-04-22 carries a 19-page slide deck after the signature block** (pages 15-33), in a font pdfjs reads as
  nothing. The file is read as minutes and the blank tail is recorded once (`trailing_blank_pages`).
- **A "split the motion" sentence comes between a consent motion and its roll calls** (2026-07-14 item 6A). The roll
  call is on part A of the consent agenda, not on the split.
- **Link text runs together**: "2026-08-11Council Meeting Minutes" has no space after the date.
- **The list is not in date order**, and its menus link to other SharePoint files. Read only inside the year blocks.
- **The 2025-02-11 roll call request reads "roll call vote to table item."**, not "on item X".
- **Agenda packets print the Teams meeting ID and passcode.** Never copy them into our files.
- **A signed scan puts exhibits before the signature page.** 2025-01-14: minutes on pages 1-8, a Chamber of Commerce
  exhibit on pages 9-16, the signature page on 17. The parser stops at "were presented and approved on" only after
  the ADJOURNMENT heading, so the tick boxes and signatures are never read as votes.
- **Footers can carry the wrong year.** 2026-02-10 prints "2025" in its page footer. The meeting date comes from the
  title block, never the footer.
- **"ADDED: Item 8F" is not a heading.** On 2025-01-14 an item added at the meeting is announced in a line of its own,
  and the parser files its roll call under the item before (8E). This is the same in digital text; the label and
  bill number for that roll call would be wrong. Not fixed here (no scan of that date reads clean anyway).
- **The adjournment heading on 2025-01-14 prints a struck-through 13 before 14** (OCR: "1314."). The parser never
  sees an ADJOURNMENT heading, so it reads on into the Chamber exhibit and the signature page, whose lines look like
  headings. Since per-roll-call writing (2026-12-11) all six roll calls are written and the five heading-shaped lines
  after the last one are one `OCR lines not read` exception.
- **2025-10-14 item 10A: the clerk's tally disagrees with the roll.** It prints "Motion Passed; 5-2 [Iversen;
  Wiltz]; Majority" over a roll listing Wiltz Yes (page 5 image). Same file, 11B amendment: "Feitl returned to the
  meeting at 8:54 PM", then a six-name roll without her. The checks refuse both; neither is an OCR error.
- **A roll call can be printed out of the order it was taken.** 2025-10-14 item 12E was voted at 7:08 PM (moved up
  by an agenda motion) but is printed after 12D, after "Hawk left the meeting at 9:16 PM", and its roll lists Hawk.
  Read in page order, the roll holds a member who is out of the room, so the member count refuses it. That is the
  intended result: the reader follows the page, and a time stamp in the text does not reorder roll calls.
- **Lettered items indented under a numbered heading lose their letter.** 2025-10-14 pages 3-4: "A." and "B." of
  Ordinance 2025-37 are indented under section 9 in the scan, so OCR gives no heading line for them and both roll
  calls (different motions, one each) are filed under item 9. The votes are right (6-1, Hawk No, both checked on the
  page images); the item label is coarser than the clerk's. Not fixed: the span check passes, because no line is
  left unread.
- **2025 minutes print the bracket before the word** ("6-1 [Hawk]; Majority") and end voice-vote results with a
  period; 2026 prints "6-1; Majority [Hawk]". 2025-11-18 has "Turner-King called the Roll." (Legal called the roll).
- **The roll call after two headings is filed under the second.** 2026-02-24: headings H and I (both Clerk's
  Office) are printed together, then one motion and a roll call on H's hiring-freeze request. The reader files it as
  item 9I. Same in digital text; the bill number for that roll call is the clerk's last heading, not its subject.
- **"Pass" votes.** 2026-08-25 item 8G ("Hawk Pass", tally "4-0-2-1", bracket "[Hawk - Pass; Henry, Wiltz –
  Abstain]"), 2026-02-10 item 7A ("4-1-1; Majority [Hawk-Pass; Wiltz-No]"), 2025-10-14 item 12C ("Wiltz Pass",
  "5-0-1 [Wiltz]"). Ruled 2026-12-11: a Pass is written as not voting only where the result prints a fourth number
  counting it (8G); 7A and 12C count it as an abstention and stay refused (`pass_not_counted`).
- **The special budget meeting has its own title, and OCR can break it.** 2025-10-08 is titled "COUNTY COUNCIL
  SPECIAL BUDGET MEETING SUMMARY MINUTES". The title pattern in `minutes.ts` (`TITLE`) knows "MEETING" and "SPECIAL
  MEETING" but not "SPECIAL BUDGET MEETING", and the OCR text also dropped the "SU" of SUMMARY ("MMARY"), so it would
  fail even with "BUDGET" added. The date is read below that title, so no meeting date was found and the whole file
  was refused as `parse_error` before any roll call was read. A scout for any body should list every title form the
  clerk uses (regular, special, budget, joint) and test the date finder on each; an OCR'd title needs the same slack
  the heading marks get, or the file is refused at the first line.
- **These scans read differently on another machine, and the reason was not the suspected one.** Chris's dry run on
  Apple Silicon with Node 26 (2026-12-12) differed from the x86 Node 22 stand-in on 2025-01-14, 2025-10-28 and
  2025-11-18. The tesseract.js wasm build was suspected (relaxed SIMD); measured, the three builds give identical text.
  The page images differ: pdfjs under Node 26 moves glyph pixels on the Toshiba scans with an invisible text layer
  (10-28, 11-18), and ARM renders 2025-01-14 differently. On Node 22, ARM still reads 7 of 28 scans to different
  text, and only 2025-01-14 changes what is written (item 8's two roll calls). Each difference toggled a roll call
  between written and refused; none changed a vote. Hand-checked on the page images: 2025-11-18 11A (7-0, written on
  Node 26 only) and 2025-10-28 7A (6-1, Hawk No) and 8A (7-0, both written on Node 22 only) are all correct. Use
  `expected-summary.json` on x64 and `expected-summary-arm64.json` on ARM, both from Node 22.

## 8. Open questions for Chris

Answered 2026-12-10: digital files first, scans recorded once and kept out of the job's exit code; exception causes
stay mapped onto the existing ones (no migration); county bills are queued for topic tagging; roll-call labels come
from the motion text, with the sentence kept verbatim.

- OCR for the scans: built 2026-12-11 (draft PR #2195). Answered 2026-12-11: the Pass rule, per-roll-call writing,
  closed-list names, exact version pins, and a by-hand re-read job (`local-record-reread-scans`).
