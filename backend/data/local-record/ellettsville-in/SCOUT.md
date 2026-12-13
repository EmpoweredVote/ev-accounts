# Ellettsville Town Council, IN — scout notes

Written 2026-12-13 from a cloud session. Every fact here comes from a document downloaded with
`.claude/skills/scout-jurisdiction/scripts/fetch-public-record.sh` into `.scout-cache/ellettsville-in/` and read,
or from Chris's read-only production lookup (PR #2243). **Votes are recorded per member, by full name, on roll
calls.** Motions decided by voice ("All in favor") name no one and are not written.

## 1. Body

Town of Ellettsville (Monroe County, Indiana), Town Council.

- **Scope key:** `place:1820800` (TIGER place GEOID for Ellettsville; the district row our five ward offices sit on,
  `cdd8f0ed-f579-4c5c-b65b-3a4398c6137a`, label "Ellettsville", carries it since `CA_0507`). It matches the local
  key shape `recordTopics/jurisdiction.ts` accepts (`place:<digits>`, as Bloomington's `place:1805860`).
- **Level:** town. **Seats:** 5, Wards 1-5. The ward only fixes where a candidate must live: every town voter votes
  for every ward seat (`CA_0507` measured it from the 2023 precinct report). Terms are four years, staggered: Wards 1-3
  were elected in 2019 and 2023 (terms from January 1, 2020 and 2024), Wards 4-5 in the even years (current terms
  2023-01-01 to 2026-12-31, council page).
- **Members** (town council page `ellettsville.in.us/council/`, read 2026-12-13, and every 2026 minutes file):
  Trevor Sager (Ward 1), William Ellis (Ward 2), Scott Oldham (Ward 3, President), Dan Swafford (Ward 4, Vice
  President), Pam Samples (Ward 5; the minutes print "Pamela Samples"). The 2026 Ward 4 and Ward 5 races hold Andrew
  Henry and Marv Ulmet in our database (production lookup); they are not seated in `office_terms`.
- **How our database holds the seats** (production lookup 2026-12-13, run 49052204777):
  - Wards 1-3: three chambers, one per ward, all with slug `ellettsville-town-council`, named "Ellettsville Town
    Council - Ward N", official_count 0; position "City Legislature"; each term `term_start` NULL / 'unknown', so the
    job's term loader skipped all three.
  - Wards 4-5 (`CA_0517`): no chamber and no position name, so the loader dropped them; terms dated 2023-01-01 to
    2026-12-31.
  - `CA_PENDING_ellettsville_council_seats.sql` (next to this file) puts the five offices in one chamber, sets the
    position name on Wards 4-5 and dates the Ward 1-3 tenures. Until it is applied the job would write no vote.
  - Namesakes: only William Henry (`cfca3142`, inactive, never on this council).
- **Tenure starts.** Wards 1-3: 2020-01-01, precision year. The 2019 candidate list (WFIU/WTIU, 2019-10-09) is the
  first source that ties each to his ward ("TOWN COUNCIL WARD 1 Trevor Sager … WARD 2 William Ellis … WARD 3 Scott
  Oldham", all unopposed). Earlier service names no ward and is not written: Oldham sat from 2008 or 2009 (minutes
  2009-01-12 list him, 2008-01-14 do not) and was President 2012-2019; Ellis was chosen by caucus for Scott Thomas's
  vacancy (caucus set for 2019-07-26, minutes 2019-07-22; present 2019-08-26). Swafford and Samples sat in January
  2019 too (minutes 2019-01-14); no source read ties those terms to Wards 4-5, so `CA_0517`'s 2023-01-01 stays.
- **Coverage file disagrees on the seat count:** `backend/data/coverage/in.yaml` says `expected_seats: 4` for
  Ellettsville; the council page and every roll call show five. Not changed here (open question 3).

## 2. Sources

| Kind | How to get it | Format | Range |
|---|---|---|---|
| Council page | `https://ellettsville.in.us/council/` | HTML: members, wards, terms; also Zoom details for meetings | read 2026-12-13 |
| Minutes list | `https://ellettsville.in.us/egov/apps/document/center.egov?view=browse&eGov_searchType=12&eGov_searchDepartment=11`, page n: append `&app=4&sect=content&path=&act=&id=&page=4_<n>&order=` | HTML table, 25 rows a page, newest posting first | 2003 to 2026-04-27 (11 pages) |
| Minutes file | `center.egov?view=item&id=<n>` | PDF; every 2024-2026 file is a scan | 44 files posted for 2024-2026 meetings |
| Agendas | same document center, types 4 and 11 | PDF | not read |
| Meeting notices | type 14, "Town Council Meeting: Monday, …" | HTML posts | not read |

The minutes category also holds one Redevelopment Commission file (`Redevelopment Commission Minutes 04-14-25`). The
reader keeps titles starting "Town Council" and containing "Minutes". Work-session, budget and executive-session
minutes exist before 2024 under "Town Council … Minutes" titles; none is listed for 2024-2026.

## 3. Software

Core Business Technologies "eGov" document center (`/egov/apps/document/center.egov`, scripts under
`/egov/include/js/public.js`, footer credit corebt.com). A plain client gets HTTP 200 with no cookie and no firewall
page (measured 2026-12-13; the proxy allowed the host, and the site answered). No reader existed for it; the new one
is `backend/src/lib/localRecord/ellettsville/` (reader `ellettsville-minutes`), sharing the Monroe County OCR, name
matching, store and summary code.

## 4. Vote shape

Prose. A roll call is one sentence after the motion and second, naming each member in full with "— yes", "— no",
"— abstain" or "— absent", and ends with the result.

- 2024-03-25 (document 1353, page 1, OCR text): "Dan Swafford made a motion to approve the Purchase Agreement as
  amended with Palmer Trucks … Pamela Samples seconded. Roll call vote: Pamela Samples — yes; Scott Oldham — yes;
  William Ellis — yes; Trevor Sager — yes; Dan Swafford - yes. Motion Carries."
- 2026-03-09 (document 1702, page 2, OCR text): "Pamela Samples made a motion to accept the Phlebotomy MOU between
  BPD and EPD as amended. William Ellis seconded. Roll call vote: Scott Oldham — abstain; William Ellis — yes; Pamela
  Samples — yes. Motion passes."

Absent members are left out of the roll call; the attendance paragraph names them ("Roll Call: Members present were
… Pamela Samples was absent."), and the reader writes them absent. Results printed in the 2024-2026 OCR text: "Motion carries" (256 times, any case), "Motion passes" (27), "Motion
carried" (9), "Motion tabled" (3), "Motion denied" (2); never "fails". No roll call prints "— absent". A roll call can end with
no result at all ("Will revisit the next council meeting", 2024-01-08). Voice votes: "All in favor, motion carries",
sometimes with a named abstainer ("All in favor. Dan Swafford — abstain. Motion carried.", 2026-04-27); the reader
counts them and writes nothing.

## 5. Budget changes

The council adopts additional appropriations and the budget by ordinance, with roll calls in the minutes. The state
notices (budgetnotices.in.gov, Gateway) need an ASP.NET form post to look up a unit; not scouted, as for Monroe
County and MCCSC.

## 6. Lag

Long and uneven. The newest file is the 2026-04-27 minutes, posted the same day; January to March 2026 were posted
2026-05-14 together. 2025 stops at 2025-06-09: no minutes are listed for 2025-06-23 to 2025-12. 2024-10-28 was
posted 2025-07-24. The 2024-08-26 entry (id 1524) is the same file as 2024-08-12 (id 1523, identical sha256), so
2024-08-26 has no minutes posted. No 2020 minutes are listed at all.

## 7. Traps

- **Every 2024-2026 file is a scan** (Epson Scan / Epson Scan 2, 200 dpi). Five 2024 files (ids 1354, 1356, 1357,
  1523/1524, 1526) are 1-bit **CCITT Group 4**: pdfjs rendered them pure white until `ocr.ts` gave `getDocument` a
  `wasmUrl` (a plain directory path; a `file://` URL fails in Node). Without it they read as blank scans and nothing
  errors. `monroeCounty/ocrCcitt.test.ts` pins it.
- **The absent list can follow a colon:** "Members absent: Trevor Sager" (2024-11-12), "Absent Members: Pamela
  Samples" (2025-04-14, 2025-05-12). The first reader split sentences on colons and read those members as present, so
  every roll call of the file was refused as a count mismatch. Sentences now end at periods only (fixed after the
  first stand-in run; test on 2024-11-12).
- **"Supervisors" loses up to two letters** at the edge ("pervisors participating"); with only one allowed, the
  attendance paragraph ran on into the motions and named members twice (2024-06-10, 2025-02-10).
- **A present member can be missing from every later roll call with no departure printed:** 2025-05-12 lists Dan
  Swafford present (page image checked) and leaves him out of all five roll calls. Refused as a count mismatch; the
  minutes do not say whether he left or did not vote.
- **The scan cuts characters at both page edges:** "oll Call", "illiam Ellis", "bsent", "Scot / Oldham", and the
  semicolon between two voters. On the page images a red ruled border line runs over the first letters of each line. The parser finds voters by name, never by splitting on ";", and refuses anything
  left over.
- **Edge noise inside a name.** 2026-04-27 prints "William    LJ / Ellis" in the attendance (a scanner mark between
  the two words), so Ellis is read neither present nor absent and the whole file is refused (attendance_incomplete).
- **A roll call that lists a member twice:** 2024-01-08's first roll calls print Dan Swafford twice (six names).
  Refused (duplicate_member).
- **Attendance that contradicts itself:** 2026-03-23 "Pamela Samples was absent. Dan Swafford and Trevor Sager Samples
  were absent." after naming both present. Refused for the whole file.
- **Running headers name another meeting:** the 2024-08-12 file's page header reads "July 8, 2024 continued". The
  reader drops "Town Council meeting … continued" lines and takes the date from the first lines only.
- **Minutes approval headings disagree with their text** (2026-03-23: heading "March 9", text "February 9"). Not a
  vote, but do not read a meeting date from a heading.
- **OCR misreads:** "Scott Oldam" (22 times), "Trevor Sagor" (16), year "2624" for 2024 (2024-05-28), two lines
  interleaved (2024-02-12, 2025-06-09). Names are matched one edit away against the members seated that day.
- **Zoom links with passcodes** are printed on the council page and in some agendas. Never copy them.
- **The listing is ordered by posting date, not meeting date,** so a 2024 file can sit on page 1. The listing fetch
  stops at the first page whose rows were all posted before `fromDate`.

## 8. What the reader found reading 2024-01-01 to 2026-12-13 (stand-in run, 2026-12-13)

43 meetings listed from 2024-01-01 (every file a scan, all OCR'd). **275 roll calls found, 117 written (585 member
rows: each of the five members on every written roll call, 105 of them as absent), 158 refused**, 75 exceptions.
A second run over the same store writes nothing new, raises nothing new, and its control re-read agrees.
`expected-summary.json` is that run (x86-64, Node 22). Statuses: 8 meetings read clean, 16 partly, 19 with nothing
written. Every refusal was read; none of the written votes was found wrong.

- **Whole files refused (98 roll calls in 15 files).** The attendance does not name every member exactly once in 11
  files (2024-04-22, 06-10, 06-24, 09-09, 10-14, 12-09, 12-23; 2025-02-10, 02-24; 2026-02-02, 04-27): mostly a name
  cut at the scan's left edge ("Willia llis", "Scat ldham", "William LJ Ellis"), and in 2025-02-24 and 2025-02-10 the
  minutes name a member neither present nor absent. 2026-03-23 names two members both present and absent (printed).
  2025-06-09: the attendance line is interleaved with another line by OCR. 2024-05-28: OCR reads the year as 2624.
  2024-08-26: the listed file is 2024-08-12's (identical bytes).
- **2024-01-08 (15 roll calls):** the clerk printed "Dan Swafford - yes" twice in every roll call (page image
  checked), plus one roll call with no result ("Will revisit"). All refused.
- **45 single roll calls refused:** a member's name cut or misread past one edit ("Trever Sagor", "Scof", "Willig
  Ellis"), a vote word lost ("yest", "ves;"), a member printed with no vote ("Pamela Samples:", 2026-03-09, checked
  on the page image), a member present but left out of later roll calls with no departure printed (2025-05-12,
  checked), and 8 roll calls with no printed result.
- **Hand checks against page images:** 2024-03-25 page 1 (two roll calls, 5-0 each), 2026-03-09 page 2 (Oldham
  abstains, 2-0), 2024-01-08 page 1 (duplicate Swafford), 2025-05-12 page 1, and 2024-09-23 page 3, the one written
  failed motion (Rural Transit, 2-3, "Motion denied": Oldham, Ellis, Sager no; Swafford, Samples yes). The written
  votes match the pages.
- **Positions written:** 467 yea, 11 nay, 2 present (abstain), 105 absent. 116 passed, 1 failed.
- **Fixed after the first stand-in run:** the absent list after a colon and the edge-cut "Supervisors" (§7). The first
  run wrote 105 roll calls; the fix added 12, with no change to the 105.

## 9. Open questions for Chris

1. Who holds Wards 4 and 5 from 2027-01-01? The database has Andrew Henry and Marv Ulmet as 2026 candidates, not as
   officeholders. Until `office_terms` seats them, the job holds 2027 meetings (`holdFrom` in `cities.json`).
2. The Ward 2 and Ward 3 chambers are left empty by the pending migration. Delete them after a lookup of what else
   points at them?
3. `coverage/in.yaml` says 4 expected seats for Ellettsville; the council has 5. Change it?
4. The town has posted no minutes for 2025-06-23 to 2025-12 and none after 2026-04-27. Worth asking the clerk?
