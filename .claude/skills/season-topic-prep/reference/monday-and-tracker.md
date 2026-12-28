# season-topic-prep — Monday step and tracker step

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it at the end of a stage, before the Monday step.
> Moved here word for word from the old single-file SKILL.md (2026-12-03); rules unchanged. Links are relative to the skill folder, so they start with `../`.

## Monday step (end of every stage)

The topic's **Story** on the Backlog board (ids in [config.json](../config.json)) shows Chris and the team where the
topic stands. The latest update is the status.

1. Find the Story named `S3 topic prep — <topic_key>` in group `group_mm46qn8m` of board `18417210762`
   (`get_board_items_page` with a `name contains_text "<topic_key>"` filter; do not use `searchTerm`, which returns
   at most 20 items and can miss the Story). **If it is missing, create it** (`create_item`) with Epic =
   `Season 3 topic prep`, Pillar = `Inform`, Owner = your Monday user id, Status = the printed status (step 2).
2. Build the text with `formatUpdate` from `backend/scripts/lib/topicPrepUpdate.ts`:

   ```bash
   (cd backend && TOPIC_PREP_STATE='{"topicKey":"<key>","stage":"0a","path":"wording","seatRateBefore":0.2,"seatRateAfter":null,"blockedOn":"ruling","nextStep":"…","owed":["…"],"disputesOpen":0,"expertQueue":0,"researchFolder":"<abs path>"}' \
     npx tsx -e "import('./scripts/lib/topicPrepUpdate.ts').then(m => { const s = JSON.parse(process.env.TOPIC_PREP_STATE); console.log(m.statusLabel(s)); console.log(m.formatUpdateHtml(s)); })")
   ```

   `stage` is `0a`, `0`, `1`, `2`, `3`, `4`, `5`, `done` or `parked`; `blockedOn` is `ruling`, `sources`, `dispute` or
   `nothing`. Owed items (rulings, disputes, sources to fetch) go in `owed`. `path` and the rates may be `null`
   before the path ruling (printed as —). `seatRateBefore` and `seatRateAfter`
   are the **affirmative-record seat rate** (T1) from `topic:seat-rate` when a research file was joined
   (`--research` or `--research-only`), and the **overall seat rate** otherwise. Use the same kind for both when
   you can. When a reader could not tell which (for example the two come from different kinds, or this is the
   first update), say which in `nextStep` ("rates are affirmative-record" or "rates are overall").
3. Post the text as an update on the Story (`create_update`; it takes HTML, which `formatUpdateHtml` prints). Set Status to the first printed line
   (`change_item_column_values`): `In Progress`, `Blocked` or `Done`.
4. 🔴 Never create or edit subitems (they are `/standup`'s day-slices). Never write to the private My Sprints board
   (`18426889128`). Never touch board-relation columns.
5. **No Monday access?** Print the update you would have posted, say so in one line, and carry on.

## Tracker step (after the Monday step, and after every Stage 5 session)

The Season 3 tracker page shows, for each topic, how many of seven steps are finished, what happens now, and how many
officials have a result. It is only right if every session that changes any of that updates it.

1. If `~/Documents/GitHub/.planning/s3-tracker/` exists on this machine, follow its `README.md`. Back up and edit `progress.json`:
   - `done`, by hand, 0 to 7: 1 rungs written, 2 approved, 3 set in the draft, 4 tested, 5 voting records coded, 6 everyone else
     searched, 7 everyone explained. 🔴 **Nothing sets it for you.** Fossil fuels said "This topic is finished" in its text
     and "5 of 7 steps finished" beside it, until Chris saw it (2026-12-27).
   - `now`: plain words, as if public; no staff names, draft rung wording, step numbers or paths. At the end say how many have no
     result and why, with the numbers of `scripts/stage5/no-result.ts`. One line in `log`.
   - `searched/<key>.json`: `no-result.ts --topic <key> --tracker <that file>` writes it. Without it everybody without a result
     shows as "No result yet", also those we searched.
   Then rebuild from a worktree's `backend/`: `node --env-file=.env ~/Documents/GitHub/.planning/s3-tracker/build-progress.mjs`, and read
   `done` and the counts of your topic back from `data.json`. Do not publish: the session that watches the page does that.
2. The folder is local to one machine and is never committed. If it is not there, say so in one line and carry on.

Last: the lessons step and the scorecard row (reference/lessons-and-scorecard.md)
