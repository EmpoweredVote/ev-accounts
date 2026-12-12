# BoardDocs reader (`boarddocs-minutes`)

Reads the votes of any board that publishes on BoardDocs (Diligent), from its minutes, and checks each one against the
motion blocks of the board's detailed agenda. First body: MCCSC, the Monroe County Community School Corporation board
(`data/local-record/mccsc-in/SCOUT.md`). A new BoardDocs board needs a `cities.json` row and a `names.json`, not code:

```json
"reader": "boarddocs-minutes",
"boardDocs": { "site": "in/mccsc", "committeeId": "AAL89X1D4770", "fromDate": "2025-01-01",
               "idPrefix": "mccsc", "sessionName": "MCCSC Board of School Trustees" }
```

`site` is the path in `go.boarddocs.com/<state>/<site>/Board.nsf/Public`; `committeeId` is in that page's source
(the scout script prints it). The minutes' layout below is MCCSC's; another board's clerk may print votes another way.
Run the stand-in first and read every exception before trusting the reader on a new board.

## Files

| File | What it does |
|---|---|
| `fetch.ts` | The three POST requests the site's own scripts make, with a browser's header set (CloudFront refuses a plain client). "Minutes are not available" is `null`, not an error. |
| `meetings.ts` | The meeting list; which meetings a run reads (from `fromDate` to today, executive sessions left out). |
| `html.ts` | HTML to text lines (block elements and `<br>` end a line). |
| `minutes.ts` | Votes from the minutes: motion, result, and Yea / Nay / Abstain name lines. Anything that looks like a vote and was not read goes to `unparsed`. |
| `agenda.ts` | The agenda's `div.motion` blocks only (never item text). Consent copies and neighbouring identical blocks are one vote. |
| `check.ts` | The gates for each vote, and the agenda cross-check (`matchAgenda`). |
| `run.ts` | The weekly run: download, save, read, check, write; the control re-read. |

## What is written

Through the county reader's store (`monroeCounty/sqlStore.ts`, with this body's session prefix, session name and
source), so the job, the stand-in run, the dry run and the run summary are shared:

- one session per year: `<idPrefix>-<year>`, "`<year> <sessionName>`", source `boarddocs-minutes`;
- one bill per minutes vote: `<idPrefix>:<meetingId>:vote-NN`, titled with the agenda item's subject when the agenda
  block matches the vote exactly, else with the minutes' line before the motion;
- one roll call per vote: `<idPrefix>-<date>-<meetingId>-vote-NN`; one row per member: Yea `yea`, Nay `nay`, Abstain
  `present`, printed absent `absent`;
- one saved document per meeting: the minutes HTML and agenda HTML together, as a JSON text file, under the minutes
  request's URL (`…/BD-GetMinutes?open&id=<meetingId>`). The control re-reads it. An edit to either document later
  changes the copy: `file_changed`, and the meeting is blocked for a person.

## The gates

A vote is written only if all pass (`check.ts`): every name resolves to one member seated that day; no member twice;
the voters are exactly the members printed present; voters plus printed-absent members are exactly the members
seated; a result is printed and reads as passed or failed; "carries" has more Yeas than Nays; no agenda block with
the same mover and seconder prints a different position. A wrong header date, a missing attendance line or two
attendance lines that differ refuse the whole meeting. Each gate has a tamper control in `run.test.ts`, each watched
failing with its gate switched off (2026-12-12).

## Limits

- The agenda cannot tell one motion covering several items from two motions that print the same block, so the
  cross-check cannot notice minutes that leave out one of two such votes (`agenda.ts` header).
- A disputed agenda block refuses every unpaired minutes vote with its mover and seconder; when the two records
  name different movers for one vote, that can refuse a vote the agenda did not mean. On MCCSC 2025-2026 it refused
  none that no other gate refused (stand-in run, 2026-12-12).
- The run summary and the recording store key meetings by date. Two meetings on one day would both be read, but the
  summary keeps one of them.
- Exception causes are stored under the database's closed list with the reader's own cause in `countyCause`
  (`BOARDDOCS_CAUSE_STORED`), as the county reader does.
