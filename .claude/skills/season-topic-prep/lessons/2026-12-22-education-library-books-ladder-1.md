---
date: 2026-12-22
topic: education-library-books
stage: ladder
what_happened: Subagent readers used to test ladder wording were not blind. A subagent receives the owner's messages and the project memory, so three tests had readers who had seen the intended meaning. One reader reported it; no check caught it.
suggested_change: Run every blind reader as a separate clean session (claude -p --safe-mode --setting-sources with an empty value, --strict-mcp-config, --tools with an empty value, from an empty folder). First ask one such session what it knows about the project, and stop if it knows anything. It also costs about 5,000 tokens a reader against 60,000.
seen_in:
  - 2026-12-22-education-library-books-ladder
---
