# Stage 5 set-up for a new topic — checklist

Read this when `next_step.py` prints "Stage 5 set-up". It replaces working the set-up out from another topic's folder
(voting-rights had to, 2026-11). 🔴 Nothing carries over from another topic: no settled line, skip rule
(`control_groups`), record script, side or coder ruling. Each needs this topic's own measurement and the runner's ruling.

## Steps

1. From your own worktree's `backend/`: `python3 -I scripts/stage5/stage5_init.py --topic <key>`. It writes, each
   only if missing, into `<research>/s3-prep-<key>/stage5/`: `roster.tsv`, `coder-config.json` (the draft season's
   pinned question and rungs), `coder-notes.md` (yours to edit) and `coder-rulings.md` (generated from the rulings store, then your notes; edit the notes, never this file), `topic-profile.json` (no skip rule, no
   record script, `sides` null, search and triage lines marked DRAFT) and `STATE-QUEUE.md`, linked from `process-efficiency-2026-11/STATE-QUEUE-<key>.md` (where `NEXT.md` reads it). It never overwrites.
2. Replace every `DRAFT` line in the profile, reading only the ladder (`coder-config.json`), the topic's Season annex
   and its entries under RULINGS.md "Topic-scoped readings":
   - `search.subjects`: one plain line per thing a searcher should look for, plus one line for related things to save
     tagged in plain words (the voting-rights profile is the worked example of the shape, not of the content);
   - `search.words`: four to eight words to type into a site search; `search.subject_examples`: three tags;
   - `triage.rung_acts`: what a bill must do to carry a position; `triage.no_rung_kinds`: the kinds that carry none.
3. 🛑 **Stop for the runner** (the stop sheet `stage5_init.py` prints): the search lines, the triage sentences,
   `sides` (null while there is no record script), coder-written summaries (on), and the state order. One question
   each, with a recommendation. On the runner's yes add `"set_up_ok": "<who>, <date>: <their words>"` to the profile.
   Never add it without that yes: `next_step.py` treats the set-up as open until it is there.
4. Add the topic's bill-scan keyword list, `TOPICS["<key>"]` in `backend/scripts/stage5/scan_bills.py`, written from
   the approved search words, in a PR of its own. `desk.py start` refuses a topic whose lists are not on
   `origin/master` (desk.py `LISTS`), and `next_step.py` reports the gap as part of the set-up.
5. Tracker step (`reference/monday-and-tracker.md`): add the topic to `notes.json` `stage5Topics`.

## What comes after

`next_step.py` takes over: federal first while no state is written (the early check needs federal and two or three
contrasting states), then the queue's states through `desk.py slim` in a terminal, one state per desk. The early
check's stop is in STAGE5.md; it is the first point where the rungs meet this topic's whole roster.

A state with no legislature profile (`backend/data/legislatures/<xx>.json`) needs a reader session before its desk;
`desk.py start` says so (exit 3).
