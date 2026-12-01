# Federal term map — bill-level test (2026-12-01)

## The answer

**The Opus draft term map is right on about half of the subject tags it puts on federal bills (about 50%,
weighted by how many bills carry each subject).** About three bills in four that get subjects get at least one right
one. Only one in five has every subject right.

**This cannot be fixed term by term.** Most wrong tags come from terms that are mapped *sensibly*. "Emergency medical
services and trauma care" really does mean EMS. But CRS indexers attach a term whenever any provision of a bill
touches it, so the term often appears on bills that are about something else. Changing every term the test
caught out only lifts precision from about 45% to 50–54%, measured on bills the test held back.

**Haiku reading each bill directly is right on 94% of its subject tags** (95% on bills with a summary). It finds as
many of the real subjects as the term map does (74% against 77%). That is the same quality bar the state bills
already pass (filter check precision 0.924).

**So the operator has one decision, not hundreds of term decisions.** It is in § "The decision". The recommendation
is option B: code federal bills the way state bills are coded. If option A is chosen instead, 45 terms have a
proposed fix with evidence, and 68 more are mixed and would need a ruling.

Nothing here was written to the database. `record_subject_map` is unchanged.

## What was tested

| Step | What | Size |
|---|---|---|
| 1 | Seeded random sample (seed 20261201): 5 bills for each subject the draft gives, 60 bills with only an Other box, 60 with nothing, and 60 that carry both a subject and a ceremonial term | 647 bills, 94 subjects |
| 2 | Haiku (`claude-haiku-5-5`) codes each bill **3 times**. It uses the state-bill subject prompt through the Claude Code CLI on the subscription, in batches of 20. It reads **title and CRS summary only**. The CRS terms were left out on purpose, so Haiku could not echo the map. | 1,941 codings, 99 CLI calls |
| 3 | Draft compared with Haiku's majority (2 of 3 runs) on every bill | 1,394 draft tags |
| 4 | Every disagreement goes to a **blind Opus judge**. It sees only the bill text and each candidate subject's `include` / `not_this`, never the coding rules, the draft, or which side proposed what. | 1,380 judgements |
| 5 | Haiku re-maps the same 1,000 terms 3 times, with the same examples Opus saw (`propose-crs-subject-map.ts --terms-from`) | 3,000 term mappings |

**Controls passed.** The judge rejected **40 of 40** planted wrong tags (a random subject from an unrelated category,
mixed in blind). It accepted **79 of 80** tags where the draft and Haiku agree. So "the judge says yes to everything"
and "the judge says no to everything" are both ruled out.

## Results

### Precision of the draft (judged)

| | Tags | Right | Precision |
|---|---|---|---|
| Draft term map, all sampled tags | 1,394 | 632 | 45% |
| Weighted by how many bills carry each subject | | | **50%** |
| Draft, bills with a CRS summary | 1,291 | | 47% |
| **Haiku, reading the bill** | 644 | 607 | **94%** |
| Haiku, bills with a CRS summary | 588 | | 95% |

Of the 821 subjects the judge confirmed on these bills (from either side), the draft found 77% and Haiku 74%.

Per subject (5 bills each, so each figure is rough): 18 of 94 subjects were right on 4 or 5 of their bills (for example
`taxes`, `tariffs`, `veterans`, `medicare/aid`, `historic-preservation`, `abortion`). 28 were right on 1 or none (for
example `fire-and-ems`, `wildlife-and-fisheries`, `cybersecurity`, `government-structure`, `civil-law-and-liability`,
`health-workforce`). Full table: `data/results.json` → `per_subject`.

### Why the map is wrong so often

- **One term is weak evidence.** A tag that came from a single term was right 40% of the time (458 of 1,159). A tag
  that two terms agreed on was right 73%, and three terms 78%.
- **The two models agree on the terms.** Haiku's own map of the 1,000 terms matches Opus on 80% of terms (majority of
  3 runs). It matches on 37 of the 45 terms in the fix list below. So the mapping choices are reasonable. The trouble
  is what the terms are attached to.
- **Rules tried, and what they give** (`data/gates.json`):

| Rule | Precision | Right tags kept | Bills that keep a subject |
|---|---|---|---|
| As drafted | 45% | 100% | 100% |
| Keep a tag only if 2+ terms give it | 74% | 28% | 38% |
| Keep a tag only if it matches the bill's policy area | 57% | 65% | 82% |
| Either of those | 57% | 70% | 85% |
| Both of those | 81% | 22% | 31% |
| Fix every term that was wrong on one half; measure on the other half | 49–54% | 74–84% | — |

None of these gets close to the state-bill bar without throwing away most of the correct tags.

### Recall: bills the draft leaves in the Other box or untagged

- **Other box only:** Haiku found a real subject (judge-confirmed) on **36 of 60**. ⚠ **79% of all Other-box-only
  federal bills (29,667 of 37,764) carry no CRS subject terms at all**, only a policy area. Most are recent bills
  CRS has not indexed yet. No term map can tag those. This is the largest gap in coverage.
- **Nothing:** Haiku found a real subject on **20 of 60**. Most of the rest are private relief bills and naming bills,
  where "nothing" is right. 11 of the 20 are transportation bills: the policy area `Transportation and Public Works`
  is mapped to *none*.

### Ceremonial

60 bills carry both a subject and a ceremonial term. The judge called **46 of them ceremonial**. So the live code
rule (`deriveFromSubjectMap`: any ceremonial term makes the bill ceremonial and removes its other tags) is mostly
right.

⚠ `coverage.txt` used the opposite order (subjects outrank ceremonial). That is why it reports 3.1% ceremonial. Under
the live code the same draft makes **11.9%** of federal bills ceremonial (20,787), including about 15,300 bills that
`coverage.txt` counted as having a subject. Most of those are really ceremonial, so the live rule is the right one.
But three ceremonial terms are wrong more often than right and should not carry that power (fix list).

## The decision

| Option | What it means | Precision | Cost |
|---|---|---|---|
| **A. Term map, fixed** | Apply the 45 fixes below, rule on the 68 mixed terms | about 50–55% | Operator time on 68 terms |
| **B. Haiku reads each federal bill (recommended)** | Code federal bills exactly as state bills are coded. The term map is not used for subjects | 94% | One run of about 8,700 CLI calls (174,210 bills ÷ 20) on the subscription, then new bills only. This test ran 1,941 codings for 99 calls |
| C. Hybrid | Term map only where 2+ terms agree; Haiku for the rest | between A and B | Most of B's cost, more moving parts |

Option B reverses the 2026-11-29 ruling "federal bills are never model-coded". The design records that ruling as being
about bulk **cost** (spec §9b: "the 2026-11-29 ruling was about bulk cost"). At the time coding was priced as API
calls. It now runs on the subscription through the CLI. Under B the CRS terms can still be shown to the coder as
"Subjects from the source", as they are for state bills. That was left out of this test only to keep the comparison
independent.

## Term lists (only needed for option A)

Full lists with evidence: `data/term-lists.json`.

**Auto-confirm: 322 terms.** These are stable (Haiku gives the same answer on all 3 runs and it equals Opus) and the
sample shows no error. 204 map to nothing, 60 to an Other box, 21 to ceremonial, and 37 to a subject. A subject term
is listed only if the sample saw it right at least twice: with subject precision at about half, "no error seen" on an
untested subject term proves nothing.

**Fix: 45 terms, each with evidence.** The 42 subject terms were right on 25% or less of their judged tags, with 3 or
more wrong. Proposed fix: send the term to its category's Other box. The largest:

| Term | Bills | Draft | Judged right / wrong | Proposed |
|---|---|---|---|---|
| Emergency medical services and trauma care | 3,978 | fire-and-ems | 0 / 21 | Other — Public Safety |
| Health personnel | 3,183 | health-workforce | 3 / 15 | Other — Healthcare |
| Employee benefits and pensions | 2,549 | workplace-standards | 3 / 10 | Other — Economic Policy |
| Aviation and airports | 2,421 | transportation-priorities | 1 / 4 | Other — Environment and Climate |
| Infectious and parasitic diseases | 2,316 | public-health | 2 / 8 | Other — Healthcare |
| Computer security and identity theft | 1,971 | cybersecurity | 2 / 10 | Other — Technology |
| Postal service | 1,671 | government-structure | 0 / 10 | Other — Governance |
| School administration | 761 | school-operations | 2 / 10 | Other — Education |
| Compensatory education | 151 | education-equity-programs | 0 / 6 | Other — Civil Rights |

Three ceremonial terms → *none*, because a ceremonial term removes every other tag on the bill:
`Commemorations` (2 of 6 judged ceremonial), `U.S. history` (0 of 2), `Veterans' organizations and recognition`
(1 of 4).

Fixes that hold under any option (policy-area rows in `record_subject_map`; nothing written):
- `Taxation` is `target_kind = 'topic'` with a NULL `subject_key`, so today it tags nothing. → subject `taxes`. In
  the test, `taxes` was right on 4 of 5 bills.
- `Economics and Public Finance`: same defect. → Other box *Economic Policy and Labor*.
- `Transportation and Public Works` → *none* today. Judged transportation subjects on 11 of the 60 untagged bills.
  → Other box *Environment and Climate Policy* (where `transportation-priorities` sits).

**Operator decision: 68 mixed terms** (right on 25–60% of judged tags, 4 or more judged). The largest are
`Civil actions and liability` (14 right / 26 wrong), `Higher education` (15 / 14), `Consumer affairs` (6 / 14),
`Crime victims` (6 / 11), `Government employee pay, benefits, personnel management` (9 / 9). Under option B none of
these need a ruling.

**Unsettled: 565 terms.** These have too little evidence either way, mostly because the sample did not reach them.

## Limits

- 5 bills per subject means each subject's figure is rough. The overall figures rest on 1,394 tags.
- The judge reads the same title and summary Haiku read, while CRS indexers read the full bill text. On the 88 sampled
  bills with no summary, the judge often answered "title too vague". That lowers the draft's score there (29%), but
  the gap is the same on bills with a summary (47% against 95%).
- The judge standard ("substantively acts on the subject") is the judge's own, not the coding rules. It was not shown
  the coding rules, by design.
- Haiku tags that the draft also gave were judged only on a control sample of 80 (79 fit) and counted as right.
- The draft landing follows `coverage.txt`'s order (subjects outrank ceremonial). The ceremonial section measures the
  live code order separately.

## Files

| File | What |
|---|---|
| `land.py` | How the draft lands on each federal bill, with the terms behind each tag (reads `dump.cjs` output) |
| `sample.py`, `fetch-sample.cjs` | The seeded sample; its titles and summaries, read by id |
| `code-sample.ts` | Haiku coding of the sample (CLI, subscription; no CRS terms in the input; writes files only) |
| `compare.py` | Draft against Haiku per bill; builds the blind judge items and the controls |
| `judge-instructions.md` | Exactly what the blind judge was told |
| `analyze.py`, `gates.py`, `haiku_score.py`, `term_lists.py` | Scoring, rules, Haiku precision, term lists |
| `data/sample.json` | The 647 bills, with title, summary, terms and draft tags |
| `data/haiku-bills-run{1,2,3}.json` | Haiku's codes per bill |
| `data/judge-verdicts.json` | 1,380 blind verdicts with reasons |
| `data/compare.json`, `data/results.json` | Per-bill comparison; per-subject, per-term and per-tag results |
| `data/gates.json`, `data/haiku-score.json` | Rule table; Haiku against draft |
| `data/haiku-term-map-3-runs.json`, `data/term-lists.json` | Haiku's term maps; the four term lists with evidence |

To rerun from scratch (`backend/`):

```bash
node -r dotenv/config data/record-topics/subjects/checks/2026-12-federal-map/dump.cjs $S/pairs.json   # one read
python3 data/record-topics/subjects/checks/2026-12-federal-map/land.py . $S/pairs.json $S/landing.json
python3 data/record-topics/subjects/checks/2026-12-federal-map/sample.py $S/landing.json $S/sample.json
node -r dotenv/config data/record-topics/subjects/checks/2026-12-federal-map/fetch-sample.cjs $S/sample.json
# then code-sample.ts, compare.py, the judge, analyze.py, gates.py, term_lists.py
```
