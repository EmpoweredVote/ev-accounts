# Filter check, repeated on real subject tags — plan §0.2 / handoff step 6

Date: 2026-12-01. Read-only on production. Same ten (politician, subject) pairs as `2026-11-filter-check.md`, after
step 4 re-tagged every state and council item with subject list v1.2. Pass marks unchanged: precision ≥ 0.90,
recall ≥ 0.80. Materials: `2026-12-filter-check-subjects/`.

## Verdict: PASS — precision 0.924 (estimated), recall 0.987. One weak pair: Texas civil-rights (0.79)

| Reading | Precision | Recall |
|---|---:|---:|
| Check 1, old tags, 283 items | 0.961 | 0.937 |
| New tags, same 283 items, same answers | 0.897 (78/87) | **0.987** (78/79) |
| New tags, all 396 tags of the ten pairs, estimated (below), judge alone | 0.910 | — |
| **Final:** the same, with the four rule-following tags counted right (ruling below) | **0.924** | — |

## Method

1. **The 283 items of check 1 keep their answers.** Whether an item is about a subject does not depend on its tags, so
   the operator's rulings and the judge's answers stand. Only the tags are new (`essentials.bill_subject_tags`,
   `subject_key` = the pair's subject, published).
2. **Tags were only added, never removed**, in all ten pairs. The four Bloomington pairs barely moved (0 to 1 added); four
   state pairs gained many: taxes (Pody) 38 → 119, gun-policy (Dievendorf) 23 → 67, public-safety-approach (Angius)
   10 → 45, civil-rights (Zaffirini) 5 → 19.
3. **Added tags were sampled and judged blind**: up to 15 per pair not already among the 283 (61 items), judged by Opus
   with the same prompt as check 1 (subject `include` and `not_this`, item text, no tags). 52 yes, 8 no, 1 can't tell.
4. **Per-pair estimate:** old tags at check 1's precision for that pair, added tags at the judged precision of added
   tags (the 61 plus added tags inside the 283), weighted by count.

| Pair | Subject | Old tags | Added | Added judged yes | Est. precision |
|---:|---|---:|---:|---:|---:|
| 1 | healthcare (Pierce) | 24 | 4 | 1/4 | 0.89 |
| 2 | gun-policy (Dievendorf) | 23 | 44 | 15/17 | 0.92 |
| 3 | civil-rights (Zaffirini) | 5 | 14 | 9/14 | **0.68** |
| 4 | taxes (Pody) | 38 | 81 | 13/15 | 0.86 |
| 5 | public-safety-approach (Angius) | 10 | 35 | 14/16 | 0.90 |
| 6 | climate-change (Droge) | 5 | 3 | 3/3 | 1.00 |
| 7–10 | Bloomington | 109 | 1 | 1/1 | 0.95–1.00 |

## The judge does not know the coding rules

The judge saw each subject's definition, not the 21 coding rules. Four of its "no" answers contradict an adopted rule:

- Rule 16 (gender-transition care is civil-rights, also healthcare): Texas SB1257, SB1029 (civil-rights), Indiana HB1338
  (healthcare). The tags follow the rule.
- Rule 10 (a gun crime is gun-policy): Michigan HB5079, a penalty for disarming an officer of a firearm.

Counted as yes, the estimate is 0.924 (healthcare 0.93, gun-policy 0.96, Texas civil-rights 0.79). **Ruling (Chris Andrews, 2026-12-01): count them as right** — a tag that follows an adopted coding rule is correct even where the judge, who never saw the rules, said no.

## Clear misses

Tennessee SB0397 (property-assessor emergency information → taxes), HB1376 (hemp regulation → taxes), Arizona
SB1552 (ADOT revisions) and SB1035 (corrections appropriation) → public-safety-approach, Texas SB1299 (nonprofit donor
privacy) and HB1106 (child-abuse definitions) → civil-rights, Michigan HB5388 (self-defence spray) → gun-policy, Texas
HB3466 (Holocaust Remembrance Week) → civil-rights, Indiana HB1011 and HB1453 (aid in dying; cancer research grants)
→ healthcare. Most are a subject named in a list of parts of a broad bill (coding rule 13's "side effect").

## Limits

- 250 of check 1's 283 answers and all 61 new answers rest on the model judge; a person ruled only on check 1's disputes.
- Recall is measured inside each pair's category pool only, as in check 1.
