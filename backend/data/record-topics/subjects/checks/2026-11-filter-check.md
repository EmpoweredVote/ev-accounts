# Human check of record-page filters — plan §0.2

Date: 2026-11-30. Read-only on production. Plan: `docs/superpowers/plans/2026-11-30-record-subjects.md` §0.2.
Design: `docs/superpowers/specs/2026-11-29-record-topic-tags-design.md` §9b. Materials (answer key, scripts, pages, every
answer): `2026-11-filter-check/` beside this file.

**Question.** If a voter filters a politician's record by a subject, how many of the items shown are wrong (precision),
and how many right items are missing (recall)? Today's `bill_topic_tags` stand in for subjects: the codebook's topic keys
become subjects unchanged.

**Pass marks (set in advance):** precision at least 0.90 and recall at least 0.80.

## Verdict: PASS

| Reading | Tagged items judged | Precision | Yes answers | Recall | Can't tell | Verdict |
|---|---:|---:|---:|---:|---:|---|
| **Final** (operator rulings on every dispute, operator's own first-pass answers, judge elsewhere) | 77 | **0.961** (74/77) | 79 | **0.937** (74/79) | 5 | **PASS** |
| Blind model judge alone | 78 | 0.910 (71/78) | 78 | 0.910 (71/78) | 4 | PASS |
| Operator first pass alone (30 items, stopped) | 7 | 1.000 (7/7) | 11 | 0.727 (8/11) | 11 | too few to read |

- precision = tagged items answered Yes ÷ tagged items answered Yes or No.
- recall = Yes answers on tagged items ÷ all Yes answers. Both are measured inside each pair's category pool, so recall
  says nothing about items outside the subject's category.
- "Can't tell" and unanswered items are left out of both.

**How to read the final number.** It is **not** 283 human judgements. The operator answered 30 items, found that a title
and short summary are often not enough to judge an item (11 of 30 "Can't tell"), and stopped. The check was then
finished as follows (operator's decision, 2026-11-30):

1. A **blind model judge** (Opus; the tags were made by the Haiku tagger, `method = model`) answered all 283 items. It saw
   only what the operator saw, plus each subject's `not_this` line. It never saw the tags.
2. Every item where the judge and the tag disagreed (14), plus every item the judge could not call (4), went to the
   **operator**, with a plain-English explanation, a link to the source, and a case for Yes and a case for No written by a
   separate Opus run that was told neither verdict. The page did not say which side the tag or the judge took.
3. Final answer per item: the operator's ruling, else the operator's own first-pass answer (15 decided items), else the
   judge's answer — which on those 250 items **agrees with the tag**.

So 250 of 283 final answers rest on two models agreeing, not on a person. Two models agreeing can still both be wrong
in the same direction; a person checked only the disagreements. That is the limit of this reading.

Judge vs operator on the 19 first-pass items both decided: 16 agree. The 3 differences were all operator Yes, judge No
(q010 housing, q026 residential-zoning, q028 healthcare). q010 and q028 went to the operator again as disputes
(q010 → Can't tell, q028 → Yes).

## Per pair (final reading)

| # | Politician | Seat | Subject | Pool | Shown | Tagged (judged) | Precision | Yes | Recall | Can't tell |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | Matt Pierce | IN House | healthcare | 79 | 30 | 9 | 1.00 | 9 | 1.00 | 1 |
| 2 | Emily Dievendorf | MI House | gun-policy | 87 | 30 | 8 | 1.00 | 8 | 1.00 | 0 |
| 3 | Judith Zaffirini | TX Senate | civil-rights | 24 | 24 | 5 | 0.80 | 6 | 0.67 | 0 |
| 4 | Mark Pody | TN Senate | taxes | 159 | 30 | 7 | 0.86 | 6 | 1.00 | 0 |
| 5 | Hildy Angius | AZ Senate | public-safety-approach | 66 | 30 | 5 | 1.00 | 7 | 0.71 | 2 |
| 6 | Duane Droge | KS House | climate-change | 19 | 19 | 5 | 1.00 | 5 | 1.00 | 0 |
| 7 | Isabel Piedmont-Smith | Bloomington council | residential-zoning | 132 | 30 | 7 | 1.00 | 8 | 0.88 | 0 |
| 8 | David R Rollo | Bloomington council | public-safety-approach | 31 | 30 | 18 | 0.94 | 17 | 1.00 | 0 |
| 9 | Matt Flaherty | Bloomington council | taxes | 125 | 30 | 8 | 1.00 | 8 | 1.00 | 0 |
| 10 | Kate Rosenbarger | Bloomington council | housing | 126 | 30 | 7 | 1.00 | 5 | 1.00 | 2 |
| | **All** | | | | **283** | **77** | **0.961** | **79** | **0.937** | **5** |

Every pair has fewer than 20 tagged items, so one answer moves a pair's score by 5–20 points; read the pairs as
pointers, not verdicts. The two weak pairs:

- **Texas civil-rights (0.80 / 0.67).** All three of its disagreements are about sex and gender: two untagged bills on
  birth certificates and on government definitions of biological sex were ruled civil-rights; one tagged medical-school
  admissions bill was ruled not. The codebook's `civil-rights` line ("racial and social inequality …") does not say
  where sex and gender-identity bills go. **Worth a coding rule in the subject list.**
- **Arizona public-safety-approach (recall 0.71).** Both misses are traffic-camera bills (photo radar, photo
  enforcement put to a vote). The tagger did not treat automated traffic enforcement as a policing method.

## Disagreements (final answer differs from the tag)

| Item | Number | Place | Title | Subject | Tagged | Final answer | Who decided |
|---|---|---|---|---|---|---|---|
| q020 | SCR1004 | Arizona | Photo enforcement systems; voter approval | public-safety-approach | no | Yes | operator ruling |
| q097 | SB1624 | Arizona | Photo radar enforcement; civil penalty | public-safety-approach | no | Yes | operator ruling |
| q023 | SB406 | Texas | Required inclusion of a person's sex on a birth certificate; prohibited change of sex | civil-rights | no | Yes | operator ruling |
| q112 | HB229 | Texas | Definitions for and collection of governmental information regarding biological sex | civil-rights | no | Yes | operator ruling |
| q254 | HB5294 | Texas | Medical school admissions, coursework, academic standards, and employment decisions | civil-rights | yes | No | operator ruling |
| q026 | Ord 2025-22 | Bloomington, Indiana | Payment in lieu of taxes (PILOT) agreement with Henderson Court Housing, LP | residential-zoning | no | Yes | operator first pass |
| q103 | App Ord 23-04 | Bloomington, Indiana | Special appropriation from the General Fund, ARPA fund, Parks and Recreation … | public-safety-approach | yes | No | operator ruling |
| q146 | SB1593 | Tennessee | Mineral severance tax (Section 67-7-207) | taxes | yes | No | operator ruling |

q026 is the one place the operator overrides both models: the judge agreed with the tag (no — "housing finance, not
zoning"), the operator's first pass said yes. It counts as the operator's answer.

The other 11 of the 18 disputed items ended in the tag's favour (6) or in "Can't tell" (5: q010 housing, q055 and
q105 public-safety-approach, q133 housing, q160 healthcare). Three tagged items the judge rejected were upheld by the
operator: q028 (Indiana HB1003, Medicaid fraud, healthcare), q218 (Indiana HB1226, Medicare supplement insurance,
healthcare) and q183 (Bloomington Ord 2026-02, development-code amendment, residential-zoning). Every item's
judge answer, reason, ruling and source is in `2026-11-filter-check/`.

## How the item set was built

- **Pairs.** 6 state legislators from 6 states (IN, MI, TX, TN, AZ, KS), including Matt Pierce, and 4 city council
  members. All four are Bloomington: it is the only city with council items in the record (see
  `2026-11-candidate-count.md`). The four overlap heavily, so each got a different subject. Subjects include
  residential-zoning, taxes (twice) and two public-safety subjects (gun-policy, public-safety-approach twice). Every
  pair's subject has tagged items for that person. Politicians are the §0.1 sample, by id.
- **Pool.** Every item the person voted on (directly or through a council roll call) or sponsored or cosponsored that
  has any published row in `essentials.bill_topic_tags` in the subject's category: the subject itself, another topic
  whose codebook `categories` overlap, or the category's Other box (`category_id`).
- **Sample.** Pools over 30 were drawn down to 30 at random (seed 20261130), keeping the tagged share
  (`round(30 × tagged ÷ pool)`). Zaffirini (24) and Droge (19) are shown whole. 283 items, 262 distinct bills.
- **The review page** showed per item only: the subject's name and its codebook `include` line; the item's number,
  place, session, title and summary. No tags, no model output, no politician name or party. Items from all pairs were
  shuffled together (seed 4077). Council member names in Bloomington's synopses were replaced with "a council member"
  (16 places), since they can name the pair's own politician. State summaries are LegiScan's; Bloomington's are the
  city's own feed synopsis (`writeFeed`, `item.synopsis`), not our model. The published item file was checked for
  "tagged", "politician" and every sampled name before publishing.

## Controls

- **Scorer positive control**, run before the page was published (`control.py`): answering Yes to exactly the tagged
  items gives precision 1.0 and recall 1.0; flipping one tagged item to No gives precision 0.987; flipping one untagged
  item to Yes gives recall 0.988; one "Can't tell" is counted and left out.
- **Judge vs person.** Before trusting the judge, it was compared with the operator's own first-pass answers: 16 of 19
  agree.
- **Blindness.** The judge's input files and the dispute page's data file were checked to contain no tag field. The
  dispute page's "case for Yes / case for No" were written by a run that was not told either verdict.

## Queries

Read-only session (`SET default_transaction_read_only = on`), run from `backend/` in a worktree with a byte-compared
`.env`. `EXPLAIN` (not `ANALYZE`) first: every arm reads by `politician_id` (`idx_leg_vote`,
`idx_leg_bills_sponsor_introduced`, `idx_leg_bill_cosponsors_politician`, `legislative_sponsorships_politician_idx`), and
`bill_topic_tags` by `bill_topic_tags_bill_tag_uq`. No unfiltered aggregate on any table.

```sql
WITH items AS (
  SELECT v.bill_id FROM essentials.legislative_votes v WHERE v.politician_id = $1 AND v.bill_id IS NOT NULL
  UNION SELECT r.bill_id FROM essentials.legislative_votes v
          JOIN essentials.legislative_roll_calls r ON r.id = v.roll_call_id WHERE v.politician_id = $1
  UNION SELECT b.id FROM essentials.legislative_bills b WHERE b.sponsor_id = $1
  UNION SELECT c.bill_id FROM essentials.legislative_bill_cosponsors c WHERE c.politician_id = $1
  UNION SELECT s.bill_id FROM essentials.legislative_sponsorships s WHERE s.politician_id = $1)
SELECT t.bill_id, t.topic_id, t.category_id FROM essentials.bill_topic_tags t
 WHERE t.bill_id IN (SELECT bill_id FROM items) AND t.status = 'published'
```

Item text, links and tag `method` were then read by primary key (`id = ANY($1::uuid[])`, 262 ids).

## What this does and does not settle

- It settles §0.2 for **today's tags on state and city items**: a subject filter built from them shows few wrong items
  and misses few right ones **within the subject's category**. Federal is out of scope (its tags come from CRS terms).
- It does not measure items tagged in a **different** category than they belong to, since the pool is the subject's
  own category.
- The plan's step 6 repeats this check on real subject tags after §4. The materials folder makes that a re-run: new
  `selection.json`, same scorer, same two pages.
