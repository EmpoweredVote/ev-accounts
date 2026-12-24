---
date: 2026-12-24
topic: border-security
stage: '5'
what_happened: A refresh of a stored row dropped sources and evidence when pages failed to load during the run. Rehearsals run side by side failed on different pages each time; run one after another, most loaded.
suggested_change: Rehearse and write refreshes one batch at a time, read evidence_removed and sources_removed in publish-report.json before the write and after it, and repeat until both are empty or explained.
seen_in:
  - 2026-12-24-border-security-5
---
