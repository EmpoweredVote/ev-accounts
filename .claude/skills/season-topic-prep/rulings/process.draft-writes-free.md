---
id: process.draft-writes-free
title: Draft-season rows are written and approved without a per-batch yes
question: May skills write and approve draft-season rows without a per-batch yes?
kind: process
section: process-rulings
order: 8
scope:
  topics: all
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-11
  by: Chris Andrews
  source: 2026-12-11, Chris Andrews (`docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md` §2, §5.3; the project 1 design §1).
---
- **Ruling:** Skills may write and approve draft-season rows without a per-batch yes when the matching check set
  holds. The open season, migrations and merges are unchanged: each still needs its own yes.
- **Off switch:** Any status other than `active` (for example `replaced` or `refused`) turns every automatic write
  off at once. The write tools read this file's status before each automatic write.
- **Date and source:** 2026-12-11, Chris Andrews (`docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md`
  §2, §5.3; the project 1 design §1).
- **Scope:** every topic.
