# States with no profile yet

Facts met before a state had its reader session. They are here, not in an `<xx>.json`, because a profile on file tells the
Stage 5 tools that the session is done. Move a state's lines into its profile (`quirks`) when that session runs.

## Alaska
- The Open States copy has totals but no member names for most floor votes from 2019 to 2024, and says nothing: the votes
  are only skipped (2026-12-24).
- Our vote tables hold no sponsor lists. Read the sponsor list and roll calls on the legislature's own page for every bill
  of the topic before "nothing found" is saved, and compare each name with the search list. Six people were saved as nothing
  found although those pages name them (2026-12-24).
- No LegiScan files are on disk. Build the proof from the legislature's saved pages (`official-records.json`) from the start,
  leave the disk folder unset, and use the same settings for the trial run and the write: with the folder set, 29 of 39
  proofs failed at the write after a trial run that passed (2026-12-24).

## Massachusetts
- Bills print the petitioners with the middle name in full, where our record may hold an initial. The verifier accepts that
  since 2026-12-26. When a line still fails, make a sponsor record in `official-records.json` from the petitioner list
  (2026-12-25).
- A vote on an amendment can carry the label of the bill's passage, and the other way round. For an amendment, match the roll
  call that names the amendment number. For a bill, check the tally on the official page before the label is trusted
  (2026-12-23).

## Texas
- Findings on votes from before 2018 can cite the legislature's old address. List the old and the new host in the recipe's
  `official_host` (comma separated), or those votes get no line (2026-12-25).
- Bill numbers repeat across special sessions: pass `--session` and `--special` to `npm run bill-text` (2026-12-23).
