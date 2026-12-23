---
date: 2026-12-23
topic: education-library-books
stage: '5'
what_happened: After held people were taken back into a batch no dry run 2 was made, so pids-write.txt was old; the check examined one of two people and the write stopped after the outcomes were saved.
suggested_change: 'Taking someone back in means: delete held.txt, run steps 0 to 12, then write-batch.sh with 2, then PREVIEW.md. auto_yes.py batch-write now refuses a pids-write.txt that misses a person who is not held.'
seen_in:
  - 2026-12-23-education-library-books-5
---
