---
date: 2026-12-28
topic: homelessness-response
stage: '5'
unit: t98
what_happened: '72 explanations had been stored but not finished: a script wrote rows over an older position, and the package step that puts the checked text in place never ran after it. They still began with the internal blank label, so a reader would have seen nothing. The read-back counted rows and passed.'
suggested_change: After any script that writes a row over an older position, run the package step and then check-explained.ts for the topic, before the write is called done. A read-back of row counts is not a check of the text.
seen_in:
  - 2026-12-28-homelessness-response-5
---
