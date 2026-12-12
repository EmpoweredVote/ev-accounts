# MCCSC Board of School Trustees, IN — scout notes (blocked)

Written 2026-12-12 from a cloud session. **The scout stopped at step 3: no minutes could be downloaded.** Every
fact below comes from a page downloaded with `fetch-public-record.sh` into `.scout-cache/mccsc-in/` and read.
Sections that need the minutes are marked "not scouted".

## 1. Body

Monroe County Community School Corporation (MCCSC), Board of School Trustees, Bloomington, Indiana.

- Scope key: not decided. `cities.json` rows today use `place:` and `county:`; a school corporation is neither,
  and topic tagging reads an unknown prefix as a state body (see § 8).
- Level: school district. Seat count, chair, members and terms: not scouted. The district site's "Board Members"
  link goes to BoardDocs (blocked).

## 2. Sources

| Kind | Where the district links it | Host | Fetched |
|---|---|---|---|
| Board home | https://www.mccsc.edu/3601_1 | www.mccsc.edu | yes, 200 |
| Meetings, agendas, minutes | https://go.boarddocs.com/in/mccsc/Board.nsf/Public | go.boarddocs.com | **no: 403 from BoardDocs' CloudFront ("Request blocked")** |
| Board members | https://go.boarddocs.com/in/mccsc/Board.nsf/goto?open&id=DGEP5562E4E6 | go.boarddocs.com | no (same host) |
| Board residential districts | https://go.boarddocs.com/in/mccsc/Board.nsf/goto?open&id=CZXH4846A329 | go.boarddocs.com | no (same host) |
| Attached files (example: Board Protocol Manual) | https://www.boarddocs.com/in/mccsc/Board.nsf/files/9NFQBF63F0CD/$file/Board%20Protocol%20Manual.pdf | www.boarddocs.com | **no: first refused by this session's network settings; after Chris allowed boarddocs.com, 403 from BoardDocs' CloudFront** |
| Meeting video | https://www.youtube.com/@monroecountycommunityschools/streams | youtube.com | not tried |
| Meeting summaries | https://news.mccsc.edu/board-of-school-trustees-news/ | news.mccsc.edu | yes, 200 |

Earliest and latest minutes, formats, text layer or scan: not scouted.

The meeting summaries are district press posts. The one read (2026-11-17, sale of the former Herald-Times
property) names no member votes; it says only that an earlier vote was "unanimous". They are not a vote source.

## 3. Software

BoardDocs (Diligent), evidence: every board link on the district page points at `go.boarddocs.com/in/mccsc/Board.nsf`,
and attachments at `www.boarddocs.com/in/mccsc/Board.nsf/files/<id>/$file/<name>`. No reader in
`backend/src/lib/localRecord/` reads BoardDocs: new reader needed. The district website itself is a ParentSquare
SmartSites page (assets from `cdn.smartsites.parentsquare.com`) that only links out.

**With a full browser header set** (one run approved by Chris, 2026-12-12), `go.boarddocs.com/in/mccsc/Board.nsf/Public`
returned HTTP 200, 36,659 bytes. The page holds **no meeting list**: no dates, only empty containers (`#meetings`,
`#meeting-content`) that its scripts fill after loading (`/in/mccsc/Board.nsf/javascript/meetings.js`,
`agenda.js`). It names one committee: `AAL89X1D4770`, "Main Governing Board". A reader needs the request
`meetings.js` makes, so the next step is to read that script, not the page.

## 4. Vote shape

Not scouted. Whether votes are recorded per member is the open question this scout was meant to answer.

## 5. Budget changes

Not scouted.

## 6. Lag

Not scouted. The newest summary post on 2026-12-12 is for the 2026-11-17 regular meeting.

## 7. Traps

- **BoardDocs refuses a plain client at its own firewall.** `go.boarddocs.com` is allowed by this session's network,
  and the request reached BoardDocs: the answer was HTTP 403 with a CloudFront page "Request blocked". Adding a host
  to the allowlist does not fix this. Sending a full browser header set to get past it was refused in this session
  by the permission check, so it was not tried.
- **BoardDocs serves pages and files from two hosts** (`go.boarddocs.com`, `www.boarddocs.com`). Both are in
  `allowed-hosts.txt`. After Chris allowed boarddocs.com in the environment (2026-12-12), our proxy passed all three
  requests (the Public page on both hosts and the protocol-manual PDF), and BoardDocs answered each with the same
  919-byte CloudFront "Request blocked" page. Allowing the host was needed but did not get the files.

## 8. Open questions for Chris

1. **How do we get the minutes?** The headers work (one approved run returned the Public page). Each further
   request needs the same headers: `meetings.js`, the meeting-list request it makes, and each minutes file. Either download them on the Mac (the BoardDocs public page, the minutes of 2
   recent and 1 older meeting, and one agenda from the same meeting as one of the minutes) into
   `.planning/research/mccsc-in/raw/`, or allow this session to fetch BoardDocs with a full browser header set (the
   `CC_0424` method). The network setting is already done.
2. **What scope key does a school corporation use?** `cities.json` has `place:` and `county:` rows. MCCSC covers
   most of Monroe County but is not the county, so neither fits. The job stores the key as free text
   (`city_scope`), but topic tagging decides "local" from the prefix: `jurisdictionLevel` in
   `backend/src/lib/recordTopics/candidates.ts` and `renderBill` in `codebook.ts` accept only `place:`, `county:`,
   `ocd-division:` or a slug ending `-xx`. Any other prefix is classed as state, and the coder is told the bill is
   from a "state legislature". An `ocd-division:` key would pass both; a new prefix needs both functions changed,
   with tests, in the reader's PR.
