---
date: 2026-12-27
topic: voting-rights
stage: '5'
unit: check-that-read-nothing
what_happened: 'same_day_votes compared none of this topic''s votes and still looked like a pass, because it reads only votes whose note says LegiScan roll call. The clean-up script read the store it had just changed and would have added two texts twice. After another topic''s store PR caused conflicts, the package was merged again on our own branch: the merge tool found our findings in the branch''s history, took them for removed on purpose and left out those of 522 people. A count of both sides caught it.'
suggested_change: 'Done in the same PR: the tool prints how many votes it did not compare. A script that builds from the shared store refuses to run while the store has uncommitted changes. To redo a store merge after a conflict, build the store on a clean origin/master, copy that result into the branch, read every line the merge tool prints, and compare both sides by finding id.'
seen_in:
  - 2026-12-27-voting-rights-5
---
