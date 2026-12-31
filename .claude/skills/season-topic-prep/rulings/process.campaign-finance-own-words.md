---
id: process.campaign-finance-own-words
title: Campaign-finance batches that rest on own words or a signed paper may be written without a roll call
question: May a campaign-finance draft batch be written when its people rest only on their own words or on a paper or law they signed, so there is no roll call to compare?
kind: process
section: process-rulings
order: 18
scope:
  topics:
    - campaign-finance
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-31
  by: Chris Andrews
  source: 2026-12-30, Chris Andrews, standing yes to everything on this topic except a change of rung wording; applied on 2026-12-31 in the topic's Stage 5 write steps (local planning file).
---
- **Ruling:** a campaign-finance batch whose people rest only on their own words, on a paper they signed, or on a law they
  signed as governor may be written to the hidden draft without compared roll calls. The checks of the quotes, the
  signatures and the readers take their place. This covers every batch of this topic that meets the conditions below; no
  batch needs to be listed. `desk-check.json` names this ruling in `uncompared_ruling` and says in `not_compared` that no
  vote is cited.
- **Review:** the topic's own-words blind check passed on 2026-12-31 (`stage5.own-words-hold`), so these people may be
  approved like any other. If that hold were active again for this topic, everybody placed would have to be named in
  `approve-skip.txt`, and the tool refuses the batch without it.
- **What it does not lift:** every other condition of the check set. `auto_yes.py` reads what each cited act is from the
  source store and refuses the batch when one is a vote or a sponsorship: those belong in a batch of their own.
- **Date and source:** 2026-12-31, under the standing rule of 2026-12-30 that only rung wording needs a new decision.
- **Scope:** campaign-finance, Season 3 draft, every batch that rests only on own words or signed papers.
