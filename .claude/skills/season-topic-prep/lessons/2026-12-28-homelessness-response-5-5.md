---
date: 2026-12-28
topic: homelessness-response
stage: '5'
unit: t99
what_happened: 'A Season 3 quote was dropped without a word when an older season had stored the same page: the unique index has no season and the insert skipped the conflict silently. 17 people had a position with no quote.'
suggested_change: The insert now names every quote it did not store (evidence NOT stored). Run check-explained.ts after each write and look for 'no stored quote'. The index gets the season with the migration waiting in backend/data/pending-migrations (DE-326).
seen_in:
  - 2026-12-28-homelessness-response-5
---
