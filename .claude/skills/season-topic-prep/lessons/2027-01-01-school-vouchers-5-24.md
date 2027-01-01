---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: state:md
what_happened: The quote checks of a batch were stored after the recipe had run. Its dry run still showed 0 passages, so the read-back after the write did not match (7 against 0) and the approval stopped.
suggested_change: Run the quote check before the last recipe pass, or make dry run 1 again (the old one kept under a numbered name) before desk.py write.
seen_in:
  - 2027-01-01-school-vouchers-5
---
