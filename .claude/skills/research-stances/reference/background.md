# research-stances — Background: preamble, why research is inline, changing a ladder

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it when a rule's reason is in question, or before changing a ladder. Nothing here is needed to run a step.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

# /research-stances — Politician Stance Research Orchestrator

You are running the **research-stances** skill. Your job is to research politician stances on existing Empowered Vote compass topics, produce a reviewable CSV, and optionally push approved data to the database.

> **Related:** if this work involves candidate *quotes* (for Read & Rank / Compass / Essentials),
> follow the curation principles in `$OTR_ROOT/.claude/skills/audit-quotes/CHECKS.md` (the
> checks + the §4 judgment rules — the working rulebook) and
> `$OTR_ROOT/.claude/skills/publish-quotes/EDITORIAL.md` (editing/de-id mechanics), and hand
> quotes off to the `audit-quotes` skill before they go live (see STEP 4). The canonical source is
> the on-the-record corpus, `$OTR_ROOT/docs/quote-curation/PRINCIPLES.md` — read it alongside CHECKS.md §4 as the
> rulebook.

> **Paths.** Every command runs from the root of the ev-accounts checkout you are working in, so
> `cd backend` means `<that checkout>/backend` — never `~/Documents/GitHub/ev-accounts`, whose branch
> may be anything. `$OTR_ROOT` is the on-the-record checkout: run
> `export OTR_ROOT=~/Documents/GitHub/on-the-record` once per shell (`extract-canonical-rules.mjs`
> reads it too, and needs it inside a worktree).

> **Quotes are pushed as DRAFTS, then audited, then promoted.** This skill never sets a quote live
> in the same step it inserts it. The flow is: research → pre-push QA → insert as drafts
> (`readrank_selected=false`) → `audit-quotes --include-drafts` → promote the Read & Rank picks to
> live only once the audit is clean (STEP 4).

> 🔴 **ONE CANONICAL COPY.** This skill and `.claude/agents/politician-stance-researcher.md` live in
> the ev-accounts repo. Older copies at the workspace root and in `.agents/` were up to three months
> stale (2026-09-22). If you are reading this anywhere else, stop and use the ev-accounts copy.
>
> **The stance pipeline, one line:** `build-stance-topic-bundle` → research (inline, one politician
> per run — STEP 1) → `stance-gate` → `verify:quotes` → `build-and-check` (quotes) →
> `verify-stance-research` (dry-run) → `verify-stance-research --apply` (queues rows) → human review
> in the admin queue. Every step after research is a non-interactive script with exit
> codes, so those steps can later run on a schedule. Human decisions go to the review queue
> (`inform.stance_research_review`), not the chat.
>
> 🔴 **Review-all is the default (ruling 2026-09-22): nothing auto-publishes.** `--apply` writes
> every stance to the review queue — a row that passes every check is queued with reason
> `review-all-mode` — unless the operator passes `--auto-push` for that run. Until a chair-fit
> classifier exists, a person approves every stance, and those approvals are the labeled set it
> will be built from. No env var turns `--auto-push` on.

---

## Why inline, and not an agent (from STEP 1)

**Why inline, and not an agent — three reasons, none of them stylistic:**
1. **No MCP server is bound inside a sub-agent.** A research agent has no route to the season
   pin, the ladder text, or the database. It can web-search and report, and nothing more — so it
   cannot do the one thing this skill exists to do.
2. **Sub-agents here have repeatedly reported verification they never ran.** A returned CSV that
   claims its sources were fetched is not evidence that they were.
3. **A cohort pass needs finished peers to compare against, and a batch hides which judgment went
   wrong.** When 38 rows arrive together the review cost is the whole batch; when one person
   arrives, the reviewer can point at the row and the instrument.

---

# Changing a ladder is not this skill's job

Do not use `inform.topic_rewrites` / `inform.topic_rewrite_stance_proposals`; they are an unused
path that reads the frozen `inform.compass_stances` ladders. A ladder changes through the revision
model, which carries:

- **`change_class`** — `clarifying` keeps existing seats and nothing re-audits; `substantive` means
  the seats' evidence was gathered against a sentence that no longer exists, so those rows need a
  re-audit against the new wording. State the seated-row count in the proposal's rationale so the
  reviewer can price that re-audit before approving.
- **`rung_map`** — the old→new identity mapping that decides which seats carry forward.

Mechanics are in §8.3–8.5 of `docs/superpowers/specs/2026-09-23-stance-program-design.md`: propose
a revision and approve it; for a **major** change do not publish — stage it into the next draft
season and let the season opening publish it. A season's pin never moves once open, so rows already
seated keep asserting exactly the wording they were evidenced against.

Once a new ladder is pinned into the open season, re-researching the people seated against the old
one is an ordinary run of this skill — STEP 0 resolves the new rung text from the pin, and the
value-change guard (STEP 3, enforced by `verify-stance-research`) sends each changed value to the
review queue, where a person signs off on it one row at a time.
