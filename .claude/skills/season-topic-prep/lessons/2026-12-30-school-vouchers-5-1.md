---
date: 2026-12-30
topic: school-vouchers
stage: '5'
what_happened: 'The bill-list scripts copied between topics matched LegiScan votes by person id only: its roll calls hold no names, so former legislators without an id were missed unless they were sponsors. And of two copies of one bill the script kept the one with more roll calls, even when those votes named nobody.'
suggested_change: Take voter names from the session's people files, and keep the copy whose votes name roster people, adding the other copy's missing roll calls. Move match.py and pool.py into scripts/stage5 so that a topic no longer copies them.
seen_in:
  - 2026-12-30-school-vouchers-5
---
