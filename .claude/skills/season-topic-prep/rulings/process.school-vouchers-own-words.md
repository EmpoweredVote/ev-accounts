---
id: process.school-vouchers-own-words
title: School-vouchers batches that rest on own words, a signed paper or a sponsored council resolution may be written without a roll call
question: May a school-vouchers draft batch be written when its people rest only on their own words, on a paper they signed, or on a council resolution they sponsored, so there is no roll call to compare?
kind: process
section: process-rulings
order: 19
scope:
  topics:
    - school-vouchers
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
- **Ruling:** a school-vouchers batch whose people rest only on their own words, on a paper they signed, or on a council or
  county resolution they introduced or sponsored may be written to the hidden draft without compared roll calls. The checks
  of the quotes, the printed names and the readers take their place. This covers every batch of this topic that meets the
  conditions below; no batch needs to be listed. `desk-check.json` names this ruling in `uncompared_ruling` and says in
  `not_compared` that no vote is cited.
- **A sponsored resolution** is the sponsor's own statement (`local.lr5`). It counts here only when the source store holds the
  passage that states the position and the act names no bill. A sponsored bill, or a resolution filed without its words, is
  refused: those belong in a batch under `process.school-vouchers-signatures-only` or one with votes.
- **Review:** the topic's own-words blind check passed on 2026-12-31 (`stage5.own-words-hold`), so these people may be
  approved like any other. If that hold were active again for this topic, everybody placed would have to be named in
  `approve-skip.txt`, and the tool refuses the batch without it.
- **What it does not lift:** every other condition of the check set. `auto_yes.py` reads what each cited act is from the
  source store and refuses the batch when one is a vote.
- **Date and source:** 2026-12-31, under the standing rule of 2026-12-30 that only rung wording needs a new decision.
- **Scope:** school-vouchers, Season 3 draft, every batch that rests only on own words, signed papers or sponsored resolutions.
