# Stage 5 set-up for a new topic — checklist

Read this when `next_step.py` prints "Stage 5 set-up". It replaces working the set-up out from another topic's folder
(voting-rights had to, 2026-11). 🔴 Nothing carries over from another topic: no settled line, skip rule
(`control_groups`), record script, side or coder ruling. Each needs this topic's own measurement and Chris's ruling.

## Steps

1. From your own worktree's `backend/`: `python3 -I scripts/stage5/stage5_init.py --topic <key>`. It writes the
   missing set-up files into `<research>/s3-prep-<key>/stage5/` (its docstring lists them) and never overwrites.
   Edit `coder-notes.md`, never the generated `coder-rulings.md`. It also fills `<stage5>/legiscan/ds` with links to the bill
   sessions we hold. They are read packed: a link that points at nothing is normal. Never unpack, copy or download a session.
   A topic whose set-up is older, or new sessions since: `python3 -I scripts/stage5/stage5_init.py sessions --stage5 <abs stage5>`.
2. Replace every `DRAFT` line in the profile, reading only the ladder (`coder-config.json`), the topic's Season annex
   and its entries under RULINGS.md "Topic-scoped readings":
   - `search.subjects`: one plain line per thing a searcher should look for, plus one line for related things to save
     tagged in plain words (the voting-rights profile is the worked example of the shape, not of the content);
   - `search.words`: four to eight words to type into a site search; `search.subject_examples`: three tags;
   - `triage.rung_acts` and `triage.no_rung_kinds`: copy them word for word from the Stage 4 package, which yes #1
     approved (STAGE4-RECIPE step 2);
   - `auto_editor_id`: the automatic writer's editor row (CA_0739), the value of `EV_AUTO_EDITOR_ID` in `backend/.env`.
     Without it `desk.py write --auto` refuses.
3. `python3 -I scripts/stage5/stage5_init.py lint --profile <stage5>/topic-profile.json`. It writes `"set_up_ok":
   "auto: lint, triage approved with Stage 4 yes #1 <date>"` only when every rung number is in `rung_acts`,
   `search.words` has 4 to 8 entries, nothing is DRAFT, summaries are on and federal is not a queue row (it runs
   first); `sides` stays null. Exit 1 lists each failed condition: fix it and run it again. `next_step.py` treats the
   set-up as open until `set_up_ok` is there. A Source-path topic has no yes #1: add `--triage-ruling <id>`, an
   active ruling scoped to the topic that holds both sentences (propose one if none).
4. Add the topic's bill-scan keyword list, `TOPICS["<key>"]` in `backend/scripts/stage5/scan_bills.py`, written from
   the approved search words, in a PR of its own. `desk.py start` refuses a topic whose lists are not on
   `origin/master` (desk.py `LISTS`), and `next_step.py` reports the gap as part of the set-up.
5. Tracker step (`reference/monday-and-tracker.md`): add the topic to `notes.json` `stage5Topics`.
6. End the step list of `.planning/todos/<topic>-NEXT.md` with these two, in this form (they are STAGE5.md "Closing a topic"):

   ```
   N. [ ] **Check that nobody is missing, and close the topic.** STAGE5.md "Closing a topic", parts 1 and 2.
   N. [ ] **Store the finished research files.** STAGE5.md "Closing a topic", part 3. At least 24 hours after the last page was saved.
   ```

## What comes after

`next_step.py` takes over: federal first while no state is written (the early check needs federal and two or three
contrasting states), then the queue's states through `desk.py slim` in a terminal, one state per desk. The early
check's stop is in STAGE5.md; it is the first point where the rungs meet this topic's whole roster.

The first write follows STAGE5.md "A topic's first write": the rehearsal includes the approval, and one small state goes
first. The topic is finished only when `check-explained.ts` exits 0.

A state with no legislature profile (`backend/data/legislatures/<xx>.json`) needs a reader session before its desk;
`desk.py start` says so (exit 3).
