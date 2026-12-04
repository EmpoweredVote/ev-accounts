# Job card — re-code round `{{ROUND}}` ({{TOPIC}}, {{UNIT}})

You code some people again after a ruling or a send-back, then bring the batch to its write preview. Commands run
from `{{BACKEND}}`. The flags are in `.claude/skills/season-topic-prep/STAGE5-RUN-CARD.md`, "After a ruling: code
some people again"; read that section once, and nothing else of the skill.

1. Round: `python3 -I scripts/stage5/run_state.py --profile {{PROFILE}} {{UNIT}} --round {{ROUND}}{{IDS}}{{WHY}}`.
   Chair codes come from the Opus coders it starts; never code a chair by hand.
2. Codes sent back again (exit 10): one more round with a new name (`{{ROUND}}-2`). A second send-back of the same
   person is a 🛑 question.
3. Log who changed: each person whose code differs from before, old code → new code.
4. Write preview: `python3 -I scripts/stage5/run_recipe.py {{S}}/write/{{BATCH}}`. It stops at the preview: end with
   `STOP write {{S}}/write/{{BATCH}}/PREVIEW.md`. Nobody changed: write no preview, and end `DONE {{JOB}}`.
5. When started again after the desk's write: commit by pathspec, write `{{DESK}}/HANDOVER-{{JOB}}.md`, end
   `DONE {{JOB}}`.
