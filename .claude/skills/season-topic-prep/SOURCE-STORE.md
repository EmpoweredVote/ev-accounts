# Source store — what to save, when

Every stage saves what it finds, so later stages, later topics, later seasons and the national research reuse it
instead of searching again. The store is plain JSON in the repo at `backend/data/source-store/`, committed with
each stage's PR. A later project (the database source-and-bill library) will import it, so the format is fixed.

- **Schemas:** `backend/scripts/lib/sourceStore.ts` (zod). The layout, ids and merge rules are in
  `backend/data/source-store/README.md`.
- **Write with the helpers**, not by hand: `upsertInstrument`, `upsertPerson`, `upsertJurisdiction` and
  `appendDeadEnd` from `sourceStore.ts`. They merge with what is already there (re-running a stage never
  overwrites), keep keys in schema order and validate. A small `npx tsx` script in your research folder that
  imports them and reads the collectors' JSON is the usual way.
- 🔴 **Before every commit:** `npm run source-store --prefix backend -- validate`. It exits 1 and names each broken
  file.
- `dead-ends.jsonl` is append-only and marked `merge=union` in `.gitattributes`, so two branches that each add
  lines merge without a conflict.
- **A run that cannot commit** (dry mode, or a test run of the skill) writes a staging copy with `--root
  <research folder>/<stage>/store-staging` (the helpers take any root, and `validate --root <dir>` checks it). Merge
  it into the repo store later, in a PR: `npm run source-store --prefix backend -- merge --from <abs staging dir>`.
  It uses the same merge rules and skips dead ends already present. An entry this store once held and removed stays
  out, and is printed. `--people <abs file of ids>` limits it to those people. 🔴 Never copy a store folder over the repo's.

## When to write each file

| File | Write it when | What it must carry |
|---|---|---|
| `jurisdictions/<scope>.json` | You fetch, or fail to fetch, a portal, a roster or a session list for a place, or you find a standing higher-law duty on the topic | Each portal with `works`, `blocked` or `needs-browser` and how to fetch it; roster and session-list URLs; duties per topic key with the citation |
| `instruments/<scope>/<id>.json` | You read a bill, ordinance, policy or resolution (census, Stage 1, Source path) | Official URLs; version (as filed, enrolled, adopted); operative text or a saved-copy reference; `sponsors` (prime, co, author or patron, as printed, with the version and a politician id once identity-checked); the single-subject verdict with season, codebook version and topic-list hash; higher-law duty note; **every vote** (date, body, motion, kind, tally, body size, each member's vote with politician id where matched) |
| `people/<politician-id>.json` | You find a source for a person's own words, a sponsorship or a term date, whether useful or not | URL, kind (`record` or `own-words`), topic keys, `useful` true or false, a note; term dates with their precision and source. **A roll-call vote lives on the instrument only**: do not write a person file for every voter. |
| `findings/<politician-id>.json` | Stage 5: a search for one person ends, whether it found anything or not | Each finding: `kind` (`record` or `own-words`), URL, date and precision, the **exact passage** for own words, the instrument and `act` for a record, `local_record` for a local ordinance or resolution, a plain note, `subjects` in plain words (not rung numbers), topic keys, provenance. One `searches` entry per search: topic, season, subjects, places, count found. Write with `upsertFindings`. |
| `dead-ends.jsonl` | A search finds nothing, or a portal blocks you, is paywalled, or robots forbid it | Date, scope or person, topic key, the query or URL, the result (`nothing`, `blocked`, `paywalled`, `robots`), who searched |

Read the store **first** at Stage 0 and on the Source path: `jurisdictions/` for portals and rosters,
`instruments/` for what is already found, `people/` for sources and term dates, `dead-ends.jsonl` so nobody repeats
a blocked search.

## Bill texts: one shared store, one command

🔴 **Never fetch a state or federal bill's text any other way** (`curl`, WebFetch, a script of your own, LegiScan). The
text is downloaded once, for every topic (CA_0776, CA_0777). From the repo root, with absolute paths:

```bash
npm run bill-text --prefix backend -- has TX-SB-13-2023                       # what we hold; no request
npm run bill-text --prefix backend -- get TX-SB-13-2023 --session 2023-2024 --special '' --out <abs dir>
npm run bill-text --prefix backend -- get IN-HB-1447-2023 OH-HB-8-2023 --out <abs dir> [--version introduced] [--original]
npm run bill-text --prefix backend -- put <bill> --file <abs file> --url <official address> --version <name> [--date D]
```

- It writes `<bill>.<version>.txt`: a `#` line (version, date, address, sha256, marks), then the text with struck words
  as `[-...-]` and added words as `{+...+}`. Default version: enrolled or chaptered, else the latest listed.
- 🔴 **Marks have three answers.** `NOT KNOWN` never means "no changes". Before you say a bill changes nothing, open the
  original (`--original`), then record it: `bill-text -- no-changes <bill> --version <name> --note "<what you checked>"`.
- 🔴 **Same number, two bills.** When a regular and a special session both hold the number, it stops and lists them. Pick
  with `--session` and `--special`, or give `--title`. Never guess.
- `NOT FOUND` is a gap, never "no such text". A refused address is remembered; do not work around it. If you reach the
  official document in a browser, save it with `put`, which checks that it is this bill.
- It answers "what does this version say", not "which version was voted on": match the version to the vote's date yourself.
- In the instrument record, cite the state's address and the sha256 from the `#` line. Voters never see our copy.
- City, county and school board texts are not in it: look in the local documents (next section), then save as below.

## Local votes and documents: look here before the web

For some places we already hold the council's or board's votes, sponsorships, minutes, memoranda and packet text.

**File a council or county sponsorship as two findings:** a `record` with act `sponsor`, and the resolution's words as `own-words`. Cite the
`record` for "proposed" or "co-sponsored". Filed only as own words, the summary check reads it as a statement and fails the verb
(two people on education-library-books, 2026-12-29).

🔴 **For every local or school-board official, run steps 1 to 3 before any web search.** No model call, no request to
the place's site. From the repo root:

```bash
# 1. Do we hold the place?
npm run local-record:documents --prefix backend -- --scopes
# 2. Votes and sponsorships of one person on one topic (seconds; reads through indexes)
(cd backend && npx tsx scripts/record-topics/candidate-record-items.ts --politician <uuid> --topic <key> --season <open|draft> --level local --out <abs file>)
# 3. The documents of that meeting, or every document that prints a phrase
npm run local-record:documents --prefix backend -- --scope <scope> --date <vote date> --out <abs dir>
npm run local-record:documents --prefix backend -- --scope <scope> [--from D] [--to D] [--kind minutes] --search "<phrase>"
```

- Step 2 gives leads, never evidence. Read the item and its vote in the step 3 document, and take the final-passage vote:
  one item often holds several votes on one day (amendments, a motion to postpone).
- 🔴 **"subjects the topic points at: (none)" means step 2 cannot see the topic, not that the person has no votes**
  (`surveillance-technology`, 2026-12-26). Then, and whenever step 2 finds nothing, search the documents for two or
  three plain phrases of the topic and for the person's surname with them.
- "Our copies do not show it" is a gap, never "it did not happen". Open what it could not read or date: `NOT READ` (a scan),
  `PARTLY READ` (pages without text) and `NOT PLACED` (a meeting document with no date we know).
- The words around a hit may be another speaker's, or a packet's draft. Read who says it before you credit anyone.
- Cite the official address on the file's `#` line, never our copy. Votes come from minutes or a memorandum; a packet
  or a passage marked `[agenda …]` is written before the meeting and proves no vote.

## Council, county and school-board records: `npm run council`

🔴 **One command for every place.** It looks in the documents above, then in the record system that the place uses, and saves the pages it cites:

```bash
npm run council --prefix backend -- "Duluth, MN" --words "tenant" [--words "renter"] [--from D] [--to D] --topic <key> --person <uuid>
npm run council --prefix backend -- "Duluth, MN" --file 25-016-O --text      # one file by its number, with its text
npm run council --prefix backend -- ALL --words "same-sex marriage" --topic <key>      # the title search (Legistar) of every place, for co-sponsors
```

- **Write a county with the word County.** Many cities and counties share a name.
- **Read the last line, and carry it into your notes in those words.** Only `NO MATCH` means searched and not there. `RECORDS DO NOT GO THAT FAR`,
  `CLOSED TO US`, `COULD NOT CHECK` and `PLACE UNKNOWN` are gaps, never "nothing found".
- `NO MATCH` covers what its line says was searched. Legistar is searched by title only: try the words a clerk would write, or the file's number.
- CivicPlus, OnBase and BoardDocs list meetings, so the command opens the minutes one by one and looks for the words: about 2 seconds a file, the newest
  60 (`--read N`). Give `--from` and `--to`, a year or less at a time. It reads the council, commissioners or board itself. Its last line names the
  other boards it did not read: if one of them is the body you need, add `--all-boards`.
  A long time without a meeting, a scanned page and a refused file each end in `COULD NOT CHECK`, with what is missing. The texts are kept, so the next topic does not open them again. A `QUOTE` gives the page of the file: open the `cite:` page and read the whole item.
- eSCRIBE lists its meetings and refuses the files to our tools: the line `CLOSED` names them by date for a person to open.
- `COULD NOT CHECK … no reader yet`: read the page it names with `npm run page -- save`, one meeting at a time. Never write a loop or a fetch script.
- `CLOSED TO US`: put the page it names on the list for a person to open. Never send another browser name or header to get in.
- A vote under `NAMES WORKED OUT` was not printed by name: say so in the finding. A record with no names says where the minutes are.
- Cite the `cite:` page or the page of the vote, never the data service.
- `PLACE UNKNOWN`, and you found the system yourself: add the line to `backend/data/council-places.json` with how you know that it is this place's.

## The topic-list hash

Every single-subject verdict records `topic_list_hash`: SHA-256 of the season's served topic keys, de-duplicated,
sorted, one per line with a trailing newline. Print it with
`npm run source-store --prefix backend -- topic-list-hash --season <open|draft|uuid>` (Season 3 draft, 60 topics,
on 2026-10-22: `a7b0076a…`). Two verdicts with the same hash were judged against the same list. Never write
`pilot-unrecorded` for a new verdict.

## Ids

- People: the politician UUID. Only matched people get a `people/` file; unmatched members keep their printed name
  inside the vote.
- Jurisdictions: the steward scope form `federal`, `state:wa`, `county:53033`, `place:5363000`, and
  `school:<7-digit geoid>` for a school district (the geoid `essentials.districts` holds for the school district
  row, e.g. `school:5103840`). A school district never uses `place:`.
- Instruments: jurisdiction prefix, instrument, year, e.g. `WA-ESSB-5044-2021`. Companion bills are two instruments.

## From the census brief to the store

Collectors write what [templates/BRIEF-census-local.md](templates/BRIEF-census-local.md) and
[templates/BRIEF-census-state.md](templates/BRIEF-census-state.md) ask for. Save it in the store's
terms:

| Census brief | Store |
|---|---|
| member vote `yes` | `yea` |
| member vote `no` | `nay` |
| member vote `abstain` | `abstain` |
| member vote `absent` | `absent` |
| member vote `recused` | `recused` |
| state roll call `yea_names` / `nay_names` | one member each, `yea` / `nay` |
| state roll call `absent_names` | one member each, `absent` |
| state roll call `not_voting_names` | one member each, `abstain` |
| state roll call `other_names` (older briefs, not split) | `absent` when marked excused or absent; `abstain` when marked not voting or present; a `note` on the vote when the page did not say which |
| `sponsors` / `prime_sponsors` | `sponsors` (role `prime`, `co`, `author` or `patron`; never appended to `operative_text`) |
| `names_from` | a vote `note` when it is `reader summary` or `news` (the identity step re-reads those) |
| record type `ACTION_ITEM_NAMED` | a vote with `kind` `action-item` and every named member |
| record type `ACTION_ITEM_TALLY` | a vote with `kind` `action-item`, the tally and `members: []` |
| record type `CONSENT` | a vote with `kind` `consent`, or `en-bloc` when the minutes say en bloc |
| record type `OTHER` | no vote (save the instrument only if its text is useful) |
| state or federal `rollcalls` entry | a vote with `kind` `roll-call` |
| `body_size` | `body_size` |
| `tally` / `yeas`, `nays` | `yes`, `no` (and `absent` when the count is printed); an inferred count gets a `note` |
| `motion_quote` / `motion` | `motion` |
| `url_minutes`, `url_item`, `url_other` | `urls` (official pages only) |
| `content_terms` / `operative_parts` | `operative_text` |
| `state_duty_note` / `higher_law_note` | `higher_law_duty` (omit when "none cited") |
| `other_subjects` | input to the single-subject verdict, recorded in `single_subject` once ruled |
| `own_motion` | not stored on the instrument; it goes in `stage0/gates.tsv` |

## Provenance

Every instrument, person source and portal records who fetched it (`fetched_by`), when (`fetched_at`, ISO), how
(`method`: `webfetch`, `curl`, `browser`, `ocr`, `api`, `hand-saved`, or `unrecorded` for an imported source that
never recorded one) and, for a saved copy, its path and SHA-256.
A hand-saved source keeps the existing rule: the source and method on its first line, with the runner's OK.

🔴 **An address is only an address.** Write a finding's `url` with no space in it (`%20` for a space) and no remark after
it; a remark such as "403 via curl" goes in the note. The summary writer refuses the rest, and `source-store -- validate`
now reports it. An instrument's `urls` may hold older remarks: take the plain address from it, never the whole line.

## Large copies stay out of the repo

PDFs, page captures and OCR output are **not** committed. Text extraction drops strike-through: when a saved PDF
shows markup, also keep the rendered page images (`pdftoppm -png`) as saved copies, and say in the instrument's
`operative_text` which words are struck. Keep them in the research folder (for example
`stage1/raw/`) and reference them from the store by path and SHA-256 (`shasum -a 256 <file>`), in
`provenance.saved_copy`. A later reader finds the copy by its hash.

## Web pages: one private store for every topic

Chris Andrews, 2026-12-26: "we want this to be available to other topics". A page saved for one topic often answers another:
a voter guide questionnaire asks about ten topics at once.

- **Before you search for anybody**, look in the pages already saved, for every topic (from `backend/`, about a second per
  1,500 people, no model):

  ```bash
  npm run page -- find --words "<regex>" --people <file of ids> --out <stage5>/saved-page-hits.tsv
  ```

  It asks the store in Supabase (CA_0799), so it works on any computer. `the store did not answer` in its output means that
  only this computer's lists were searched: run it again before you write "nothing found".

  A hit only shows that the words stand on a page saved for this person. Read the page: who says it, and is it this person?
  Pages that have the words and name nobody go to `<out>.nobody.tsv`: match them by the name on the page or in the address.
  🔴 `N pages were NEVER READ` in its output: under 400 characters came for them, so no hit there is not "nothing found"
  (`<out>.unread.tsv` names the people; STAGE5.md section 9 says what to do with them).
  🔴 `store:<sha>` in the `file` column means that the page is in the store only. A script of your own must read it with
  `saved_pages.text_of(os.path.join(saved_pages.CACHE, name[6:]))`. Opened as a file it fails, and a script that catches the
  error skips it without a word (2026-12-30: 3,378 of 19,115 files).
- 🔴 **Save every page with one command**, script or session:
  `npm run page -- save --url "<address>" --topic <key> --people "<ids>"` (`--nobody` when it is about no one; `--urls <file>` for a
  list, one `address<TAB>ids` a line). It asks the robots file, waits between pages of one site, keeps the page on this computer
  with its address and date, and sends it to the store. If the store does not answer, the page waits and goes with the next `save`
  or `npm run page -- sync`. A script of your own calls `saved_pages.keep(...)` for what it saved.
  `pagesOneDoor.test.ts` fails when a script in the repo saves pages another way, and when a skill sends a session to the web
  without naming one of our stores.
- **`save` looks in the store before it opens a page.** `ON FILE` = we had it: nothing was opened, your people and topic were added to
  our copy, and the line names the text to read and the day it was saved. Use `--again` when the page may have changed since (a
  campaign's issues page, a running list). A step that proves a quote is still on its page always reads the live page.
- 🔴 **`ON FILE` gives you text, and text has no links.** A script that opens a person's site and follows its links must first bring back the page
  as it came (`original --url`), and ask for one fresh copy (`save --again`) when the store has no original. Without that the site counts as
  read after its front page, and nothing says so. Healthcare, 2026-12-30: on 509 of 1,520 own sites in seven searches no link was followed for this reason; on the
  eighth list the repair opened 39 more pages on 10 of 26 sites, one of them a candidate's "Priorities" page. After a crawl, count the
  front pages whose links could be read. Never write "nothing found" on a site where they could not.
- **Members' own sites on one server are one site** (`*.house.gov`, `*.senate.gov`, California's caucus sites): one page at a time across
  all of them, and after 5 refusals in a row the site is asked nothing more (`NOT OPENED ... not asked`). On healthcare (2026-12-29) six
  commands side by side opened about 5,000 house.gov pages, the server shut us out, and 2,000 more requests followed. Give all pages of
  such a server to ONE command. A page not asked is unread, never "nothing found".
- 🔴 **A 404 from `votesmart.org` is no proof that the page is gone.** Its statement pages now stand on `justfacts.votesmart.org`,
  which bars us (the same kind of address and number; not proved page by page). Healthcare, 2026-12-31: 205 such addresses had counted as read, and a person whose own page
  spoke about the topic stood as "nothing found". `find` now lists them under `NEVER READ`. Put them on the list of pages to open with a
  person, and check whose page it is: Vote Smart titles name no speaker, and three of the pages opened that day were another person's.
  Then follow the `Source:` link at the end of the statement: that page is what we read and cite, never Vote Smart's copy (STAGE5.md, "A Vote Smart page is a pointer").
- **A site that never answers is left alone after 5 requests in a row** (`NOT OPENED ... not readable: the site gave no answer`). Before
  2026-12-29 one site that let every request hang for 60 seconds held up the pages of all other sites in the same run. Where only
  one part of a site (`/directory/...`) leads to a dead server, only that part is left alone. Such a page is
  unread, never "nothing found".
- 🔴 **A run that ends with `NOT A RESULT ... the network was down` (exit 3) has to be asked again, and a script that reads its log must know that.**
  Its lines say `NOT OPENED ... not readable`, the same words as for a closed site. School vouchers, 2026-12-31: a short outage in step 30
  put 748 addresses of a second search on the "closed" list, and no later round asked for them; asked again an hour later, 437 of them gave text.
  Search the logs of every search for `NOT A RESULT` before anyone is called "nothing found". Ask once more, then leave it.
  ⚠ The message can also be a false alarm: it counts sites, not addresses. Healthcare, 2026-12-31: 347 of 353 addresses stood on two sites
  that refuse our tool, and two small sites that answered set it off twice. If it comes again on the second round, look at what each
  site's robots file answers: 401, 403, 429 or an empty 202 is a refusal, so the site is closed. Ask a third time only for sites that answer 200.
  Before a large repeat, leave out the sites that always refuse or may never be cited: they were 401 of 1,064 addresses in one healthcare run.
- **A page without an address is refused,** and one from a site that bars us is never opened by the command.
- **The originals leave the Mac, the texts stay** (2026-12-29: originals were 10 GB of the 11 GB). `npm run page -- verify`, then
  `npm run page -- tidy --go`, deletes each `.html` / `.pdf` / `.raw` in `saved-pages/` that the store gave back byte for byte and that is
  older than 24 hours. Run both when a topic closes. While a topic runs, the topic runner does it: before each step it starts
  `npm run page -- clean --hours 3 --go` (both commands in one, one at a time on the Mac) in the background, because two topics saved 19 GB of
  pages in one night (2026-12-30). A topic worked without the runner needs that command by hand, once a day. A missing original is normal and never means that the page was not saved. To look at
  the page itself (a circled answer, a highlight): `npm run page -- original --url "<address>" --out <file>`.
- **A search's own originals leave too** (2027-01-01: 4.2 GB stood in the search folders of two topics, 99% of it in the store). `tidy` and `clean` also
  take `<unit>/html/orig-<hash>.html` under any topic folder, when the store gave the same bytes back and nothing in that unit changed for 24 hours.
  A script that reads links from such a file first brings missing ones back (`need_links` in the search's `pg.py`, or `page -- original`). Never read a missing one as "no links".
- **HTML is stored compressed** (gzip, since 2026-12-30), under the page's own sha256. Our commands unpack it. A file taken from the bucket
  another way may be gzip although its name ends in `.html`; code older than PR "HTML stored as gzip" reads it as NOT MATCHING: merge master.
- 🔴 **Cite the original address, always.** Our copy is private, for research and proof: never link it, never show it to a voter.
  `npm run page -- link --write` adds the pointer `provenance.saved_copy` to each finding whose words stand on our copy; the
  finding's `url` does not change. It also sets the method to `hand-saved` when a finding on a site that bars us stands on a page a person
  opened; a finding there with another method fails CI. Run it (with `--people <file>`) before the commit of new findings.
- **A topic does not close while a page is missing:** `npm run page -- check --topic <key>` exits 1 while a page waits, a list line
  is not in the store, or a new page file has no address. `check-explained.ts` runs it.
  A script's working copies (`pages/<first 24 of sha256(address)>.txt`, and a batch's `pages/<sha1(address)>.txt`) pass when
  `pagemap.json` beside the folder lists the address and the store has it. A bill text that the bill store holds byte for byte passes too.
  🔴 The check prints only ten files. Get the whole list first and sort it by folder: on campaign finance (2027-01-01) 4,701 files were
  2,721 copies of stored pages, 168 bill texts, 964 pages never sent (most of them the Congressional Record, whose address follows from the file
  name) and about 450 files of official sites. So hand over a page when it is fetched (`saved_pages.keep`), never at the end.
  A folder of bill texts gets a name that starts with `bills` (the check leaves those out); leave a link at the old name for the scripts.
  🔴 It looks at the pages we saved, never at the pages we **cite**: border-security closed with a clean check while 1,016 cited
  addresses had no copy, because a session had read them without `save` (2026-12-27). So before a topic closes, list and save those too:

  ```bash
  npm run page -- link --out <stage5>/left.tsv
  awk -F'\t' -v k=<key> '$5=="page not in the store" && (","$3",") ~ (","k",") {p[$4]=p[$4]" "$1} END{for(u in p) print u"\t"substr(p[u],2)}' \
    <stage5>/left.tsv > <stage5>/cited-not-saved.tsv
  npm run page -- save --topic <key> --urls <stage5>/cited-not-saved.tsv
  ```

  Take the bill texts out of the list first: they come through `bill-text`, never through `save`. Then run `link --out` again: "the
  words are not on our copy" means that the page changed, moved, or keeps the words in a linked PDF. Look at each one.
  `link` itself reads past "he said" between two halves of a quotation, page, footnote and line numbers, and PDF columns. What is
  left was, for 98 quotes of border-security (2026-12-27; no placement changed): words of the speaker left out without "[…]", or two
  passages in the wrong order (correct the passage to the page's words; the id changes, so carry it into the code files); a scanned
  PDF (read its pictures, save the text beside the PDF); a meeting page of our own (save the transcript from
  accounts-api, `/api/meetings/<id>/transcript`, under the page's address); a page that refuses us (a person opens it;
  pasting the text into the chat is enough, no download is needed: save it as a `.txt` with who opened it, through `save --manifest`).
  "Under four words, too short to prove by script" is no fault: read the words on the copy, or store the whole sentence. With `--people`
  the list covers every topic of those people, so read the topic column before you call it your topic's gap (abortion, 2026-12-27).
- **A page you saved in the browser is two files with one name:** `.html`, the whole page as it came (the proof), and `.txt`, its text with
  `Address:` and `Opened:` lines (for reading). For a PDF keep the PDF and the `.txt`. No screenshots: they cannot be
  searched and cost tokens at every look. Files stay in the topic's research folder, never in the repo: the repo is public,
  and the pages belong to others.
- **Then hand it over:** `npm run page -- save --manifest <tsv>` (columns `file url people topic how date`). Name
  **everybody** the page speaks for, by id: all signers of a letter, all candidates of a questionnaire. The command prints
  `FOR <file> <names>`: read the names. An id of another candidate in the same pamphlet passes every other check (2026-12-28).
- **Store what the page answers on every topic**, not only yours: one finding per answer, with that topic's key. Leave the
  coding to that topic.
- Pages that older scripts saved came in with the scan in `.planning/research/person-pages` (its README), then
  `npm run page -- sync --lists`. About 10,000 files had no address in any record and could not go in.
- Some pages are kept and never found: sites that bar us and VOTE411 (`usable = false`). A copy is not permission to use it.

## Working files of a closed topic: private storage, then off the Mac

The order of the steps is STAGE5.md "Closing a topic", part 3. This section holds the rules.

Chris Andrews, 2026-12-27: put the research files in Supabase, then delete them, "other than the Legiscan and Open States files".
Only when the topic is closed, no session uses its folder, and `npm run page -- check --topic <key>` says 0 wait and 0 are not
in the store. Pages with an address go into the store of web pages above and nowhere else. The rest (notes, readers' answers, undo
files, before-and-after copies, old page files without an address) is no evidence and is never cited; it goes here:

```bash
# from backend/. <topic folder> is the real folder name, not a link
python3 scripts/legiscan/research_copies.py save <topic folder>        # pack, store, read back; can stop and go on
python3 scripts/legiscan/research_copies.py free <topic folder>        # the plan; add --go to delete what was read back and is equal
python3 scripts/legiscan/research_copies.py find <topic folder> <regex>          # which piece holds a file
python3 scripts/legiscan/research_copies.py restore <topic folder> <piece>       # put it back; never writes over a file
```

- The list is `scripts/legiscan/research-copies.tsv`: commit it before `free --go`. Without it nobody finds the pieces.
- Links are never followed. Look first whether another folder links INTO this one: `s3-prep-gun-policy/stage5/legiscan/ds` is the
  place of the LegiScan sessions of most topics, and `s3-prep-voting-rights/stage5/remaining-states/{ky,tn,sc}/bills/legiscan` of more.
  🟢 **Since 2026-12-29 the bill sessions live on the Mac packed, one small file each, in `legiscan-cache/packed-copies` (0.6 GB in the place of 25).**
  Python tools and the evidence tools in TypeScript (`LEGISCAN_DATASETS`) read them in memory at the SAME paths as before (`backend/scripts/legiscan/packed.py`): use `_door` and the old paths, and never unpack, copy
  or download a session. An empty or missing folder at such a path is normal and never means "no votes". `ls`, `grep`, `find` and `jq` do NOT see a packed
  session: use Python, or bring one folder back by hand (below). A worktree older than this rule fills the disk again: merge origin/master first.
  🔴 Never delete `packed-copies`: it is what the tools read.
  A new session is stored, read back and listed by the tool that fetches or converts it. `NOT STORED` in its output means that the only copy is on this Mac: run the command it
  names, then commit the changed lists in `backend/scripts/legiscan`. Then `npm run session -- tidy --go` may take the folder off the disk.
  🔴 Never delete by hand (only `session -- tidy --go` may) a `ds` folder, a link, `_lists`, `_masterlists`, anything else in `legiscan-cache/`, or `bill-history/`. A session folder
  that is not in `sessions.tsv`, or that is not equal to its stored copy, has no second copy: it stays.
- A script in the repo that reads sessions uses the one door, never `glob(<ds>/<ST>-*)`: `_door.files(ds, 'TX', '*', '*', 'bill', '*.json')` (Python) or `sessionFolders` (TypeScript), see
  `scripts/legiscan/README.md`. By hand: `npm run session --silent --prefix backend -- session <ST>-<id>` (this puts a real folder on the disk; so do the
  bill-history and member-ids scripts). When done: `npm run session --silent --prefix backend -- tidy --go` deletes the folders that equal their packed copy and that no tool asked for in 24 hours. A link in a `ds` folder stays when
  its session leaves the Mac; never delete the links.
- 🔴 A loose Python script in `.planning/research` that globs session folders sees one that left as "no votes". Put this line at its top:
  `import sys;sys.path.insert(0,'/Users/chrisandrews/Documents/GitHub/.planning/tools');import bill_sessions`. Then `glob`
  and `open` read the packed sessions, or stop; nothing goes on the disk. Name the states: `glob('<ds>/*/*')` unpacks all 710 in memory, one after another.
- `grep` the other topics' NEXT files and scripts for the folder's name before `free`: a method that another topic copies (gun-policy
  copies the search scripts of border-security) is set aside and put back in its place after it.
- These stay on the Mac: files at the top of the topic folder and of each stage folder, `stage5/codes`, `stage5/blind-check`, `stage5/legiscan`.
- 🔴 Before `save`, write the topic's two lists in `TOPICS` at the top of the tool (`s3-prep-voting-rights` is the worked example):
  - **Left out: never stored, never deleted.** Every folder with "legiscan" or "openstates" in its name is left out by itself. Raw data also
    sits under other names (`winners21/ds21`, a `masterlist.json`, bulk rows of votes), so search the files for `roll_call_id`, `people_id`
    and `change_hash`, and for bulk rows of votes without those names (count `"yea"` and `"nay"` a file: gun-policy had 13 such files). Leave out a browser profile too: it holds cookies and sign-ins, and the check for our own keys does not see those.
  - **Stays here, stored as well.** What the topic's start file names; folders that scripts of other topics read (search them for the folder
    name); the folders of saved bill texts that the source store points at (`saved_copy`: `git grep <topic folder> -- backend/data`),
    because `bill_readers.py` and `bill_table.py` open them; every folder of coded results; and what a link in a kept folder points at.
- `free` prints what is left out. Read that list and the plan before `--go`.
- 🔴 Pages without an address stay here. Run `npm run page -- check --topic <key>` before and after `free --go`: the number that "have no saved page" must be
  the same. It prints only the first ten, so do not guess the folder (homelessness: 33 of 138 lay in other folders, went, and were put back).
- When other topics read the folder in many places, name what MAY go (`only(...)` in the tool; `s3-prep-abortion` is the example): originals of pages
  and raw downloads go, everything else stays. Page texts always stay: `named_elsewhere.py` reads only the copies on this Mac. Look for hard links
  first (`e58/gran` and `e58/tool/pages` were one file under two names): the space comes back only when every name is gone.

## One-time import of the pilots

What the Season 3 pilots already hold in structured form (instruments, tallies and member votes, rosters, session
lists, term starts, blocked portals) is imported once by
`npm run import:pilot-sources --prefix backend -- --research <absolute research root>`. Free-text notes are not
converted. After the import, a run reads the store like any other.
