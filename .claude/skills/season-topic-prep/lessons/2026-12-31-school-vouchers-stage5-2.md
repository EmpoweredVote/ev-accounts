---
date: 2026-12-31
topic: school-vouchers
stage: stage5
unit: state-own-words
what_happened: Long searches started with nohup inside one tool call kept that call open, and the call and everything it started would have been stopped after ten minutes.
suggested_change: Start long commands in a process session of their own (start_new_session), and stop them with the STOP file they already read.
seen_in:
  - 2026-12-31-school-vouchers-stage5
---
