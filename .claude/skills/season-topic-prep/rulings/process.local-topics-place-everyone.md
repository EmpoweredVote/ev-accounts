---
id: process.local-topics-place-everyone
title: A "local" topic still places officials at every level
question: Does calling a topic "local" leave state and federal officials out?
kind: process
section: process-rulings
order: 9
scope:
  topics: all
roles:
  - desk
names_instruments: false
names_people: false
status: active
ruled:
  date: 2026-12-22
  by: Chris Andrews
  source: 2026-12-22, Chris Andrews, homelessness-response Stage 5 (`.planning/research/s3-prep-homelessness-response/TRAIL.md` T45).
---
- **Ruling:** No. "Local" says where most evidence is expected, not who is placed. Every topic researches and places
  officials at every level, with the standing exceptions (judges, school boards, and a question that reads only for
  "your community").
- **How:** `compass_topic_roles` holds one setting for all seasons, so do not add a level there before the draft
  season opens: it would put the open season's question to those voters. When the draft question reads at every
  level, list the topic in `DRAFT_EXTRA_LEVELS` (`backend/src/lib/topicApplicability.ts`). When the season opens, a
  migration adds the levels to the table and the entry is removed.
- **When:** settle a topic's levels at Stage 4, not at the write step. On homelessness-response, 251 finished
  placements were refused at the last step.
- **Date and source:** 2026-12-22, Chris Andrews, homelessness-response Stage 5
  (`.planning/research/s3-prep-homelessness-response/TRAIL.md` T45).
- **Scope:** every topic.
