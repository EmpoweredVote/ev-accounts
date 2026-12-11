---
id: local.lr10
title: LR10 — procedural votes, motion entries and unread amendments
question: How are procedural votes, motion entries and unread amendments tagged?
kind: local
section: local-rulings
order: 10
scope:
  topics: all
  levels:
    - local
roles:
  - coder
names_instruments: true
names_people: false
coder_line: 'A procedural vote takes its item''s topic with `item_kind` `step`, so it never counts. Every motion with a recorded roll call or printed tally is its own inventory entry. An amendment or condition whose text was not read takes its parent''s topic as a lead, with `text not read: <reason>`, never `none`.'
coder_line_hash: 62ab0581ac247c9c118b5e53a974ca822bd2f06f5f9d2a9403d6f367442bef1e
status: active
ruled:
  date: 2026-11-25
  by: Chris Andrews
  source: 2026-11-25, Chris Andrews, after Bloomington's run 1 failed G5(b) and G7 on this gap. Recorded in the tagging codebook 1.1 (`docs/codebook/local-inventory-tagging.md`, sections 3–5, cases 6.9 and 6.10).
---
- **Ruling:** three tagging rules. (1) A procedural vote (a motion to introduce, read by title, refer, send to second
  reading, postpone, continue or table) takes its item's topic, passed or failed, with `item_kind` `step`, so it
  never counts (LR2); an item on no topic gives `none`. (2) Every motion with a recorded roll call or a printed tally
  is its own inventory entry, procedural ones included; a voice vote with no tally and no named votes stays in the
  notes of its item. (3) An amendment or condition whose own text was not read takes its parent's topic as a lead,
  with `text not read: <reason>`, never `none`; once read, it is tagged from its own text.
- **Date and source:** 2026-11-25, Chris Andrews, after Bloomington's run 1 failed G5(b) and G7 on this gap. Recorded
  in the tagging codebook 1.1 (`docs/codebook/local-inventory-tagging.md`, sections 3–5, cases 6.9 and 6.10).
- **Scope:** city councils and mayors; the Stage L inventory and its second readers.

