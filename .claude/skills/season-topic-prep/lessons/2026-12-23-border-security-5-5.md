---
date: 2026-12-23
topic: border-security
stage: '5'
what_happened: Merging the evidence store by copying a whole store over the branch rewrote about 3,000 files of other topics. It was caught before the commit. The tool's own merge only adds, so it would have brought back 7 entries that master had removed on purpose.
suggested_change: 'Give source-store merge a three-way mode by entry id (base, ours, master) that keeps removals, and make it refuse to touch files of people outside the batch. Then prove the merge with a separate script: no entry lost, removals stay removed, only our people''s files differ. A working copy exists in the fossil-fuels research folder.'
seen_in:
  - 2026-12-23-border-security-5
---
