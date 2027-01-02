---
name: research-stances
description: "Research politician stances on compass topics. Use when the user wants to research, look up, or generate stance data for politicians on Empowered Vote policy topics (national, state, and local city-level). Produces a reviewable CSV and optionally pushes approved stances to the database. Triggers on: 'research stances', 'look up stances', 'politician positions', 'stance data for', 'compass research'."
argument-hint: "\"Politician Name(s)\" | \"Legislative body\""
---

# /research-stances — run card

You research politician stances on the open season's compass topics, write a reviewable batch
(research.csv + evidence.csv), and, with approval, queue stances for review and push quotes as drafts.

**This card is the step order, the commands, and the rules that hold at every step.** The full rule
text for each step lives in `reference/` in this skill's folder. 🔴 **When a step starts, Read the
reference file it names before doing the step** — the card is not a substitute for it. Read each file
once; do not read a step's file before you reach that step. `reference/background.md` holds the
reasons behind the rules and the ladder-change rules; read it only when a reason is in question.

**Paths.** Every command runs from the root of the ev-accounts checkout you are working in (`cd backend`
= `<that checkout>/backend`, never `~/Documents/GitHub/ev-accounts`). Run
`export OTR_ROOT=~/Documents/GitHub/on-the-record` once per shell.

🔴 **ONE CANONICAL COPY.** This skill and `.claude/agents/politician-stance-researcher.md` live in the
ev-accounts repo. If you are reading this anywhere else, stop and use the ev-accounts copy.

**Pipeline:** `build-stance-topic-bundle` → research (inline, one politician per run) → `stance-gate`
→ `verify:quotes` → `build-and-check` (quotes) → `verify-stance-research` (dry-run) →
`verify-stance-research --apply` (queues rows) → human review in the admin queue
(`inform.stance_research_review`), not the chat.

## 🔴 Rules that hold at every step

Read `../season-topic-prep/sheets/researcher.md` first: it is generated from the rulings store and holds the full text of the dated rulings (rules 1, 3 and 8).

1. **Research inline, one politician per run** — a dated ruling; full text in `../season-topic-prep/sheets/researcher.md`.
2. **Rung text comes only from the bundle's `TOPIC SCALE REFERENCE`** (the open season's served text).
   Never `inform.compass_stances` (frozen at v1), never an `is_live` filter, never a ladder from memory
   or a file. Never assume polarity: value 1 is not "conservative"; read each ladder.
3. **Review-all is the default; nothing auto-publishes** — a dated ruling; full text in `../season-topic-prep/sheets/researcher.md`.
4. **Never edit past the gate.** Never edit `value`, `reasoning`, `evidence_type`, source URLs or
   snippets to clear a finding: re-research the pair. **One row per (full_name, topic_key)**: a
   re-research REPLACES the pair's rows in research.csv and evidence.csv; never append a second row.
5. **Search to find, fetch to cite.** Every cited page is fetched and backed in evidence.csv by a
   verbatim snippet of 25+ contiguous words. A search result is only a lead. No Playwright while searching;
   a page the checker cannot confirm afterwards follows `../season-topic-prep/STAGE5.md` section 9.
6. **Party is never evidence.** Never name a party, label or party-typical position in reasoning.
7. **No vote411.org or thevoterguide.org URL in any source_url** (LWV terms) — pointer only.
8. **Ballotpedia only as a Candidate Connection deep link** — a dated ruling; full text in `../season-topic-prep/sheets/researcher.md`.
9. **Evidence must describe THIS chair, not a direction.** If two or three chairs fit, leave it blank.
   "The least extreme chair" is a tiebreaker, not evidence. A blank says why.
10. **Quotes go in as DRAFTS (`readrank_selected=false`), then `audit-quotes --include-drafts`, then
    promotion** — never live in the step that inserts them.
11. **No topic filter.** Research every topic in the person's level block; a topic the office holds no
    lever on is a blank row with the reason (spec §4.9), not a skipped topic.
12. **The MCP server `supabase-local` is production.** Never hand-roll a stance INSERT, and never copy
    `backend/scripts/apply-*-stances.ts`.
13. **Do not change a ladder here** (see `reference/background.md`).

## STEP 0 — Parse input, resolve people and topics → Read `reference/step0-input-and-topics.md`

- Input is politician names, or a body (resolve it with the `DISTINCT ON (p.id)` query in the file).
  If empty, ask which politician(s) or body.
- Build the bundle — the only topic source:
  ```bash
  cd backend && set -a && source .env && set +a
  npx tsx scripts/build-stance-topic-bundle.ts --dir data/stance-research/<YYYY-MM-DD-batch> \
    --race <race_id> [--race <race_id> ...]          # candidates on these races
    # or, for officeholders not on a race:  --politician <uuid>:<federal|state|local|judicial|school>
  ```
- 🔴 Exit 1 (no open season, or a pinned ladder without five rungs) → **STOP**. No fallback.
- `level unknown` → a person sets the level first. Community-college boards are out of every level.
- Confirm with the user: the people, the open season's number and topic count, topics in scope, and
  politicians × in-scope topics.

## STEP 0.5 — On the Record sources, before any web search → Read `reference/step0.5-otr-sources.md`

Every person, every run — not only candidates on a race:
```bash
node .claude/skills/research-stances/scripts/extract-otr.mjs --politician <uuid>[,<uuid>…] \
  --city <City> --names "<Full Name>[,…]"
cd backend && npx tsx scripts/list-discovered-sources.ts --politician <uuid> [--race <race_id> …]
```
If they are on a race, also `extract-otr.mjs --race <race_id> --names "Full Name 1,Full Name 2"`.
🔴 **Always pass `--names`**, or every news interview is silently missed.

## STEP 0.6 — Record leads (required for local and school officials) → Read `reference/step0.6-record-leads.md`

`scripts/record-topics/candidate-record-items.ts`. 🔴 A candidate item is a LEAD, never evidence.
🔴 For a `local` or `school` politician, run it and look in the documents we hold
(`npm run local-record:documents --prefix backend -- --scopes`), then ask the place's record system (`npm run council --prefix backend -- "<Place, ST>" --words "<phrase>"`),
before any web search. Optional for the other levels.

## STEP 1 — Research each politician yourself → Read `reference/step1-research-contract.md`

For a `school` (K-12 board) politician, also Read `reference/school-board.md` and apply its block.

1. Inject the canonical curation rules into the contract at the three `INJECT:` markers:
   ```bash
   node .claude/skills/research-stances/scripts/extract-canonical-rules.mjs gates deid note
   ```
   If it errors, the on-the-record checkout is missing: **STOP**. Never use a remembered summary.
2. Research one person under the contract; write their rows to research.csv and evidence.csv.
3. Run the gate before the next person and re-research its findings first:
   ```bash
   cd backend && npx tsx scripts/stance-gate.ts --dir data/stance-research/<YYYY-MM-DD-batch>
   ```
4. Then the next person. Never two people at once.

## STEP 2 and STEP 3 — Merge, then the approval summary → Read `reference/step2-3-merge-and-approval.md`

Check the files (RFC-4180 parser, every quote row has an `editor_note`, a documented zero is kept as
blank rows), show the summary tables, and ask: approve all / reject rows / edit values in the admin
queue (never in the CSV) / skip the DB push.

## STEP 4 — QA → queue stances → quote drafts → audit → promote

**4a. Pre-push QA → Read `reference/step4a-prepush-qa.md`.** In this order; do not push past a
non-zero exit:
```bash
cd backend && npm run verify:quotes -- data/stance-research/<YYYY-MM-DD-batch>/research.csv \
  --sources data/stance-research/otr-transcripts/<race_id>   # drop --sources if STEP 0.5 (OTR) did not run
cd backend && set -a && source .env && set +a
B=data/stance-research/YYYY-MM-DD-[BATCH_NAME]
npx tsx scripts/stance-gate.ts --dir $B
npx tsx scripts/verify-stance-research.ts --dir $B   # dry-run: fetches every source, writes $B/publish-report.json
node ../.claude/skills/research-stances/scripts/build-and-check.mjs --csv $B/research.csv   # quotes
```
Then the 4a(ii) judgment pass yourself, one candidate at a time. Re-run `verify:quotes` after any
quote-field edit.

**4b–4c.1. Queue stances, then audit the approved ledger → Read `reference/step4b-4c-stances.md`.**
```bash
cd backend && set -a && source .env && set +a
B=data/stance-research/YYYY-MM-DD-[BATCH_NAME]
npx tsx scripts/verify-stance-research.ts --dir data/stance-research/YYYY-MM-DD-[BATCH_NAME] \
  --apply --editor-id <your admin user uuid>          # review-all (default): every stance is queued
# after approvals:
npx tsx scripts/export-written-ledger.ts --batch $(basename $B) --dir $B
node scripts/audit-chair-evidence.mjs --check $B/written-$(basename $B).json
npm run check:stance-sources
```
**Draft season.** The open season keeps its approval exactly as above. Only a `--season draft` batch handed over by
`/season-topic-prep`'s Source path skips it, with that path's command (`../season-topic-prep/reference/source-path.md`
step 3: `auto_yes.py check source-batch`, then `--apply --auto`).

Rows marked `admin_queue_visible: false` are not in the admin queue: rebuild the bundle with that
person and re-run. Commit the batch directory with an explicit pathspec once
`check:stance-sources` is clean.

**4d–4g. Quote drafts, audit, promotion, report → Read `reference/step4d-4g-quotes.md`.** Insert
drafts with the script in the file; run `audit-quotes` (`scripts.audit --race <race_id>
--include-drafts`) inline; promote Read & Rank picks only once the audit is clean, through the
leak-check script; then report with the 4g template.

**Every run ends here, after STEP 4 and whether or not shadow coding runs.** Last: the lessons step and the scorecard row (`../season-topic-prep/reference/lessons-and-scorecard.md`)

## Shadow coding (P1) — only when asked → Read `reference/shadow-coding.md`

Runs after the normal pipeline for the same politician. Measures; publishes nothing. `--apply` only
with the operator's explicit OK.

## ERROR HANDLING

- If research on a politician cannot be finished (sources will not load, or the run stops part-way), report which politician and which topics are unfinished, and offer to re-research just those yourself. A retry REPLACES that politician's rows for the retried topics in research.csv and evidence.csv — never append a second row for a pair (STEP 2 item 4)
- If research.csv or evidence.csv can't be written, fall back to showing results in conversation and offer to retry the file write
- If DB push fails for a specific row, report the error, skip that row, and continue with the rest
- Never lose data — research.csv and evidence.csv in the batch directory are the source of truth, and publish-report.json records what happened to each row; DB push is additive
