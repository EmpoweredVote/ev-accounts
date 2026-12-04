# research-stances — STEP 4b–4c.1 detail: IDs, writing stances, the ledger audit

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it before running `verify-stance-research --apply`.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

### 4b. IDs come from the bundle — no separate lookup

`politicians.json` (written by `build-stance-topic-bundle.ts`) holds each person's `politician_id`;
`stance-gate.ts` carries it into `stances.csv`; `verify-stance-research.ts` resolves by that id,
never by name. For the quote push (4d), take `politician_id` from `politicians.json` and `topic_key`
from `topics.json` (the quote object in 4d carries `topic_key`, not `topic_id` — `essentials.quotes`
has no `topic_id` column). `topics.json` is already the open season's pin (STEP 0), so a `topic_key`
taken from it is always a question the open season asks — the `is_live` trap that the old name-based
lookup here fell into (17 pinned topics dropped, without raising) cannot happen.

- **Two people with the same name in one batch are refused** by the gate (`ambiguous-politician`,
  high). Research them in separate batches.
- **A person not in `politicians.json`** is flagged `unknown-politician`. Rebuild the bundle with them
  (`--politician <uuid>:<level>`) — do not guess an id. If they are not in `essentials.politicians` at
  all, create them first via the admin panel; their `research.csv` rows are kept.

### 4c. Write stances (and their verified snippets) through the verifier

```bash
cd backend && set -a && source .env && set +a
npx tsx scripts/verify-stance-research.ts --dir data/stance-research/YYYY-MM-DD-[BATCH_NAME] \
  --apply --editor-id <your admin user uuid>          # review-all (default): every stance is queued
# add --auto-push ONLY as a deliberate, per-run operator decision (ruling 2026-09-22)
# add --re-researched when THIS run is a re-research pass over pairs the last run sent back
#   below-threshold. It stamps re_research_attempted=true only on the queued rows whose reasons
#   include below-threshold — never on every queued row of the run — so the admin review queue
#   shows "Re-research attempted" only where that is actually true. Omit it on an ordinary run.
```

**By default nothing is published by this command.** Every scored row that is not `unchanged` or
`gate-high` goes to `stance_research_review` for a person to approve in the admin review queue — a
row that passed every check is queued with reason `review-all-mode`. Only with `--auto-push` are
`auto-push` rows written directly, with `writeVerifiedStance` (season-aware: `UPSERT_ANSWER_SQL` +
`UPSERT_CONTEXT_SQL` + `assertWritten`) and their verified snippets in
`politician_context_evidence`, one transaction per row. `gate-high` rows are never written — they go
back to research (4a(i)): re-research the pair yourself.

The verifier refuses the whole batch (exit 2, nothing written) when: two rows share a
(politician, topic) pair; the bundle's pin OR served revision for a scored topic is no longer the open
season's ("the ladder changed since the bundle was built — rebuild the bundle and re-research
these topics"); `topics.json` is missing, unreadable, or has no `served_revision_id` (a bundle built
before 2026-09-24 printed the pin's text — rebuild it and re-research); `stances.csv` has no
`source_urls` column (re-run `stance-gate`); or `--editor-id` is not a user.

Re-running `--apply` on the same batch is safe: review rows a person already resolved or rejected
are left alone (reported as `LEFT ALONE`), never reset to pending. The SUMMARY reports
`snippets inserted=N of M attempted`; a shortfall means those snippets were already stored for the
pair (the evidence unique index has no season column).

**Unresolved politicians are saved but NOT in the admin queue.** A row whose person is not resolved
is stored with status `unresolved_politician` (its `full_name_raw` kept), and the admin review queue
lists only `pending` rows. The verifier lists these under `NOT IN THE ADMIN QUEUE — politician not
resolved; rebuild the bundle with this person (--politician <uuid>:<level>) and re-run:`, and
publish-report.json marks them `"admin_queue_visible": false`. Rebuild the bundle with each one and
re-run; do not expect to find them in the admin UI.

A queued row's verified snippets become public citations only when a person approves it (resolveResearchReview writes them) — never at queue time, because they would render under the stance displayed now. What is published is each snippet's **matched on-page span**, never the full snippet (ruling 2026-09-24); a row queued before that stored no span, and its snippets are not published. Approval is refused when the row has no publishable machine-verified and no hand-verified source, and resolve and reject both act only on a row still `pending` (409 otherwise).

**Which season?** Whichever is open — check with
`SELECT number FROM inform.seasons WHERE status = 'open'`. Do not trust a season number written in a
doc; this one said "Season 1" for a month after Season 2 opened.

⚠️ **Never hand-roll a stance INSERT**, and never copy `backend/scripts/apply-*-stances.ts` — all 149 of
them (counted 2026-09-23) carry the pre-seasons bare-pair upsert, which fails (`23502`) or silently writes nothing.

### 4c.1. After human approvals — export the ledger and audit it

Under review-all (the default), `--apply` above mostly *queues* rows; a person approves each one
afterward in the admin review queue (`resolveResearchReview`), and that is when a chair is actually
seated. Once approvals for this batch are done — even partially; re-run this later for the rest —
build the written ledger from what was actually approved and audit it:

```bash
cd backend && set -a && source .env && set +a
B=data/stance-research/YYYY-MM-DD-[BATCH_NAME]
npx tsx scripts/export-written-ledger.ts --batch $(basename $B) --dir $B
node scripts/audit-chair-evidence.mjs --check $B/written-$(basename $B).json
npm run check:stance-sources
```

⚠ **If a row's ONLY source is a Ballotpedia `#Campaign_themes` deep link**, the gate now checks what
is actually behind that anchor, against `data/candidate-connection-anchors.json`:

- `CC_ANCHOR_UNVERIFIED` — **report only, never fails the build.** It means nobody has fetched that
  page yet, not that the row is wrong. Clear it with `npm run sweep:cc-anchors` (one request every
  three seconds, so ~10 minutes for the full set) and commit the refreshed manifest.
- `CC_ANCHOR_EMPTY` — **fails.** The page was fetched and carries no words from the candidate: no
  completed survey, no quoted campaign site, or no such section at all. 🔴 **Do not "fix" it by
  dropping the `#Campaign_themes` fragment** — without the anchor the row is `BALLOTPEDIA_ONLY` and
  still wrong. Cite what the chair rests on, or retire the row.

🔑 **Never hand-append the anchor.** It is appended by `deep-link-candidate-connection.mjs` for
CC_VERIFIED rows only. Adding it by hand used to buy a pass from a gate that could not see the page;
it now buys a failure instead.

`export-written-ledger.ts` reads `inform.stance_research_review` (resolved rows for this batch
only) and `$B/research.csv` — read-only, no writes — and refuses to produce an empty ledger (see
its own header for the two distinct refusal messages: 0 resolved rows vs. 0 of them record
evidence). If `--apply` above also auto-pushed some rows directly (`--auto-push`), it already wrote
`$B/written-<batch>.json` itself for those; running `export-written-ledger.ts` afterward
**overwrites** that file with the resolved-review-row ledger — run it only once approvals are the
ledger you want audited, and re-run `verify-stance-research.ts --apply` first if you need both
sets covered.

⚠ **Statement rows never appear in this ledger, and that is correct, not a gap.** Evidence class is
per-row (operator decision 2026-09-22): `record` evidence must name the bill, ordinance or vote
NAMES_INSTRUMENT looks for; `statement` evidence is the person's own words, which cannot name an
instrument by definition and goes to human review instead (see the Global Constraints in
`docs/superpowers/plans/2026-09-23-stance-program-reconciliation.md`, "`audit-chair-evidence --check`
runs on record rows only"). `export-written-ledger.ts` classifies each resolved row against
`research.csv`'s `evidence_type` column and drops anything that is `statement` or unclassifiable,
printing every drop — check that list before trusting a clean audit run; a batch of all-statement
rows produces an empty ledger and the script refuses to write one (see above), rather than a
silently vacuous pass.

**Commit the batch directory as the ledger.** `research.csv`, `evidence.csv`, `stances.csv`,
`gate-findings.json`, `publish-report.json` and `written-<batch>.json` are deliberately NOT
git-ignored (`backend/.gitignore` only excludes `_*`-prefixed files, `wave*` directories,
`*.bundle.json` and a few other scratch patterns under `data/stance-research/`) — commit the whole
directory with an explicit pathspec once `check:stance-sources` is clean, so the audit trail lives
in git history next to the migration or PR that relied on it.
