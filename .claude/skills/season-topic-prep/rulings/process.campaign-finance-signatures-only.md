---
id: process.campaign-finance-signatures-only
title: Campaign-finance batches may be written when every signature is on the official bill page
question: May a campaign-finance draft batch be written when no recorded vote decides the question, because its people rest only on bills they signed?
kind: process
section: process-rulings
order: 17
scope:
  topics:
    - campaign-finance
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
- **Ruling:** a campaign-finance batch whose people rest only on bills they sponsored or co-sponsored may be written to
  the hidden draft without compared roll calls, when every signature it cites was found on the official bill page. This
  covers every batch of this topic that meets the conditions below; no batch needs to be listed.
- **What it does not lift:** every other condition of the check set. `desk-check.json` names this ruling in
  `uncompared_ruling`, says in `not_compared` what was not compared, and gives `cosponsorships_compared` and
  `cosponsor_names_not_found`. `auto_yes.py` refuses the batch when a name is missing, when it has votes, or when the
  results cite an act that was not compared. If a signature is not found, hold that person and compare again.
- **Near-unanimous bills stay gated:** `stage5.sponsorship-near-unanimous` still applies.
- **Date and source:** 2026-12-30, Chris Andrews.
- **Scope:** campaign-finance, Season 3 draft, every batch that rests only on bill signatures.
