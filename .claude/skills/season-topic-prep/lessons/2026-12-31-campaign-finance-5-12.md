---
date: 2026-12-31
topic: campaign-finance
stage: '5'
unit: step51
what_happened: 'drop_held.py stopped on a batch of explained people, because its evidence.csv had a header and no rows. research.csv was already filtered, evidence.csv was not.'
suggested_change: 'Done: the column names come from the header, with a test in check_tools.py.'
seen_in:
  - 2026-12-31-campaign-finance-5
---
