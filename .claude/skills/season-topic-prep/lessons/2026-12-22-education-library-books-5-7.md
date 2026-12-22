---
date: 2026-12-22
topic: education-library-books
stage: '5'
what_happened: Two reader packets came back blank because the answer example held a made-up id. This skill already warned about that, but an old prompt was copied and nothing checked it.
suggested_change: Have the runner refuse a prompt whose answer example holds an id that is not in the packet, and count the answered ids for each packet before scoring.
seen_in:
  - 2026-12-22-education-library-books-5
---
