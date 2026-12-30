---
id: process.same-sex-marriage-own-words
title: Same-sex-marriage batches that rest on own words or a signed paper may be written, and stay in review
question: May a same-sex-marriage draft batch be written when its people rest only on their own words or on a paper they signed, so there is no roll call to compare?
kind: process
section: process-rulings
order: 13
scope:
  topics:
    - same-sex-marriage
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-30
  by: Chris Andrews
  source: 2026-12-30, Chris Andrews, answer to the open question of the topic's Stage 5 write steps (local planning file).
---
- **Ruling:** a same-sex-marriage batch whose people rest only on their own words or on a paper they signed may be
  written to the hidden draft without compared roll calls. The checks of the quotes, the signatures and the readers take
  their place. This covers every batch of this topic that meets the conditions below, later ones too; no batch needs to
  be listed. First batches: `ow-us`, `ow-st`, `ow-lo`, `sp-us`. `desk-check.json` names this ruling in
  `uncompared_ruling` and says in `not_compared` that no vote is cited.
- **They stay in review.** Everybody placed is named in `approve-skip.txt`, and nobody is approved before the topic's
  own-words blind check has passed.
- **What it does not lift:** every other condition of the check set. `auto_yes.py` reads what each cited act is from the
  source store and refuses the batch when one is a vote or a sponsorship, or when a placed person is missing from
  `approve-skip.txt`, at the write and at the approval.
- **Date and source:** 2026-12-30, Chris Andrews.
- **Scope:** same-sex-marriage, Season 3 draft, every batch that rests only on own words or signed papers.
