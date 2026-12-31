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
  `same-sex-marriage/tx-01`, `same-sex-marriage/az-01`, `same-sex-marriage/sc-01`,
  `same-sex-marriage/ky-01`, `same-sex-marriage/ky-02`, `same-sex-marriage/ky-03`, `same-sex-marriage/ks-02`,
  `same-sex-marriage/fl-01`, `same-sex-marriage/hi-01`, `same-sex-marriage/ms-01`,
  `same-sex-marriage/sd-01`, `same-sex-marriage/tn-01`, `same-sex-marriage/lf-01`,
  `same-sex-marriage/fl-loc`, `same-sex-marriage/hi-loc`, `same-sex-marriage/mi-loc`,
  `same-sex-marriage/mn-loc`, `same-sex-marriage/mo-loc`, `same-sex-marriage/oh-loc`,
  `same-sex-marriage/pa-loc`, `same-sex-marriage/tx-loc`, `same-sex-marriage/wi-loc`,
  `same-sex-marriage/ga-01`, `same-sex-marriage/mo-01`, `same-sex-marriage/az-loc`,
  `same-sex-marriage/nd-02`, `same-sex-marriage/sc-02`,
  `same-sex-marriage/us-07`, `same-sex-marriage/us-08`, `same-sex-marriage/md-02`,
  `same-sex-marriage/mn-02`, `same-sex-marriage/mn-03`, `same-sex-marriage/id-02`,
  `same-sex-marriage/mo-02`, `same-sex-marriage/us-09`, `same-sex-marriage/us-10`,
  `same-sex-marriage/fl-02`, `same-sex-marriage/fl-l2`, `same-sex-marriage/ga-02`,
  `same-sex-marriage/hi-03`, `same-sex-marriage/ma-02`, `same-sex-marriage/md-03`,
  `same-sex-marriage/mi-02`, `same-sex-marriage/mi-l2`, `same-sex-marriage/nd-05`,
  `same-sex-marriage/sc-03`, `same-sex-marriage/tx-l2`, `same-sex-marriage/wi-02`,
  `same-sex-marriage/us-11`, `same-sex-marriage/us-12`,
  and, from step 17 (sponsors our act list had missed), `same-sex-marriage/fl-03`, `same-sex-marriage/hi-04`,
  `same-sex-marriage/ma-03`, `same-sex-marriage/md-04`, `same-sex-marriage/ks-03`, `same-sex-marriage/ms-02`,
  `same-sex-marriage/id-03`, `same-sex-marriage/oh-02`, `same-sex-marriage/sc-04`, `same-sex-marriage/tx-02`,
  `same-sex-marriage/pa-l2`, `same-sex-marriage/us-13`, `same-sex-marriage/us-14`, `same-sex-marriage/tx-03`,
  `same-sex-marriage/tx-04`, `same-sex-marriage/ma-04`, `same-sex-marriage/tn-05`,
  `same-sex-marriage/nv-06`, `same-sex-marriage/nv-l6`, `same-sex-marriage/ak-09`,
  `same-sex-marriage/mo-09`, `same-sex-marriage/mo-l9`, `same-sex-marriage/us-19`,
  and, from step 42 (like bills that nobody had sorted), `same-sex-marriage/ma-05`, `same-sex-marriage/hi-06`,
  `same-sex-marriage/oh-03`, `same-sex-marriage/us-20`,
  and, from step 34 (sponsors of a South Dakota bill of 2004 that fits no answer), `same-sex-marriage/ex-t7`, `same-sex-marriage/ex-t8`.
- **A sponsorship missing from the printed list** (Georgia prints five names "and others", Missouri the lead sponsor
  only) counts only when LegiScan and Open States both list the person on that bill. `desk-check.json` gives each one
  under `found_in_both_collections`, with the reason it is not printed. A name in one collection only is held.
- **Near-unanimous bills stay gated:** this ruling says how a sponsorship is confirmed, not that it can place anyone.
  `stage5.sponsorship-near-unanimous` still applies, so people who rest only on such a bill are held.
- **Adding a batch:** the ruling covers later batches of this topic in the same position. List one here only after its
  `desk-check.json` shows every sponsorship found and every cited vote compared. If a sponsorship is not found, hold
  that person and run the comparison again without them.
- **What it does not lift:** every other condition of the check set. `desk-check.json` names this ruling in
  `uncompared_ruling`, says in `not_compared` what was not compared, and gives `cosponsorships_compared` and
  `cosponsor_names_not_found`. `auto_yes.py` refuses the batch when a name is missing, or when the results cite an act
  that was not compared. Results that rest on own words or a signed paper have
  their own ruling, `process.same-sex-marriage-own-words`. A batch that cites votes and no sponsorship is not covered.
- **Date and source:** 2026-12-30, Chris Andrews.
- **Scope:** same-sex-marriage, Season 3 draft, the batches listed above.
