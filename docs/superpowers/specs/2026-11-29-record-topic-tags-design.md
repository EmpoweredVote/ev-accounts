# Topic tags for the legislative record — design

Status: **DRAFT, awaiting approval.** Nothing here has been written to the database.
Date: 2026-11-29. Consumer: Essentials `/politician/:id/record` (essentials PR #269).

## 1. What we found (measured 2026-11-29)

| Thing | Fact |
|---|---|
| Bills | `essentials.legislative_bills`, ~385k rows (395 MB). By sample: ~215k `source='legiscan'` (31 states, two sessions each), ~178k `source='congress'`, ~600 `source='onboard'` (Bloomington). |
| `topic_tags` | A real `text[]` column on `legislative_bills`. **Only the federal loader fills it**, with raw CRS labels (policy area first, then up to 9 legislative subjects, `billStatus.ts:139-162`). LegiScan and Bloomington bills: always NULL. |
| What the API returns | `/bills` returns the column as-is (raw CRS text for federal bills, null for state). `/votes`, `/council-record`, `/council-sponsorships` have **no `topic_tags` field at all**. All three already join `legislative_bills`. |
| Votes | `legislative_votes` ~11.6M rows (5.2 GB). Votes carry `bill_id`, so a vote can inherit its bill's tags with no per-vote storage. |
| Federal subjects | 99.7% of federal bills carry CRS tags. 34 distinct policy areas (a closed list). ~2,600 distinct labels in a 5% sample (several thousand in all). |
| LegiScan subjects | The loader **drops** `subjects`. Across the 945k bills in our local LegiScan cache, 57% have subjects; **~100,000 distinct subject names**; the top 1,000 cover only 54% of uses. Each state has its own vocabulary. |
| By state | **Nine states have no LegiScan subjects in any cached session: MA, PA, CA, GA, SC, MO, FL, WI, OR.** Full coverage: TN, TX, HI, MS, UT, MN. Partial (10–92%): VA, MI, MD, KY, AZ, NC, WA, ME, OH, KS, CO, NV, SD, ND. |
| Indiana | **Indiana's 2025 and 2026 sessions (the ones in the database) have no LegiScan subjects at all.** Older Indiana sessions do. So a subjects-only design gives Matt Pierce nothing. |
| Bloomington | The city feed has no subject field. Titles are long and descriptive ("TO AMEND TITLE 20 (UNIFIED DEVELOPMENT ORDINANCE)…", "ESTABLISHING 2023 CIVIL CITY BUDGET"). |
| Compass | 60 promoted topics (`inform.compass_topics_promoted`), 10 categories (`inform.compass_categories`), many-to-many through `inform.compass_topic_categories`. |
| Archived LegiScan data | Every dataset ZIP we imported is kept in the private Storage bucket `legiscan-datasets`. State subjects can be backfilled from our own copies, **with zero LegiScan API calls**. |

Two conclusions drive the design:

1. **Source subjects alone cannot do the job.** They are good for federal bills, patchy for states, and absent for
   Indiana's current sessions and for councils. Something has to read the bill's own title and description.
2. **Hand-mapping vocabularies does not scale for states** (100k names). It does for federal (34 policy areas plus a
   few thousand stable CRS terms).

## 2. The approach in one paragraph

Keep what the sources say, untouched, in one table. Decide each bill's Compass topics in a second table, and record
**how** each tag was decided (a reviewed subject mapping, an AI model reading the title, or a person) and how sure
it is. Federal bills get their tags from a reviewed mapping of CRS terms. State and council bills get theirs from an
AI model that reads the title, the description and any source subjects. The API reads only the second table. Votes
inherit their bill's tags at read time.

## 3. Data model (all in `essentials`, RLS on in the same file)

**3a. `bill_source_subjects`** — what the source said, verbatim.
`bill_id` → `legislative_bills.id`, `source` (`legiscan` | `crs_policy_area` | `crs_subject`), `subject` text.
Primary key `(bill_id, source, subject)`; index `(source, subject)` so a changed mapping can find its bills.
Rows are replaced per bill when the source changes. ~2M rows estimated (~1.4M federal, ~0.4M state).

**3b. `record_subject_map`** — the curated vocabulary mapping (federal first; state later if useful).
`source`, `subject`, `target_kind` (`topic` | `category` | `none` | `ceremonial`), `topic_id`, `category_id`,
`method` (`manual` | `model`), `status` (`proposed` | `confirmed` | `rejected`), `model`, `reviewed_by`,
`reviewed_at`, `note`. One subject may map to several topics (one row each). A subject with no row is **unmapped**;
a view `record_subjects_unmapped` lists them ordered by how many bills carry them, so the biggest gaps come first.
Only `confirmed` rows, or `proposed` model rows that passed the quality gate (§7), produce tags.

**3c. `bill_record_class`** — one row per bill that has been classified.
`bill_id` (PK), `ceremonial` boolean, `method`, `model`, `prompt_version`, `input_hash`, `classified_at`.
This is what separates "classified, no topics" (show nothing) from "never classified" (null). A `status` column
(`published` | `held`) keeps model work invisible until the gold check passes: a held class reads as null, never as
`[]`, so an unverified "no topics" is never shown. `input_hash` covers
title + description + source subjects + prompt version + the Compass topic list, so a re-run touches only bills
whose inputs changed. That makes every run idempotent and resumable.

**3d. `bill_topic_tags`** — the derived answer the API serves.
`bill_id`, `topic_id` or `category_id` (exactly one), `method` (`subject_map` | `model` | `manual`), `confidence`,
`basis` (the subject or prompt version that produced it), `status` (`published` | `held` | `suppressed`).
Primary key on `(bill_id, coalesce(topic_id, category_id))`; index on `topic_id` for a future "all bills on topic X".
A re-derivation replaces a bill's `subject_map` and `model` rows; **it never touches `manual` rows**, and a manual
`suppressed` row blocks that tag for good. ~0.5M rows estimated.

**Why tables and not a jsonb column on `legislative_bills`.** A jsonb (or the existing `text[]`) is simpler to read,
but: (1) writing it means updating every one of 385k bill rows, which rewrites the 395 MB table and spends the daily
Disk IO budget (ev-cto 0038); the new tables are small and written once; (2) a column holds one answer with no
record of where it came from, so a bad mapping cannot be found and undone across thousands of bills; (3) "which
bills carry topic X" needs an index on the tag, which a jsonb column cannot give cheaply. The cost is one extra
indexed join at read time, which is small (§6).

**What happens to the existing `legislative_bills.topic_tags`.** Its federal contents are copied into
`bill_source_subjects` (policy-area labels recognised against the closed list of 34). The API stops reading it. The
federal job keeps writing it until a later migration drops it, so nothing breaks in between. No values are
overwritten, so the "record the old value" rule is met by the copy itself.

## 4. Where each source fits

| Source | Tags come from | Notes |
|---|---|---|
| Federal (congress.gov / BILLSTATUS) | `record_subject_map`: 34 policy areas hand-mapped to categories (and to a topic where one fits cleanly, e.g. Taxation → `taxes`, Immigration → category plus `border-security`/`deportation` only by subject); CRS subjects model-proposed, reviewed by volume. | Deterministic, auditable, cheap. Model fallback for the 0.3% with no CRS tags. |
| State (LegiScan) | AI model on title + description + LegiScan subjects when present. | Needed because Indiana's current sessions and 43% of state bills have no subjects. Subjects are stored and used as model input, not hand-mapped (100k names). |
| Council (Bloomington, `onboard`) | AI model on title + synopsis. | ~600 items, so a full human review of the first pass is affordable. |

The model only ever sees the bill text fields and subjects. It is never given sponsor names, parties, or votes.

## 5. Ceremonial resolutions

A bill is ceremonial when it only recognizes, honors, congratulates, commemorates or memorializes (an awareness
week, a championship team, a person's death). It gets **no topics** and is stored as `ceremonial = true`.
Decided in this order: CRS policy area `Commemorations` / subject `Congressional tributes`; LegiScan subjects
starting `RESOLUTIONS, _…Honors/Congratulated/Recognized`; otherwise the model's ceremonial flag. A plain title
rule would be wrong both ways: "Res 21-24, to urge Congress to pass the PRO Act" is a resolution but substantive
(labor), and "Recognizing women's heart health research…" is ceremonial although it names a health subject.

## 6. API contract (unchanged for the frontend)

Each item in all four responses gets `topic_tags`:
- `null` — not classified yet (frontend shows no topics);
- `[]` — classified, ceremonial or no Compass topic applies;
- otherwise an array of **Compass topic ids** (uuid strings), plus **category titles** where only a category fits.
  Category titles are resolved from `category_id` at read time, so a rename cannot break them.

Raw source subjects are **not** returned. Returning them would put thousands of free-text chips under "Other
topics". No frontend change is needed. `/votes` and the two council routes gain the field; `/bills` changes its source.

Read cost: one `LEFT JOIN LATERAL` per item on `bill_topic_tags` by primary key. A page is at most 250 bills or 100
votes, so ≤ 250 index probes on a ~0.5M-row table: single-digit milliseconds. No change to the 11.6M-row votes
table and no new index on it.

## 7. Quality gate (before anything is shown)

Approved 2026-11-29 with one change: the human check must be easy to do. So it runs on an **a priori codebook**.

**The codebook** (`backend/data/record-topics/codebook.json`, versioned, its hash is part of `input_hash`) is
written and approved **before** any bill is coded. One entry per Compass topic, grouped under its category:
the topic's name, a one-line definition of what a bill must do to belong, typical examples, and "does not
include" notes for the near misses (e.g. `housing` vs `rent-regulation` vs `residential-zoning`). It also holds
the ceremonial rule and the rule for "category only, no topic fits". The **same codebook is the model's prompt**,
so the model and the person code against the same written rules.

**The reviewer packet.** For each sampled bill the reviewer sees:
- the bill's number, place and title;
- a **short plain summary** — the source's own description where one exists (CRS summary, LegiScan description,
  council synopsis); otherwise a neutral two-sentence summary written by a model that is told not to name topics;
- the **codebook as a checklist**: every topic under its category, each with its one-line definition, plus
  "Ceremonial" and "No Compass topic fits".

The reviewer ticks boxes. They never see the model's tags, and the list is never pre-ticked or shortened by the
model, because a shortlist from the model would steer the answer. The packet is a private review page (one bill per
screen, saved as they go), so no spreadsheet work is needed.

- A **blind gold set**: ~300 bills (state, federal, council, including ceremonial ones) coded this way.
- The model's tags publish only if precision on the gold set is ≥ 90% (an agreed number, set before the run).
  Below that, its tags stay `held` and we change the prompt or the model, then re-run the gold check.

**Outcome, 2026-11-29 (ruling, Chris Andrews): the human gold check was waived.** Coding 300 bills by hand took too
long, and the operator judged the model's tags more accurate than a rushed human pass. Model tags publish directly
(`RECORD_TOPICS_MODEL_PUBLISH=1`). What was measured instead:
- 5 bills were coded by hand before the waiver. Opus 5.5 matched 4 (it tagged a military-honoree licence-plate fee
  bill as national security); Sonnet 5.5 matched all 5.
- Sonnet 5.5 re-coded the same 300 bills with the same inputs (title, summary, source subjects). Scored against Opus
  5.5: precision 0.893, recall 0.814, exact match 0.780. Of 66 disagreements, 31 were Opus adding a tag Sonnet left
  out, mostly a stretch (e.g. a memorial bill under Environment); 34 were different readings; 1 the other way.
- **Ruling: the production model is `claude-sonnet-5-5`**, chosen on cost after that comparison. Expect slightly
  fewer secondary topics per bill than Opus would give.
- Files: `backend/data/record-topics/gold/` (sample, both models' answers); tools `draw-gold-sample.ts`,
  `recode-gold-sample.ts`, `score-gold.ts`. A later human check can still be scored with `score-gold.ts`.
- **Ruling, same day: the model runs on the Claude subscription, never the API.** Model coding runs on a machine
  logged in to Claude Code (`RECORD_TOPICS_CALLER=cli`, `src/lib/recordTopics/cliCall.ts`), 20 bills per CLI call.
  The Render run sets `RECORD_TOPICS_MAX_MODEL_CALLS=0` and does the federal subject map only. Batching was measured
  on the same 300 bills: batched vs one-at-a-time CLI agree exactly on 89% of bills (precision 0.938), while two
  one-at-a-time runs (API vs CLI) agree on 79%, so batching moves answers less than a re-run does.
- **Ruling, same evening: the rest of the run uses `claude-haiku-5-5`**, on the main Claude login. Haiku re-coded
  the 300 bills (batched CLI): exact agreement with Sonnet 83% overall and 87% on state bills (almost all of the
  queue), with Opus 73% / 81%; on the 5 hand-coded bills 4 of 5, the same miss as Opus. Its differences are mostly
  one fewer secondary tag. The 13,591 bills already coded keep their Sonnet tags (`bill_record_class.model`).
- ~~**Federal bills are never model-coded.**~~ **Superseded 2026-12-01** (next bullet). They took tags from the CRS
  subject map only; one whose subjects mapped to nothing stayed unclassified.
- **Ruling 2026-12-01 (Chris Andrews): federal bills are coded by Haiku, like state bills**, reading the title and
  CRS summary only (the CRS terms are left out of the prompt and the input hash, `modelInput` in `codebook.ts`).
  A bill-level test (`backend/data/record-topics/subjects/checks/2026-12-federal-map/test.md`) found the Opus CRS
  term map right on about 50% of its subject tags and Haiku reading the bill right on 94%, with the same recall.
  CRS attaches a term whenever any provision touches it, so fixing terms one by one reached only 49-54%. The run calls
  the plain `claude` CLI; the code names no login. (On Chris Andrews' own machine the federal backfill sets
  `CLAUDE_CONFIG_DIR=~/.claude-ev` to use his `claude-ev` login; that setting exists only there.) The Render run (no model) leaves federal
  bills queued for it. `record_subject_map` is no longer read for federal subjects (topics mode only).
- Federal mappings: review the top ~300 CRS terms by bill count by hand; check a random sample of the rest.
- Every run prints counts per method, per state and per status, so a run that tagged nothing is visible.

## 8. Backfill and freshness

**Backfill (one time, resumable, idempotent):**
1. Federal: copy `topic_tags` into `bill_source_subjects`, reading `legislative_bills` in primary-key batches off-peak.
2. State: read the archived ZIPs from Storage, write subjects for the bills we hold. No LegiScan API calls.
3. Seed `record_subject_map` with the 34 policy areas (in the migration) and model proposals for CRS subjects.
4. Classify state and council bills with the model through the Batch API, in batches keyed by `input_hash`.
5. Derive `bill_topic_tags`; run the gold check; flip to `published`.

**Freshness (weekly, rides the existing jobs):**
- `legiscan` and `federal-bills` store source subjects for new and changed bills (they already parse those files).
- A new job **`record-topics`** runs after them in the same `ev-jobs-legiscan` chain, and after `local-record`: it
  classifies bills with no `bill_record_class` row or a changed `input_hash`, maps any new CRS terms, and re-derives
  tags for the bills touched. Loaders never call the model, so a model outage cannot break a data load.
- A new Compass topic changes the topic-list part of `input_hash`, so the next run re-classifies everything once
  (a known recurring cost per season).
- Schedule changes go through an ev-infra PR (render.yaml). The model API key must be set on the jobs service.

## 9. Mapping governance

- Federal vocabulary: a person (Chris Andrews, or a delegate) confirms mappings through a review script that exports
  the unmapped and proposed terms as CSV by bill count and imports decisions with `reviewed_by`.
- Bill-level fixes: a `manual` row in `bill_topic_tags` adds or suppresses one tag on one bill and is never
  overwritten.
- The `record_subjects_unmapped` view and the job's run summary are where gaps surface.

### 9a. Vocabulary first, so a Compass change does not re-tag bills (proposal, 2026-11-30; superseded by §9b)

Compass topics are added, split and reworded every season. A bill tagged directly with topic keys has to go back to
a model whenever they move. So tags are decided in two layers:

1. **A bill carries stable subject terms.** Federal bills already do: CRS legislative subjects, maintained by the
   Library of Congress (4,437 distinct terms; the top 500 cover 80% of uses, the top 1,000 cover 92%).
2. **`record_subject_map` maps each term to Compass topics or categories.** A topic change is an edit to this
   table (hundreds of rows), after which the bills carrying the edited terms are queued and re-derived with no
   model call (`deriveFromSubjects`, digest in `input_hash`).

A term maps to a topic only when nearly every bill carrying it is about that topic. A bill carries up to ten
terms and most are incidental ("Congressional oversight", "Appropriations"), so a loose mapping on a common term
mis-tags thousands of bills. Broad terms map to a category's Other box or to nothing.

Federal first: `scripts/record-topics/propose-crs-subject-map.ts` has Opus propose a mapping for each of the top
1,000 terms, with example titles; a person confirms them by volume (§9). Open question for state and council
bills: the model could tag them with CRS terms instead of topic keys, which would put them on the same footing.
That is one more full re-tag, and the last one a topic change would need.

### 9b. Decision: items carry subjects; Compass topics point at subjects (ruling 2026-11-30, Chris Andrews)

Evaluation: `2026-11-30-record-tagging-evaluation.md`. Subject list:
`backend/data/record-topics/subjects/subject-list.json` (v1, 130 subjects, coding rules and rulings inside).

- **Items carry subjects, not Compass topic keys.** The list is our own, covers every level (federal, state,
  county, city, school board) and only ever grows: a subject is never split, merged, narrowed or widened.
  It starts from the 56 bill topics of codebook v2 (carried over unchanged, so existing tags keep their
  meaning) plus 74 subjects that split each category's Other box.
- **Compass topics point at subjects** through a mapping table, one row per (topic, subject). A Compass
  change is a mapping edit. Which topics a level shows comes from `compass_topic_roles` at read time.
- **The record page filters by subject, grouped by category.**
- **Stance research** pulls a politician's items carrying any subject the topic points at, and judges each
  against the question text at research time. The category Other box is added only on request: check 1
  (2026-11-30) found it made candidate lists about 15 times too long, because every topic in a category shares
  it. To keep whole-area bills findable, the omnibus coding rule also tags the subjects a summary names. The link
  records the topic version it was judged against (ADR 0006), so only a substantive revision makes it stale.
- **Federal:** ~~Congress terms map to subjects in `record_subject_map`; still no bulk model coding.~~ Superseded
  2026-12-01: federal bills are model-coded from title and summary (§8 rulings).
- **Salary ordinances** are `government-workforce`, not "no subject fits".
- **Moving over:** items with a v2 topic keep it as their subject; only category-only items are re-read
  (about 27,000); the paused queue resumes on the subject list.

This replaces §9a's open question: state and council items are coded with our subjects, not CRS terms.

## 10. Risks

1. **Model precision.** Mitigated by the gold gate and `held` status. A wrong tag is a claim on a public page.
2. **One bad mapping tags thousands of bills.** Mitigated by review by volume and by `basis`, which finds them all.
3. **A topic tag says what a bill is about, not what the politician thinks.** It must never feed Compass chairs or
   stance research as evidence. Ruling 2026-11-30: stance research may use tags to FIND candidate items;
   the researcher reads and cites the item itself. Stated in the table comments.
4. **Disk IO.** Backfill reads `legislative_bills` once in batches; no whole-table writes; check
   `pg_stat_statements` after the first run.
5. **Cost.** About 216k bill classifications for the backfill (~15M input and ~5M output tokens, rough). Priced
   before running and shown for approval. Weekly runs are small (new and changed bills only).
6. **Pagination.** `/votes` returns 50–100 rows a page, so a topic filter on the page filters only what is loaded.
   That is a frontend question; a server-side `?topic=` filter is an easy later addition on this design.
7. **Antipartisan.** No party field is read, stored or sent anywhere in this pipeline.

## 11. Build order after approval

0. Codebook drafted and approved (§7) — before any bill is coded.
1. Migration: the four tables, view, RLS, grants, post-verify; seed the 34 policy-area mappings.
2. Loader changes: `legiscan` importer and `federal-bills` write `bill_source_subjects`.
3. `record-topics` job + classifier + review script; tests.
4. API: the lateral join in all four routes; tests.
5. Backfill + gold check; apply; verify on Matt Pierce, Karen Bass and Isabel Piedmont-Smith.
6. ev-infra PR for the job schedule.
