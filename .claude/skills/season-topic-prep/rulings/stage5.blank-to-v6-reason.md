---
id: stage5.blank-to-v6-reason
title: Mapping a blank to a V6 reason
question: Which V6 reason does a blank listed as "not in research.csv" get?
kind: coding
section: stage-5-rulings
order: 16
scope:
  topics: all
roles:
  - coder
names_instruments: true
names_people: false
coder_line: A blank that is off the question, shows no side, or rests only on a gated record maps to `no-evidence`. A blank whose evidence shows a side but not a rung maps to `direction-only`.
coder_line_hash: 801e5ce0f5cc877b94efaa608f7e0fc1f37f0e7f31af39ec12ee71b3088bc3b5
status: active
ruled:
  date: 2026-10-29
  by: Chris Andrews
  source: 2026-10-29, Chris Andrews, voting-rights state batches (header of `.planning/research/s3-prep-voting-rights/stage5/write/in-01/hand-rows.md`).
---
- **Ruling:** when `topic:stage5-write` lists a blank as "not in research.csv" (its detail fits no single codebook
  V6 reason), map it this way: a blank that is off the question, shows no side, or rests only on a gated record
  (an abstention, for example) → `no-evidence`; a blank whose evidence shows a side but not a rung →
  `direction-only`.
- **Date and source:** 2026-10-29, Chris Andrews, voting-rights state batches (header of
  `.planning/research/s3-prep-voting-rights/stage5/write/in-01/hand-rows.md`).
- **Scope:** every topic.

