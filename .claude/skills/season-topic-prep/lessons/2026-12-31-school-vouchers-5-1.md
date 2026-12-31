---
date: 2026-12-31
topic: school-vouchers
stage: '5'
what_happened: A rebuild of a batch stopped at step 4 and the old research.csv stayed. Four texts were the old ones, and all seven checks before the write still passed. A comparison by hand found it before anything was written.
suggested_change: 'auto_yes.py batch-write now has the condition texts-are-the-codes: a placed text must be the code file''s text or a recorded override.'
seen_in:
  - 2026-12-31-school-vouchers-5
---
