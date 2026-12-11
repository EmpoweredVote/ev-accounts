---
id: stage5.joint-seat
title: A vote on the record carries a joint seat
question: Does a seat on own words plus a legislative record take the own-words hold?
kind: coding
section: stage-5-rulings
order: 5
scope:
  topics: all
roles:
  - coder
names_instruments: false
names_people: false
coder_line: A seat on own words together with a legislative record (a vote, sponsorship or other act on an instrument, not a local record) is record evidence. It goes through the record gate and does not take the `statement-evidence` hold. Own words alone, or with a local record, keep the hold.
coder_line_hash: bb13cc7e1c7ed2d35c8172b4049e42e33b64383b1b4f19fb9d9622d8426f8cc3
status: active
ruled:
  date: 2026-10-23
  by: Chris Andrews
  source: '2026-10-23, Chris Andrews, Stage 5 Phase B review (`backend/scripts/lib/stage5Write.ts` `planBatch`: `evidence_type = record` when any cited finding is a non-local record).'
---
- **Ruling:** a seat that rests on the person's own words together with a legislative record (a vote, sponsorship
  or other act on an instrument, not a local record) is record evidence. It goes through the record gate and does
  not take the `statement-evidence` hold. Only a seat on own words alone, or own words with a local record, keeps
  the hold until the topic's blind check passes.
- **Date and source:** 2026-10-23, Chris Andrews, Stage 5 Phase B review (`backend/scripts/lib/stage5Write.ts`
  `planBatch`: `evidence_type = record` when any cited finding is a non-local record).
- **Scope:** every topic.

