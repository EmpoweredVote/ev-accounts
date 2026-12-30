---
id: process.same-sex-marriage-sponsor-lists
title: Same-sex-marriage batches may be written when every sponsorship is on the official sponsor list
question: May a same-sex-marriage draft batch be written when fewer than two roll calls exist to compare, because its people rest on bills they sponsored?
kind: process
section: process-rulings
order: 12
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
- **Ruling:** a same-sex-marriage batch whose people rest mostly or only on sponsorships may be written to the hidden
  draft with fewer than two compared roll calls, when every sponsorship it cites was found on the official sponsor
  list. Votes it cites are still compared, every one of them. Batches where all of this held:
  `same-sex-marriage/tx-01`.
- **Adding a batch:** the ruling covers later batches of this topic in the same position. List one here only after its
  `desk-check.json` shows every sponsorship found and every cited vote compared. If a sponsorship is not found, hold
  that person and run the comparison again without them.
- **What it does not lift:** every other condition of the check set. `desk-check.json` names this ruling in
  `uncompared_ruling`, says in `not_compared` what was not compared, and gives `cosponsorships_compared` and
  `cosponsor_names_not_found`. `auto_yes.py` refuses the batch when a name is missing, or when the results cite an act
  that was not compared. It does not cover results that rest on somebody's own words.
- **Date and source:** 2026-12-30, Chris Andrews.
- **Scope:** same-sex-marriage, Season 3 draft, the batches listed above.
