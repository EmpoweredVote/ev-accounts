---
date: 2027-01-01
topic: school-vouchers
stage: '5'
what_happened: A script copied from an earlier step re-opened the cited pages with a plain download, to compare them with the saved copies. It did not read the robots file first, and it opened two news sites that bar Claude. The copies were deleted and the two people held for a check by a person.
suggested_change: A script that re-opens pages reads each site's robots file first and skips a site that names Claude or anthropic-ai, or it uses npm run page. Look for a plain download in any script copied from an earlier step.
seen_in:
  - 2027-01-01-school-vouchers-5
---
