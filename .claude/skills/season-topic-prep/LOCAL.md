# Stage L — the local inventory

Stage L runs **once per city**, topic-blind, before any local topic uses that city. It lists what the council acted
on in a window, checks the list through eight gates whose pass marks are fixed before the run, and writes a trust
file. Only a trusted city feeds Stages 0–5 for a local topic. The design and its reasons:
`docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`. The rulings it rests on: [RULINGS.md](RULINGS.md)
"Local rulings" (LR1–LR9). The tagging rules: `docs/codebook/local-inventory-tagging.md` (the tagging codebook).

City folder: `<research root>/local-inventory/<city-slug>/`, local, never pushed. Every command takes
absolute paths ([reference/settings-and-commands.md](reference/settings-and-commands.md) "Running the CLIs"); a relative path exits 2 with "give an absolute path".

**Store root.** Every saved text for a city lives under one folder, `<abs city>/store-staging` (the staging
store). Every `store_path` and `text_store_path` in every file is relative to it, never absolute and never
climbing out with `..`. Each file is checked by its real path, so a link inside the store that leads out of it
is refused too. Fill `{{STORE_ROOT}}` in every brief with it, and pass it as `--store`.

**Store file names.** An item's own text is `store-staging/items/<item id with every ":" replaced by "_">.txt`
(item `place:1800001:2026-06-10:7` is `items/place_1800001_2026-06-10_7.txt`: `:` is not allowed in a Windows file
name); a meeting's minutes are `store-staging/minutes/<YYYY-MM-DD>.txt`. The code does not enforce the names; the
saved-text checks (step 6 and the gates) do the enforcing.

**The real-text rule.** Every saved text a verdict rests on — a record's text, a hidden item's text, the minutes
behind a hand-read meeting, a confirmation or a known vote — must: sit in the store by its real path; not be empty;
hold its quote (whitespace collapsed) when it has one; hold at least **200** characters once the quote and the
item's title are taken out (`MIN_TEXT_BEYOND_QUOTE` in `schema.ts`), so a caption, or a caption with the quote
pasted under it, is refused; and, for minutes, hold the surname of every member it is cited for, as printed. One
helper applies it everywhere (`realTextProblems` in `schema.ts`).

**The shared files**, beside the city folders in `<research root>/local-inventory/`:

- **`topics.json`** — exactly a JSON array of strings: the served topic keys of the target season, for example
  `["housing", "policing", "residential-zoning"]`. Every tool rejects any other shape. Write it from the target
  season's composition (`/admin/seasons`, or the season's pinned topic list in the topic-prep notes); it is the
  list the cities are trusted against, so changing it later makes every trust file read as not usable.
- **`topic-questions.md`** — one line per key: the key and its question text, never the rungs. This is the one
  path every brief pastes `{{TOPIC_LIST}}` / `{{TOPIC_QUESTIONS}}` from.
- **`duties.json`** (census only) — a JSON object of item id → `true`, for each on-topic record where the council
  was carrying out a duty a higher law sets (for example a state-mandated hearing or a ministerial approval),
  for example `{ "place:1800001:2026-06-10:7": true }`. The runner writes it by hand, from the text of each record
  on the census topic; an item left out counts as `false`. `{}` is a valid file.

## Hard rules

- 🔴 **No database write, revision row, migration or `--season draft` batch without the runner's explicit yes.**
  Stage L writes nothing to the database at all. Its output is files in the city folder, including its saved texts
  in `<city>/store-staging`. `source-store merge` copies only JSON records into the repo store, never these texts,
  so the Stage L texts stay in the city folder (local, never pushed).
- 🔴 **Drafters never read the `local-inventory/` folder or the tagging codebook.** Both name instruments, votes
  and members. Put both on every Stage 2 drafter's forbidden list (`{{FORBIDDEN_PATHS}}` and `--forbid`).
- 🔴 **The marks are never changed after the hash.** `prereg.json` is hashed into `prereg.sha256` before any sample
  is drawn or any second reading starts. The draw refuses to run if the hash is missing or does not match. A run
  that fails is redone with a **new** pre-registration and a new seed; the old one is kept in
  `<city>/prereg-runs/`. Never adjust a sample until it passes.
- A gate that has never been seen failing is not a gate. Each gate prints the count it examined, not only its
  verdict. Read the count.
- Coverage rows (news) stay **leads** in Stage L. A quote becomes evidence only at Stage 5, through the quote check
  and the own-words hold.
- Fetching manners as in SKILL.md. Public APIs may be read in bulk; meeting portals one item at a time. A blocked
  page is a gap with its reason, never "none".
- No party names anywhere.

## Two statuses for an item

- **Lead:** tagged from its title or summary. Counts in no record column.
- **Record:** the full ordinance, resolution or motion text was fetched, saved to the source store and read. The
  sentence that puts it on the topic is quoted in the file (`deciding_quote`), with the store path
  (`text_store_path`). Only a record feeds a census, a test set, a pattern or a seat.

Consent items are always leads (LR4). `item_kind` (`policy`, `project`, `step`, `statement`) is set only on a
record, and only from the full text, never from a title (LR2).

A **pattern** (LR3) is one member's Yes/No votes across `project` records on one topic. It needs at least **5** votes
the member cast (absences do not count), always prints its count ("14 of 15 Yes"), and shows a side only. In the
inventory table it is provisional until every vote in it is confirmed (not worked out) and has passed LR1.

## Files in a city folder

| File | Written at | What it holds |
|---|---|---|
| `prereg.json`, `prereg.sha256` | step 2 (`local:sample prereg`) | seed, quotas, marks, hand-read rule, codebook version, excluded ids; its hash |
| `roster.json` | step 4 (the collector); checked in step 3 | every member in the window, with dates and an official source per date |
| `full.json`, `deep.json` (optional) | steps 4–7 | the inventory: the full pass, and earlier years limited to subjects the full pass found |
| `calendar.json` | step 4 (the collector) | every meeting on the city's own calendar in the window, `in_file` or a `gap_reason` |
| `known-votes.json` | step 8 | at least two votes held from a separate source, one split |
| `draw/draw.json`, `draw/pass1-worklist.json` | step 8 (`draw`) | the seeded draws (the seeded hand-read meeting holds an own vote unless the draw printed `FALLBACK`) and the pass-1 worklist |
| `hidden.json` | step 8 | G7: the full-text reading of each hidden-sample item |
| `draw/pass2-worklist.json`, `draw/pass2-missing-text.json` | step 8 (`worklist2`, after `hidden.json`) | the pass-2 worklist (the `pass2_records` draw and the hidden items); ids with no saved text (must be empty) |
| `store-staging/` | steps 3–8 | every saved text; each one a verdict rests on is hashed in the trust file |
| `hand-read.json` | step 8 | G5(b): the two meetings read by hand from the minutes, every minuted item with its match |
| `second-reader/pass1.json`, `pass2.json` | step 8 | the second readers' tags |
| `second-reader/agreement.md` | step 8 | the three G8 figures |
| `second-reader/resolved.json` (optional) | step 8 | the owner's rulings on disagreements where the first reader stands |
| `second-reader/hidden-rulings.json` (optional) | step 8 | the owner's ruling on each hidden item a second reader put on a topic |
| `second-reader/disagreements.md` | step 8 | every disagreement, both readings and the resolution. **Required** whenever there is one |
| `trust.json`, `TRUST.md` | step 9 | each gate, its mark, the count, the result; the hashes; the codebook version; the rulings; the blindness check on each second reader's transcript |
| `confirmations.json` | any time | worked-out votes confirmed from the minutes. **Never hashed.** |

## File shapes

`local:trust` reads these files strictly: a missing or malformed file fails the gates that need it, naming the file.
Each shape below is copied from the zod schema named beside it (all under `backend/scripts/local-inventory/`).

- **`roster.json`** — `RosterFileSchema` in `roster.ts`:
  `{ "city": { "name", "state" (two-letter USPS code), "scope" ("place:<7 digits>") }, "members": [{ "name", "seat",
  "from" (YYYY-MM-DD), "to" (YYYY-MM-DD, or null while sitting), "source_url", "store_path", "aliases" (optional:
  other printed spellings of this person), "person_id" (optional) }] }`. Every tool turns a printed name into a
  roster person the same way (`resolveMember` in `roster.ts`), among the members seated on the vote date: an alias
  spelled exactly as printed; the full name (every word, Jr./Sr. kept), then the name with middle initials aside;
  then a bare surname equal to the member's whole surname; then an initial and surname ("A. Smith"). Two
  candidates, or none, is an error naming them. "Ann Smith" never matches "Mary Ann Smith" unless an alias says so.
  - **A printed suffix must be the member's own.** "Pat Park Jr." is only Jr.; "Pat Park Sr." printed when only Jr.
    sits is an error, never Jr. A bare "Pat Park" with both seated is an error naming both, unless one of them
    carries "Pat Park" as an alias. The same holds when one of the two carries no suffix: with "Pat Park" and
    "Pat Park Jr." seated together, a bare "Pat Park" is an error naming both.
  - **An own-name alias sends every bare printed name to its holder.** Give "Pat Park" as an alias to one of them
    and every bare "Pat Park" (and only the whole string "Pat Park") on a date when both sit becomes that person,
    including a "Pat Park" that meant the other one. Add it only when the record never prints the other one bare;
    if it prints both bare, the record cannot tell them apart and those votes must not be used.
  - **An alias matches only the whole printed string** (case, punctuation and spacing aside, every word kept):
    alias "B. Smith" matches "B Smith" and nothing else, and an alias never takes part in the surname or
    initial steps. **An alias may not fit another member seated at an overlapping time** by any name step (their
    full name, their bare surname, their initial and surname): `local:trust` G2 refuses it, naming both, and a
    printed name that is one member's alias and fits another seated member is an error naming both.
  - **A person is the row's `person_id`, or else its full `name`** with every word kept, middle initials and
    Jr./Sr./II/III/IV included. Two rows with the same key are one person at different times (they may not
    overlap). `person_id` is the escape hatch for two different people with truly identical printed names: give
    each a different one. **A `person_id` names one person:** rows that share one must carry the same full name,
    or one row's name must be an alias of the other (a name change); a seat id is not a person id.
  - **G2 opens every source.** Each `store_path` must be a saved text under the store root (by its real path), not
    empty, and must hold the surname of every member it is cited for. Those texts are hashed in the trust file. Two back-to-back rows in one seat whose names differ only by a generational suffix, or
    by one having none ("Pat Smith" then "Pat Smith Jr."), are refused until each carries a `person_id`: by name
    alone it is ambiguous whether they are one person or two.
- **`known-votes.json`** — `KnownVotesSchema` in `known.ts`:
  `{ "votes": [{ "item_id", "source", "source_url", "store_path", "quote", "members": [{ "name", "vote" }] }] }`,
  where `vote` is `yes`, `no`, `abstain`, `absent` or `recused`. `store_path` is the saved text the vote was copied
  from (under the store root) and `quote` the verbatim line(s) of it showing the roll call; the text meets the
  real-text rule and holds every listed member's surname (G3, and `local:known --store`). Hashed.
- **`hand-read.json`** — `HandReadSchema` in `trust.ts`:
  `{ "meetings": [{ "date", "pick" ("seeded" or "most_no"), "minutes_url", "store_path", "minuted_items": [{ "label",
  "item_id" (string, or null when the file has no match), "vote_matches" (boolean), "quote" }] }] }`. Each `quote` is
  the verbatim line(s) of these minutes showing that item's result or roll call; the minutes meet the real-text
  rule for each item and hold the surname of every member the matched item lists (G5).
- **`calendar.json`** — `CalendarSchema` in `calendar.ts`:
  `{ "source_url", "store_path" or "pages": [{ "id", "store_path", "label", "source_url" (optional) }], "meetings":
  [{ "date", "printed", "in_file" (boolean), "gap_reason" (optional string), "page" (with `pages`), "year_from"
  (optional) }], "not_meetings" (optional): [{ "date", "reason", "page" (with `pages`), "year_from" (optional) }] }`. Give **either** one
  `store_path` (the whole calendar is one saved page) **or** a `pages` list, never both. With `pages`, every
  `meetings` and `not_meetings` row names its page by `page` (the page's `id`), and a page no row cites fails G5.
  **Add a page** when a meeting is not on the regular calendar page: a special meeting posted on its own notice
  (save the notice or its agenda), a window that crosses a year when the city publishes one page per year, or an
  archive page for earlier years. Every page is saved under the store root, not empty, and hashed.
  - **Every meeting row is read as its date, or G5 fails.** `printed` is the date exactly as its page prints it
    (for example `"Monday, January 5, 2026"`); it must be in that page (whitespace and `&nbsp;` aside), and the page
    reader must read it as exactly the row's date. The reader reads `January 5, 2026`, `Jan 5, 2026`, `1/5/2026`,
    `01/05/26`, `01-05-2026` and `2026-01-05` (a weekday before them is ignored; numeric dates are month first). A
    `printed` it cannot read as a full date is an error naming the row: save a list page that prints the year, or
    use `year_from`.
  - **`year_from`** is for a page that prints its dates without a year under a year heading ("2026 Meeting
    Schedule", then "Tuesday, January 13"). Copy the heading text, exactly as printed, into `year_from`: it must be
    in the same page and hold exactly one four-digit year, and `printed` must come after it. The reader then reads
    every month and day after that heading with that year, whatever follows it (a "2027 meeting dates …" line or
    "2000 Main Street" after the last date does not change it), up to the next heading any row cites, so a
    year-less meeting you left out is still found. A heading that appears more than once (a bar of year tabs at the
    top) is taken where it appears nearest above the rows that cite it.
  - **Ending a section.** When the page lists an earlier year below the current one ("2025 Meeting Schedule" with
    its own year-less dates), add a `not_meetings` row with `year_from` set to that heading, so its dates are read
    with their own year. Its `date` is a date from that archive section, outside the window (for example the first
    date listed under it), and its reason says it ends the section. Such a row only marks the section: it never
    settles a year-less date elsewhere on the page. A heading cited only by `not_meetings` rows is taken at its
    **last** appearance on the page. **If the archive heading's text appears again lower down** (an "Archived
    schedules: 2025 Meeting Schedule (PDF)" link, a "© 2025" footer under a bare "2025" heading), G5 reads the archive
    as the current year and names its dates: cite the heading together with its first date instead, exactly as the
    page prints them in a row (`"year_from": "2025 Meeting Schedule Tuesday, January 14"`).
  - **A year-less date the reader cannot place** — above the first heading on a page that uses `year_from` (a banner
    "Special Council Meeting Thursday, January 22" above "2026 Meeting Schedule"), or anywhere on a page where no row
    uses `year_from` — is never left unread: G5 names it. It is settled by a **meeting** row, on any page, with the
    same month and day, dated in a year this page's headings give or inside the window (a special meeting listed
    from its own notice page settles its banner). If it is not a meeting of this body, list it under `not_meetings`
    at the date in the window with that month and day, with the reason. Or set `year_from` to a heading above it
    that gives the year (the page title, if it holds the year).
  - **"the page reader does not find it"**: the row's `printed` text was found and reads as its date alone, but not
    where the page prints that date: usually `printed` sits inside a longer date or number (`1/6/2026` inside
    `11/6/2026`). Copy the whole date as the page prints it, weekday included, or a longer piece of the line.
  - **Every date any page prints inside the window** must be a `meetings` row, or be listed under `not_meetings`
    with a reason: a meeting cancelled before notice, a holiday, a filing deadline, or a date the page stamps on
    itself — "posted", "amended", "last updated", "schedule revised". A date on a page in neither fails G5, naming
    it and the page. The check compares dates, not meetings: two bodies meeting on one day read as one date.
  - TRUST.md prints how many meeting rows were read on their page (of how many) and how many dates the reader
    found in the window.
- **`hidden.json`** — `HiddenSchema` in `trust.ts`:
  `{ "results": [{ "item_id", "store_path", "on_topic" (boolean), "topic_key" }] }`. `topic_key` is a served topic
  key when `on_topic` is `true`, and exactly `"none"` when it is `false` (G7 fails otherwise). `store_path` is the
  saved full text under the store root; G7 fails if it is missing, empty, (by its real path) outside the store, or
  not real text: at least 200 characters beyond the item's title. **One saved text per item:** a file that backs
  more than one item (two hidden rows, or a hidden row and a record of another id) must hold the title of every
  item it backs, or G7 fails naming the ids. Save each hidden item's text under its own name (the id with `:`
  replaced by `_`), never a path copied from the row above. The store-path check applies to every `calendar.json`
  page too (G5; hashed); the real-text rule to the hand-read minutes (G5), each `confirmations.json` row (`--check`) and
  each known vote (G3).
- **`second-reader/pass1.json`, `second-reader/pass2.json`** — `SecondTagsSchema` in `agreement.ts`: an object keyed
  by item id, `{ "<id>": { "subject", "topic_key" (a key or "none"), "item_kind" (optional: "policy", "project",
  "step" or "statement") } }`.
- **`second-reader/resolved.json`** (optional) — `ResolvedSchema` in `agreement.ts`: a JSON array of the owner's
  rulings, `[{ "id", "ruling": "first-reader-stands", "ruled_by" (the owner's name), "date" (YYYY-MM-DD) }]`. It is
  a record, not a switch: every id must be a current disagreement and must appear in `disagreements.md`, and an
  entry with an empty `ruled_by` or a bad `date` fails G8, naming it. A disagreement the owner rules for the
  second reader is settled by correcting the first reader's tag, re-validating and re-running; it then is no
  longer a disagreement and gets no entry. A hidden item a second reader put on a topic is never ruled here; it
  goes in `hidden-rulings.json`.
- **`second-reader/hidden-rulings.json`** (optional) — `HiddenRulingsSchema` in `agreement.ts`: a JSON array,
  `[{ "id", "ruling": "on-topic" or "not-on-topic", "ruled_by" (the owner's name), "date" (YYYY-MM-DD) }]`, one per
  hidden item pass 2 put on a topic. `on-topic` (upheld) also needs `hidden.json` to carry `on_topic: true` for that
  id, so G7 counts it; `not-on-topic` is the first reader standing. Empty `ruled_by` or a bad `date` fails G8. Hashed.
- **`second-reader/disagreements.md`** — every disagreement under its own heading line `### <id>`, followed by at
  least one non-empty line (both readings and the resolution) before the next heading. An id only mentioned in
  passing does not count: G8 fails, naming it.
- **`confirmations.json`** — `ConfirmationsSchema` in `confirm.ts`:
  `{ "confirmations": [{ "item_id", "minutes_url", "store_path", "date" (YYYY-MM-DD, the item's own date), "quote", "members": [{ "name",
  "vote" }] }] }`, with the names and votes as the minutes print them, and `quote` the verbatim line(s) of the saved
  minutes showing the result or roll call. The minutes meet the real-text rule and hold every confirmed member's
  surname, or `--check` reports a problem and the census refuses the city. Read by `local:census` and
  `local:rollup`; never hashed.
- **`prereg.json`** — `PreregSchema` in `sample.ts`, written by `local:sample prereg` (step 2).
- **`hand-read.json`, `minuted_items`** must list every item `full.json` holds for that meeting date that had its
  own vote (every `ACTION_ITEM_NAMED` and `ACTION_ITEM_TALLY` item): G5(b) fails on an uncovered id.
- **`calendar.json`** must hold every meeting date `full.json` holds, and no date outside the file's window; every
  meeting row is read as its date on its page; and every date any saved calendar page prints inside the window is a
  `meetings` row or a `not_meetings` row.
- **An item's `date`** must equal the date in its id (`<scope>:<date>:<item_no>`): a mismatch is a G1 error.

## Steps, in order

### 1. Claim

```bash
npm run steward --prefix backend -- claim place:<geoid> --label "local inventory <city>"
```

🛑 Ask the owner before touching a Knight city other than Saint Paul and Charlotte.

### 2. Pre-register

Write `<city>/prereg.json` and its hash with one command, **before** any draw or second reading. The seed is a
fresh random string; everything else is filled in for you: the stratum quotas, the pass marks in the gate table
below and the hand-read rule from the constants in `sample.ts`, and `codebook_version` and `excluded_ids` (every
id in the codebook's "8. Worked-case ids" list: worked cases are never drawn, because agreement on them is copied,
not independent) read from the tagging codebook:

```bash
npm run local:sample --prefix backend -- prereg --city place:<geoid> --seed <fresh random string> --codebook <abs repo>/docs/codebook/local-inventory-tagging.md --out <abs city>
```

It writes `prereg.json` and `prereg.sha256` (`<hash>  <path>`, as `shasum -a 256` writes it), and refuses to
overwrite a `prereg.json` that is already there (move the old pair to `<city>/prereg-runs/` first). The file's
shape (`PreregSchema`; it accepts only these marks):

```json
{
  "city_scope": "place:1800001",
  "codebook_version": "1.0",
  "seed": "a fresh random string",
  "quotas": { "on_topic": 40, "none_own_vote": 40, "consent": 20, "pass2_records": 60 },
  "hidden_sample": 30,
  "marks": { "none_kept": 0.95, "same_topic": 0.9, "same_kind": 0.9, "hidden_max_on_topic": 1, "small_stratum": 20, "pattern_min": 5 },
  "hand_read": "one seeded, plus the meeting with the most No votes (ties: earliest)",
  "excluded_ids": ["<every id in the codebook's section 8>"]
}
```

The `hand_read` sentence is a fixed literal and is not reworded, so earlier pre-registrations stay valid. Its
"one seeded" means one meeting drawn by the seed from the meetings that hold an item with its own vote, other
than the most-No meeting (step 8, G5(b)).

Writing it by hand stays valid; then hash it yourself, before any draw:

```bash
shasum -a 256 <abs city>/prereg.json > <abs city>/prereg.sha256
```

`local:trust` reads the codebook again and fails a prereg whose version differs, whose `excluded_ids` is not
exactly the codebook's worked-case ids (none missing, none extra), or whose `city_scope` is not the city's scope
(`full.json`). The draw and the trust file both read the first word of the hash file, so `shasum`'s
`<hash>  <path>` line is accepted as written.

`pass2_records` is the number of on-topic records pass 2 reads (G8; owner decision 2026-11-25). A prereg written
before it existed, and a `draw.json` without `pass2_records`, are refused by `draw`, `worklist2`, `local:agreement`
and `local:trust`, each naming the missing field: move the old pair to `prereg-runs/`, pre-register again and draw
again. An earlier run's files stay readable as a record; they cannot be re-trusted.

The marks are fixed in the design. The file exists so a run cannot quietly use others.

### 3. Roster by date (G2)

The collector writes `<city>/roster.json` on the full pass (step 4). This step checks it against its official
sources **before the harvest is tagged** (step 5): every member in the window, with a start and an end date (or
"sitting"), and every mid-term change (resignation, appointment, death). Each date rests on an official source (the
city's member page, the election certification, or the appointing resolution), saved in the store's
`jurisdictions/` (under the store root); G2 opens each one and fails a source that does not name a member it is
cited for. Add an `aliases` entry for any person the record prints another way, never one that fits another member
seated at the same time.
Fix a wrong or unsourced date here; a roster that is wrong makes every later voter check wrong.
The run order is: step 4 harvest, then this check, then step 5. The numbering follows the design.

### 4. Harvest

Brief one collector per pass with [templates/BRIEF-inventory-local.md](templates/BRIEF-inventory-local.md). Fill its
`{{CODEBOOK}}` with **Part A of the tagging codebook**: paste from its `## 1. Purpose` heading to the `END OF PART A` marker. Part B is
never pasted into any brief. It harvests every item in the window from the council's own record, including
amendment votes, veto overrides, every motion with a recorded roll call or a printed tally (procedural ones
included; codebook 1.1, LR10) and the sponsors of every statement resolution. It writes `full.json` (or
`deep.json`), and on the full pass also `roster.json` and `calendar.json`. Check the shape:

```bash
npm run local:validate --prefix backend -- --topics <abs topics.json> <abs city>/full.json [<abs city>/deep.json]
```

Fill the brief's `{{STORE_ROOT}}` with `<abs city>/store-staging`.

### 4a. Keep the cost down (owner's cost plan, 2026-11-26)

Bloomington cost about 9–10 million agent tokens, mostly re-runs after topic-edge disagreements and long collector
agents resumed for fixes. From Charlotte on:

- **Ask `npm run council` for files and votes** (SOURCE-STORE.md). For a whole inventory, script the collection where the city publishes a bulk API (Legistar Web API, Socrata): one request at a time,
  only for a city known to use it, and stop at the first refusal. A script writes the
  entries, the saved texts, the roster and the calendar; agents only tag. Keep the scripts in `<city>/tools/`.
- **Compare the feed with the clerk's minutes by script before tagging.** Parse every motion and vote in the minutes,
  match them to the feed's entries, and give only the unclear cases to one fresh reader. A motion only the minutes
  hold becomes its own entry; where the two disagree the minutes govern, and the item's `notes` say so.
- **Set the window to end where the official minutes end.** A hand-read meeting (G5b) must be read from minutes that
  are a separate source from the feed. Meetings whose minutes are not posted are a top-up owed, said in the report.
- **A practice reading before pre-registering.** After the first tags, draw an unofficial sample yourself (about 40
  on-topic records and 30 "no topic" own-vote items, any seed, written to `<city>/practice/`, never `draw/`), have
  ONE fresh reader tag it from the full texts with the pass-2 brief, and list every disagreement. Bring the
  topic-edge questions to the owner in ONE message, each with a recommendation. Apply the rulings (worked cases,
  version bump, `LR` entry, whole-city re-tag), then pre-register. Practice items are not excluded from the draw.
- **Models:** pass 1 (titles) and the checker that reads the hidden texts and the two hand-read meetings run on
  `sonnet`; the taggers and pass 2 on the stronger model.
- **Never resume an agent for a fix.** Start a fresh small agent with only the ids, the rule and the files it needs.
- **Keep every reader's brief file outside the city folder** (for example `<research root>/local-inventory/_briefs/<city>/`),
  or paste the brief into the agent's prompt. The blindness check forbids every file in the city folder except the
  pass's worklist, the texts it names and its output, so a brief saved in `<city>/briefs/` fails both passes
  (Charlotte run 1).
- **A motion's saved text must hold the motion's own wording.** For an amendment or a motion from the floor, save the
  minutes passage that states it, not only the parent item's text, or pass 2 marks the row `TEXT NOT READ`.
- **When the hand-read checker is an agent,** give it the meeting's own-vote entries and the consent-agenda motion,
  and tell it that one minuted motion can cover several entries (a motion that closes a hearing and adopts the item;
  one motion deferring several items): one row per entry covered, each with the same quote.
- **Report a gate only from `local:trust write`'s own output.** If a counted run fails, file a `fault` item before another.

### 5. Tag as leads

From title and summary, by the tagging codebook: subject first, then topic, then note. Every item is a lead at this
point.

### 6. Fetch and read full text (G6)

Look in the documents we hold first (`npm run local-record:documents --prefix backend -- --scopes`, SOURCE-STORE.md
"Local votes and documents"), then `npm run council --prefix backend -- "<Place, ST>" --file <number> --text`; download only what is not there.

For every on-topic item, get the full text, save it to the staging store and read it. Set `status: "record"`,
`item_kind` and `deciding_quote`, with `text_store_path` (relative to the store root). The strict check opens that
file: it must exist under the store root by its real path, must not be empty, and must contain the
`deciding_quote` (whitespace collapsed). The quote is the operative sentence, never the caption: a quote that is
the item's title, part of it, or nothing but it is refused. The file must hold at least **200** characters beyond
the quote and the title (`MIN_TEXT_BEYOND_QUOTE` in `schema.ts`), so a caption with the quote pasted under it does
not pass. One file may back several records only when it holds each one's title and each has its own
`deciding_quote`; otherwise G1 names the ids sharing it. An item whose text could not be read stays a lead, with
`text not read: <reason>` in its `notes` (a gap, never a zero). G6 fails a bare `text not read:` with no reason.

**An on-topic consent item needs the reason too.** A consent item is always a lead (LR4), and G6 asks every on-topic
lead for a reason: write `text not read: a consent item is always a lead and its text is not fetched (LR4)` in its
`notes`.

**A roll call that does not list every seated member** (a mayor who votes only on some motions, a member the feed
marks "No Vote", minutes that print only the Yeas and Nays) needs `partial roll call: <why>` in the item's `notes`, or
G1 fails naming each seated member missing from it.

An on-topic item with no vote of its own (`record_type` `OTHER`: a first reading with no vote, an item not
introduced) is read like any other: once its text is saved and read it is a `record` with its `deciding_quote`,
`text_store_path` and `item_kind` (usually `step`). It needs no `own_item` and no members. It feeds no vote count,
census row or pattern, because it has no vote.

### 7. Confirm own-item (G5c)

For every on-topic `ACTION_ITEM_NAMED` **record**, confirm from the agenda that it was its own agenda item: set
`own_item: { "confirmed": true, "source": "<agenda URL>" }`. This is the same set G1's strict check requires (a
lead needs none, since a lead feeds nothing).

When the item's text was read but its agenda cannot be found, `own_item` cannot be confirmed, so the item cannot be
a record. It stays a **lead**, with `own item not confirmed: <reason>` in its `notes` (for example, "own item not
confirmed: the agenda for 2026-03-04 is not posted"). G6 accepts that reason; it fails a bare
`own item not confirmed:` with no reason. Do not write `text not read:` for it: the text was read. Such a lead feeds
nothing.

### 8. Run the gates

```bash
# G1 (and G5c, G6): strict shape, every voter on the roster on the vote date, every record's saved text;
# with a deep file, the two copies of an id must list the same members and votes
npm run local:validate --prefix backend -- --topics <abs topics.json> --strict --roster <abs city>/roster.json --store <abs city>/store-staging <abs city>/full.json [<abs city>/deep.json]
# G3: known votes, person for person (names resolved through the roster)
npm run local:known --prefix backend -- --known <abs city>/known-votes.json --roster <abs city>/roster.json --store <abs city>/store-staging <abs city>/full.json [<abs city>/deep.json]
# G4: the three planted faults, on the full file (with --with <deep.json> when there is one: a known vote may
# sit only in the deep file, and without it the clean full file fails the known comparison) ...
npm run local:plant --prefix backend -- --file <abs city>/full.json [--with <abs city>/deep.json] --roster <abs city>/roster.json --known <abs city>/known-votes.json --topics <abs topics.json> --store <abs city>/store-staging
# ... and, when there is one, on the deep file. Each fault goes on an item the known file does not name when there
# is one; when the deep file's only roll call is a known vote, the fault goes there and any gate catching it counts.
# A deep file with a roll call needs a split known vote of its own (for the swap). A deep file with no roll call at
# all prints "G4 not applicable on deep: no roll call" and exits 0: the full file carries the gate.
npm run local:plant --prefix backend -- --file <abs city>/deep.json --with <abs city>/full.json --roster <abs city>/roster.json --known <abs city>/known-votes.json --topics <abs topics.json> --store <abs city>/store-staging
# G5b, G7, G8: the seeded draws and the pass-1 worklist (refuses without a matching prereg hash). It prints each
# stratum's count, the pass-2 record count ("pass 2: N on-topic records drawn (quota 60)") and the hand-read dates.
npm run local:sample --prefix backend -- draw --prereg <abs city>/prereg.json --prereg-sha <abs city>/prereg.sha256 --full <abs city>/full.json [--deep <abs city>/deep.json] --out <abs city>/draw
```

Then the reading work, by people and fresh subagents:

- **G7.** Read the full text of each id in `draw.json` `hidden`, saving each to the store root. Write `hidden.json`
  (`{ "results": [{ "item_id", "store_path", "on_topic", "topic_key" }] }`). Then build the pass-2 worklist,
  which mixes the `pass2_records` draw (60 on-topic records) with these hidden items:

  ```bash
  npm run local:sample --prefix backend -- worklist2 --draw <abs city>/draw/draw.json --full <abs city>/full.json [--deep <abs city>/deep.json] --hidden <abs city>/hidden.json --out <abs city>/draw
  ```

  It exits 1, naming the ids and writing no worklist, when any row has no saved text (listed in
  `draw/pass2-missing-text.json`, a file no reader is handed). Save the texts and run it again.
- **G5(b).** Read the two meetings in `draw.json` `hand_read` (the seeded one and the one with the most No votes)
  from the official minutes. The seeded meeting is drawn only from the meeting dates, other than the most-No one,
  that hold at least one item with its own vote (`ACTION_ITEM_NAMED` or `ACTION_ITEM_TALLY`): a meeting with no
  vote cannot show whether votes are recorded correctly. The draw prints the two dates. When no other date holds such
  an item, it draws from every other date and prints `FALLBACK`; a seeded meeting with nothing to minute then fails
  G5(b) ("no minuted items, so nothing was read"). Write `hand-read.json`: each meeting with its minutes URL, store path and every minuted
  action item, amendment vote, veto override and other motion with a recorded roll call or a printed tally
  (procedural ones included), each with the `item_id` it matches in the file and whether the
  vote matches.
- **G8, two passes.** 🔴 **Each pass is run by a separate fresh agent, handed only its own section of
  [templates/BRIEF-second-reader-local.md](templates/BRIEF-second-reader-local.md) and only its own worklist file**
  (`draw/pass1-worklist.json` or `draw/pass2-worklist.json`; both are plain JSON arrays). Never give one agent both passes. Fill `{{CODEBOOK}}`
  with **Part A of the tagging codebook**: paste from its `## 1. Purpose` heading to the `END OF PART A` marker. Part B is
  never pasted into any brief. Fill pass 2's `{{STORE_ROOT}}` with `<abs city>/store-staging` (the
  staging store) until a PR is opened. They write
  `second-reader/pass1.json` and `second-reader/pass2.json`. **Keep each reader's session transcript** (its JSONL
  file, outside the city folder): `local:trust write` (step 9) runs the blindness check on both itself. A subagent's
  transcript is `~/.claude/projects/<project-key>/<session-id>/subagents/agent-<agentId>.jsonl`: `<project-key>` is
  the working folder of your session with every `/` and `.` replaced by `-`, and `<agentId>` is the id the Agent tool
  returns when the reader finishes. Find the file by that id, never by "newest" (several sessions share a project
  folder, so the newest folder may be another session's):
  `ls ~/.claude/projects/<project-key>/*/subagents/agent-<agentId>.jsonl`. It must list exactly one file; give that
  path. Write the two paths down when each reader finishes. You type no
  forbid list: it is built in code from the city folder, as everything except that pass's own worklist, the texts
  its worklist rows name, and its own output file. So pass 1, whose rows name no texts, may not open anything in
  `store-staging/`. The transcript must also show the reader reading its worklist and writing its output under
  this city folder, at the exact absolute paths. A read is the Read tool on the worklist, or a shell command naming
  it. A write is the Write or Edit tool on the output, a shell redirect or `tee` into it, or one shell command that
  names both the exact worklist path and the exact output path (for example `python3 -I <script> <worklist>
  <output>`). A command naming only one of the two is not a write. A transcript without both is some other
  session's, and fails. The forbidden-file scan reads every tool call, shell commands included.

  A forbidden read voids that pass: delete its output and run a fresh reader.
  Then the figures:

  ```bash
  npm run local:agreement --prefix backend -- --first <abs city>/full.json [--first <abs city>/deep.json] --draw <abs city>/draw/draw.json --pass1 <abs city>/second-reader/pass1.json --pass2 <abs city>/second-reader/pass2.json --hidden <abs city>/hidden.json [--disagreements <abs city>/second-reader/disagreements.md] [--resolved <abs city>/second-reader/resolved.json] [--hidden-rulings <abs city>/second-reader/hidden-rulings.json] --out <abs city>/second-reader/agreement.md
  ```

  G8 also fails, naming the ids, when pass 2 did not read a hidden item, or when any row says `TEXT NOT READ:`
  (it is never counted as agreement: save the text and re-run that reader).

  Settle and record every disagreement, pass or fail, in `second-reader/disagreements.md`: each under its own
  `### <id>` heading, with both readings and the resolution under it. It is required (and hashed) whenever there
  is a disagreement; an id only mentioned in passing does not count. **Hidden items a second reader puts on a
  topic** are disagreements that block G8 until **the owner** rules them, in `second-reader/hidden-rulings.json`
  (shape above), never the runner: `on-topic` (upheld; also set that item's `on_topic: true` in `hidden.json`, so
  G7 counts it toward its limit of 1) or `not-on-topic`. Then re-run. A hard one becomes a worked case in the codebook and, if it needs a judgment, a ruling asked in
  SKILL.md's "How to ask for a ruling" form.

Any failure: fix the cause, redo the affected step for the **whole** city, and draw a **new** sample with a new
seed, recorded as a new pre-registration (the old one kept in `<city>/prereg-runs/`).

### 9. Write the trust file

```bash
npm run local:trust --prefix backend -- write --city <abs city> --topics <abs topics.json> --codebook <abs repo>/docs/codebook/local-inventory-tagging.md --transcript-pass1 <abs pass-1 reader's jsonl> --transcript-pass2 <abs pass-2 reader's jsonl> --rulings LR1,LR2,LR3,LR4,LR5,LR6,LR7,LR8,LR9
```

`--codebook` is the tagging codebook file; the trust file reads its version and worked-case ids from it and
records the version. `--rulings` takes only LR1–LR9 and `--date` only a real YYYY-MM-DD: anything else exits 2,
naming the flag, and writes nothing. `--transcript-pass1` and `--transcript-pass2` are the two second readers' session
transcripts: the blindness check runs on them here (step 8), and `trust.json` records, per pass, the transcript's
SHA-256, the tool calls scanned (more than 0 is required), the forbid list used and the verdict. Without `--rulings` the trust file records "Rulings: none", so always pass it. The date is
today's local date unless `--date` says otherwise.

It runs all eight gates again from the files (it does not trust `agreement.md`), and writes `trust.json` and
`TRUST.md`: each gate, its mark, the count examined, the result, the date; the SHA-256 of every file the result
rests on, including each record text and hidden-item text under `store-staging/`; the codebook version; the rulings applied. Each count is
printed on its own (G8: each figure's "agree of"; G5: calendar meetings, minuted items, the calendar pages saved, the meetings read on their page and the dates read from the saved pages), never summed. It writes `trusted: true` only when all eight pass, and exits 1
otherwise (still writing the files, with `trusted: false`). Any later change to a hashed file, or a hashed file that
goes missing, makes the trust stale:

```bash
npm run local:trust --prefix backend -- --check --city <abs city> --topics <abs topics.json> --codebook <abs repo>/docs/codebook/local-inventory-tagging.md
```

`--topics` and `--codebook` are both required. It exits 0 only when the city is trusted, no hashed file is stale and
there is no problem, and its last line says `TRUSTED and fresh`. It prints each stale file (`STALE`) and each
problem (`PROBLEM`): a gate missing from `trust.json` or not passed; a topic list that changed since the city was
trusted; a codebook of a different major version; and any row of `confirmations.json` (read, never hashed) that
disagrees with the inventory. `--check` does not re-read the transcripts (they live outside the city folder and
may be gone): it trusts the blindness record `write` made, and reports a missing or failed one as a problem.
The Stage L texts are checked by the gates above and by `--check` (the real-text rule and the hashes), not by
`source-store validate`, which reads only the store's JSON records. Then do the 📋 Monday step.

To see the city as a city × topic table at any point (it seats nobody):

```bash
npm run local:rollup --prefix backend -- --topics <abs topics.json> --out <abs REPORT-table.md> [--roster <abs city>/roster.json]... [--confirmations <abs city>/confirmations.json]... <abs city>/full.json [<abs city>/deep.json]
```

Pass one `--roster` per city. Patterns are grouped by roster person; a city with no roster still prints its
patterns, marked provisional ("no roster: grouped by printed name").

## The gates

A city is trusted only when all eight pass. The marks are copied from the design and are never tuned.

| Gate | What must be true | Pass mark |
|---|---|---|
| **G1 Shape** | `validate.ts` passes, with the new rules: every voter on any item that lists members is one roster person seated on the vote date, listed once; a `record` has a deciding quote that is not its title and a saved text that meets the real-text rule; a full and a deep copy of one id are the same item: every field but where it was collected from (`COPY_PROVENANCE_FIELDS` in `schema.ts`), and each member's vote and `derived` mark, person for person; an `item_kind` only on a `record`; a `statement` record lists its sponsors or says why they could not be found; a worked-out vote is marked. | 0 errors |
| **G2 Roster** | Every member in the window has a start and an end date (or "sitting"), with mid-term changes (resignation, appointment, death). Each date rests on an official source: the city's member page, the election certification, or the appointing resolution, saved in the store's `jurisdictions/`, opened by G2 and holding each member's surname. No `person_id` names two people; no alias fits another member seated at the same time. | every date sourced; 0 voters off-roster |
| **G3 Known votes** | At least **two** votes held from a separate source (On the Record, minutes read by hand, a news report) are written to `<city>/known-votes.json` and compared with the file name for name **by the tool**, not by eye. At least **one is a split vote**: a unanimous vote cannot show that two names were swapped. A G5(b) hand-read meeting may supply them, since minutes are a separate source from the feed. | 2 of 2, 1 split |
| **G4 Planted faults** | In a copy of the file, plant three faults **one at a time**, each built so only its own check can catch it: (1) change one tally and leave the members alone → the tally-against-members check; (2) add a name not on the roster and adjust the tally to stay consistent → the roster check; (3) swap two members' votes on the split known vote (tally unchanged, both on the roster) → the known-vote comparison. Each fault goes on an item the known file does not name when there is one. Each time: assert the fault is present in the copy, run the checks, see them fail, and record **which gate caught it** (TRUST.md prints it). On a deep file whose only roll call is a known vote, a fault planted there counts when any gate catches it; a deep file with no roll call is "not applicable". Then run the clean file and see it pass. | 3 of 3 caught, each by the check named |
| **G5 Nothing missing** | (a) Every meeting on the city's own calendar in the window is in the file, or listed as a gap with its reason. (b) **Two meetings read by hand** from the official minutes: one drawn by the pre-registered seed from the meetings that hold an item with its own vote, and the meeting with the most No votes (ties: the earliest). Every action item, amendment vote, veto override and other motion with a roll call or printed tally (procedural ones included) in those minutes is in the file with the same vote, each with a quote of the minutes; the minutes meet the real-text rule. (c) Every on-topic `ACTION_ITEM_NAMED` item is confirmed as its own agenda item from the agenda. | (a) all meetings accounted for, every file date on the calendar, no calendar date outside the window, every meeting row read as its date on its saved page, every date any saved calendar page prints in the window a meeting or a `not_meetings` row; (b) 0 misses, every own-vote item of the meeting listed; (c) all confirmed |
| **G6 Full text** | Every on-topic item is a `record`, or stays a lead with one of two reasons in its `notes`: `text not read: <reason>` (its text could not be read; a gap, never a zero), or `own item not confirmed: <reason>` (its text was read, but its agenda could not be found, so an `ACTION_ITEM_NAMED` item cannot be confirmed as its own item). Either lead feeds nothing. | every on-topic item resolved |
| **G7 Hidden content** | Draw **30** "no topic" items that had their own vote (seeded; all of them if fewer). Fetch and read the full text of each, saved under the store root (the real-text rule: more than its title). | at most **1** is on a topic |
| **G8 Second reader** | See "G8 — the second reader" below. | 95% / 90% / 90% |

**Which pass the gates cover.** G5 and G7 apply to the **full pass** only: a deep pass file holds only subjects the
full pass found, so it has no complete meetings and almost no "no topic" items. G1–G4 and G6 apply to both files;
G4 on a deep file with a roll call needs a split known vote that the deep file holds; a deep file with no roll call is not planted.
G8 draws its on-topic stratum from both and its other strata from the full pass.

**Why G3 and G4 are both needed.** G3 shows the file can be right. G4 shows the checks can say it is wrong.

⚠ **The limit the trust file records.** Two names swapped on a vote that is **not** a known vote are caught only by
G5(b)'s hand-read meetings. Nothing else catches them. The trust file states this limit; it is not hidden.

### G8 — the second reader

- **Who:** fresh subagents that never see the first tags. Each gets Part A of the tagging codebook and the topic questions
  (never the rungs).
- **Two passes, so the worklist never reveals the first tag.**
  - **Pass 1, titles.** One worklist of up to **100 items per city**, titles and summaries only, shuffled: **40** the
    first reader put on a topic, **40** "no topic" items that had their own vote, **20** consent items. A stratum
    smaller than its quota is taken whole. The reader gives subject and topic (or `none`).
  - **Pass 2, full text.** A different fresh reader gets **60** on-topic records, drawn by the seed from every
    on-topic `record` in `full.json` and `deep.json` (worked cases excluded; all of them when fewer than 60), mixed
    with the 30 "no topic" items of G7 (built by `worklist2` once `hidden.json` exists). The 60 are drawn on their
    own (`draw.json` `pass2_records`), not taken from pass 1's on-topic stratum, so an item may be in both. It gives
    topic (or `none`) and, when on a topic, `item_kind`. (Owner decision 2026-11-25: at about 28 rows, each
    disagreement moved the figure 3.6 points; 60 rows make the 90% mark mean what it says.)
- **Three figures, per city, never blended:**

  | Figure | Over | Mark |
  |---|---|---|
  | "No topic" kept | pass 1: sampled items the first reader tagged `none` (own-vote and consent strata together) that the second reader also tags `none` | **≥ 95%** |
  | Same topic | pass 2: the `pass2_records` draw (60 on-topic records, or all when fewer), given the same `topic_key` from the full text | **≥ 90%** |
  | Same item kind | pass 2: items both readers put on the same topic, given the same `item_kind` | **≥ 90%** |

  Also reported, with no mark of its own: pass 1 agreement on the on-topic stratum, and pass 2's reading of the G7
  items. A pass 2 "on a topic" where the first reader said `none` is a disagreement that blocks G8 until
  ruled by the owner in `second-reader/hidden-rulings.json`, and counts toward G7's limit of 1 if upheld (also
  set `on_topic: true` in `hidden.json`).
- **Small groups.** A figure over **fewer than 20** items cannot pass on a rate. Report the count. A small group
  with **no** disagreements passes. A small group **with** disagreements passes only when the owner has ruled each
  one and the tags are corrected; record each ruling where the first reader stands in `second-reader/resolved.json`
  (shape above; a hidden call goes in `hidden-rulings.json` instead) and every disagreement under its own
  `### <id>` heading in `second-reader/disagreements.md`.

### On a fail

- **G5(b) miss:** find the cause, fix the collector, re-harvest, and read a **different** meeting (new seed). A
  re-read of the same meeting proves only that one hole was patched.
- **G7 fail:** titles are not good enough in this city. Find which kind of item hides its content (for example
  rezonings whose use is not in the title), read the full text of **every** item of that kind, re-tag, and draw a
  new 30.
- **G8 below a mark:** the city is not trusted. Fix the codebook, re-tag the **whole** city, draw a **new** sample.
  Never re-check only the misses.
- Any other fail: fix the cause, redo the affected step for the whole city, and pre-register again with a new seed.

## Worked-out Yes votes and `confirmations.json`

Some feeds name only the No and absent members. A Yes worked out as "everyone else on the roster" is allowed **only**
when the roster passed G2 and the numbers close with the printed tally. It is marked as worked out on the member's
vote (`derived: true`). It counts in the inventory table, which only orders topics.

🔴 Before such a vote is used as evidence about a person (a census record, a test-set row, a pattern, a seat), the
named roll call is confirmed from the official minutes of that meeting.

The confirmation goes in `<city>/confirmations.json` (item id, minutes URL, store path, a quote of the minutes'
roll call, the names and votes as printed, date), **not** in the inventory file. The saved minutes meet the
real-text rule and hold every confirmed member's surname. The inventory file is frozen once trusted, and a confirmation never
makes the trust stale: `confirmations.json` is never hashed. Readers (the census builder, the pattern count) treat a
worked-out vote as confirmed only when a confirmation row exists and its people agree with the worked-out people
(names resolved through the roster, so "Pat Smith" in the minutes confirms "Smith" in the feed). A disagreement is
a G1-class fault: `local:trust --check` reports it as a `PROBLEM` and the census refuses the whole city, naming the
item, until it is explained.

**Minutes that print only the tally (LR17).** Some minutes list who attended and print the tally with only the
minority's names ("Ayes: 6, Nays: 2 (Stosberg, Zulich)"). Write such a row with `basis: "attendance-closure"`,
`attendance` (`quote`: the minutes' attendance lines verbatim; `present` and `absent`: the names as listed),
`tally` (`yes`, `no`, `abstain` as printed), optional `left_room` (`name`, `store_path`, `quote`: an official record
naming a member out of the room for this vote) and `members` (every member on the attendance list, the Yes votes
being those the closure leaves). `local:trust --check` refuses the row unless present minus the named minority
(and minus anyone out of the room) equals the printed Ayes, every No or abstention is named by `quote`, and the
attendance lines and each `left_room` record sit in the store under the real-text rule. Take the minority names
from the minutes, never from the inventory you are confirming.

## How Stage L feeds Stages 0–5 (local topics)

The other steps of Stages 0–5 run as written. The census for a local topic:

```bash
npm run local:census --prefix backend -- --topic <key> --city <abs city> [--city <abs city>]... --duties <abs duties.json> --topics <abs topics.json> --codebook <abs repo>/docs/codebook/local-inventory-tagging.md --out <abs dir>
```

`--out` must be a folder that already exists (`mkdir -p` it first). `--topics` is the topic list the cities were trusted against; a `--topic` not in it exits 2 and writes nothing.
The census refuses any city with no passing, non-stale trust file; any city whose trust was written under a
different topic list or codebook major version; any city with no `roster.json`, or with a voter the roster cannot
resolve; and any city with a confirmation that disagrees. It writes `gates.tsv`, `records.tsv` (item, city scope,
date, roster name, seat, vote, `under_10pct_no`) and `patterns.tsv` (scope, topic, roster name, seat, yes, no,
cast). `--duties` is the file described under "The shared files".

| Stage | Difference for a local topic |
|---|---|
| 0a | As now. Where the topic has no Season 3 local rows, path row 7 applies (census first, for a baseline). |
| 0 | **The census is the trusted cities' `record` items on the topic.** 🔴 Stage 0 refuses a city with no passing, non-stale trust file. The gate pre-screen applies LR1 and LR4 (consent gates at any council size; the tally does not gate), plus higher-law duty and single-subject as now. A worked-out vote must be confirmed from the minutes before it is counted. Patterns are computed here, per member, from `project` records (LR3), and listed apart. |
| 1 | The frozen test set is drawn from that census by the standing board rule (one coder row per member per record; absent = no row), seeded and hashed. Patterns form their own stratum. `EXCLUDE.txt` as now. The `local-inventory/` folder and the tagging codebook are forbidden paths for Stage 2. |
| 2 | Unchanged. |
| 3 | Unchanged bars. A pattern alone can never seat (LR3), so pattern-only rows leave the T1 denominator and are reported apart, as `nay-only` and gated rows are. *(Author's reading of the standing "ungated rows" rule; flagged for the owner.)* A `policy` record is an affirmative record. The adversarial check attacks local seats like any other. |
| 4 | Unchanged. |
| 5 | Pre-fill local officials from the trusted inventories. A sponsor's statement-resolution seat (LR5) and any own-words seat keep the hold until the topic's blind check passes. Every row to review, as now. |

LR1 was confirmed by Chris Cantrell on 2026-12-06 and covers every local body, so a unanimous vote on the body's
own item can seat. `records.tsv` still marks each row with under 10% No (`under_10pct_no = true`), for reporting
only; it no longer holds anything back.

## Monday step (end of Stage L for a city)

One **Story per city**, named `S3 local inventory — <city>`, on the same board and in the same group as topic prep
(ids in [config.json](config.json)), with the same Epic, Pillar and Owner as the Monday step ([reference/monday-and-tracker.md](reference/monday-and-tracker.md)). Find it with a
`name contains_text "<city>"` filter; create it if it is missing.

The update helper (`formatUpdate`) is built for topic stages and has no Stage L value, so write the update by hand
in the same plain shape: the city, each gate with its count and result, whether the city is trusted, what it is
blocked on (`ruling`, `sources` or `nothing`), the next step, what is owed, and the city folder. Set Status to
`In Progress`, `Blocked` or `Done` (trusted). The rules in the Monday step's points 4 and 5 apply unchanged: no
subitems, never the private sprints board, no board-relation columns, and print the update if Monday is not
reachable.
