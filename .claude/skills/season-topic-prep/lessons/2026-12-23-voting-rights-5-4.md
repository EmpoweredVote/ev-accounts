---
date: 2026-12-23
topic: voting-rights
stage: '5'
what_happened: wave.py checks that the models which answered are the ones named in exam.json. A search job also uses the helper model, so the check refused good runs.
suggested_change: Do not name models in exam.json for jobs that use web search, or let wave.py accept the helper model for those jobs.
seen_in:
  - 2026-12-23-voting-rights-5
---
