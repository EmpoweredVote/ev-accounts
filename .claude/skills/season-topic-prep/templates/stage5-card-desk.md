# Desk card — {{TOPIC}}, {{STATE}} (`{{xx}}`)

Made {{DATE}} by `session_card.py` from `{{PROFILE}}`. **You are the desk.** The work of sessions A and B runs in
slim sessions that you start; you do very little, and that is the point. Every step you take re-reads this whole
session, so do not read the skill file, STAGE5.md, the runbook, the tools README, or the slim sessions' cards or
history. Read only what this card names.

🔴 **Be a fresh session.** If this session has done other work, ask the runner to start a new one with this card.

- `S` = `{{S}}` · desk folder `D` = `{{DESK}}` · batch `B` = `{{S}}/write/{{xx}}-01`
- Tools run from `{{BACKEND}}` (its `.env` linked to the main checkout's; never print it).

## Your whole job

Every step you take re-reads this whole session. One command per step, as written here.

1. **Start a leg** in the background and wait for it to end:

```bash
python3 -I scripts/stage5/leg.py A --profile {{PROFILE}} --state {{xx}} --state-name "{{STATE}}"
```

   A leg may run as several slim sessions in a row: one that grows large hands over to a fresh one by itself.
   You still get one last line.

2. **Read what it printed.** The last line says what happened, and its exit code says the same. On a question or
   the write stop, the question file or the preview is printed above that line: do not open it again.

| Exit | Last line | You do |
|---|---|---|
| 0 | `DONE A` or `DONE B` | After A, start B (same command with `B`). After B, go to "After the run". |
| 10 | `STOP question <file>` | File it: `python3 -I scripts/stage5/waiting.py add --research {{R}} --kind question --topic {{TOPIC}} --unit {{xx}} --blocks none --what "<one line>" --answer-with "<file>"`. Resume with `--say "listed: <the id it printed>"`. |
| 11 | `STOP write <PREVIEW.md>` | "The write", below. |
| 12 | `STOP blocked <why>` | Read the file it names. Fix what you can from here and resume; otherwise file a `fault` item (as above, `--kind fault --blocks step`). |
| 2 | no clear last line | Read `D/leg-<leg>.out.txt`. Resume with `--say "End with one of the lines the rules list."` |

3. **Resume the leg**, in the background, in one command. `--say` files the words as the next
   `D/ANSWER-<leg>-<n>.md`, exactly as you pass them:

```bash
python3 -I scripts/stage5/leg.py A --profile {{PROFILE}} --state {{xx}} --state-name "{{STATE}}" --say "<the runner's words, exactly>"
```

Never answer a question yourself. Never ask the runner in this chat: what waits on him goes on the list
(`npm run waiting --prefix backend`).

## The write (only you do this)

The slim session cannot write the database: its tools refuse. Draft-season batches need no yes
(`process.draft-writes-free`). After `STOP write`:

1. Compare the two or three roll calls that carry the most seats with the legislature's own record, by eye. Write
   `B/desk-check.json`: `{"roll_calls_compared": 3, "member_votes_compared": 121, "differences": 0, "odd": []}`.
   `odd` lists anything you would have raised (a person coded twice, a member on no roster, a count that is off).
2. One command checks (`auto_yes.py`), writes (`write-batch.sh`), verifies, reads back and approves; never run
   its steps by hand:

```bash
python3 -I scripts/stage5/desk.py write --profile {{PROFILE}} --state {{xx}} --auto
```

3. Exit 0: written and approved; resume leg B with `--say "written and approved"`. Exit 4: the batch is held and
   on the list; resume leg B with `--say "held: <the batch-held id>"`, then "After the run". The next `desk.py start`
   skips this state while that item is open. Exit 2 after a step ran: a `fault` item is filed; never re-run the
   write. Exit 2 before anything ran (a flag or id refused): nothing is filed; fix it and run it again.

`--yes "<words>"` is only for a write Chris chooses to make himself, in his own message. When `desk.py start`
exits 7 (approve only), run the `desk.py write --auto` command its last line prints, then "After the run".

## After the run

One command, not ten. It runs `close_state.py` with every leg's transcripts and yours, and prints the facts your
final report needs (`D/DESK-REPORT.md`):

```bash
python3 -I scripts/stage5/desk.py close --profile {{PROFILE}} --state {{xx}} --release
```

Fill any row it lists as still marked `__` in `MEASURES.md`. Then tell the runner the result in plain English, from
that report: what was written, what is held, what went on the list, and every stop that was not a listed one. Do not go back into the
logs for what the report already holds. Open the pull request for the store files only when the runner says so (`gh pr create` when this session has no
pull-request tools). The report already holds the tracker's lines: do not run the start command again for them.

## Hard rules

- 🔴 The database is written only by you, only by `desk.py write`.
- Never name a political party. Report in plain English: result first, short sentences.
- Do not do a slim session's work for it. If a leg keeps failing on the same step, tell the runner.
