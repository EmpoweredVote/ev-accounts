---
date: 2026-12-28
topic: education-library-books
stage: '5'
what_happened: The apply script took an empty answer from the party-word check as a pass, but the check had crashed because the research file was missing. The step stopped two commands later, after one outcome was written.
suggested_change: An apply script tests that every input file exists and that the party-word check exited 0 before the first write.
seen_in:
  - 2026-12-28-education-library-books-5
---
