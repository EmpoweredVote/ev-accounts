---
date: 2026-12-28
topic: education-library-books
stage: '5'
what_happened: 'earlier_offices.py reported 0 missing acts for the whole roster, while the full roll calls on disk named 18 people with one: our instruments list only people already linked. Also, a batch of people from several states needs step 7 once per state.'
suggested_change: earlier_offices.py now prints BLIND and exits 3 when its roll calls cannot show a missing person; compare those with the LegiScan and Open States files on disk. official-lines takes the surname from the full name, as the verifier does.
seen_in:
  - 2026-12-28-education-library-books-5
---
