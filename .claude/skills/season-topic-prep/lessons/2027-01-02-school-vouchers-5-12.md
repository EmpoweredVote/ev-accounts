---
date: 2027-01-02
topic: school-vouchers
stage: '5'
what_happened: A copied batch script ran recipe step 2 without stopping for the quotation check of step 1. The batch was written correctly, but the read-back was compared with a dry run made before that check, so the approval stopped.
suggested_change: 'In a copied batch script keep the stop after recipe step 1: run the quotation check, then go on from step 2. If it was skipped, make dry run 1 again before the write.'
seen_in:
  - 2027-01-02-school-vouchers-5
---
