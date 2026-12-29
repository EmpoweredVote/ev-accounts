---
id: process.healthcare-signatures-only
title: Healthcare batches that rest on signatures alone may be written when every signature is on the official bill
question: May a healthcare draft batch be written when its bills have no recorded vote to compare, only signatures?
kind: process
section: process-rulings
order: 11
scope:
  topics:
    - healthcare
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-29
  by: Chris Andrews
  source: '2026-12-29, Chris Andrews: "yes, save Massachusetts and do the same for other states" (local planning file `healthcare-NEXT.md`, State, answer to step 11).'
---
- **Ruling:** a healthcare batch whose results rest only on signatures (sponsors and cosponsors of bills) may be written
  to the hidden draft without two compared roll calls, when every signature was found on the official bill. Batches
  whose signatures were all found: `healthcare/ma-01`, `healthcare/hi-01`, `healthcare/sd-01`,
  `healthcare/us-10`.
- **Adding a batch:** list it here only after `desk-check.json` shows every signature found. If one is not found, hold
  that person and run the comparison again without them. A batch with votes compares two roll calls as before.
- **What it does not lift:** every other condition of the check set. `desk-check.json` names this ruling in
  `uncompared_ruling`, says in `not_compared` what was not compared, and gives `cosponsorships_compared` and
  `cosponsor_names_not_found`. `auto_yes.py` refuses the batch when a signature is missing, or when the results cite
  anything but the signatures compared.
- **Date and source:** 2026-12-29, Chris Andrews, asked "May we save the Massachusetts results to the hidden draft, and
  do the same for other healthcare states where every signature matches the official bill?": "yes, save Massachusetts
  and do the same for other states".
- **Scope:** healthcare, Season 3 draft, the batches listed above.
