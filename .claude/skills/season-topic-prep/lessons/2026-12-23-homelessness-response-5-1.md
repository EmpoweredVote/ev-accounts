---
date: 2026-12-23
topic: homelessness-response
stage: '5'
what_happened: Two blind readers were started before their input file existed. They found nothing to read and about 110,000 tokens were lost.
suggested_change: Before starting any reader, a script checks that the file it is told to read exists and holds the expected number of items; put that check in the command that prints the reader's prompt.
seen_in:
  - 2026-12-23-homelessness-response-5
---
