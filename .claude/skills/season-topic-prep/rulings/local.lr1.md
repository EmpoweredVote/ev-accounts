---
id: local.lr1
title: LR1 — one vote rule for every local body
question: Which vote rule applies to every local body?
kind: local
section: local-rulings
order: 1
scope:
  topics: all
  levels:
    - local
roles:
  - coder
names_instruments: true
names_people: false
coder_line: 'One vote rule for every local body of any size: a named vote counts if it was the body''s own action item (not consent, not en bloc) and the provision is the body''s own choice (not a duty a higher law imposes). The tally does not gate it; a unanimous vote counts. It replaces the 10%-No rule for local bodies.'
coder_line_hash: 57cba4e28556c0e2f9938e055a2f4c2cd4da519886753588d52af695a23cb122
status: active
ruled:
  date: 2026-12-06
  by: Chris Cantrell
  source: 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md` ("Local rulings"), for city councils. Codebook V4.1 "Small bodies", as a clarification of 0.6 (Chris Andrews, 2026-11-26).
---
- **Ruling:** one vote rule for every local body, whatever its size: city, town and village councils, county
  boards and councils, school boards, township boards and any other elected body below the state. The codebook's
  "Small bodies" test applies to all of them: a named vote counts if it was the body's own action item (not
  consent, not en bloc) and the provision is the body's own choice (not a duty a higher law imposes). The tally
  does not gate it; a unanimous vote counts. It replaces the 10%-No rule for local bodies of 11 or more.
- **Date and source:** 2026-11-24, Chris Andrews, `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md`
  ("Local rulings"), for city councils. Codebook V4.1 "Small bodies", as a clarification of 0.6 (Chris Andrews,
  2026-11-26).
- **Confirmed and widened 2026-12-06:** Chris Cantrell confirmed it (stance programme standard §4.12, where the
  10% rule lives: `2026-09-23-stance-program-design.md`), agreeing with Chris Andrews that local and county votes
  can be unanimous. Chris Andrews then ruled the scope: every local body below the state, of any size. The hold
  on local seats resting on a vote with under 10% No is lifted. The version stays 0.6: no gold row was ever
  rejected as `near-unanimous` at any level (read-only check, 2026-12-06), so no recorded result changes.
- **Scope:** every local body and its executive (mayor, county executive), on topics where that government holds a
  lever. State legislatures, Congress and statewide bodies keep "Small-body rule" and "Gating" above.
- **Narrows:** "Local records support own words, never seat alone" (Stage 5 rulings) now applies only where the city
  holds **no lever** on the topic (`compass_topic_roles.evidence_basis = own-words`). Where the city holds a lever, a
  `policy` record that passes LR1 and LR4 can seat, subject to every existing gate (single-subject, higher-law duty,
  operative text read, adversarial check).

