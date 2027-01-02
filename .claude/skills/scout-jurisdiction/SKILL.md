---
name: scout-jurisdiction
description: "Use when adding a new local government body (county council, city council, school board, township, library or other board) to the voting record or treasury, before any reader or loader work: finding where it publishes agendas, minutes, votes and budget changes, which software serves them, and whether an existing reader fits. Triggers on: 'scout', 'add a county', 'add a city', 'new jurisdiction', 'where does X publish minutes', 'onboard a council'."
argument-hint: "\"Body name, place, state\" (e.g. \"Monroe County Council, IN\")"
---

# /scout-jurisdiction — run card

You find out, from the body's own documents, what it publishes and how a reader could get it. You write one
scout file and change no code and no database. Onboarding and reader building are separate jobs.

**Status: draft (2026-12-12), from two real runs, each revised after building its reader: Monroe County Council,
IN (PDF minutes on SharePoint) and the MCCSC Board of School Trustees, IN (BoardDocs, the first body that is not a
council). Expect the learning step at the end to change it.**

## Output: one file, these sections in this order

`backend/data/local-record/<slug>/SCOUT.md`, slug = `<place>-<state>` lower-case (e.g. `monroe-county-in`).

1. **Body** — name, scope key (`county:<FIPS>`, `place:<GEOID>`, …), level, seat count, who chairs. A body that
   is neither a city nor a county (school board, library, township) has no agreed key yet: propose one in § 8 and
   check it against topic tagging (step 1).
2. **Sources** — one row per document kind (agenda, packet, minutes, legislation list, video, budget notices):
   listing URL, file host, file format, text layer or scan, earliest and latest date seen.
3. **Software** — what serves the files, and the evidence (URL pattern, page text). Name an existing reader in
   `backend/src/lib/localRecord/` if one fits, else "new reader needed".
4. **Vote shape** — quote two real roll calls verbatim, with document and page. Say whether members are named,
   how (surname only? full name?), and whether a printed total or dissenter list exists to check against.
   Say exactly whom a printed name list covers (No votes only, or abstentions too), and how the minutes print a
   member leaving or returning mid-meeting: both change what a reader can check.
5. **Budget changes** — whether the body votes on money moves, where they are listed (agenda, state site), and the
   codes they carry (fund, account).
6. **Lag** — how long after a meeting each document appears.
7. **Traps** — anything that will break a reader (page breaks inside a roll call, scans, sign-in pages,
   duplicate surnames, renamed files).
8. **Open questions for Chris** — decisions only he can make.

## Steps

1. **Read what we already know.** `backend/data/local-record/cities.json`, any folder for this place under
   `backend/data/local-record/`, and the reader notes for its likely software. For Indiana, also check the body's
   unit on budgetnotices.in.gov (step 5). Ask what the stores already hold for this place before any search or download:
   `npm run local-record:documents --prefix backend -- --scopes`. `npm run council --prefix backend -- "<Place, ST>" --where` says which record system
   we know for it and whether our tools may open it. Learned more? Correct the place's line in `backend/data/council-places.json`.
   **For a body that is not a city or county council**, check two things before any download. (a) The scope key:
   topic tagging decides the level from the key (`levelOfJurisdiction` in
   `backend/src/lib/recordTopics/jurisdiction.ts`). Local keys are `place:<digits>`, `county:<digits>`, an
   `ocd-division/country:us/state:xx/…` id below the state, or a city slug ending `-xx`; any other key now throws
   instead of being tagged as a state legislature. For a school district, library or other district, use the
   `ocd_id` our `essentials.districts` row already carries, and cite where you read it (MCCSC: the 2026-07-28
   backfill revert log under `backend/data/coverage/revert-logs/`). (b) The member pages: a school district's own
   website is often only a link hub to its board software.
2. **Locate the listing pages** with web search and fetches. Write down **every host** the body uses before the
   first download: the page host and the file host can differ (BoardDocs serves pages from `go.boarddocs.com` and
   files from `www.boarddocs.com`), and each needs its own line in the allowlists. A district press post or
   "meeting summary" is not minutes: check that it names members' votes before counting it as a source. Use fetches to find URLs only. 🔴 Never take a
   member name, date, count or quote from a fetch summary: it can be invented. Every fact in the scout file comes
   from a document you downloaded and read.
3. **Download real documents** with `bash .claude/skills/scout-jurisdiction/scripts/fetch-public-record.sh <url>
   <file>`, saving under `.scout-cache/<slug>/` (git-ignored; on Chris's Mac `.planning/research/<slug>/raw/` also
   works). It fetches only hosts in `backend/data/local-record/allowed-hosts.txt`: add the body's hosts there first,
   with a comment naming the body. In a cloud session the same hosts must also be in the environment's Network access
   list, which only Chris can edit: if a fetch fails with a DNS or proxy error, ask him to add the host.
   **Tell the two refusals apart.** Our proxy's refusal prints `[agent-proxy]` lines ("this session's network
   settings don't allow this host"), and adding the host fixes it. A refusal from the publisher's own firewall comes
   back from the site as an HTTP 403 (BoardDocs: a CloudFront page "Request blocked"); no allowlist entry fixes it.
   Without Chris's approval, do not change headers to get past a publisher's firewall (in a cloud session the
   permission check refuses it): record it in Traps, list what Chris must download, and stop. With his approval for
   that publisher, use or add a script for it under `scripts/` that sends the browser header set (CC_0424) to that
   publisher's hosts only, with its inputs checked; never one-off `curl` calls. BoardDocs has one:
   `fetch-boarddocs.sh` (see Known publishers). Get at least:
   2 recent minutes, 1 older minutes, 1 agenda or packet from the same meeting as one of the minutes. If the script
   is refused or a page needs sign-in, stop and ask Chris to download them; do not find another route.
4. **Extract and read.** `pdftotext -layout`. A multi-page PDF with almost no text is a scan
   (`pdfinfo` Creator often names a copier): record it as needing OCR, never as "no votes". Check **every** file on
   the list, not a sample: a file name or a "signed" label does not tell you which ones are scans. **A file that
   gives text can still be a scan**: copiers put their own OCR in as a text layer. Decide by what page 1 draws (a
   full-page image means a scan; `backend/src/lib/localRecord/monroeCounty/scanDetect.ts` does this), and read a
   few lines of the text for split words ("Jennife r Cross ley"). Record the count of digital and scanned files per
   year in Sources.
5. **Budget changes.** Indiana: every unit posts proposed additional appropriations on
   `budgetnotices.in.gov` (unit page `Unit_View.aspx?unit_id=<n>`; find the id from the county list). Download one
   notice and record its codes. Transfers between lines inside a fund are not on that site: look in the packets.
   Other states: search for a state-run notice site before assuming there is none.
6. **Compare with what we store.** Treasury: does `treasury.municipalities` have this body, which years, and do its
   categories carry the same fund and account codes? Read small tables only; follow the big-table rules in
   CLAUDE.md. **Seats:** without a database, `grep -ril "<body name>" backend/migrations` and read every migration
   that names the body, newest last. For MCCSC this found what no download shows: every term with no start date,
   two office schemes merged by a later migration, and an older migration that RENAMED a departed member's
   politician row to his successor's name. It also got one thing wrong: the merging migration's header said "DRAFT,
   NOT APPLIED", so the scout reported one chamber per seat, and production had it applied (one chamber). 🔴 A
   migration's status line is a claim, not a measurement. Record each finding in § 1 as "from the migrations, not
   measured" and as an open question; the onboard skill's member lookup on production decides.
7. **Write `SCOUT.md`** in the order above.

## Known publishers

**BoardDocs (Diligent).** Recognise it by links to `go.boarddocs.com/<state>/<site>/Board.nsf/Public` (the district
site links there; the pages are a script-driven app). Many school boards use it.

- **Fetch** with `bash .claude/skills/scout-jurisdiction/scripts/fetch-boarddocs.sh`, which sends the browser header
  set to the two BoardDocs hosts only (approved by Chris for BoardDocs, 2026-12-12): `page <site>` (the Public page:
  its source gives the committee id, `committeeid="…"`), `meetings <site> <committee>` (the JSON list: `unique` is
  the meeting id, `numberdate` the date), `minutes` and `agenda` (`PRINT-AgendaDetailed`, every item with its
  "Motion & Voting" block) per meeting id, and `file` for an attachment.
- **Reader:** `backend/src/lib/localRecord/boardDocs/` (`boarddocs-minutes`) reads any BoardDocs site from a
  `cities.json` `boardDocs` block; its README says what to check on a new board. Read its stand-in run's exceptions
  before trusting it: the minutes are pasted by a clerk, and their layout is the board's own.
- **Traps:** CloudFront refuses a plain client with HTTP 403 "Request blocked" (on 200 too, sometimes: read the
  body). The Public page holds no meetings. Minutes not yet posted answer HTTP 403 with a short
  `data-minutes-unavailable` element: "not yet", not an error. The agenda's motion blocks are a second record of the
  votes, not a complete one (votes under discussion items and split motions have none), and the two records can
  disagree (MCCSC 2026-07-28: different abstainer; 2025-03-25: a vote the minutes leave out). A consent vote is
  copied onto every consent item. A cancelled entry can hold another meeting's minutes. One minutes file can hold an
  executive session's minutes above the meeting's.

**Core Business Technologies eGov document center.** Recognise it by `/egov/apps/document/center.egov` links and
`corebt.com` in the footer. Ellettsville IN (town council). Plain clients are served; `fetch-public-record.sh` works.

- **Listing:** `center.egov?view=browse&eGov_searchType=<category>&eGov_searchDepartment=<dept>`; page n is the same
  URL plus `&app=4&sect=content&path=&act=&id=&page=4_<n>&order=` (the request `searchForm` in
  `/egov/include/js/public.js` builds). 25 rows a page, ordered by POSTING date, not meeting date. Files are
  `center.egov?view=item&id=<n>`.
- **Reader:** `backend/src/lib/localRecord/ellettsville/` reads Ellettsville's prose minutes; the listing and fetch
  files are reusable for another eGov site, the parser is the town clerk's own prose.
- **Traps:** a category can hold other bodies' files (a Redevelopment Commission file among council minutes). Two
  listing entries can be one file (Ellettsville ids 1523 and 1524, identical sha256, the second titled two weeks
  later): hash the files and read the date the text prints.

## Learning step (required, last)

List every surprise from this run. For each, write where it belongs, then make the edit in the same branch:

| The lesson applies to | Put it in |
|---|---|
| Every body | this skill |
| Every body on the same software or host | that reader's notes file |
| Only this body | its `SCOUT.md` § Traps |

Report the list and the edits to Chris. A lesson that changes a step of this skill goes in a PR he reviews.

## Known traps (from runs so far)

| Trap | Seen at | What to do |
|---|---|---|
| A publisher firewall answers a plain client with HTTP 403, on a host our proxy allows | MCCSC IN (BoardDocs, CloudFront "Request blocked") | Not our network. Ask Chris; with his approval use the publisher's own fetch script (step 3, Known publishers) |
| A script-driven site's landing page carries no documents | MCCSC IN (BoardDocs Public page) | Read the page's own scripts (`meetings.js`, `agenda.js`) for the requests they make, and add those requests to the publisher's fetch script; never guess an endpoint |
| The body's file host differs from its page host | MCCSC IN | BoardDocs pages: `go.boarddocs.com`; files: `www.boarddocs.com/<state>/<site>/Board.nsf/files/<id>/$file/<name>`. List both in `allowed-hosts.txt` and in the environment's network list before starting |
| A scope prefix topic tagging does not know was tagged as a state legislature, silently | every non-council body | Fixed 2026-12-12: `recordTopics/jurisdiction.ts` now throws on an unknown key. Use the district's `ocd_id` (step 1) |
| Two records of one vote disagree | MCCSC IN | The agenda's motion block and the minutes named different abstainers (2026-07-28) and a vote only the agenda has (2025-03-25). When a body publishes votes twice, the reader checks one against the other and refuses a disagreement; record which document is the record |
| An older migration renamed a departed member's politician row to the successor | MCCSC IN (migration 264: Shurr → Jester) | The successor's id is the predecessor's row. Never map the predecessor's printed name to it; his votes stay refused until he has his own row |
| A migration's header says "DRAFT, NOT APPLIED", and production has it applied | MCCSC IN (CA_0286) | The scout reported one chamber per seat from an older migration; production had one chamber. Report what the migrations say as unmeasured, and let the production lookup decide (onboard step 1) |
| A district's news "meeting summaries" read like minutes but carry no member votes | MCCSC IN | The 2026-11-17 post says only "unanimous" of an earlier vote. Use the minutes |
| SharePoint share link shows a sign-in page to a client without cookies | Monroe County IN | The script keeps a cookie jar and refuses a sign-in page; a sign-in page is not proof the file is private |
| A "SIGNED" label does not mean a scan, and an unsigned copy can be a scan | Monroe County IN | The three 2025 SIGNED copies read were digital; 9 of the 14 unsigned 2026 council minutes checked were scans. Test each file's text layer; prefer the unsigned copy only when both exist and both have text |
| Production reads PDFs with pdfjs, not `pdftotext` | every body | A reader tested only on `pdftotext` text can fail in the job. Run one real PDF through `extractPdfItems` + `layoutPages`. A scan gives no text runs at all, so take the page count from the PDF itself, or a scan reads as an empty file instead of `needs OCR` |
| A reader drops a line it does not recognise, and nothing errors | every body | Every line that looks like a vote, a motion or a member note must either parse or go to an "unparsed" list the job reports. Run the reader over every digital file on the list, not the two you scouted |
| The body's own spelling of a member differs from ours | Monroe County IN | Minutes print "Marty Hawk" and "Peter Iversen"; our seed has "Martha Hawk" and "Peter James Iversen". Take names from the minutes masthead and match the database row by id, not by name |
| The listing page's menus link to other files on the same file host | Monroe County IN | Bound the listing by the page's own sections (one block per year), never by host alone |
| A seat-key guess for the job config (chamber slug, seat position name) can be wrong in both parts | Monroe County IN | The council was one chamber, not one per seat, and its position name was "County Legislative Fiscal Authority Board". List guessed keys under `unverified` in `cities.json` (the job and the API both refuse the row) until a production lookup replaces them |
| Our database can hold an empty namesake of a member with no seat | Monroe County IN | A seed migration's id for a person is not proof. Take the id of the row that holds the seat (office_terms), and say which row not to use |
| Seated terms with a NULL `term_start` are skipped by the job's term loader, silently | every body | Check `term_start` in the member lookup. No date means no votes placed; a dated term needs a sourced migration first |
| A digital minutes file can end in attached pages with no usable text (a slide deck in an embedded font) | Monroe County IN | Count text and blank pages per page with the job's own PDF reader, not `pdftotext` alone; record where the minutes end (the signature block) in Sources |
| A seat changes hands soon after the scout (a member elected to another office) | Monroe County IN | Record the date and who replaces whom in Traps; the reader must not process meetings after the change until the database closes and opens the terms |
| A roll call can be split by a running page header between two names | Monroe County IN | Strip headers before pairing names with votes (2026-05-12, page 8) |
| Minutes posted months after the meeting | Monroe County IN | Record the lag; an agenda or a state notice can be earlier |
| Agenda packets print the meeting's Teams ID and passcode | Monroe County IN | Never copy them into our files |
| Printed "[name]" after a tally lists abstainers as well as No votes, and on a failed motion it can name either side | Monroe County IN | Record whom the list covers in Vote shape, separately for passed and failed motions |
| A member leaves mid-meeting, so later roll calls have fewer names | Monroe County IN | Record the departure wording in Vote shape |
| A copier scan carries the copier's own OCR as a text layer, so a text-layer test calls it digital | Monroe County IN | 9 of 28 scans did (Adobe Paper Capture draws invisible text; Toshiba draws text behind the page image). The 2026-12-10 scout counted 8 digital of 24; the true count was 12 digital of 40, with 28 scans. Classify by what page 1 draws, and recount every file before planning OCR work |
| OCR misreads one glyph of a name, and which glyph depends on the resolution | Monroe County IN | "Feitl" read "Feit!", "Feitl" and "Feit]" at 300, 400 and 450 dpi. Never tune settings to one file. Match OCR'd names only against the members seated that day, accept exactly one candidate within one edit, refuse the rest; run OCR text through the digital checks and write it one roll call at a time only when the header roster reads clean (`monroeCounty/README.md` § OCR) |
| Hand counts from page images find vote shapes the digital files never showed | Monroe County IN | "Pass" votes, labelled brackets ("[Hawk - Pass; Henry, Wiltz – Abstain]"), a struck-through section number, a roll call that omits a member the notes say returned. Before building OCR or a reader, render 4-6 scans of different years to images and count roll calls by eye |
| A meeting with its own title (special, budget, joint) breaks the date finder before any vote is read | Monroe County IN | 2025-10-08 "SPECIAL BUDGET MEETING SUMMARY MINUTES" matched no title pattern, and OCR also dropped two letters, so the whole file was refused as a parse error. List every title form on the listing and test the date finder on one file of each |
| The same scan OCRs to different text on another machine, and the obvious suspect is not the cause | Monroe County IN | Chris's Mac (ARM, Node 26) wrote 345 roll calls where x86 Node 22 wrote 348. Relaxed SIMD was suspected; measured, all three tesseract.js builds give identical text. pdfjs renders glyph paths as Float16 on Node 26, and ARM renders one plain scan differently. Measure each layer separately (page image hash, then text hash: `ocr-fingerprint.ts`) before fixing one; run OCR on the job's Node major and compare per architecture |
| pdfjs renders a 1-bit CCITT or JBIG2 scan as a WHITE page, and OCR reads it as blank | Ellettsville IN (five 2024 Epson scans, CCITTFaxDecode) | pdfjs decodes them with WebAssembly and needs `wasmUrl` as a plain directory path in Node (`pdfjsWasmDir()` in `monroeCounty/ocr.ts`; a `file://` URL fails). Count words per page on every scan; zero words on a page with ink is this |
| Roll calls written as prose, cut at the scan's edges | Ellettsville IN | "Roll call vote: Scott Oldham – yes; …" on one run-on line, with characters lost at both edges ("oll Call", "Scot / Oldham", the ";" between voters). Find voters by member name against the seated list, never by splitting on punctuation, and refuse any word left over |
| A member's earlier terms name no seat | Ellettsville IN (Oldham from 2008-09, Ellis by caucus 2019) | Start the tenure at the first term a source ties to the seat (a candidate list naming the ward), and say in the source what earlier service exists |
| A minute can print a roll call after events that happened later | Monroe County IN | 2025-10-14 12E was voted at 7:08 PM but printed after a 9:16 PM departure, and its roll lists the member who left. Page order is what a reader follows; expect the member count to refuse such a roll call, and say so in the notes rather than loosening it |
