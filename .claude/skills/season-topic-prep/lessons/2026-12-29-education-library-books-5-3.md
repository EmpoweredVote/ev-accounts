---
date: 2026-12-29
topic: education-library-books
stage: '5'
what_happened: Copying an earlier step's helper script with one sed per line left its log path pointing at the other step's folder, and two finished logs there were overwritten (rebuilt from the saved-page list).
suggested_change: When reusing a script from another folder, take the folder from the script's own location, or replace every occurrence, and grep the copy for the old folder's name before the first run.
seen_in:
  - 2026-12-29-education-library-books-5
---
