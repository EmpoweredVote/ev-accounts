# Handoff: how should legislative items be tagged so tags survive Compass changes?

**Date:** 2026-11-30. **Repo:** `ev-accounts`. **Worktree with the work so far:**
`/Users/chrisandrews/Documents/GitHub/ev-accounts/.claude/worktrees/record-topic-tags-dff16f`
(branch `feat/record-topics-spot-check`, PR #1661 open, not merged).

## If you are running in the cloud

You cannot reach the operator's Mac, the production database, or the local `memory/` folder the "Useful files"
section mentions. That is fine: this is a design conversation, and every measurement you need is in this
document. Read the repo files it names (the spec, the codebook, `backend/src/lib/recordTopics/`, the root and
`backend/migrations/CLAUDE.md`). Do not try to run tagging scripts; they need the local Claude CLI login.

## What the next session is for

A **design conversation, not a build.** The operator is not convinced by either the "broad subject" or the "narrow
Compass question" approach, or by the two-layer mix of them. They want to think about flexibility, robustness and
the long term before any more tagging runs. Explore the options with them; do not start a run or write a migration.

The operator's own framing (2026-11-30):
- Tags must serve **the Essentials record page** (filter a politician's bills, votes and council items by topic)
  **and stance research** (it would help if relevant bills were already tagged when researching a politician on a
  Compass topic).
- **Compass topics change every season**: added, split, narrowed, reworded. Tags tied directly to topics go stale,
  and re-tagging everything each time is not acceptable.
- They suspect that **state, county and city items need topics that federal ones do not** (measured true, below).
- They worry that **Compass topics are narrower than bill subjects**: a bill about "healthcare access" in general may
  not bear on the narrow Compass question (measured true, below).

## Required scope: every level of government

The design must cover **federal, state, county and city** items, not federal first with the rest later. For each
level, say how items get tagged, what vocabulary or source is used, and what happens when a topic changes.

- **Federal** bills carry Congress (CRS) subject terms.
- **State** bills come from LegiScan; only 27% carry subjects, so most state bills have only a title and summary.
- **City** items: only Bloomington's 447 council items are in the database and tagged today. More cities are
  coming, and their items carry no subject vocabulary at all.
- **County** items: none are tagged yet. The LA County Board of Supervisors exists as a body
  (`legislative_committees`), so county agendas are likely next.
- **Topics differ by level.** Some Compass topics are asked only at some levels: local-only topics, school-board
  topics, judicial topics. This is recorded per (topic, level) in `inform.compass_topic_roles`, with the
  `applies_*` columns and `evidence_basis` (`CA_0302`; see the root `CLAUDE.md`, "Scope decides the evidence"). The
  tagging design should use that table, not a second copy of it.

## Where things stand (all measured; do not re-derive)

- **Design spec:** `docs/superpowers/specs/2026-11-29-record-topic-tags-design.md`. §7 records the rulings, §9a
  (added 2026-11-30) the "vocabulary first" proposal that this session doubts.
- **Production:** `essentials.bill_record_class` / `bill_topic_tags` hold tags for about 240k items:
  - federal: about 174k bills, from the CRS policy-area map only (34 rows in `essentials.record_subject_map`; 26
    lead to a category, 2 to `taxes`, the rest to none or ceremonial). So **federal bills almost never carry a
    Compass topic today**;
  - state: about 52.8k tagged by Haiku 5.5 and 13.6k by Sonnet 5.5, directly with Compass topic keys under
    codebook v1;
  - city council: all 447 Bloomington items, tagged by Sonnet.
  - 158,168 bills are still queued, and the run is **paused**.
- **Codebook:** `backend/data/record-topics/codebook.json`, v2 (`2026-11-30-v2`, 17 rules). Each topic's
  `include` text is written as a subject, which is broader than the Compass question it stands for.
- **Agreement figures** (300-bill gold sample, `backend/data/record-topics/gold/`). These measure agreement with
  Opus, not correctness: the human gold check was waived, and run-to-run noise is about 0.79.

  | | All | State | Council | Federal |
  |---|---|---|---|---|
  | Topic level, Haiku v2 vs Opus v2 (exact) | 0.797 | 0.867 | 0.720 | 0.733 |
  | Category level | 0.853 | 0.893 | 0.813 | 0.813 |
- **Cost:** about 80% of each call is the model's own output, mostly hidden reasoning. The codebook is about 3%,
  because it is read from cache. `--effort low` cut output by 24% on one 20-bill batch, with the same answers.
- **Congress (CRS) subject terms:** 4,437 distinct terms. The top 1,000 cover 92% of uses. Opus proposed a
  mapping for each of the top 1,000
  (`backend/data/record-topics/crs-subject-map/proposals-2026-11-30.json`):
  - 122 lead to a topic (24 topics); 532 to a category only; 320 to nothing; 26 to ceremonial;
  - the 122 topic terms would give 55,161 federal bills a topic.

  A review page holds 298 of these terms: https://claude.ai/artifact/MThta7j2Gxn7Pb8St7j76B. Nobody has reviewed
  any yet; it is **on hold** until this design is settled.
- **Two findings that motivate this session:**
  1. **32 of 56 bill topics have no Congress term mapped to them.** Some are just outside the top 1,000 (AI
     regulation, cannabis, minimum wage). Others are local and absent from CRS: residential zoning, city
     sanitation, growth and development, the school-board topics. Residential zoning was the most common topic on
     city sample bills.
  2. **Compass topics are questions.** For example, `healthcare` asks "What role should government play in
     healthcare access?", and `taxes` asks "How should government balance what it collects in taxes against what it
     spends…". Question text is in `inform.compass_topics.question_text`. A bill can share the subject without a
     vote on it saying anything about the question.
- **LegiScan subjects:** only 27% of state bills in the database carry them. Nine states have none, and Indiana's
  current sessions have none. There are about 100k distinct names, each state with its own vocabulary.

## Ideas on the table (none chosen)

1. **Vocabulary first** (spec §9a): tag each bill once with stable subject terms, then map terms to topics. This
   fails for local topics (finding 1) and over-claims for narrow ones (finding 2).
2. **Two layers:**
   - A, a stable subject area: the 10 Compass categories. Today's tags already roll up to these.
   - B, "a vote on this bill speaks to Compass question X": seasonal, judged by a model against the question text,
     and re-checked only within the affected category and level when a topic changes.

   The operator is unsure about this split.
3. **Not explored yet**, and worth raising:
   - Store a **free-text or structured description** of what each bill does (actors, action, policy lever), and
     derive topic links from it cheaply when topics change, instead of re-reading bills.
   - Tag **at research time**: stance research pulls candidate bills by category and keywords, and links to a topic
     are made and reviewed per politician, then cached against a topic revision.
   - Version links against **`compass_topic_revisions`** (seasons pin revisions, so a link records which wording it
     was judged against). That makes "stale after a rewording" detectable, not silent.
   - Treat the record page and stance research as different consumers. The record page may only need categories;
     stance research may need precise links.

## Constraints and rulings that still bind

- **Model work runs on the Claude subscription through the local CLI** (`backend/src/lib/recordTopics/cliCall.ts`),
  **never the API**. The child process must not see `ANTHROPIC_API_KEY`. Use the main login, not the `claude-ev`
  config.
- **Federal bills are never model-coded** (ruling 2026-11-29). Option 2 would conflict with this unless it is
  relaxed.
- No party data anywhere in the pipeline. A topic tag says what a bill is about, never what a politician thinks:
  it must not feed Compass chairs directly (spec §10, risk 3).
- Repo rules in `CLAUDE.md`: commit with an explicit pathspec; never run unfiltered aggregates on big production
  tables; migrations take their number from the allocator (`npm run steward --prefix backend -- slot CA …`,
  author Chris Andrews → `CA_`).
- Report to the operator in short, plain English. They are a smart non-developer.

## Suggested skills

- `superpowers:brainstorming`: this is open design work; use it before proposing a structure.
- `grill-with-docs`: stress-test the chosen design against the spec and the Compass season model
  (`docs/adr/0006*` and season notes).
- `cto`: if the choice has long-term cost or architecture weight worth a recorded decision.
- Only once a direction is chosen: `superpowers:writing-plans`, then update spec §9a.

## Useful files

- Pipeline: `backend/src/lib/recordTopics/` (`job.ts`, `codebook.ts`, `subjectMap.ts`, `cliCall.ts`).
- Scripts: `backend/scripts/record-topics/`:
  - `recode-gold-sample.ts`, `score-gold.ts`, `spot-check-model-tags.ts`: measuring;
  - `propose-crs-subject-map.ts`: the term proposals;
  - `run.ts`, `run-until.sh`: running.
- Migration that created the tables: `backend/migrations/CA_0440_record_topic_tags.sql`.
- Memory notes on Compass seasons and topics: `memory/MEMORY.md` → "Compass topic notes", "Season 2 pre-stage
  blockers", "Season 3 rulebook rulings".
