---
id: process.campaign-finance-committee-motion
title: A committee motion in official minutes may explain a campaign-finance record, and never places anybody
question: May a campaign-finance draft batch be written when its people rest only on a motion they made in a committee, as the official minutes name them, so there is no vote or signature to compare?
kind: process
section: process-rulings
order: 20
scope:
  topics:
    - campaign-finance
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2027-01-01
  by: Chris Andrews
  source: 2027-01-01, Chris Andrews, answer to the open question of the topic's Stage 5 step 67 (local planning file).
---
- **Ruling:** a motion that a person made in a committee, as the official minutes name them, may explain that person's
  campaign-finance record. It never places them on an answer: their result is "fits no answer", with an explanation. A
  batch of such people may be written to the hidden draft without compared roll calls.
- **What is asked instead:** the minutes stand on a government site, the mover is found by name in them, and every act the
  results cite is such a motion. `desk-check.json` names this ruling in `uncompared_ruling`, says in `not_compared` that no
  vote is cited, and gives `motions_compared` and `motion_names_not_found`.
- **What it does not lift:** every other condition of the check set. `auto_yes.py` reads what each cited act is from the
  source store and refuses the batch when anybody in it has a position, or when an act is a vote, a sponsorship or own words.
- **Date and source:** 2027-01-01, Chris Andrews.
- **Scope:** campaign-finance, Season 3 draft, every batch that rests only on motions in official minutes.
