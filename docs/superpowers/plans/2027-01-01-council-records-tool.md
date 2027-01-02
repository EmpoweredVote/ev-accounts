# Council Records Tool Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One command, `npm run council`, that finds council, county and school-board records for any place we cover and says plainly what it could not read.

**Architecture:** A place list names each government's record systems. One Python reader per system returns records in one shape. The command asks our own store first, then each system, prints one outcome, and saves public pages through `npm run page`.

**Tech Stack:** Python 3 standard library, `page_store.Fetcher`, vitest as the test runner.

**Spec:** docs/superpowers/specs/2027-01-01-council-records-tool-design.md

## Global Constraints

- A browser name only on `<city>.legistar.com` and `webapi.legistar.com`; never fetch `legistar1.com`. Use `page_store.Fetcher` unchanged.
- robots.txt first; a refusal is printed, never worked around.
- Tests use saved samples and make no request to an outside site.
- No migration, no change voters see, no LegiScan call.
- Outcomes and exit codes exactly as in the spec's table.

## Review Focus

- A city and a county with the same name: never answer for the other one; list what exists. (Task 1)
- A period that the system covers only in part: say which part was not covered. (Task 3)
- Words with an apostrophe or `&`: the search must not break or fail silently. (Task 2)
- A short word inside a longer one (`rent` in `concurrent`): left out, and counted. (Task 2)
- The data service answers with an error page or not at all: `COULD NOT CHECK`, never `NO MATCH`. (Task 2, 3)

### Task 1: Place list

**Files:** Create `backend/data/council-places.json`, `backend/scripts/council/{places,systems}.py`, `backend/scripts/council/test_council.py`, `backend/scripts/council/council.test.ts`

**Produces:** `places.load() -> list[dict]`; `places.find(text, L) -> (list[dict] matches, list[dict] near)`; `systems.SYSTEMS: dict[name, {open: bool, why: str, reader: str|None}]`

- [ ] Tests: `find("Duluth, MN")` gives `place:2717000`; `find("Riverside, CA")` gives no match and lists Riverside County as near;
  `find("Washington County, OR")` gives only Oregon's; `find("Columbus, GA")` has no `legistar`; `find("place:2717000")` works.
- [ ] Tests on the file: ids are unique; every system is in `SYSTEMS`; every address is http(s) with no `&amp;`; every Legistar client belongs to one place;
  none of the 12 known wrong pairs is present.
- [ ] Run, see them fail; write the code; run, see them pass; commit.

### Task 2: Legistar reader

**Files:** Create `backend/scripts/council/{ask,records,legistar}.py`, samples in `backend/scripts/council/fixtures/legistar/`

**Produces:** `ask.Ask(folder, fetcher).json(url, days) -> object`, `.page(url) -> (final address, text)`; raises `ask.Closed(why)`, `ask.Down(why)`.
`records.Query(words, start, end, file, limit, text)`, `records.Answer(items, first, last, notes, more)`; `legistar.search(system, q, ask) -> Answer`; `legistar.marked_text(rtf) -> str`

- [ ] Tests from a saved Duluth file (25-016-O): 6 Yea and 2 Nay with names, mover Tomanek, tally 6-2, the citable address with `LegislationDetail.aspx?ID=…&GUID=…`, the vote page;
  an apostrophe is doubled; `rent` does not match `CONCURRENT` and the count is noted; a file voted on in the period but introduced before it is found;
  403 raises `Closed` and names the public search page; no answer raises `Down`; papers on `legistar1.com` are listed as closed and never asked; struck and new words are marked.
- [ ] Run, see them fail; write; pass; commit.

### Task 3: The command

**Files:** Create `backend/scripts/council/council.py`; modify `backend/package.json` (`"council"`)

- [ ] Tests: each of the six outcomes with its exit code; mixed systems rank as in the spec; a period partly covered is named; found pages are given to `saved_pages.save` once; our own store is asked first for a held place, and a failure there is printed.
- [ ] Run, fail, write, pass. Try it live on five places (one per outcome). Commit.

### Task 4: Wire it in and remove what it replaces

**Files:** `.claude/skills/season-topic-prep/{SOURCE-STORE,STAGE5,LOCAL}.md` and its two local templates; skills `research-stances`, `scout-jurisdiction`; agent `politician-stance-researcher`; `CLAUDE.md`; `backend/scripts/pagesOneDoor.test.ts`; `backend/scripts/stance-news/`

- [ ] Test: `pagesOneDoor.test.ts` fails when a guide prints a hand-written `webapi.legistar.com` recipe, and when a guide names the scattered scripts.
- [ ] Replace each recipe by the command. Delete the lookup scripts that it replaces; keep the whole-year sweeps (`divided_votes.mjs`, `member_votes.mjs`, `_office_record.mjs`): they answer a different question.
- [ ] Run the vitest files that touch this; open the pull request.

### Tasks 5 to 8: CivicPlus, OnBase, eSCRIBE, BoardDocs

Done in one pull request, because all four only list meetings and share `minutes.py`. Was planned as one each: save samples from two places, write the reader against the Task 2 interfaces, set `reader` in `systems.py`, try two places live.
