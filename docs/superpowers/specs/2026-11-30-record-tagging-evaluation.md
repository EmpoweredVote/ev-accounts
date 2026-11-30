# Record tagging: which design held up (evaluation, 2026-11-30)

Status: **results of a design evaluation.** Nothing was written to a database and no tagging run was
started. Follows the handoff `2026-11-30-record-tagging-handoff.md`. Raw files:
`backend/data/record-topics/subjects/eval-2026-11-30/`.

## Result

Design C did best on all three tests run. Items carry **subjects** from a fixed list of 128 that only
ever grows. Compass topics **point at** subjects through a mapping table. Stance research judges a
politician's candidate items against the question text at research time. This is the design the
operator agreed to in the session. The draft list is
`backend/data/record-topics/subjects/draft-subject-list-2026-11-30.json`.

| | A. Topic tags (today) | B. Today's topics, frozen | C. Draft subject list | D. Congress terms |
|---|---|---|---|---|
| Compass changes that need items re-read (of 73) | 48 | 7 | **3** | 4, federal only |
| Sample items filed under a category alone | 38% | 38% | **5-8%** | not measured |
| Haiku vs Opus exact agreement (300 items) | 0.797 | 0.797 | **0.817** | not measured |
| Researchers' cited bills found (gun policy / voting rights) | 98% / 96% | same as A | 98% / 98% | not measured |

B has the same coverage and agreement as A because it is the same list, used differently. D covers
federal bills only: state and city items carry no Congress terms, so D needs model coding for them
anyway (spec §9a, finding 1).

One of the two pass marks set in advance was missed: C was to beat B by at least 5 re-reads, and beat it
by 4. C's advantage over B lies mostly in the record page (category-only items fall from 38% to 5-8%),
not in absorbing Compass changes.

## The designs

- **A.** Items carry Compass topic keys directly (what production holds today, codebook v2).
- **B.** The 56 bill topics of codebook v2 are frozen as subjects; each category keeps an Other box.
- **C.** B plus 72 new subjects that split each Other box (unions, pensions, banking, higher education,
  water and sewers, veterans, traffic, data privacy and so on). Each new subject cites its evidence:
  category-only Congress terms by bill count, and category-only items in the gold sample.
- **D.** The top 1,000 Congress (CRS) subject terms, spec §9a's "vocabulary first".

## Test 1: Compass changes (pre-registered)

Plan and pass marks: `subjects/replay-test-plan-2026-11-30.md`, committed before judging. The subject list
was committed before the cases were collected.

**Cases.** A separate agent, which never saw the subject list, compiled every Compass change the repo
documents: 66 changes and 18 candidate topics. After removing rewordings, retirements, judge-only topics,
duplicates and one topic with no content, 73 cases remained: 23 past new topics, 34 past substantive
rewrites (per topic) and 16 candidate topics.

**Hold-out.** For each past new topic, its own subject was removed from B and C before judging, so the
test asked whether the *other* labels would have caught its items.

**Judging.** Two judges (Opus and Sonnet) judged each case independently: `map` (items findable through
existing labels), `map-broad` (findable, but through labels mostly about other things) or `retag` (items
must be read again). Where they differed, the more costly verdict was kept. They differed on 13 of 73 C
verdicts.

| | n | A re-read | B re-read | C re-read | D re-read |
|---|---|---|---|---|---|
| Past new topics | 23 | 23 | 2 | 1 | 3 |
| Candidate topics | 16 | 16 | 5 | 2 | 1 |
| Substantive rewrites | 34 | 9 | 0 | 0 | 0 |
| All | 73 | 48 | 7 | 3 | 4 |

Pass mark 1 (C re-reads at most 10% of new and candidate cases, and of rewrites): **passed**, 3 of 39 and
0 of 34. Pass mark 2 (C at least 5 fewer re-reads than B): **failed**, 4 fewer.

**What the verdicts show.**
- Of the 34 rewrites, judges found 9 that changed which items a topic covers (for example voting rights
  narrowed to ID and proof of citizenship). Under A, each of those means re-reading items. Under B and C,
  none did, because the subject still contains the topic's items.
- Under B and C, almost every past new topic was `map-broad`: its items sit under wider subjects or an
  Other box. Stance research can use that, since it judges each candidate item against the question. A
  record-page filter for the new topic would be wide until a subject is added for it. Adding one means
  re-reading only the items under the labels it came from.
- C's three re-reads: gender identity in schools (items scatter across civil rights and school labels),
  immigrant benefits (items are tagged by the benefit, not by who is eligible) and short-term rentals
  (spread across zoning, licensing and code enforcement). These are candidates for subjects, not added
  here, because adding them after seeing the test would tune the list to it.

## Test 2: Re-coding the 300-item gold sample

The same 300 items (150 state, 75 council, 75 federal) were coded with the draft list by Haiku and Opus,
75 items per call. The v2 figures are the existing answers in `gold/`.

**Control.** The scorer reproduces the handoff's v2 figures exactly (0.797 overall; 0.867 state, 0.720
council, 0.733 federal; 0.853 by category).

| | v2 Haiku | v2 Opus | Draft Haiku | Draft Opus |
|---|---|---|---|---|
| Category only, all | 115 (38%) | 110 (37%) | 16 (5%) | 24 (8%) |
| Category only, state | 61 of 150 | 63 | 11 | 15 |
| Category only, council | 20 of 75 | 14 | 2 | 4 |
| Category only, federal | 34 of 75 | 33 | 3 | 5 |
| Has a subject or topic | 95 | 95 | 210 | 208 |
| No subject fits | 59 | 63 | 41 | 36 |

| Haiku vs Opus | v2 exact | Draft exact | v2 category | Draft category |
|---|---|---|---|---|
| All | 0.797 | 0.817 | 0.853 | 0.880 |
| State | 0.867 | 0.840 | 0.893 | 0.907 |
| Council | 0.720 | 0.787 | 0.813 | 0.853 |
| Federal | 0.733 | 0.800 | 0.813 | 0.853 |

A list more than twice as long did not lower agreement overall. State items dropped slightly (0.867 to
0.840). Both coders used 55 or 56 of the 72 new subjects.

**One rule changed on purpose.** v2 sends salary ordinances to "no topic fits". The draft list files them
under "Government employees". This accounts for most of the council items that moved out of "none".

## Test 3: Do the subjects find the bills researchers cited?

The source store (`backend/data/source-store/`) holds 3,597 pairs where stance research cited a bill
for a topic. It covers two topics: gun policy (3,173) and voting rights (424). From these, 100 bills per
topic were drawn at random (197 state, 3 federal) and coded by Haiku without being told the topic, once
with v2 and once with the draft list.

| | v2 topic tag | Draft, topic points at its own subject | Draft, voting rights also points at "Running elections" |
|---|---|---|---|
| Gun policy | 98 of 100 | 98 of 100 | 98 of 100 |
| Voting rights | 96 of 100 | 96 of 100 | 98 of 100 |

The new subjects did not pull these bills away from their topics. Two misses are worth recording: H.R. 1
(For the People Act) went to the Governance Other box under the omnibus rule, and a "Firearm Safety
Month" bill went to "no subject fits". So stance research should also pull a politician's items in the
topic's category Other box.

## Limits

- **Agreement is not correctness.** No person checked any answer. Agreement measures consistency between
  two models.
- **Not the production pipeline.** Coders and judges were Claude subagents, not `cliCall.ts`. v2 figures
  came from the CLI in batches of 20; draft figures from subagents in batches of 75. Part of the agreement
  difference may come from that.
- **Judge disagreement was 13 of 73** for C. The conservative verdict was used, so C's figure is the less
  favourable one.
- **Test 3 covers two topics**, both with distinctive subjects, mostly state bills.
- **Leakage.** Some new subjects' "not this" notes name current topics. Judges were told to ignore
  held-out names, but they had read them.
- **Not run:** a person filtering a record page (needs a human), and how many candidate items stance
  research would get per politician per topic (needs production).

## Cost of moving to C

- **State and council items already tagged** (about 66,000 and 447): items with a topic keep it as their
  subject. Only category-only items are re-read, against their own category's subjects. From the sample,
  that is about 40% of state and 27% of council items: roughly 27,000 items.
- **The paused queue** (158,168): coded with the draft list instead of v2. Same number of calls. The
  codebook is about 50% longer, and it is read from cache.
- **Federal**: no model. The 122 Congress terms already proposed for topics carry over. The 532 terms
  proposed for a category alone are remapped to subjects in `record_subject_map`.
- **Each later Compass change**: a mapping edit. Re-reading happens only when a new subject is added, and
  only for the items under the labels it splits.

## Decisions (ruling 2026-11-30, Chris Andrews)

1. **Adopt C**, with stance research pulling candidates by subject and by category Other box, and judging
   them at research time against the topic version. Recorded in the design spec §9b.
2. **Salary ordinances are "Government employees"** (`government-workforce`).
3. **Add subjects now** for the uncovered cases. Two were added: `immigrant-benefits` and
   `short-term-rentals`. Gender identity in schools was already a subject (`education-gender-identity`);
   it failed only because the test held out each past topic's own subject. The approved list is
   `subjects/subject-list.json` (v1, 130 subjects); the draft evaluated here is kept unchanged.

Still to do before the full run: test 3's burden check in production, and a short human check of
record-page filters (ten politician-subject pairs, yes or no per item).
