---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: step-53
what_happened: Two iVoterGuide pages that were opened with a person present were stored as fetched by a script; the store test failed on the pull request.
suggested_change: After writing findings, run npm run page -- link --write --people for everyone with a page from a by-hand folder, and run vitest on scripts/lib/sourceStore.test.ts before the push.
seen_in:
  - 2027-01-01-school-vouchers-5
---
