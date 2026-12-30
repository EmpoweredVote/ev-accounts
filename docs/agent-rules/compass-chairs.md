# Compass chairs are five distinct stances, not a polarity rating

Moved verbatim from the root `CLAUDE.md` on 2026-12-01 to cut the tokens every session starts with. The root file keeps a one-line headline for each rule and links here; **this page is the full text and the evidence.** Edit rules here, and keep the headline in `CLAUDE.md` in step.


**To seat a politician in a chair you need evidence describing THAT chair, with sources.** The five
options are five distinct stances along a spectrum; the chair is a voter-facing claim about what
this person holds, not a rating of how strongly they lean.

- Evidence that establishes only the **direction** (pro/anti) under-determines *which* of the two or
  three chairs on that side applies. Seating anyway is an unevidenced claim — the same defect class
  as a composed citation, expressed as a number.
- A bill citation proves direction. It does **not** automatically prove magnitude: "supports
  progressive taxation to fund public services" cannot distinguish *significantly raise taxes on the
  wealthy* (1) from *moderately raise* (2).
- ⚠ **"The least extreme option the reasoning supports" is a TIEBREAKER, not evidence.** Reaching
  for it is the signal that the row is not yet evidenced.
- The honest alternative to a guessed chair is a **blank spoke**. A blank spoke is correct.
- **Never assume polarity.** Read each ladder from `inform.compass_stances`. The corpus convention is
  chair 1 = maximum government action, but **AI Oversight and Tariffs run the other way**, and
  Residential Zoning, Growth and Development Pace and Government Deference are off-axis entirely
  (the deregulatory and the progressive position sit at the same end). See
  [`.planning/todos/2026-08-12-ladder-orientation-and-consumers.md`](../../.planning/todos/2026-08-12-ladder-orientation-and-consumers.md).
- A re-sourcing pass that cites **sponsorship** must refuse any row at the anti pole — the new
  citation would contradict the displayed position.

**Gate:** `node backend/scripts/audit-chair-evidence.mjs --check <rollback.json>` fails if any row it lists
carries reasoning that names no instrument, act or vote. Run it before committing any migration that
sets a chair.

### Pre-staging research into a DRAFT season (`--season`)

Every stance-research step takes `--season open|draft|<uuid>` (default `open`, unchanged): bundle
(`build-stance-topic-bundle.ts`), `code-stance-batch.ts`, `queue-coded-batch.ts`,
`verify-stance-research.ts`, `export-written-ledger.ts`, and `gold-desk/build_batch.py`. Pass the SAME
value to each step: a non-open bundle writes `<dir>/season.json`, and a step run against another
season exits 2. A **closed** season is always refused.
- The draft ladder is the draft season's pin, served as ADR 0006 will serve it once it opens — so an
  `approved`, not-yet-published revision counts (`servedRevisionLateral(..., {includeApprovedWhen})`).
  The open season's served text still means published/superseded only.
- Writes carry the draft season's id (`UPSERT_*_IN_SEASON_SQL`, evidence via `accumulateEvidence(..., {seasonId})`).
  A review-queue row whose `season_id` is a draft season approves into THAT season (`resolveResearchReview`).
- 🔴 **Voters must not see it.** Every reader of `politician_answers` / `politician_context` /
  `politician_context_evidence` excludes draft (`SEASON_IS_PUBLISHED`) or declares `@draft-reads: ADMIN-ONLY`;
  `draftSeasonWrites.test.ts` scans for a new unguarded one. A draft run does not stamp
  `last_stances_researched_at`.

### A blank is `value = 0`, and `-- @zero-scope:` records who counts it

When a ladder changes so that no rung states what a politician holds, the answer is **blanked**
rather than guessed or deleted: the row stays, carrying `value = 0`. Season 1 keeps the old rung as
history; the new season shows a blank spoke. (Ruling 2026-09-02: *"If there is nowhere for them to
go, they can be blanked. We will remember the difference between seasons 1 and 2."*)

So **every read of `politician_answers.value` has to decide what a 0 means to it**, and the two
right answers point opposite ways:

- **Anything that displays or averages a position must exclude it.** A 0 is not rung 0. Left in, it
  scores as maximum disagreement in `compareWithPoliticians`, opens a bar no ladder text can label
  in the stats distribution, and makes `has_stance` true with nothing to name.
- **Anything asking whether research HAPPENED must keep it.** Blanking says the ladder moved out
  from under a position, not that the reading was undone — the coverage rollups would otherwise
  report a loss no editor caused.

A site that keeps blanks says so in the query, in the same shape as `-- @season-scope:`:

```sql
-- @zero-scope: counts-blanks — coverage is "ever researched", and the research happened.
```

**⚠ Unlike `@season-scope`, this marker is NOT enforced by a gate.** It is documentation, and
`grep -rn "@zero-scope" backend/src` is how you find every site that has been judged. A read with no
marker has not necessarily been thought about — check it before trusting it.

**Guard placement is the part that goes wrong.** Put the filter OUTSIDE the newest-season collapse,
never inside it. Inside, a blank in the newest season is skipped and the query silently falls back
to an older season's rung — serving a position the politician no longer holds, against a ladder it
was never an answer to. That is the same failure the season collapse exists to prevent, one layer
down, and it is what the tests in `compassService.test.ts` pin.

### Rewording a chair that already holds seated politicians (ruling 2026-08-28, Chris Andrews)

- A **clarifying** rewording — same position, clearer words — keeps existing seats. Nothing re-audits.
- A **material** rewrite — a double-barrel split, a narrowed or widened claim — means the seats' evidence
  was gathered against a sentence that no longer exists. Those rows need a **re-audit against the new
  wording** (`audit-chair-evidence.mjs` is the tool), not a silent text update. State the seated-row
  count in the proposal's rationale so the reviewer prices the re-audit before approving.
- Seasons carry the mechanics: a season's pin never moves once open, so Season 1 rows keep asserting
  exactly the wording they were evidenced against. The re-audit question is about what carries forward
  into the NEXT season's research, not about rewriting history.

### Scope decides the evidence, not whether a position exists (ruling 2026-10-06, Chris Andrews, option B)

This replaces the 2026-08-28 ruling "Scope is a per-rung question, not a per-topic one", which said a
chair evidenced only by opinion at a level is "the exact shape the evidence standard refuses". The
operator's reason: *"I would want to know whether my local mayor thinks the 2020 election was stolen or
her position on abortion, even if she can't change the laws on that."* Memo:
`.planning/todos/2026-10-06-positions-without-a-lever.md` (workspace root).

- **Which topics a level is ASKED** — every topic, at federal, state and local, unless there is a good
  reason not to. Named exclusions: judges keep the judicial topics only and judicial topics stay
  judge-only; **school boards keep the school topics only** (the 2026-09-24 rung-by-rung school ruling
  stands, for now); local-only topics ("your community") are not asked of federal or state officials
  until their question text reads at every level. Recorded in `compass_topic_roles` (CA_0302). "Local" says where
  evidence is expected, not who is placed (ruling 2026-12-22, `process.local-topics-place-everyone`): once the draft
  question reads at every level, list the topic in `DRAFT_EXTRA_LEVELS` and place everyone in the draft season.
- **What evidence can seat a chair** — still a per-rung question. **A record needs a lever**: a rung no
  officeholder at this level can act on cannot be evidenced at this level by a record. **The person's
  own words can** (codebook V2 "No-lever level"). `compass_topic_roles.evidence_basis` marks a
  (topic, level) `own-words` when no rung has a lever there.
- **Before adding a topic or a level**, still read every rung and ask whether an officeholder there
  holds a lever on it. The answer now sets the evidence basis, not whether the level is asked.
- **Voters see no label** — they see the sources (the evidence chain). An own-words chair is compared
  with the voter's view like any other chair.
- 🔴 **An own-words chair is a separate reliability stratum.** A certification measured on `record` rows
  never covers it; own-words rows go to review until that stratum has its own blind gold. **Passed for
  `voting-rights`** (Season 3, 2026-10-31: blind check run 4, 35 of 35 against a pre-set 34; `.claude/skills/
  season-topic-prep/RULINGS.md` "Own-words seats: the hold ends after a blind check"), and for **`gun-policy`**
  (Season 3, 2026-11-04: blind check run 1, 24 of 24 against a pre-set 23), and for the topics listed in
  `stage5.own-words-hold` (`ranked-choice-voting`, `homelessness-response`, `border-security`, `education-library-books`, `2020-election`, `abortion`, `fossil-fuels`), so their own-words seats are approved
  like any other row. Every other topic keeps the hold until its own blind check passes.
- The election-cycle rule for statements (codebook V5, Q4) applies unchanged.
- **What a voter sees is decided by the lenses, not by `compass_topic_roles`.** The essentials compass
  draws its spokes from the active lens's curated topic list (or the voter's own compass), and with no
  lens the stance breakdown lists every topic the official answered. `applies_*` only narrows the pool
  under the Local Lens, and drives tier badges, coverage counts and the stance-research gate.
- ⚠ **Legacy out-of-scope chairs exist and are already visible** in that breakdown (Season 1 research at
  levels that were not asked, e.g. local `taxes`, `deportation`, `same-sex-marriage`). They are owed a
  re-audit under the codebook; adding a role row does not change whether they show.
