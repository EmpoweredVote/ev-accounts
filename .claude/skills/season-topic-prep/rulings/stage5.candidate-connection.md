---
id: stage5.candidate-connection
title: A Candidate Connection survey answer is the candidate's own words
question: Is a Candidate Connection survey answer the candidate's own words?
kind: coding
section: stage-5-rulings
order: 8
scope:
  topics: all
roles:
  - coder
names_instruments: true
names_people: false
coder_line: A candidate's own answer to Ballotpedia's Candidate Connection survey counts as their own words and may seat them, even as their only source. The source must link the `#Campaign_themes` section and the quoted words must sit inside it. Such a seat always goes to a person for review. Every other Ballotpedia page still cannot seat anyone alone.
coder_line_hash: b171f6b2c411bd499bcdf8722e7fe37001212f03aeab11cd7a88cceb1872ddd6
status: active
ruled:
  date: 2026-10-07
  by: Chris Andrews
  source: 2026-10-07, Chris Andrews (Season 2 pilot); confirmed 2026-10-29, Chris Andrews, voting-rights federal-held batch (Christy Peterson); confirmed again 2026-10-30, Chris Andrews, voting-rights W3-R17 ("Ballotpedia is fine when it is their own words on their candidate survey"; `.planning/research/s3-prep-voting-rights/stage5/wave3/rulings.md`).
---
- **Ruling:** a candidate's own answer to Ballotpedia's Candidate Connection survey counts as their own words and
  may seat them, even when it is their only source. Every other Ballotpedia page (editorial bio, measure page)
  still cannot seat anyone alone. The source must link the survey section (`#Campaign_themes`) and the quoted
  words must sit inside that section (`backend/scripts/lib/candidate-connection.mjs`). The verifier cannot open
  Ballotpedia, so such a seat always goes to a person for review; the batch keeps a saved copy of the section
  (`survey-sections.json`) for the gate.
- **Date and source:** 2026-10-07, Chris Andrews (Season 2 pilot); confirmed 2026-10-29, Chris Andrews, voting-rights
  federal-held batch (Christy Peterson); confirmed again 2026-10-30, Chris Andrews, voting-rights W3-R17 ("Ballotpedia
  is fine when it is their own words on their candidate survey"; `.planning/research/s3-prep-voting-rights/stage5/wave3/rulings.md`).
- **Scope:** every topic.

