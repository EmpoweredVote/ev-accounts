# Local inventory brief — {{CITY}}, {{STATE}} — {{DATE}}

<!-- Orchestrator: fill every {{…}}, delete these comments, give the collector ONE pass (council action OR
     coverage) and ONE output path. Design: docs/superpowers/specs/2026-11-24-local-stance-research-design.md.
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

## Fetching rules

- 🔴 **Meeting and bill portals (Legistar, Granicus, OnBase, BoardDocs, Municode, CivicPlus and the like): NO
  scripted bulk requests.** No loops, no scripts, no wget. Fetch one meeting or one item at a time. An **open
  data API** that the city publishes for bulk use (Socrata, an official JSON feed) may be read in bulk.
- When a page reader returns a binary PDF or an iframe, one `curl` of that one document URL, then
  `pdftotext -layout`, is allowed. Read a table by rows, not by the order the text comes out.
- If a portal returns 403 or a challenge page: send a full browser header set once (Accept, Accept-Language,
  `sec-ch-ua`, `sec-ch-ua-mobile`, `sec-ch-ua-platform`, the four `Sec-Fetch-*` headers,
  Upgrade-Insecure-Requests). If it is still blocked, stop using it, set its portal `status` to `blocked` or
  `needs-browser`, and list it under `blocked`. **A blocked portal is a gap, never "none".**
- 🔴 **Never take a name, a date or a vote from a page reader's summary.** Readers have invented member names
  and dates in this project. Confirm each in the page or PDF text you downloaded. Set `names_from` honestly;
  a record whose names came from a summary or from news cannot be `ACTION_ITEM_NAMED`.
- Do not invent. "None found" is a useful result. Record what you searched and what blocked you.
- Caps: {{WEBSEARCH_CAP}} searches, {{WEBFETCH_CAP}} fetches. Stop at the cap and report where you stopped.
- No party names anywhere in your output.

## Council action — one `items[]` entry per item taken up on its own

Go meeting by meeting through the window. For every item that had its own motion (regular agenda, new or old
business, second reading, or removed from consent and voted separately), on **any** subject:

- `id`: `{{SCOPE}}:<date>:<item_no>`. `date` (YYYY-MM-DD), `body`, `item_no` and `title` exactly as printed.
- `instrument`: ordinance, resolution, motion, budget, appointment, contract or other.
- `record_type`:
  - `ACTION_ITEM_NAMED` — own item, own motion, and each member's vote can be named: a roll call, or minutes
    that name the members present and say the motion carried unanimously, or that name the No votes.
  - `ACTION_ITEM_TALLY` — own item, but only a tally ("carried 5-2"); members not named.
  - `CONSENT` — adopted on a consent agenda or en bloc. Record consent items in one entry each only when the
    title shows a policy subject; otherwise skip them and give the count in `notes` of the meeting's first item.
  - `OTHER` — discussion only, first reading with no vote, a report, a staff or executive decision.
- `members`: `[{name, vote}]` with vote `yes|no|abstain|absent|recused`, names exactly as the record prints them.
  Empty for TALLY, CONSENT and OTHER.
- `split`: `true` if anyone voted No, `false` if unanimous among those voting, `null` if not known. `tally` as printed.
- `sponsors`: as printed; empty if none named.
- `mayor_act`: `signed`, `vetoed`, `proposed` (the item says the mayor or administration brought it), `none`, or
  `unknown`.
- `subject`: **write this first**, in plain words, 12 words or fewer, from the item's own text. What does it set
  up, fund, require, limit, end or ban? Example: "allows duplexes in single-family zones".
- `topic_key`: **choose this second.** The one key from the list below whose question the subject answers, or
  `none`. When unsure, use `none` and say why in `notes`. Do not stretch a subject to reach a key.
- `text_read`: `true` only if you read the item's operative text (the ordinance or resolution itself, or the
  minutes' full statement of the motion). A title or an agenda line is a lead: `false`.
- `url_item`, `url_minutes`, `names_from` (`page text`, `pdf text`, `open data`, `reader summary`, `news`), `notes`.

Routine items (approval of minutes, claims and payroll, proclamations, appointments to boards) get **one** entry
per kind per meeting at most, `subject` "routine: <kind>", `topic_key` `none`. We need to know how much of the
agenda they are, not each one.

## Coverage — one `coverage[]` entry per article

What local outlets reported the council and mayor arguing about in the window.

- Tools: `backend/scripts/stance-news/` — run `sweep.py` **and** `small_outlet.py`, then `funnel.py`
  (see its README; query breadth must match outlet size in both directions).
- `outlet`, `url`, `date`, `headline`, `subject` (plain words first), `topic_key` (second, same rule).
- `members_quoted`: members the article quotes. `direct_quote: true` only when a quote is **attributed to the
  member next to a speech verb**. An opponent quoted about the member does not count.
- 🔴 Confirm identity from the article's own introduction of the person. A shared surname is not a match.
- Members to look for: {{MEMBERS}}. Outlets found so far: {{OUTLETS}}.

## Topic keys (Season 3 draft)

{{TOPIC_LIST}} <!-- paste <research>/topic-questions.md: key and question only, never the rungs -->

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
   "subject":"..","topic_key":"..","text_read":true,"url_item":"..","url_minutes":"..","names_from":"..","notes":".."}],
 "coverage":[{"outlet":"..","url":"..","date":"..","headline":"..","subject":"..","topic_key":"..",
   "members_quoted":[],"direct_quote":false}],
 "searched":[".."],"blocked":[".."]}
```

Set `council_source` to `blocked` only when no council record could be read at all; `items` is then empty.

Return a summary of 150 words or fewer: meetings covered of meetings held, counts per record type, how many
named records were split, portals blocked, and where you stopped. No other commentary.
