---
date: 2026-12-31
topic: same-sex-marriage
stage: '5'
what_happened: The roll-call fetcher for the Maine Legislative Record did not know the file names of older volumes (2009 and before use another name for a day and for an index), so it found no days and 178 people were marked as waiting for it (three of them had sat in that legislature).
suggested_change: Fixed in fetch-legislature-rollcalls.ts with a test for the older names. When a fetcher finds no days for a year, look at the listing's real file names before you write that a record is closed.
seen_in:
  - 2026-12-31-same-sex-marriage-5
---
