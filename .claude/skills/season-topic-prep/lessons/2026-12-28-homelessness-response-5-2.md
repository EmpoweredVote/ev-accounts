---
date: 2026-12-28
topic: homelessness-response
stage: '5'
what_happened: One saved page whose original had been fetched again could never be sent, and every later save fell back to sending page by page, which was very slow. The pages were of another topic.
suggested_change: 'Done in the same PR: saved_pages.py sends a waiting page with the original it has now, or none, and sends waiting pages in parts of their own.'
seen_in:
  - 2026-12-28-homelessness-response-5
---
