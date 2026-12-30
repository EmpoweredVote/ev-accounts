---
date: 2026-12-30
topic: school-vouchers
stage: '5'
what_happened: capitol.texas.gov closes /BillLookup/ to every robot. build_evidence.py asks a robots file only whether it names Claude, so it loaded those bill pages, and the results cited them although the dataset on disk held the same sponsors and votes.
suggested_change: Let build_evidence.py ask the same robots question as npm run page and the verifier. Until then cite Texas acts from the dataset on disk or the House and Senate journals, never a BillLookup page.
seen_in:
  - 2026-12-30-school-vouchers-5
---
