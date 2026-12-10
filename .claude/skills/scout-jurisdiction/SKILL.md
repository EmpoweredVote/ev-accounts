---
name: scout-jurisdiction
description: "Use when adding a new local government body (county council, city council, school board, township, library or other board) to the voting record or treasury, before any reader or loader work: finding where it publishes agendas, minutes, votes and budget changes, which software serves them, and whether an existing reader fits. Triggers on: 'scout', 'add a county', 'add a city', 'new jurisdiction', 'where does X publish minutes', 'onboard a council'."
argument-hint: "\"Body name, place, state\" (e.g. \"Monroe County Council, IN\")"
---

# /scout-jurisdiction — run card

You find out, from the body's own documents, what it publishes and how a reader could get it. You write one
scout file and change no code and no database. Onboarding and reader building are separate jobs.

**Status: draft (2026-12-10), written from one real run (Monroe County Council, IN). Not yet tested on a second
body. Expect the learning step at the end to change it.**

## Output: one file, these sections in this order

`backend/data/local-record/<slug>/SCOUT.md`, slug = `<place>-<state>` lower-case (e.g. `monroe-county-in`).

1. **Body** — name, scope key (`county:<FIPS>`, `place:<GEOID>`, …), level, seat count, who chairs.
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
   unit on budgetnotices.in.gov (step 5).
2. **Locate the listing pages** with web search and fetches. Use fetches to find URLs only. 🔴 Never take a
   member name, date, count or quote from a fetch summary: it can be invented. Every fact in the scout file comes
   from a document you downloaded and read.
3. **Download real documents** with `bash .claude/skills/scout-jurisdiction/scripts/fetch-public-record.sh <url>
   <file>`, saving under `.scout-cache/<slug>/` (git-ignored; on Chris's Mac `.planning/research/<slug>/raw/` also
   works). It fetches only hosts in `backend/data/local-record/allowed-hosts.txt`: add the body's hosts there first,
   with a comment naming the body. In a cloud session the same hosts must also be in the environment's Network access
   list, which only Chris can edit: if a fetch fails with a DNS or proxy error, ask him to add the host. Get at least:
   2 recent minutes, 1 older minutes, 1 agenda or packet from the same meeting as one of the minutes. If the script
   is refused or a page needs sign-in, stop and ask Chris to download them; do not find another route.
4. **Extract and read.** `pdftotext -layout`. A multi-page PDF with almost no text is a scan
   (`pdfinfo` Creator often names a copier): record it as needing OCR, never as "no votes".
5. **Budget changes.** Indiana: every unit posts proposed additional appropriations on
   `budgetnotices.in.gov` (unit page `Unit_View.aspx?unit_id=<n>`; find the id from the county list). Download one
   notice and record its codes. Transfers between lines inside a fund are not on that site: look in the packets.
   Other states: search for a state-run notice site before assuming there is none.
6. **Compare with what we store.** Treasury: does `treasury.municipalities` have this body, which years, and do its
   categories carry the same fund and account codes? Read small tables only; follow the big-table rules in
   CLAUDE.md.
7. **Write `SCOUT.md`** in the order above.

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
| SharePoint share link shows a sign-in page to a client without cookies | Monroe County IN | The script keeps a cookie jar and refuses a sign-in page; a sign-in page is not proof the file is private |
| Signed minutes are copier scans with no text layer | Monroe County IN | Record `needs OCR`; prefer an unsigned digital copy when both exist |
| Minutes posted months after the meeting | Monroe County IN | Record the lag; an agenda or a state notice can be earlier |
| Roll call split across a page break with a running header between names | Monroe County IN | Note it in Traps; the reader must strip headers before pairing |
| Agenda packets print the meeting's Teams ID and passcode | Monroe County IN | Never copy them into our files |
| Printed "[name]" after a tally lists abstainers as well as No votes | Monroe County IN | Record whom the list covers in Vote shape |
| A member leaves mid-meeting, so later roll calls have fewer names | Monroe County IN | Record the departure wording in Vote shape |
