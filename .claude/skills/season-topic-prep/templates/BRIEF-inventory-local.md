# Local inventory brief — {{CITY}}, {{STATE}} — {{DATE}}

<!-- Orchestrator: fill every {{…}}, delete these comments, give the collector ONE pass (council action OR
     coverage) and ONE output path. Fill {{CODEBOOK}} with PART A ONLY of docs/codebook/local-inventory-tagging.md
     (from its `## 1. Purpose` heading to the END OF PART A marker) and {{CODEBOOK_VERSION}} from its title.
     Fill {{STORE_ROOT}} with <abs city>/store-staging (the city's staging store) until a PR is opened.
     Design: docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md.
     Checker and roll-up: backend/scripts/local-inventory/README.md. -->

🔴 **Topic-prep drafters must not read this folder.** It names instruments, votes and members.

## What this pass is

A **topic-blind inventory** of one city. We list what the council acted on and what local outlets reported, and
tag each item by subject. We only COUNT and TAG. Do NOT judge anyone's stance, do NOT rate, rank or place
anyone on any scale, and do NOT skip an item because it looks unimportant or off any topic.

- City: **{{CITY}}, {{STATE}}** (`{{SCOPE}}`). Body: **{{BODY}}**.
- Window: **{{WINDOW_FROM}} to {{WINDOW_TO}}**. Pass: **{{PASS}}** (`full` or `deep`).
- {{DEEP_PASS_LIMIT}} <!-- deep pass only: "Record only items on these subjects: …". Delete for a full pass. -->
- Already held, do not collect again: {{ALREADY_HELD}}
- Known portals: {{PORTALS}}
- Store root: **`{{STORE_ROOT}}`**. Every `store_path` and `text_store_path` you write is a path relative to this
  folder (for example `minutes/2026-06-10.txt`), never absolute and never climbing out of it with `..` (or
  through a link that leads out of it). Name the files this way: an item's own text is
  `items/<item id with every ":" replaced by "_">.txt` (for example `items/place_1800001_2026-06-10_7.txt`); a
  meeting's minutes are `minutes/<YYYY-MM-DD>.txt`.

## Fetching rules

- 🔴 **Meeting and bill portals (Legistar, Granicus, OnBase, BoardDocs, Municode, CivicPlus and the like): NO
  scripted bulk requests.** No loops, no scripts, no wget. Fetch one meeting or one item at a time. An **open
  data API** that the city publishes for bulk use (Socrata, an official JSON feed) may be read in bulk.
- When a page reader returns a binary PDF or an iframe, save that one document with
  `npm run page -- save --url "<address>" --topic local-inventory --nobody` (in the `backend` folder of `ev-accounts`) and read the
  text file it prints. Read a table by rows, not by the order the text comes out.
- **Look a file or a vote up with** `npm run council -- "<Place, ST>" --file <number>` (or `--words "<phrase>"`), in the same folder. It knows the portal, reads it politely
  and prints the page to cite. Carry its last line into your notes.
- If a portal refuses (403 or a challenge page), stop. Never send other headers or another name to get in. Set its portal `status` to `blocked` or
  `needs-browser` and list the page under `blocked`: a person may open it. **A blocked portal is a gap, never "none".**
- 🔴 **Never take a name, a date or a vote from a page reader's summary.** Readers have invented member names
  and dates in this project. Confirm each in the page or PDF text you downloaded. Set `names_from` honestly;
  a record whose names came from a summary or from news cannot be `ACTION_ITEM_NAMED`.
- 🔴 **A blocked page is a gap, with its reason.** When one meeting's agenda, minutes or item text cannot be
  read (403, challenge page, dead link, scanned PDF with no text), list it under `blocked` as
  `<url> — <reason>`, and mark the meeting or item as a gap. Never record it as "no items" or "no vote".
- Do not invent. "None found" is a useful result. Record what you searched and what blocked you.
- Caps: {{WEBSEARCH_CAP}} searches, {{WEBFETCH_CAP}} fetches. Stop at the cap and report where you stopped.
- No party names anywhere in your output.

## Council action — one `items[]` entry per item taken up on its own

Go meeting by meeting through the window. For every item that had its own motion (regular agenda, new or old
business, second reading, or removed from consent and voted separately), on **any** subject:

- 🔴 **Every amendment vote and every veto override is an item of its own**, with its own entry, members and
  tally. Give it the id of the item it amends with a suffix, for example `…:Ord 2026-12 (amendment 1)` or
  `…:Ord 2026-12 (veto override)`, and say in `title` what the motion was. A feed that lists final passage only
  misses these: read the minutes for them.
- 🔴 **Every motion with a recorded roll call or a printed tally is an item of its own, procedural motions
  included**: a motion to introduce, read by title, refer, send to second reading, postpone, continue or table,
  and a meeting motion that names one item (to suspend the rules for it, call the question on it, move it on the
  agenda). An entry that already had an id keeps it; only a newly added motion entry takes a suffix.
  Give it the id of its item with a suffix naming the motion, for example `…:Ord 2026-34 (motion to introduce)` or
  `…:Ord 2026-34 (motion to continue)`, and say in `title` what the motion was and what the item is. It takes the
  topic of the item it moves, passed or failed, and its `item_kind` is `step` once the item's text is read (codebook
  sections 3 and 4). A voice vote with no tally and no named votes is not an item: say it in the `notes` of the
  item it belongs to.
- 🔴 **An amendment or condition takes its parent item's topic**, read or unread, unless its own text only
  corrects a name, a title or a number (`none`) or acts on another topic. If you did not read its text, it is a
  lead with `text not read: <reason>` in `notes`. Never tag it `none` for lack of its text.

- `id`: `{{SCOPE}}:<date>:<item_no>`. `date` (YYYY-MM-DD), `body`, `item_no` and `title` exactly as printed. The
  `date` field must equal the date in the id.
- `instrument`: ordinance, resolution, motion, budget, appointment, contract or other.
- `record_type`:
  - `ACTION_ITEM_NAMED` — own item, own motion, and each member's vote can be named: a roll call, or minutes
    that name the members present and say the motion carried unanimously, or that name the No votes.
  - `ACTION_ITEM_TALLY` — own item, but only a tally ("carried 5-2"); members not named.
  - `CONSENT` — adopted on a consent agenda or en bloc. Record **every** consent item, one entry each. A consent
    item is always a lead (`status` `lead`), whatever its subject.
  - `OTHER` — discussion only, first reading with no vote, a report, a staff or executive decision.
- `members`: `[{name, vote}]` with vote `yes|no|abstain|absent|recused`, names exactly as the record prints them.
  Empty for TALLY, CONSENT and OTHER.
- `split`: `true` if anyone voted No, `false` if unanimous among those voting, `null` if not known. `tally` as printed.
- `sponsors`: as printed; empty if none named. 🔴 **Required for every statement resolution** (a resolution that
  states a view or asks another body to act): the sponsors and co-sponsors as printed on the item or in the
  minutes. If you cannot find them, write `sponsors not found: <reason>` in `notes`.
- `mayor_act`: `signed`, `vetoed`, `proposed` (the item says the mayor or administration brought it), `none`, or
  `unknown`.
- `subject`, `topic_key`, `item_kind`: by the tagging codebook below. Subject first, then topic, then the note.
  `item_kind` only on a `record` that is on a topic.
- `text_read`: `true` only if you read the item's operative text (the ordinance or resolution itself, or the
  minutes' full statement of the motion). A title or an agenda line is a lead: `false`.
- `status`: `lead` (tagged from its title or summary; every consent item) or `record` (its full ordinance,
  resolution or motion text was fetched, saved to the source store and read). Fetch and read the full text of
  every on-topic item that had its own vote, so it can become a record.
- `deciding_quote` (records only): the sentence of the text that puts the item on its topic, copied verbatim.
  It is the operative sentence of the text, never the title or caption: a quote that is the title, part of it,
  or nothing but it is refused.
- `text_store_path` (records only): the path, relative to `{{STORE_ROOT}}`, of the saved copy of the item's own
  text. Save the text alone in that file (the ordinance, resolution or motion as adopted), with no tags, topic
  keys or notes of ours in it. 🔴 The checker opens that file: it must exist, must not be empty, must contain
  your `deciding_quote` word for word (line breaks and runs of spaces are ignored), and must hold at least 200
  characters of text beyond the quote and the title. A caption with the quote pasted under it is not a saved
  text. One file may back several records (a packet holding several ordinances) only when it holds each one's
  title and each record quotes its own sentence.
- `own_item` (every on-topic `ACTION_ITEM_NAMED` **record**): `{"confirmed": true, "source": "<agenda URL>"}` once
  the meeting's agenda shows the item as its own agenda item, not part of consent or an en bloc group. If you read
  its text but cannot find the agenda, it cannot be a record: leave it a `lead` with
  `own item not confirmed: <reason>` in `notes` (not `text not read:`, since you read the text).
- An on-topic `OTHER` item (a first reading with no vote, an item not introduced) becomes a `record` once its text
  is read, like any other: `deciding_quote`, `text_store_path`, `item_kind` (usually `step`). It needs no
  `own_item` and no members.
- `members[].derived`: `true` on a vote you worked out rather than read beside the name (for example, a Yes
  worked out as "everyone else on the roster" when the feed names only No and absent members). You may mark a
  vote derived **only when the printed tally closes** with the members listed. Never set it on a name the record
  prints. A derived vote is trusted only after the roster you write passes its check (G2, run after this pass):
  the checker enforces the tally, and G2 the roster.
- `summary`: the official summary or synopsis of the item, word for word, when the source gives one.
- `url_item`, `url_minutes`, `names_from` (`page text`, `pdf text`, `open data`, `reader summary`, `news`), `notes`.

Routine items (approval of minutes, claims and payroll, proclamations, appointments to boards) get one entry
each, like any other item, with the codebook's `routine: <kind>` wording, so they group. A meeting is checked
against its minutes item by item, so a missing routine item is a miss.

## Roster and meeting calendar (full pass) — two more files

Write both beside `{{OUT_PATH}}`. Each **roster row** carries its own official source. The **calendar** carries
one official source for the whole file: the city's own meeting calendar.

- `roster.json`: every council member who sat at any time in the window, one row per member per seat:
  `{"name","seat","from","to","source_url","store_path"}`, plus `"aliases": [..]` when the record prints the same
  person another way (a nickname, a maiden name, "Bob" for "Robert"). Write the full name as `name`, with any
  middle initial and any Jr./Sr./II/III/IV: they tell people apart. An alias matches only that exact printed
  spelling, so write it as the record prints it ("B. Smith"), and never write an alias that also fits another
  member who sat at the same time (their full name, their bare surname, or their initial and surname). With a
  father and son seated together, a bare printed name fits both and is refused; an alias of one's own name without
  the suffix ("Pat Smith" on Pat Smith Jr.) sends every bare "Pat Smith" to that one, so add it only when the
  record never prints the other one bare. Add `"person_id": ".."` (any short unique string) to
  each row of two different people whose printed names are identical, and to both rows when one seat passes
  between two names that differ only by Jr./Sr. or by one having none ("Pat Smith" then "Pat Smith Jr."). A
  `person_id` names one person: never reuse one for two people (it is not a seat id). `from` and `to` are YYYY-MM-DD; `to` is `null` for a
  member still sitting. Record mid-term changes (resignation, appointment, death) as their own dates. Each date
  rests on an official source: the city's member page, the election certification, or the appointing
  resolution. `source_url` is that page; `store_path` is its saved copy under `{{STORE_ROOT}}/jurisdictions/`. The
  saved copy must print the surname of every member whose row cites it.
  ```json
  {"city":{"name":"{{CITY}}","state":"{{STATE}}","scope":"{{SCOPE}}"},
   "members":[{"name":"..","seat":"..","from":"..","to":null,"source_url":"..","store_path":".."}]}
  ```
- `calendar.json`: every meeting of {{BODY}} in the window, from the city's own meeting calendar. `source_url`
  is that calendar page; `store_path` is its saved copy. One row per meeting: `printed` is the date exactly as
  the saved page prints it (copy it, weekday and all); `in_file` is `true` when the meeting's items are in your
  file; otherwise give `gap_reason` (cancelled, minutes not posted, page blocked: say which). The gate reads
  `printed` as a date ("January 5, 2026", "Jan 5, 2026", "1/5/2026", "01/05/26", "01-05-2026", "2026-01-05"), and
  it must read as the row's date. Save a page that prints its dates in one of those forms (a list view, not a
  month grid of bare day numbers), as text. If the page prints dates without a year under a year heading ("2026
  Meeting Schedule"), copy that heading exactly into the row's `year_from`. If the page then lists an earlier year
  under its own heading ("2025 Meeting Schedule"), end the section: add a `not_meetings` row with `year_from` set to
  that heading, dated with a date from that archive section (outside the window), reason "ends the 2026 section". A
  year-less date the gate cannot place (a banner above the first heading, or any month and day with no year on a page
  without `year_from`) needs a row with that month and day: the meeting (from any saved page, such as its notice),
  or a `not_meetings` row at its date in the window. A section-ending row never settles it. If the archive heading
  appears again lower on the page (a footer link), put the heading and its first date in `year_from`. The gate also reads every date the page
  prints: each one inside the window must be a meeting row, or go under `not_meetings` with its reason (a meeting
  cancelled before notice, a holiday, a filing deadline, or the page's own "posted", "amended" or "last updated"
  date).
- **More than one page.** When a meeting is not on the regular calendar page — a special meeting posted on its own
  notice, a window that crosses a year with one calendar page per year, an archive page for earlier years — save
  that page too and use `pages` instead of `store_path`: `"pages":[{"id":"regular","store_path":"..","label":".."},
  {"id":"special-2026-01-27","store_path":"..","label":"special meeting notice"}]`, and give every meeting and
  `not_meetings` row the `page` it is printed on. Every page must be cited by some row.
  ```json
  {"source_url":"..","store_path":"..","meetings":[{"date":"..","printed":"..","in_file":true},{"date":"..","printed":"..","in_file":false,"gap_reason":".."}],
   "not_meetings":[{"date":"..","reason":".."}]}
  ```

## The tagging codebook (version {{CODEBOOK_VERSION}})

Part A of the tagging codebook is pasted here; it governs every `subject`, `topic_key`, note and `item_kind`.

{{CODEBOOK}}

## Coverage — one `coverage[]` entry per article

What local outlets reported the council and mayor arguing about in the window.

- Tools: `backend/scripts/stance-news/` — run `sweep.py` **and** `small_outlet.py`, then `funnel.py`
  (see its README; query breadth must match outlet size in both directions).
- `outlet`, `url`, `date`, `headline`, `subject` (plain words first), `topic_key` (second, same codebook).
- `members_quoted`: members the article quotes. `direct_quote: true` only when a quote is **attributed to the
  member next to a speech verb**. An opponent quoted about the member does not count.
- 🔴 Confirm identity from the article's own introduction of the person. A shared surname is not a match.
- Members to look for: {{MEMBERS}}. Outlets found so far: {{OUTLETS}}.

## Topic keys (Season 3 draft)

{{TOPIC_LIST}} <!-- paste <research root>/local-inventory/topic-questions.md: key and question only, never the rungs -->

## Output: ONE JSON file at {{OUT_PATH}}

Write it early and update it after each meeting, so partial work survives.

```json
{"city":{"name":"{{CITY}}","state":"{{STATE}}","scope":"{{SCOPE}}"},
 "pass":"{{PASS}}","window":{"from":"{{WINDOW_FROM}}","to":"{{WINDOW_TO}}"},
 "collected_at":"{{DATE}}","collector":"<id>",
 "portals":[{"name":"..","url":"..","status":"works|blocked|needs-browser","note":".."}],
 "council_source":"read|blocked",
 "items":[{"id":"..","date":"..","body":"..","item_no":"..","title":"..","instrument":"..","record_type":"..",
   "split":true,"tally":"..","members":[{"name":"..","vote":".."}],"sponsors":[],"mayor_act":"..",
   "subject":"..","topic_key":"..","item_kind":"..","text_read":true,"url_item":"..","url_minutes":"..",
   "names_from":"..","notes":"..","summary":"..","status":"lead|record","deciding_quote":"..","text_store_path":"..",
   "own_item":{"confirmed":true,"source":".."}}],
 "coverage":[{"outlet":"..","url":"..","date":"..","headline":"..","subject":"..","topic_key":"..",
   "members_quoted":[],"direct_quote":false}],
 "searched":[".."],"blocked":[".."]}
```

Set `council_source` to `blocked` only when no council record could be read at all; `items` is then empty.

Return a summary of 150 words or fewer: meetings covered of meetings held (from `calendar.json`), counts per
record type, records and leads, how many named records were split, amendment, override and procedural votes found, portals
and pages blocked, and where you stopped. No other commentary.
