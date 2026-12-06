# research-stances — STEP 4a detail: pre-push QA

> Reference file for `/research-stances` (the run card is `../SKILL.md`). Read it when STEP 4 starts.
> Text moved here verbatim from the old single-file SKILL.md (2026-12-03); rules unchanged.

## STEP 4 — QA → Push as Drafts → Audit → Promote

Quotes go through a pipeline, never a single write. The order is: **(4a)** pre-push QA over the CSV,
**(4b–4d)** queue approved stances for review, push quotes as **drafts**, **(4e)** hand off to the `audit-quotes`
skill, **(4f)** promote the Read & Rank picks to live only once the audit is clean.

### 4a. Pre-push QA (before any write)

🔴 **(0) Verify every quote against raw page bytes, before anything else.** WebFetch runs each
page through a summarising model and will hand back paraphrased talking points formatted as
quotations. A quote that never existed is a fabricated statement attributed to a real person — the
worst thing this pipeline can produce, and no other check in 4a looks for it.

```bash
cd backend && npm run verify:quotes -- data/stance-research/<YYYY-MM-DD-batch>/research.csv \
  --sources data/stance-research/otr-transcripts/<race_id>   # drop --sources if STEP 0.5 (OTR) did not run
```

Name `research.csv` directly, not the batch directory: `verify-quotes.mjs`'s directory-scan pattern
(`/^out-.*\.csv$/`) only applies when the target is a *directory* — a file path is checked as-is, no
`--pattern` needed.

`--sources <dir>` loads every `.md`/`.txt` file in that ONE directory and checks a quote's text against
all of them BEFORE trying to fetch the URL it cites — and it does that match blind to which URL the row
actually names. That is what lets it verify an OTR-cited quote at all: `extract-otr.mjs` (STEP 0.5) cites
each quote by its **YouTube URL**, which is not fetchable text, but the transcript file it wrote for that
candidate is plain text — pointing `--sources` at `otr-transcripts/<race_id>` puts that file in the pool
this check searches. A quote the transcript doesn't cover still falls through to a live fetch of its own
`source_url_1..3` in the same run; passing `--sources` only changes which directory is tried first, it
never turns off the live-fetch fallback.

It exits 1 and names every quote it could not find. A failure is either mis-sourced (find the true
source — a new source URL, so re-research that pair; see 4a(i)) or invented (drop the quote). Do not
push past a non-zero exit.

🔁 **Re-run this check after any quote-field edit made to resolve a 4a(ii) finding** (`source-summary`,
`misleading-verbatim`, or a `deid-dishonest`/`note-not-self-contained` fix that touched `quote_text`) —
a hand-edited quote is unverified until step (0) has run against it again.

**(i) Stance gate, snippet verification, quote mechanics — in this order.**

```bash
cd backend && set -a && source .env && set +a
B=data/stance-research/YYYY-MM-DD-[BATCH_NAME]
npx tsx scripts/stance-gate.ts --dir $B              # exit 1 = high findings: re-research those pairs yourself, re-run —
                                                     # EXCEPT topic-out-of-scope, which is closed research (see below)
npx tsx scripts/verify-stance-research.ts --dir $B   # dry-run: fetches every source, writes $B/publish-report.json
node ../.claude/skills/research-stances/scripts/build-and-check.mjs --csv $B/research.csv   # quotes
# build-and-check prints "MECHANICAL FINDINGS: N (high=.. medium=.. low=..)", writes
# $B/research.bundle.json, and exits non-zero if any high-severity finding remains.
```

`build-and-check.mjs` builds the audit context bundle (topics → quotes with stance + editor_note +
de-id) and runs the deterministic quote checks (note-missing, note-section-ref, note-too-long,
deid-missing, trailing-ellipsis, partisan-tell, invalid-source, unquotable-source, scorecard-source,
pointer-only-source, stance-label). There is no campaign-site URL check: a campaign page is judged on
how directly it answers the question, not on its medium, so that call belongs to the judgment pass
below (`source-not-an-answer`).

**Stance findings go back to research. The orchestrator never edits past the gate.** One high finding
is not a research defect: `topic-out-of-scope` means the office does not hold the question, so the
verifier records the row as `out-of-scope` and it is **not** re-researched — remove nothing, re-run
nothing for it. `level-unknown` is also high: fix the person's level (re-type the district, or leave a
community-college trustee out of the batch) before any research. Every other `stance-gate` **high**
finding (and a verifier `re-research` row) means the research is defective:
re-research that pair yourself — fetch the sources again and rebuild the row from what the pages say
— have the new pass REPLACE that pair's rows in research.csv and evidence.csv (STEP 2 item 4), and
re-run the gate. Research runs inline, so the same session also acts as orchestrator from the gate to
the push; in that role you must **never** edit `value`, `reasoning`, `evidence_type`, source URLs or
snippets to clear a finding. An edit that clears a finding is a claim no research pass made and no
fetched page backs; the gate exists to stop exactly that.

**Quote mechanics (from `build-and-check.mjs` only) are fixed in the CSV.** Fix every **high**
quote finding in the quote fields — write the missing `editor_note`, de-identify honestly, strip the
trailing ellipsis, neutralize the partisan tell in the blind (`quote_deidentified`) text — and re-run
until it's clean. An aggregator / quiz / scorecard source (`invalid-source`, `unquotable-source`,
`scorecard-source`) must be re-sourced to the original. 🔴 **VOTE411 / thevoterguide.org cannot be
cited at all — LWV terms bar reproducing it — and that applies to every row, not only quote rows.**
No `source_url_1..3` in research.csv, on a stance row or a quote row, may be a vote411.org or
thevoterguide.org URL. `stance-gate` refuses it on every row (`pointer-only-source`, high) — in the row's
sources AND in any evidence.csv URL for the pair — and `build-and-check.mjs` flags it on rows with a
quote. It matters because a stance row's snippets become public citations when a person approves the row. Re-source the position to the
candidate's own materials; if VOTE411 is the only place it appears, drop the quote, and a stance
that rests only on it has no citable source, so its re-research ends in a blank value. A new
source URL changes the stance row, so re-sourcing is a re-research of that pair (fetch the original,
back it with a snippet in evidence.csv, REPLACE the pair's rows, re-run the gate), not an edit.
Dropping the quote (clearing its quote fields) is a quote-field fix. Do not push a CSV with
high-severity mechanical findings.

**(ii) Judgment pass — inline, one candidate at a time.** 🔴 **Do not dispatch a sub-agent for
this.** Read the **audit-quotes CHECKS.md §4 judgment prompt**
(`$OTR_ROOT/.claude/skills/audit-quotes/CHECKS.md`) and apply it yourself to the
`<csv>.bundle.json` produced above (`$B/research.bundle.json`), one candidate per pass, for the
reasons STEP 1 gives, two of which apply here without qualification:

- **This is a verification pass**, and a sub-agent returning "clean" is not evidence anything was
  checked. That failure is on the record here.
- **"Or per race" is a batch**, and a batch hides which judgment went wrong.
- Reason 1 applies to **one** of the checks rather than all of them, which is worth knowing: the
  bundle is a local file, so most checks need no MCP — but `coupling-in-tension` weighs the quote
  against the seated chair, and the authority for rung text is the **season pin**. A sub-agent
  cannot reach it and would fall back to the frozen `inform.compass_stances`, on exactly the
  ladders STEP 0 warns disagree with it.

Produce the same JSON array of judgment findings
(`not-forward`, `is-attack`, `off-question`, `question-override`, `deid-dishonest`,
`note-not-self-contained`, `source-summary`, `coupling-in-tension`, `non-differentiating-goal`,
`source-not-an-answer`, `misleading-verbatim`). Resolve them:
- `not-forward` / `off-question` / `is-attack` → drop the quote (keep the stance value from the
  record); a `coupling-in-tension` → surface to the user with the value-change guard.
- `question-override` → should not fire here: this bundle carries only the Compass question, never
  a per-race override. If it does, surface it to the user; overrides are checked in the 4e audit.
- `deid-dishonest` / `note-not-self-contained` → fix the CSV field, re-run 4a(i), and continue.
- `source-summary` → replace the bullet or paraphrase with a sentence the candidate actually wrote
  in that source. If the source has none, drop the quote. Taking the sentence from a different
  source is a new source URL: re-research that pair (4a(i)); never edit `source_url_1..3` directly.
- `misleading-verbatim` → restore the qualifier or context the trim removed, or drop the quote if
  no trim of the passage reads true on the blind card. Being verbatim does not excuse it.
- `non-differentiating-goal` → surface to the user. The quote names a goal, a target or a
  direction but no means, so do not promote it to live (4f) unless the user affirms it carries a
  real distinguishing position.
- `source-not-an-answer` → look for a more direct answer (a questionnaire or interview answer to
  this question). Citing it is a new source URL, so re-research that pair (4a(i)); never edit
  `source_url_1..3` directly. If none exists, keep the quote: a curator-extracted quote may be all a
  candidate has, and that is honest presence, not a defect.
Only quotes that clear both passes proceed to the push.
