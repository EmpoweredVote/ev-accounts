---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: recipe-after-stop
what_happened: The recipe stopped in step 5 for the old sources, and the run went on from step 7. Step 6 never ran, and the write check refused the batch at the end.
suggested_change: After a stop in step 5 go on with --from 6, not --from 7. A step before 9 that runs late means steps 7 to 12 run again.
seen_in:
  - 2027-01-01-school-vouchers-5
---
