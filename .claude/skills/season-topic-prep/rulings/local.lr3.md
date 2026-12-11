---
id: local.lr3
title: LR3 — a pattern shows a side only
question: What is a pattern of local votes, and what can it do?
kind: local
section: local-rulings
order: 3
scope:
  topics: all
  levels:
    - local
roles:
  - coder
names_instruments: true
names_people: false
coder_line: A pattern is one member's Yes/No votes across `project` items on one topic, with at least 5 votes the member cast, and it always prints its count. It shows a side only and never picks a rung alone. It can seat only together with the member's own words or a `policy` record. Every vote in it must pass LR1 and LR4 and be a confirmed vote.
coder_line_hash: 78ce37621d1c8dce8c617a2d64fa42f3fe307c88aa0b8406ef878ce6aaa48ee1
status: active
ruled:
  date: 2026-11-24
  by: Chris Andrews
  source: 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
---
- **Ruling:** a pattern is a record type that shows a side only. It is one member's Yes/No votes across `project`
  items on one topic. It needs **at least 5** votes the member cast (absences do not count toward the 5), and it
  always prints its count ("14 of 15 Yes"). It never picks a rung alone. It can seat only together with evidence
  that names the rung: the member's own words or a `policy` record. Every vote in a pattern must itself pass LR1 and
  LR4 and be a confirmed (not worked-out) vote. The 5 was set before looking at how many members it leaves in.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`.
- **Scope:** city councils and mayors, on topics where the city holds a lever.

