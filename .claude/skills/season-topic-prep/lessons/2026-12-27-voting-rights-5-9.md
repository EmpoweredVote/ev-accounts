---
date: 2026-12-27
topic: voting-rights
stage: '5'
unit: check-that-read-nothing
what_happened: same_day_votes compared none of this topic's votes and still looked like a pass, because it reads only votes whose note says LegiScan roll call. The clean-up script read the store it had just changed and would have added two texts twice.
suggested_change: 'Done in the same PR: the tool prints how many votes it did not compare. A script that builds from the shared store refuses to run while the store has uncommitted changes.'
seen_in:
  - 2026-12-27-voting-rights-5
---
