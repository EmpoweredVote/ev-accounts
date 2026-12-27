---
date: 2026-12-27
topic: fossil-fuels
stage: '5'
what_happened: The evidence step was run by hand after it crashed on a batch of blanks only, so the recipe log lacked it and the write check refused the batch.
suggested_change: 'Done in the same PR: add_hand_rows.py reads the header of an empty table, with a check; STAGE5.md says to rerun the step through run_recipe.py --evidence-from.'
seen_in:
  - 2026-12-27-fossil-fuels-5
---
