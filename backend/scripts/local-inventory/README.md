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
  topics.json            served topic keys of the target season: exactly a JSON array of strings
  topic-questions.md     key + question text, pasted into every brief (never the rungs)
  duties.json            census only: item id -> true where a higher law set the duty ({} is valid)
  <city-slug>/
    confirmations.json   worked-out votes confirmed from the official minutes (not in the inventory file)
    full.json            last full council year
    deep.json            earlier years, limited to subjects the full pass found
    roster.json          every member in the window, dated and sourced, with optional aliases
    store-staging/       the store root: every store_path and text_store_path is relative to it
                         (items/<item id, ":" as "_">.txt, minutes/<YYYY-MM-DD>.txt; checked by real path)
    run-log.json         { "hours": n, "websearches": n, "webfetches": n, "agent_tokens": n }
    dl/                  downloaded pages and PDFs
  REPORT-table.md        written by rollup.ts
  REPORT.md              findings, written by hand
```

🔴 Topic-prep drafters must not read this folder. It names instruments and votes.

## Run a city

From `backend/`, with absolute paths:

```bash
npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> [--strict --roster <abs roster.json> --store <abs city>/store-staging] <abs full.json> [<abs deep.json>]
npx tsx scripts/local-inventory/rollup.ts --topics <abs topics.json> --out <abs REPORT-table.md> [--roster <abs roster.json>]... [--confirmations <abs confirmations.json>]... <abs file>...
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
- Only `status: "record"` items fill the record columns. Every other item is a lead, in its own column. Older
  files with no `status` therefore show as leads only.

## Records, leads and patterns

- **`status`** is `lead` (something to chase) or `record` (read, quotable, the council's own act). Consent items
  are always leads (LR4); a consent item shows in the consent column and also counts as a lead.
- **`item_kind`** decides how a record counts (LR2): `policy` counts once; `project` counts only inside a
  pattern; `step` counts nowhere; `statement` is listed apart.
- **A pattern** (LR3) is one member's Yes/No votes across `project` records on one topic. It needs at least 5
  votes cast (absent, abstain and recused do not count), and its count is always printed ("14 of 15 Yes"). It
  shows a side only and never picks a position alone.
- **Provisional.** A pattern is provisional while any of its votes sits on an item with worked-out (`derived`)
  members that `confirmations.json` does not confirm, while its city has no roster (it is then grouped by
  printed name), or while a name in it does not resolve on the roster. The table gives the reason. A
  confirmation that disagrees with the inventory prints a `WARNING` and leaves the item unconfirmed.
- **One person, one key.** Every tool turns a printed name into a roster person with `resolveMember`
  (`roster.ts`): an alias spelled exactly as printed (and fitting no other seated member), the full name with
  Jr./Sr. kept, then a bare whole surname, then initial and surname, among the members seated on the vote date.
  Ambiguity is an error, never a guess. The person is the row's `person_id` (one person per id), else its full
  name with initials and Jr./Sr. kept (`personKey`). A full and a deep copy of one item must be the same item in
  every field but `COPY_PROVENANCE_FIELDS` (`schema.ts`), votes compared person by person.
- **Saved texts.** Every text a verdict rests on (records, hidden items, hand-read minutes, confirmations, known
  votes) meets one real-text rule (`realTextProblems` in `schema.ts`); roster sources must name their members.
  One saved text backs several records or hidden items only when it holds each one's title. The saved calendar
  page(s) are read for their dates (`calendar.ts`): every meeting row is read as its date on the page it cites
  (`year_from` gives a year-less list its year), and every date in the window is a `calendar.json` row or a
  `not_meetings` row.

## Trust flow

The full run, step by step, is `.claude/skills/season-topic-prep/LOCAL.md` (Stage L). In short:

1. Collect `full.json` / `deep.json` and `roster.json`; run `validate.ts --strict --roster … --store …`.
2. Run `known.ts --store …`, `plant.ts` (on each file, with `--with` naming the other), `sample.ts prereg`, `sample.ts
   draw`, then write `hidden.json` and run `sample.ts worklist2`; then the two second readers (keep their
   transcripts) and `agreement.ts`. Pass 1 reads the 40 / 40 / 20 strata; pass 2 reads its own seeded draw of
   60 on-topic records (`pass2_records`; all of them when fewer) plus the hidden items. A prereg or draw written
   before `pass2_records` existed is refused by name: pre-register and draw again.
3. `trust.ts write --codebook … --transcript-pass1 … --transcript-pass2 …` re-runs all eight gates from the
   files, runs the blindness check on each transcript (forbid lists built in `blindness.ts`), and writes
   `trust.json` and `TRUST.md`; `trust.ts --check --topics … --codebook …` says whether the city is still usable.
   Every CLI checks its flags against `cliFlags.ts` and exits 2 on an unknown or missing one.
4. `census.ts` reads trusted, fresh cities only. Confirm worked-out votes into `confirmations.json` before a
   census; a confirmation that disagrees withdraws the city.
