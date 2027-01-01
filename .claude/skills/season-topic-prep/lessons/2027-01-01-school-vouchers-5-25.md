---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: step-53
what_happened: 'Two desk.py write --auto runs at the same time: the second batch was written, but its verifier refused because the first had changed waiting.jsonl. The batch stood written and not verified.'
suggested_change: 'Run desk.py write one batch at a time. After such a refusal, do not write again: run auto_yes.py check batch-write, then the verifier line of the fault item, then readback, then desk.py write --auto, which goes on with the approval.'
seen_in:
  - 2027-01-01-school-vouchers-5
---
