---
date: 2026-12-31
topic: school-vouchers
stage: '5'
what_happened: One batch held a vote whose total is wrong in the downloaded copy. Step 7 stopped on it, as it should. When step 7 ran a second time without any repair, it passed and the list of unmatched votes was empty, but the vote was gone from the batch's evidence and the person rested on the sponsorship alone. No gate said so, because the text names one bill for both acts.
suggested_change: After any repeat of step 7, compare the votes in the batch's evidence file with the votes in the code files, person by person. For a vote with a wrong total, put the chamber journal's printed roll call in official-records.json, cite the journal in the finding, and make official_host in recipe.json wide enough to cover the journal's site (texas.gov, not capitol.texas.gov). A rebuild from step 0 takes that file away, so put it back before step 7.
seen_in: []
---
