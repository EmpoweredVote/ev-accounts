---
date: 2026-12-31
topic: same-sex-marriage
stage: '5'
what_happened: write-batch.sh was run by hand with number 1 after the recipe had already made dry runs 0 and 1. It overwrote dry-run-1.txt in six batches, and the write check then found no verdict there and stopped the approval.
suggested_change: write-batch.sh should refuse a dry-run number whose file already exists, unless told to replace it. Until then use number 2 or higher after the recipe.
seen_in:
  - 2026-12-31-same-sex-marriage-5
---
