---
date: 2027-01-01
topic: campaign-finance
stage: '5'
what_happened: no-result.ts was run with --tracker and the tracker's hand-kept progress.json. The option writes its file, so the run replaced all topic texts and the log with an empty list. They were rebuilt from the last backup and the last built data.json, with nothing lost.
suggested_change: 'Fixed: no-result.ts refuses a --tracker file that is not a searched/<key>.json list. Leave --tracker out when you only want to read the counts.'
---
