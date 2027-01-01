---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: step-56
what_happened: The quotation checks were recorded after the recipe had run, so the read-back compared 7 and 1 passages with 0 and held both correct batches.
suggested_change: Record the checks first. If it is late, move research-stage5-1.csv away, run write-batch.sh with N = 1 before the first desk.py write; after a hold, do the same and run desk.py write --auto once more.
seen_in:
  - 2027-01-01-school-vouchers-5
---
