---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: step-53
what_happened: The quotation checks were recorded after the recipe had run, so dry-run-1.txt counted 0 passages and the automatic read-back compared 2 passages with 0 and held the batch.
suggested_change: Append the quotation checks (quote-check-validate.ts) before the recipe's last pass. If it is late, move research-stage5-1.csv away and run write-batch.sh with N = 1 again before desk.py write.
seen_in:
  - 2027-01-01-school-vouchers-5
---
