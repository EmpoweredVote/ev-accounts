---
date: 2026-12-27
topic: voting-rights
stage: '5'
unit: interrupted-steps
what_happened: A session cut off by a usage limit had already finished its write. Two groups of searches side by side hit the rate limit, and whole groups were run again for a few failed batches. Page scripts copied from another topic sent a browser's name.
suggested_change: After a cut-off, look at the work folder and the live draft before starting again. Run one group of searches at a time, at most six calls, and repeat only failed batches. Keep one page fetcher with an honest agent name in scripts/stage5, so that topics stop copying each other's.
seen_in:
  - 2026-12-27-voting-rights-5
---
