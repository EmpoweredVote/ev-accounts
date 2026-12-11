---
id: local.lr17
title: LR17 — minutes that print only the tally can confirm a worked-out vote by closure
question: Can minutes that print only the tally confirm a worked-out vote?
kind: local
section: local-rulings
order: 17
scope:
  topics: all
  levels:
    - local
roles:
  - coder
names_instruments: true
names_people: false
coder_line: 'Where minutes print attendance, the tally and the minority''s names but not the Yes names, a worked-out Yes vote is confirmed only when the members present, minus those named No or abstaining, equal the printed Ayes exactly. The row says `basis: "attendance-closure"`, and `local:trust --check` refuses it unless the closure is exact.'
coder_line_hash: 39492a7bc2868adfada0be743e5a24d63c5254bde8cebf2d148ff0e7b2cff362
status: active
ruled:
  date: 2026-12-06
  by: Chris Andrews
  source: 2026-12-06, Chris Andrews, housing Stage 0 census Q1 (`.planning/research/s3-prep-housing/stage0/census.md`). Bloomington's minutes print votes this way, so none of its worked-out votes could be confirmed before.
---
- **Ruling:** where the official minutes print who attended, the tally and the minority's names but not the Yes
  names, a worked-out Yes vote is confirmed when the members the minutes show present, minus those the tally line
  names as No or abstaining, equal the printed Ayes exactly. A member shown present but missing from the vote counts
  as absent only when an official record names them out of the room (the tally line, or the signed instrument's
  "out of the room"). The confirmation row says so (`basis: "attendance-closure"`, with the attendance lines and the
  tally), and `local:trust --check` refuses it unless the closure is exact.
- **Date and source:** 2026-12-06, Chris Andrews, housing Stage 0 census Q1
  (`.planning/research/s3-prep-housing/stage0/census.md`). Bloomington's minutes print votes this way, so none of
  its worked-out votes could be confirmed before.
- **Scope:** every local body; the census, the test set, patterns and seats.

