---
date: 2026-12-25
topic: fossil-fuels
stage: '5'
unit: state:hi
what_happened: www.capitol.hawaii.gov answered our checker 403, so all 16 placed people failed the last check; and the step 7 line for an HCR or SCR held only a name list, because the heading pattern knew HB, SB, HR and SR only.
suggested_change: 'The pattern is fixed, with a check in check_tools.py. When the site refuses, save each bill page from data.capitol.hawaii.gov and build official-records.json from its introducer list (act: sponsor, cited address on www), then official-lines.ts, legiscan_merge.py and --from 8.'
seen_in:
  - 2026-12-25-fossil-fuels-5
---
