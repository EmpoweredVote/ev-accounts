# research-stances — STEP 2 and STEP 3 detail: merge, approval summary, value-change guard

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it when STEP 2 starts.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## STEP 2 — Collect and Merge Results

After the last politician in the batch is finished:

1. Read research.csv and evidence.csv — the files you wrote — from the batch dir
2. Verify no duplicate headers where runs appended to the same file
3. Confirm every person you researched is represented — a person with no evidenced chair is a
   documented zero and must be recorded as one (blank-value rows that say why), not silently dropped
4. **One row per (full_name, topic_key).** A re-research or retry pass REPLACES that pair's rows in
   research.csv and evidence.csv — delete the old rows for the pair, then write the new ones. Never
   append a second row for a pair: two rows cross-verify each other's snippets, so `stance-gate`
   flags both `duplicate-row` (high) and `verify-stance-research` exits 2.
5. Count total stances collected vs. expected (politicians × in-scope topics from the bundle)
6. research.csv includes `quote_text`, `quote_deidentified`, and `editor_note` columns. Parse the CSV with a real RFC-4180 parser (`csv-parse/sync`), never by splitting on commas — these columns contain commas and embedded quotes. Verify every row that has a `quote_text` also has a non-blank `editor_note` (the DB requires it and the audit hard-fails without it); if any are missing, draft them before STEP 4 or send the row back.

---

## STEP 3 — Present Approval Summary

Show the user a formatted summary table:

```
## Research Results: [BATCH_NAME]

| Politician | Topics Found | Topics Skipped |
|-----------|-------------|---------------|
| Name 1    | [found]/[in-scope] | ai-regulation, redistricting |
| Name 2    | [found]/[in-scope] | none |

### Stance Overview

| Politician | Topic | Value | Reasoning (preview) |
|-----------|-------|-------|-------------------|
| Name 1 | healthcare | 2 | "Cosponsored the Public Option..." |
| Name 1 | abortion | 1 | "Voted against every restrict..." |
| ...    | ...        | ... | ... |

Batch directory: `backend/data/stance-research/YYYY-MM-DD-[BATCH_NAME]/` (research.csv, evidence.csv; STEP 4a adds gate-findings.json, stances.csv and publish-report.json)
```

### Value-Change Guard — enforced in code

`verify-stance-research.ts` diffs every proposed value against the **open season** and applies
`decidePublish` (`backend/scripts/lib/stancePublishPolicy.ts`): a row already holding a value in
the open season — including a 0 (an editor's blank) — is **never** written automatically; it goes to
the review queue with reason `value-change`. A row that would replace what voters see now from an
older season (the Season 1 fallback, including a 0) goes to review with `replaces-published-chair`,
even with `--auto-push` (ruling 2026-09-24). These buckets do not exist yet at STEP 3: the
verifier's dry-run in **STEP 4a(i)** writes them to `publish-report.json`. Read them there before
any `--apply`:

| action | meaning |
|---|---|
| `auto-push` | new, record-evidenced, gate-clean, verified, and **nothing is shown to voters for the pair now** — written on `--apply` **only when the run passes `--auto-push`**; without it (the default) this row is `review` / `review-all-mode` |
| `unchanged` | same value already in the **open** season — skipped |
| `review` | queued for a person: `review-all-mode` (clean, but review-all is on), `statement-evidence`, `value-change` (an open-season value, incl. 0, would change), `replaces-published-chair` (see below), `gate-medium`, `unresolved-politician` |
| `re-research` | `gate-high` (defective — goes back to research (4a(i)), not written; this includes an unresolved politician whose row has any other severe finding) or `below-threshold` (unverified — queued) |
| — `replaces-published-chair` | ruling 2026-09-24: the open season holds no value, but voters see an older season's chair (or a 0 blank) as the fallback, and this write would replace it. **Always review, even with `--auto-push`.** This includes proposing the SAME chair as the Season 1 fallback: the write creates the Season 2 row with new reasoning and citations against Season 2's served text, so it is a person's call, not `unchanged` |
| `out-of-scope` | the gate found `topic-out-of-scope`: the office does not hold this question. Recorded, **not** re-researched and not queued — re-researching the same pair cannot change it |

A queued row stores its reasons (`queue_reasons`) and `evidence_type` once CA_0285 is applied, and the
review page shows them, with the value voters see now (the Season 1 chair when the open season holds
none) beside the open-season value.

Every queued row in `publish-report.json` carries `admin_queue_visible`. **`false` means the row
is saved but NOT in the admin queue**: an `unresolved-politician` row is stored with status
`unresolved_politician`, and the admin review queue lists only `pending` rows. The verifier prints
these under `NOT IN THE ADMIN QUEUE — politician not resolved; rebuild the bundle with this person
(--politician <uuid>:<level>) and re-run:`. Do exactly that; nobody will find them in the admin UI.

**The public summary MUST move with the value.** `politician_context.reasoning` is the "here's how we
got to this value" blurb shown on the candidate's **Essentials profile** and the **Compass** — it is
public-facing. Whenever you push a value (NEW or CHANGE), you MUST write/replace the reasoning so it
justifies the value being stored, in plain language a voter can trust. Never change a value and leave
a stale reasoning that describes the old position, and never leave the reasoning blank. After any
value CHANGE, re-read the stored reasoning and confirm it (a) describes the new value's position and
(b) doesn't still argue the old one — a value/summary mismatch is a trust defect, not a cosmetic one.
(This mirrors the quote↔value coupling check: the summary is coupled to the value just as the quote is.)

### Quote Overview (Read & Rank)

For every row with a non-blank `quote_text`, show:

| Politician | Topic | Quote (de-identified) | Gates | De-id OK? |
|-----------|-------|----------------------|-------|-----------|
| Name 1 | healthcare | "..." | fwd ✓ / on-q ✓ / not-attack ✓ | yes / NEEDS MANUAL DE-ID (blank) |

**Gates** = the three quote-selection gates from STEP 1 (forward-not-record, on-question,
position-not-personal-attack). Any quote that fails a gate should be dropped as a quote (the stance
value can still push from the record); flag it rather than pushing it. **De-id OK?** = passed the
de-identification contract (no surname / partisan tell / self-ID leak, honest `…`/`[bracket]`
marking). Run `scripts/build-and-check.mjs` (STEP 4a) to catch the mechanical de-id/note failures
before you get here.

For each (politician, topic) that ALREADY has quote(s) in `essentials.quotes`, show the
existing de-identified quote vs the new one and ask which should be the Read & Rank pick
(`readrank_selected`). Default: keep the current selection.

Rows where `quote_text` is present but `quote_deidentified` is blank are recorded as
library quotes but are NOT eligible to be the Read & Rank pick.

Then ask:
> "Review the stances above. Note: approved quotes are pushed as **drafts** and only promoted to
> live after the quote audit is clean (STEP 4). You can:
> 1. **Approve all** — run the pre-push QA, then queue stances for review, push quotes as drafts, audit, and promote picks
> 2. **Reject specific rows** — tell me which politician/topic pairs to remove
> 3. **Edit values** — not in the CSV. Change a value in the admin review queue when you approve that row
> (value override), or send the row back for re-research. Never edit `value`, `reasoning` or sources in
> research.csv to reach a different chair.
> 4. **Skip DB push** — keep the batch files only, don't write to database
>
> What would you like to do?"
