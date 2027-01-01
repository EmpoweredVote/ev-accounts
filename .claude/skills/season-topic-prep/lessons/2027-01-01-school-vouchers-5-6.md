---
date: 2027-01-01
topic: school-vouchers
stage: '5'
unit: closing-check
what_happened: 'The closing check of stored votes (database-acts.ts) found dozens of bills that the topic''s bill list never had: resolutions, bills prefiled for 2027 and bills with a zero-padded number. 21 people would have been called nothing found, and some people who already had an answer have acts on them that nobody had read.'
suggested_change: Run database-acts.ts with the topic's words over the whole roster when the bill list is made, not only at the end, and compare bill numbers without leading zeros. Ask for resolutions and prefiled bills by name.
seen_in:
  - 2027-01-01-school-vouchers-5
---
