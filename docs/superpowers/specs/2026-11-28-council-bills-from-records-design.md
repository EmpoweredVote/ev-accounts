# Council bills from the city's records — design

Date: 2026-11-28. Status: draft for owner approval. City: Bloomington, Indiana (`place:1805860`).
Related: `2026-11-27-council-sponsors-design.md`, `2026-11-28-council-sponsors-packets-design.md` (essentials repo).

## Why

A sponsorship row and a roll-call row both need the item's row in `essentials.legislative_bills`. Today bill rows come
only from the city's legislation feed (`writeFeed` in `backend/src/lib/localRecord/write.ts`). That feed lists almost
only adopted items: since 2020 it has 532 Adopted, 2 Vetoed, 3 Failed and 2 Passed. Items that failed, are still in
progress, were tabled, or that the clerk never listed get no row, so their sponsors and votes are dropped as
`unknown_item`.

On 2026-11-28 that is 34 items: 29 sponsor subjects and 37 roll calls. By cause: failed and never listed 17; in
progress or tabled 6; passed on 2026-11-18 and not listed yet 4; passed and never listed 1 (App Ord 22-06); a number
format bug 1 (Ord 23-23); outcome not read by us 5. Full list: the session note `missing-bill-rows-causes.md`.

The owner wants voters to see what each member voted on and championed. A failed bill is part of that record.

## Goals

- When a city document proves an item that the feed does not list, create its bill row, so its votes and sponsors
  are stored.
- Read the feed's item number without the status the city sometimes prints inside it ("23-23 (Vetoed)").
- When the feed later lists an item we created, the feed takes over that same row. Never two rows for one item.
- Store the 34 items' dropped votes and sponsors after a reviewed dry run.

## Non-goals

- Other cities. The reader stays OnBoard (Bloomington) only.
- Page changes. The page already works with what these rows hold (see "What the page shows").
- Reading a bill's full text, synopsis or topic tags for these rows.

## Anti-goals (a failure even if it works)

- A bill row made from a misread number, or a title that is not printed in a city document. An exception is better
  than a guessed row.
- A second row for an item the feed already lists, or later lists.
- Any party label.

## Approaches considered

- **A. Make the bill row from the city's records (chosen by the owner).** Covers all 34; no schema change.
- B. Fix only the number format. Covers 1 of 34; the feed never adds failed items.
- C. Store sponsors and votes with an item number and no bill row. Needs schema, API and page changes, and the page
  still needs a bill to show.

## Design

### 1. What proves an item (the proof rule)

A bill row is made only from an **item heading** printed in a city document, with the item's number and its title on
it. A roll-call sentence or a sponsor sentence alone never makes a row; it attaches to a row once one exists. Three
heading forms are read:

| Document | Heading form | Example |
| --- | --- | --- |
| Minutes, two-column (about 2020–2024) | margin heading: number, a dash, the title; it may wrap over several margin lines and ends at a time stamp `[8:33pm]` or the next heading | `Ordinance 21-05 - To Amend Title 8 of the Bloomington Municipal Code Entitled "Historic Preservation and Protection" ...` |
| Minutes and memoranda, numbered (about 2024 on) | numbered agenda heading naming one item, then the title as the next paragraph | `6.1. Ordinance 2025-41` / `To Amend Title 20 (Unified Development Ordinance) ...` |
| Meeting packet agenda | lettered item line, number, a dash, the title; may wrap | `A. Ordinance 2026-38 - Amending Title 16 of the ...` |

Rules:
- **Only items that need a row.** A heading makes a row only when this run has a roll call or a sponsor finding on
  that item and no bill exists for it. First readings never voted on, withdrawn items with nothing to attach, and
  upcoming agenda items with no sponsor make nothing. (Builder's call: keeps every row tied to a stored vote or
  sponsor, and keeps the review short.)
- **Same item in either year form.** "Ord 21-05" and "Ord 2021-05" are the same item everywhere a number is matched:
  the "does a bill exist" test, the feed takeover, the vote lookup and check 4. Matching uses the existing
  four-digit comparison (`normaliseItemNumber` in `sponsorships.ts`). A record-made row stores the number in the
  form the feed uses for that year: two-digit years through 2023, four-digit from 2024 (what the feeds print today).
  (Builder's call.)
- The number is read with the existing `itemNumberFor` (`App Ord` for Appropriation Ordinance), then put in the
  stored form above.
- The title is the heading's own text, whitespace collapsed, with a trailing time stamp, "(cont'd)" and page furniture
  removed. Nothing is invented or completed.
- A heading whose title cannot be read cleanly makes no row. The item's roll calls and sponsors stay as an
  `unknown_item` exception, with the reason `no_title`.
- "(cont'd)" headings are continuations, never proof.
- Two documents may give different titles for one item. The latest document by meeting date wins, and the row is
  updated. (The feed, once it lists the item, governs over all of them; see 4.)

### 2. The record-made bill row

Written by a new `writeRecordBills` in `write.ts`, an upsert like `writeFeed`:

| Column | Value |
| --- | --- |
| `external_id` | `onboard-record:<itemNumber>`, for example `onboard-record:Ord 2025-44` |
| `jurisdiction` | the city scope |
| `session_id` | the same `onboard-<year>` session `writeFeed` uses, by the number's year |
| `number` | the normalised item number |
| `title` | the heading's title |
| `summary` | `''` |
| `raw_status`, `status_label` | `''`. The API already derives the status from the item's roll calls ("passed", "failed", "Pending", else "No recorded vote") |
| `passed_at` | null |
| `url` | null. The page then shows no "Legislation page" link; each vote and sponsor keeps its own document link |
| `source` | `onboard`, so the existing lookups (`source = 'onboard'`) find it |

A row is made only when no `onboard` bill with that number (in either year form) exists for the city. It never
changes a feed row. In every run `writeFeed`, with its number fix, runs before `writeRecordBills`, so "Ord 23-23" is
found as the corrected feed row and never gets a twin.

### 3. Where rows are made, in each run

Rows are made from the documents each run already reads, **before** that run attaches votes and sponsors:

- **Weekly job (`refresh.ts`, `runCity`).** After a vote document is parsed, its headings make rows; then its roll
  calls are checked and written. After packets are read, their agenda headings make rows; then sponsorships are
  written. The weekly job reads only this year's and last year's documents, so it covers the recent items.
- **First load (`first-load.ts`).** The same, over every document since 2020-12-01. The older items get their rows
  through the narrow `--record-bills` mode (see 6).

The roll-call check "the item is one the feed knows" (check 4 in `checks.ts`) becomes "the item is one the feed knows
**or** a heading in a city document proves". Known items for a run are the feed's items, the stored `onboard` bill
numbers, and the items proven by headings read in that run. Check 4 also moves to run **after** the name and tally
checks, so a roll call on an unknown item is still checked in full and its exception says what else is wrong.

Vote lookups change from "the bill whose `external_id` is the feed id" to "the one `onboard` bill with this number",
as `writeSponsorships` already does (more than one is an `ambiguous_bill` exception, never a guess).

### 4. When the feed later lists the item

In `writeFeed`, before the upsert: if no row has the feed's `external_id` and a record-made row
(`external_id LIKE 'onboard-record:%'`) has the same number, that row's `external_id` is changed to the feed's
`onboard-<feedId>`. The normal upsert then fills title, status, `passed_at` and url from the feed. Its roll calls and
sponsors keep pointing at the same row id. This is expected for the four items that passed on 2026-11-18.

### 5. Number format fix

`parseLegislationFeed` removes a trailing parenthesised status from the number (`"23-23 (Vetoed)"` becomes `"23-23"`,
`"22-05 (Failed)"` becomes `"22-05"`). The page URL keeps the raw number, because that is the city's address for it.
The two stored rows are corrected by `--record-bills` (see 6), so no migration is needed.

### 6. Storing the dropped rows (owner gates)

The older items are stored with a new, **narrow** first-load mode, `--record-bills` (owner's choice, 2026-11-28). A
full first-load re-run is not used: it would draw fresh spot-check samples (30 votes, 30 sponsors) and rewrite every
vote and sponsor back to 2020.

`--record-bills` reads what the first load reads (feeds, vote documents, packets, owner checks, run-1 cache) and
writes only:
- the feed number fix (the feed rows whose number changes; nothing else in `writeFeed` runs);
- the record-made bill rows;
- the roll calls, votes and sponsors whose only problem today is a missing bill row (an open `unknown_item`
  exception), plus owner-checked rows waiting on a bill. A roll call or sponsor already stored is never rewritten.

It has its own gate instead of the spot-check: its dry-run report, `record-bills-report.md`, lists every row it would
write (each bill with number, title, document and heading; each roll call with date, question, tally and votes; each
sponsor with name as printed and sentence), and a hash of that list. `--apply` refuses unless the hash matches the
reviewed dry run, as the packet load does.

1. Merge and deploy (owner's yes for the PR and the merge).
2. `--record-bills` dry run with the run-1 cache. Owner reviews the report.
3. `--record-bills --apply` (owner's yes).
4. Resolve the `unknown_item` exceptions that now have a row; close the 8 "waiting on a bill" owner checks in
   `owner-checks.json`.

The weekly job then keeps new items covered on its own.

### What the page shows

No page change is needed. The sponsorship and vote sections read `title`, `number`, `status_label` and `url`. With
`url` null, `SourceLink` shows nothing; the status comes from the roll calls. A failed item shows as failed, for example
"Ord 2025-44 ... Failed", with the member's vote and the minutes link.

## Tests

- Each heading form gives the right number and title; wrapped titles; time stamps and "(cont'd)" removed; a heading
  with no readable title makes no row and raises `no_title`.
- A roll-call sentence alone makes no row.
- `writeRecordBills` never touches a feed row and is safe to repeat.
- `writeFeed` takes over a record-made row: same id, feed fields, its votes and sponsors still attached.
- Number with a status in parentheses is read without it; the page URL keeps it.
- Check 4 passes for a heading-proven item, and runs after the name and tally checks.
- Weekly job and first load: an item missing from the feed, with a heading, ends with its roll call and sponsor stored.
- `--record-bills`: writes only the listed rows; never rewrites a stored roll call or sponsor; refuses `--apply`
  when the hash differs from the reviewed dry run.
- A real-text fixture for each heading form, from the cached documents (Ord 21-05, 2021-02-03; Ord 2025-41,
  2025-11-05; Ord 2026-38, 2026-11-18 packet).

## Left to the builder

- Exact regular expressions for the three heading forms, and the margin-column join, using what `minutes.ts` and
  `packets.ts` already do (`stripMargin`, `headingItems`, `AGENDA_ITEM`).
- Where heading reading lives (`minutes.ts` returns headings with the parse; `packets.ts` with its findings).
- Report wording.
