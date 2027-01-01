---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: step-40
what_happened: 'Every page save took over a minute: the shared queue person-pages/waiting.jsonl held 113 pages of this topic that had been changed on disk after they were saved, and each save tried all of them again. Parallel saves of one process each then wrote the old queue back.'
suggested_change: Look at the length of waiting.jsonl before a large save. Give many addresses to one save --urls run, never one process for each address. A cited copy in a batch folder must not be changed after it was queued.
seen_in:
  - 2027-01-01-school-vouchers-5
---
