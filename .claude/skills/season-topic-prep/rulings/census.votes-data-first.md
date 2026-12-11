---
id: census.votes-data-first
title: Census — votes come from data first
question: Where does a census take its roll calls and voter ids from?
kind: census
section: census-and-test-set-rulings
order: 3
scope:
  topics: all
roles:
  - census
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-04
  by: Chris Andrews
  source: '"Method — hybrid census", 2026-12-04, Chris Andrews (`.planning/research/s3-prep-abortion/stage0/census.md` § 1 and § Rulings).'
---
- **Ruling:** a census takes each roll call and its voters' ids from data we already hold (the LegiScan and Open
  States datasets on disk, the Stage 5 ID maps, the state and federal APIs) before any collector fetches a vote.
  Collectors read the operative text, and the official record for each roll call, which every ID link is
  cross-checked against (a positive-controlled check; the official tally wins where the two differ). Only a law
  with no roll call in the data goes by printed names and official member lists.
- **Date and source:** "Method — hybrid census", 2026-12-04, Chris Andrews
  (`.planning/research/s3-prep-abortion/stage0/census.md` § 1 and § Rulings).
- **Scope:** every census.

