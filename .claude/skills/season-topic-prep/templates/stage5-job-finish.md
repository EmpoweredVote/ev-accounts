# Job card — finish ({{TOPIC}}, {{UNIT}})

You finish a written state: late bills, held people, and the batch that writes them. Commands run from
`{{BACKEND}}`. Read `.claude/skills/season-topic-prep/STAGE5-RUN-CARD.md` ("After a ruling", "Write") and STAGE5.md
"Held people" once each, and nothing else of the skill.

1. Late bills (bills searchers named with no stored bill): add them to the bill table as the run card says, then
   `python3 -I scripts/stage5/bill_table.py affected <table> <late bill ids…> --ids {{S}}/batches/{{xx}}-ids.txt
   --out {{DESK}}/late-ids.txt` (who must be coded again). Someone listed: a round, `run_state.py --profile {{PROFILE}} {{UNIT}} --round
   late --ids {{DESK}}/late-ids.txt`.
2. Held people (`held.txt` of the written batch): for each, say whether the gap that held them is fixed. Fixed ones
   go in a batch of their own, `setup_batch.py … {{S}}/write/{{xx}}-NN-finish --level <state|federal> …` (STAGE5.md
   "Held people"). One not fixed stays held; list it with its reason. A gap you cannot judge is a 🛑 question.
3. Write preview: `python3 -I scripts/stage5/run_recipe.py {{S}}/write/{{xx}}-NN-finish`; end with
   `STOP write <that batch>/PREVIEW.md`. Nothing to write: end `DONE {{JOB}}`.
4. When started again after the desk's write: commit by pathspec, write `{{DESK}}/HANDOVER-{{JOB}}.md` (who was
   written, who stays held and why), end `DONE {{JOB}}`.

Last: the lessons step and the scorecard row (reference/lessons-and-scorecard.md)
