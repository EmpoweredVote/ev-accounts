---
date: 2026-12-30
topic: school-vouchers
stage: '5'
what_happened: 'A second run of record_speeches.py with other searches overwrote the turns of the first run, and searches by "Mr. LASTNAME" missed the pages headed "HON. FIRST M. LAST". Word patterns with a wide gap on both sides (school, up to 250 characters, voucher) made the scan of saved pages take many minutes.'
suggested_change: 'record_speeches.py now keeps the earlier file as turns-1.json and names both forms of a member search. Match the bare topic word, then check for the second word nearby in a second step.'
---
