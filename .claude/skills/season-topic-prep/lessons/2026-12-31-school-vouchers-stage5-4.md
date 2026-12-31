---
date: 2026-12-31
topic: school-vouchers
stage: stage5
unit: state-own-words
what_happened: A short network outage made 748 pages of a second search fail. The page tool said so (NOT A RESULT, exit 3), but the search scripts filed the pages as closed sites and never asked again. One step later 437 of the 748 gave text.
suggested_change: A script that reads a save log skips the unanswered addresses of a run that ended with NOT A RESULT, so the next round asks once more. Search all logs for those words before a search is called done. In SOURCE-STORE.md since this step.
seen_in:
  - 2026-12-31-school-vouchers-stage5
---
