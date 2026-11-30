# Re-score of the 300-item sample on subjects — plan §5.1, handoff step 3

Date: 2026-11-30. Subject list v1.1 (rules hash `1c7d533368aa033e`), through the local CLI in batches of 20, the same
prompt, schema and parser the job uses in subject mode. Nothing written to the database.

**Pass mark (set in advance, plan §5.1):** exact Haiku–Opus agreement at least 0.78.

## Verdict: FAIL — 0.757. Step 4 is not run.

| Run | Bills | Precision | Recall | Exact |
|---|---:|---:|---:|---:|
| **Subjects v1.1** (this run) | 300 | 0.865 | 0.835 | **0.757** |
| — state | 150 | 0.899 | 0.844 | 0.793 |
| — council | 75 | 0.828 | 0.809 | 0.733 |
| — federal | 75 | 0.840 | 0.840 | 0.707 |
| Topics v2, same scorer (2026-11-30 files, for comparison) | 300 | 0.828 | 0.833 | 0.797 |
| — state | 150 | 0.878 | 0.894 | 0.867 |
| — council | 75 | 0.792 | 0.762 | 0.720 |
| — federal | 75 | 0.762 | 0.780 | 0.733 |

Opus's answers are the key; Haiku is scored against them. "Exact" = the two label sets are identical.

- Precision rose (0.828 → 0.865); exact fell (0.797 → 0.757). The drop is in **state** items (0.867 → 0.793);
  council and federal are about where they were.
- The most common disagreement is Haiku giving a subset of Opus's labels: a second subject left out
  (residential-zoning, courts-and-procedure, traffic-and-vehicles and pollution-and-toxics most often).
- Each model ran once. The two earlier measurements of the topic vocabulary differ by 0.02 (0.817 vs 0.797), so a
  single draw cannot say whether 0.757 is the list or the draw.

Files: `../../gold/model-haiku-subjects-v1.1-cli-batch20-2026-11-30.json`,
`../../gold/model-opus-subjects-v1.1-cli-batch20-2026-11-30.json`; every disagreement in
`2026-11-gold-rescore-score.txt`.
