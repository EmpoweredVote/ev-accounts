# Re-score of the 300-item sample on subjects — plan §5.1, handoff step 3

Date: 2026-11-30. Subject list v1.1 (rules hash `1c7d533368aa033e`), through the local CLI in batches of 20, the same
prompt, schema and parser the job uses in subject mode. Nothing written to the database.

**Pass mark (set in advance, plan §5.1):** exact Haiku–Opus agreement at least 0.78.

## Verdict: split — run 1 0.757 (fail), run 2 0.797 (pass); mean 0.777, just under 0.78. Step 4 is not run; the operator decides.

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

## Run 2 (same day, operator's request: is 0.757 the list or the draw?)

Haiku re-run once on the same 300 items, scored against the same Opus answers.

| Run | Precision | Recall | Exact | State | Council | Federal |
|---|---:|---:|---:|---:|---:|---:|
| Haiku run 1 vs Opus | 0.865 | 0.835 | 0.757 | 0.793 | 0.733 | 0.707 |
| Haiku run 2 vs Opus | 0.877 | 0.851 | **0.797** | 0.840 | 0.787 | 0.720 |
| Haiku run 2 vs Haiku run 1 | 0.877 | 0.882 | 0.827 | | | |

- **Haiku agrees with itself on only 82.7% of items.** Two draws of the same model on the same prompt differ by 0.04 on
  the pass statistic, more than the 0.023 by which run 1 missed. One draw cannot settle a mark set this close.
- Run 2 alone passes; the mean of the two (0.777) is 0.003 under. Topic-vocabulary v2 scored 0.797 on one draw.
- Read with run 1: the subject list is not clearly worse than the topic list. Federal (0.71–0.72) is the weakest
  level in every run, as it was under topics (0.733).

Files: `../../gold/model-haiku-subjects-v1.1-cli-batch20-2026-11-30-run2.json`; disagreements in
`2026-11-gold-rescore-score-run2.txt`.

## What the misses say about the rules (operator asked to look before step 4)

48 items are missed by **both** Haiku runs (state 18, federal 16, council 14) — the misses that are not draw noise.
List: `2026-11-gold-rescore-stable-misses.json`. Read by hand, they fall into four groups:

1. **Opus used knowledge the text does not give (about 8).** Three Bloomington development-code packages whose summary
   says only "17 amendments in Chapter 6" (Ord 2024-04, 2024-05, 2024-06): Opus says residential-zoning, Haiku says
   no subject; coding rule 1 favours Haiku. Also the VALOR Act (no summary; Opus knows it is about veterans), Wisconsin
   SB101 (reckless homicide; Opus infers drug deaths), and an annexation ordinance Opus tagged growth-and-development
   although that subject's `not_this` sends routine annexations to "No subject fits". **No rule helps here; the key
   is wrong or unknowable from the text.**
2. **A second subject, judged differently (about 25).** Water + pollution, solid waste + pollution, a tax credit +
   climate, a deer-damage fund + agriculture. Coding rule 13 asks for a second tag only when the item does a separate
   thing there; Opus adds more freely. These split either way between runs and models. **A rule would only move the
   line, not sharpen it.**
3. **Other box used where a subject fits (about 5).** Mens rea default (courts-and-procedure), Missouri background
   checks for licence applicants (business-licensing). Coding rule 4 already says Other only when no subject fits.
4. **Two real rule gaps:**
   - **A city development-code package with no named content** (Bloomington Title 20, the UDO; 4 items here, among
     them the three in group 1). Rule 11 covers a change to what may be built in residential areas, not a package of
     "amendments to Chapters 2, 3, 5 and 7". Opus and Haiku split on it every time. A decision is needed:
     residential-zoning, growth-and-development, or no subject.
   - **"Supports the goals and ideals of" a named day** (S.Res. 597, World AIDS Day): Ceremonial under rule 12, but
     Haiku tagged public health and foreign aid both times because the text also commends programmes.

So at most about 6 of the 48 are fixable by wording, worth roughly 2 points of exact agreement. The rest is the answer
key itself: Opus is a second reader, not the truth.

## Rules adopted: v1.2 (coding rules 20-21)

Ruling (Chris Andrews, 2026-11-30): a development-code package that names only chapters or a count of amendments is
**No subject fits**. Added as coding rule 20; the "goals and ideals" day fix as rule 21. List version 2026-11-30-v1.2,
rules hash `e47526ff746b4269`; no subject changed. Production's `record_subjects.list_version` still reads v1.1: the
130 subjects it holds are identical, so no migration is needed.

**Test** (`2026-11-gold-rescore-rule-test/`): Haiku re-tagged, twice, every Bloomington Title 20 item and every
ceremonial item in the sample (44), compared with its two v1.1 runs.

- S.Res. 597 (World AIDS Day): public-health + foreign aid in both v1.1 runs → **Ceremonial** in both v1.2 runs.
- The four Title 20 packages that name nothing (Ord 2024-04, 2024-05, 2024-06, 2025-13): split between no subject and
  the economic Other box under v1.1 → **No subject fits** in all four, both runs.
- The four Title 20 items whose summary says what changes kept residential-zoning. All 30 other ceremonial items
  are unchanged. Res 21-07 (Dimension Mill) flips between runs under both versions: draw noise, not the rules.

Opus, the answer key above, was coded under v1.1 and tags those four packages residential-zoning, against the ruling.
A re-score under v1.2 needs Opus re-run too.
