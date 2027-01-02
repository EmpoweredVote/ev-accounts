---
date: 2027-01-02
topic: school-vouchers
stage: '5'
unit: quotation-checks
what_happened: The quotation checks ran after the last rehearsal, so dry-run-1.txt still counted 0 passages. The write then stopped with 'read-back passages 7, preview 0', as an earlier batch had. A new rehearsal also moved the folder with the finished checks away, and check agents without a command tool wrote a made-up time, which the writer rightly refused.
suggested_change: 'Order for a batch with explained people: rehearse, run the quotation checks (their agents need Bash for date -u), then move research-stage5-1.csv aside and run write-batch.sh with N=1 before the desk write. Never rehearse the whole batch again after the checks.'
seen_in:
  - 2027-01-02-school-vouchers-5
---
