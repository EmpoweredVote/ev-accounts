---
date: 2026-12-27
topic: voting-rights
stage: '5'
unit: merge-dropped-votes
what_happened: The store's merge knew a vote by date, body and motion. One bill prints three votes of a day under one motion, and a merge that only corrected the bill's text kept the last of them. It showed as changed tallies in the diff of a file whose votes were not meant to change. No earlier commit of the store lost a vote this way.
suggested_change: 'Done in the same PR: votes that share a motion are told apart by their tally and place. After a merge, compare the number of votes and findings of every changed file before and after, not only the count the tool prints.'
seen_in:
  - 2026-12-27-voting-rights-5
---
