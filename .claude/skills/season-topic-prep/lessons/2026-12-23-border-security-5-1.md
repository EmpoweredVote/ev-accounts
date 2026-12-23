---
date: 2026-12-23
topic: border-security
stage: '5'
what_happened: 'The shared time check (earliestStatementDate in lib/confirm.ts) counts back 548 days from the start of the seat. For Congress the database holds the start of unbroken service (one House member: 1981), not of the current term, so the check passes words decades old. 28 placements rested at least partly on words that were too old; found by hand, none was written.'
suggested_change: 'Give the check the start of the current term for Congress (House: the last odd-year January 3; Senate: by class), with a test that fails on a member in office since 1981. Until then the coder notes of every topic state the first date that counts for the House and for each Senate class.'
seen_in:
  - 2026-12-23-border-security-5
---
