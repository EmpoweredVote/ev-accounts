# Job card — federal set-up and run ({{TOPIC}})

You run Congress for this topic: set-up, run, then the write preview. Commands run from `{{BACKEND}}`.
Every flag and every stop is in `.claude/skills/season-topic-prep/STAGE5-RUN-CARD.md`, sections "Session A" (its
**Federal** line) and "Session B"; read those two sections once, and nothing else of the skill.

1. Set-up: `python3 -I scripts/stage5/run_setup.py --profile {{PROFILE}} --unit federal`. Exit 4 at step 1 (executive
   officials, "Candidate for U.S. Senate" seats) and exit 4 at step 4 (flags the rulings do not settle) are 🛑 stops:
   write the question. Resume with `--from <step>`.
2. Run: `python3 -I scripts/stage5/run_state.py --profile {{PROFILE}} --unit federal`. Each exit is in the run card's
   Session B table; a 🛑 there (a failed standing check, a changed control person, the early check over its bar) is a
   question. Codes sent back (exit 10): `--round <new name>`, never by hand.
3. Write preview: `python3 -I scripts/stage5/run_recipe.py {{S}}/write/us-01`. It stops at the preview: end with
   `STOP write {{S}}/write/us-01/PREVIEW.md`.
4. When started again after the desk's write: commit the findings by pathspec, write `{{DESK}}/HANDOVER-{{JOB}}.md`
   (what ran, counts, open items), and end `DONE {{JOB}}`.
