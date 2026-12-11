---
id: stage5.own-words-hold
title: 'Own-words seats: the hold ends after a blind check'
question: When does the human hold on own-words seats end?
kind: coding
section: stage-5-rulings
order: 4
scope:
  topics: all
roles:
  - coder
names_instruments: true
names_people: false
coder_line: A seat on own words alone keeps the `statement-evidence` human hold until a blind gold sample of own-words seats on that topic agrees with the coder at the Stage 3 bar (95% or more). The hold is retired per topic; it is retired for `voting-rights` and `gun-policy`, and other topics keep it.
coder_line_hash: bcc2267debcf4ae2a9b179eb7d35e141f89f00c8fbeca7ca1e71845cfc4838c4
status: active
ruled:
  date: 2026-10-22
  by: Chris Andrews
  source: 2026-10-22, Chris Andrews, Stage 5 ruling 2b (design §9).
---
- **Ruling:** a seat placed on own words alone keeps the `statement-evidence` human hold until a blind gold sample
  of own-words seats on that topic agrees with the coder at the Stage 3 validation bar (≥ 95%). When it passes, the
  hold is retired for that topic, and CLAUDE.md's "separate reliability stratum" rule is updated in the same PR.
- **Date and source:** 2026-10-22, Chris Andrews, Stage 5 ruling 2b (design §9).
- **Scope:** every topic, decided per topic.
- **Retired for `voting-rights`** (2026-10-31, Chris Andrews: "Run 4 confirmation"): blind check run 4 agreed on
  35 of 35 own-words seats; the pass mark (34 of 35) was set before the draw, with the setup unchanged from run 3.
  Runs 2 (69%) and 3 (89.5%) failed; their misses led to setup fixes (bill texts named only in words, rulings given
  without names) and ruling W3-R24, so run 4 confirms repeatability on the same seats rather than testing new ones.
  Record: the local planning folder `s3-prep-voting-rights/stage5/blind-check/` (runs 2 to 4).
- **Retired for `gun-policy`** (2026-11-04, Chris Andrews: "Approve"): blind check run 1 agreed on 24 of 24
  own-words seats (every one in the codes: 20 written and pending review, 4 held or moved); the pass mark (23 of 24)
  was set before the draw. Six blind Opus coders used the Stage 5 coder brief (revision 5) with their output sent
  elsewhere. Two blind codes reached the same rung on a joint basis (a vote as support); agreement counts the rung.
  Record: the local planning folder `s3-prep-gun-policy/stage5/blind-check/`. Other topics keep the hold.

