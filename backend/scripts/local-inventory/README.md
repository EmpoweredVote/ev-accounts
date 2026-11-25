# Local inventory

A topic-blind inventory of what one city's council acted on and what local outlets reported, for a window of
time. It shows which compass topics cities produce evidence on, and from which kind of record, before any
topic is vetted or anyone is researched. It counts and tags. It seats nobody and writes nothing to the
database.

Design: [`docs/superpowers/specs/2026-11-24-local-stance-research-design.md`](../../../docs/superpowers/specs/2026-11-24-local-stance-research-design.md).
Collector brief: [`.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md`](../../../.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md).

## Where things live

Output is local and never pushed: `<research root>/local-inventory/` (the research root is
`~/Documents/GitHub/.planning/research` unless `EV_RESEARCH_ROOT` says otherwise).

```
local-inventory/
  topics.json            served topic keys of the target season (a JSON array)
  topic-questions.md     key + question text, pasted into the brief (never the rungs)
  <city-slug>/
    full.json            last full council year
    deep.json            earlier years, limited to subjects the full pass found
    run-log.json         { "hours": n, "websearches": n, "webfetches": n, "agent_tokens": n }
    dl/                  downloaded pages and PDFs
  REPORT-table.md        written by rollup.ts
  REPORT.md              findings, written by hand
```

🔴 Topic-prep drafters must not read this folder. It names instruments and votes.

## Run a city

From `backend/`, with absolute paths:

```bash
npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> <abs full.json> [<abs deep.json>]
npx tsx scripts/local-inventory/rollup.ts --topics <abs topics.json> --out <abs REPORT-table.md> <abs file>...
```

`validate.ts` exits 1 and names each problem. `rollup.ts` prints a `WARNING` line for any city whose answer is
uniform (every named vote unanimous, or nothing found where the record was read). Read each warning before
believing the table: a uniform answer may be a broken collector.

## Before trusting a city's file

Give it a positive control. Pick one vote you already hold from another source (On the Record's
`meetings.votes`, an approved stance row's citation) and confirm the file carries it with the same members
and positions. A file that lacks a vote you know happened is not trusted.

## What the table will not hide

- A council record that could not be read prints `blocked`, never `0`.
- An item whose operative text was not read is a lead, in its own column, not a named record.
- The same item in a full and a deep pass file is counted once (by `id`).
