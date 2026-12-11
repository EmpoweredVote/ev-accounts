---
id: stage5.refresh-unchanged-value
title: A refresh of an unchanged value is not sent back to review
question: Does a re-code that keeps the stance value but changes the reasoning go back to review?
kind: coding
section: stage-5-rulings
order: 14
scope:
  topics: all
roles:
  - coder
names_instruments: false
names_people: false
coder_line: When a re-code keeps a person's stance value but changes the reasoning, sources or evidence, the write batch refreshes that row without a new review row. The value is never written, and the old text goes to a refresh-undo file first. A row with a written position summary, or a pair with a pending review row, is left alone.
coder_line_hash: 36b04c9705522942e6087bc19476e379ca91369aa18f8d8b67ad47cce31cb776
status: active
ruled:
  date: 2026-12-01
  by: Chris Andrews
  source: '2026-12-01, Chris Andrews ("we should allow rewrites of evidence or summaries even if the stance itself did not change"; option A chosen over B, a `reasoning-refresh` review row), after the gun-policy re-code of 13 stale codes (`.planning/research/s3-prep-gun-policy/stage5/recode-stale-2026-12-01.md`). Built in PR #1698; first used on batch `mn-03-stale`.'
---
- **Ruling:** when a re-code keeps a person's stance value but changes the reasoning, sources or evidence, the write
  batch refreshes that row (`refresh` in `verify-stance-research.ts`) without a new review row. The batch's own yes
  (PREVIEW.md, step 13) covers the new wording. The value is never written. The old reasoning, sources and evidence go
  to `<batch>/refresh-undo-<batch>.jsonl` before any write. A row that holds a written position summary
  (`summary_sha256` set, Stage 7b) and a pair with a pending review row are left alone.
- **Date and source:** 2026-12-01, Chris Andrews ("we should allow rewrites of evidence or summaries even if the
  stance itself did not change"; option A chosen over B, a `reasoning-refresh` review row), after the gun-policy
  re-code of 13 stale codes (`.planning/research/s3-prep-gun-policy/stage5/recode-stale-2026-12-01.md`). Built in
  PR #1698; first used on batch `mn-03-stale`.
- **Scope:** every topic.

