---
date: 2026-12-31
topic: campaign-finance
stage: '5'
what_happened: South Dakota's bill data has two days for a governor's signature. The converted dataset keeps the day the Senate read the governor's letter (February 19, 2025), not the day of the signature in that letter (February 18).
suggested_change: For a South Dakota signature, take ActionDate2 from sdlegislature.gov/api/Bills/ActionLog/<bill id>, and check it against the letter in the Senate journal.
seen_in:
  - 2026-12-31-campaign-finance-5
---
