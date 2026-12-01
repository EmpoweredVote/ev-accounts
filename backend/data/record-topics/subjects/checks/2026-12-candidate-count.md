# Candidate count on subject tags — plan §5.7, handoff step 7

Date: 2026-12-01. Read-only, production. Repeats `2026-11-candidate-count.md` (check 1) after step 4 re-tagged every
state and council item with subject list v1.2. Same 20 people, the topics asked at their level in the open season
(46 federal, 47 state, 52 local), and the new rule: **subject-tagged items only**, no category Other box. Counts
come from `CANDIDATES_SQL`, the query `candidate-record-items.ts` runs, without `--widen`.

**Pass mark (unchanged):** median at most 40 candidates per (politician, topic).

## Verdict: PASS at state and city. Federal is not measurable yet.

| Level | Pairs | Median | 75th pct | 90th pct | Max | Zero | Distinct (item, topic) to judge | Check 1 median |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **State** | 470 | **3** | 12 | 29 | 279 | 103 | 5,140 | 33 (est. 80 when fully tagged) |
| **City** | 260 | **0** | 2 | 16 | 33 | 172 | 199 | 7 |
| **Federal** | 230 | — | | | | | — | 600 |

- **Federal is left out on purpose.** `candidate-record-items.ts` drops federal items until the CRS term mapping is
  confirmed (plan §4, handoff step 5). Counted anyway, the few federal items that carry a subject (carried from the
  old topic tags) give a median of 0 and a maximum of 642. Federal is measured after step 5.
- **State is now fully tagged**, unlike check 1 (29% classified then). The median fell from 33 to 3 because the
  category Other box no longer counts.
- **The long tail is broad topics.** All of the largest are state: Slawson / taxes 279, Dievendorf / taxes 164,
  Slawson / judicial-criminal-justice 160, Slawson / healthcare 125, Angius / taxes 121, Pody / taxes 119.
- **Zeros:** 103 state and 172 city pairs have no candidate. Check 1 explained its city zeros (the council does not
  run schools); these were not read one by one. A zero can also be a recall gap, which check 2 measures only within a
  category.

| Person | Level | Topics | Median | Max |
|---|---|---:|---:|---:|
| Shelby Slawson | state (TX House) | 47 | 8 | 279 |
| Mark Pody | state (TN Senate) | 47 | 8 | 119 |
| Judith Zaffirini | state (TX Senate) | 47 | 6 | 98 |
| Hildy Angius | state (AZ Senate) | 47 | 4 | 121 |
| Emily Dievendorf | state (MI House) | 47 | 4 | 164 |
| Matt Pierce | state (IN House) | 47 | 2 | 28 |
| Jeff Dotseth | state (MN House) | 47 | 2 | 69 |
| Duane Droge | state (KS House) | 47 | 2 | 87 |
| Sam Watford | state (NC House) | 47 | 2 | 61 |
| Jennifer Gross | state (OH House) | 47 | 1 | 53 |
| Bloomington council (5) | city | 52 each | 0 | 17–33 |
| Five members of Congress | federal | 46 each | not measured | |

## Controls

- **The count matches an independent query.** For four pairs whose topic points at one subject, the candidate set
  equals the set of the person's items carrying that subject, found by a separately written query (check 2's
  per-pair query): Pierce / healthcare 28 = 28, Dievendorf / gun-policy 67 = 67, Piedmont-Smith / residential-zoning
  30 = 30, Rosenbarger / housing 28 = 28. Same items, none extra.
- **Federal exclusion is real, not empty data:** 2,381 federal candidate rows exist across the five members and are
  excluded by the rule above, not missing.

## Files

`2026-12-candidate-count/count.ts` (run from `backend/`), `people.json` (the 20, by current seat),
`counts.json` (every pair, with its candidate ids).
