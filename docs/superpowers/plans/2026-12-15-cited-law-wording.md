# Cited-law wording for the bill readers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** When a held bill repeals or deletes a cited section, give the two bill readers that section's official
wording, proven to be the wording from before the bill, saved in the source store, and labelled as not the bill.

**Architecture:** A new Stage 5 tool `cited_law.py` with three commands: `needs` finds the cited sections, `locate`
writes the lookup jobs (store, fixed patterns, or Sonnet collectors run by `wave.py`), and `prove` fetches each
located page itself and proves the wording by script, writing `law/` store files or dead ends.
`bill_readers.py prompts` reads the store and fills a new `{{CITED}}` slot. The agent only points at pages. Every
word shown comes from a saved page, and every date proof is checked by the script.

**Tech Stack:** Python 3 stdlib (`python3 -I`, house style of `backend/scripts/stage5/`), `pdftotext`, `curl`; the
store schema in TypeScript/zod (`backend/scripts/lib/sourceStore.ts`) with vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-cited-law-wording-design.md` (approved by Chris 2026-12-15). Read it
before any task.

## Global Constraints

- Work in `~/Documents/GitHub/_worktrees/ev-accounts/cited-law` on `feat/stance-cited-law` (stacked on #2238). Run
  tools from `backend/`. Commit with an explicit pathspec: `git commit -F msg -- <paths>`. **Never merge.**
- Python tools run as `python3 -I scripts/stage5/<tool>.py`; add `sys.path.insert(0, HERE)` as `bill_readers.py`
  does; arguments through `_args.opt`.
- Only wording found word for word on a saved page from an allowed official host is ever shown. No Internet Archive
  copies, and no LexisNexis, Justia or Casetext pages.
- Proof kinds are exactly: `edition`, `history`, `act` (`acts` was dropped, see the spec's "Limits and what we
  tried"). `edition` needs a **bracket**: two editions either side of `bill_date` with identical normalised wording,
  or edition N alone under the **no-session rule** (no bill of any session of that state has an action dated between
  N's cut-off and `bill_date`, per the LegiScan datasets on disk; no dataset for the window = not proof). A
  history year equal to the bill's year is not proof.
- `bill_date` comes from a structured field only, never from provenance prose. With no date, the citation cannot be
  proven.
- Caps: wording 12,000 characters per section, 60,000 for a whole act (`act` kind); the `{{CITED}}` block 30,000 characters in all. Both say so when
  they cut.
- Runaway guard: at most 2 collector runs per citation per `locate` run, counted from the `needs` list. No money
  cap, and no yes is needed (Chris, 2026-12-15).
- A dead end is retried after one season (a dead end older than 183 days counts as absent).
- Every detector and proof gets a positive control that is **watched failing first** and asserts its tamper
  applied (`docs/agent-rules/verification.md`).
- Checks go in `backend/scripts/stage5/check_tools.py` (one function per rule, house style). The schema goes in
  `backend/scripts/lib/sourceStore.test.ts`.

## Review Focus

1. **A page that loads but is not the section** (a WAF page, a search page, a "section not found" page answers 200).
   Expected: refused, because the cited number is not in the heading before `start_words`. Pinned in Task 3.
2. **A passed repeal bill.** Edition N+1 lacks the section (the bill removed it; flsenate.gov then serves the
   edition's index with HTTP 200). Expected: the bracket fails cleanly, and the no-session rule decides. Pinned in
   Task 4.
3. **The same section cited in two forms** ("s. 790.33, F.S." and "Section 790.33, Florida Statutes"). Expected:
   one `citation_key`, one lookup. Pinned in Task 2.
4. **A subsection deleted, the section looked up.** The wording shown is the whole section, and the label names
   the subsection the bill deletes. Pinned in Task 6.
5. **A version on file proven for an earlier bill, reused for a later bill** whose date falls after a change.
   Expected: reuse only when the stored bracket or history still covers the new `bill_date`; otherwise it is a new
   need. Pinned in Task 4.

---

### Task 1: The `law/` store kind

**Files:**
- Modify: `backend/scripts/lib/sourceStore.ts` (new schema; `validateStore`; `mergeStore`; `storePaths`)
- Modify: `backend/data/source-store/README.md` (Layout: one bullet for `law/`; Merge rules: one bullet)
- Test: `backend/scripts/lib/sourceStore.test.ts`

**Interfaces:**
- Produces: `LawSchema`, `LawVersionSchema`, `type Law`. File path `law/<scope-dir>/<citation_key with ':' → '-'>.json`.

```ts
LawVersionSchema = z.object({
  as_of: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),          // the bill_date this version was proven for (earliest)
  covers_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), // bracket's closing date; absent = history/act
  proof: z.object({ kind: z.enum(['edition', 'history', 'act']), detail: z.string().min(1),
                    url: z.string().url(), quote: z.string().optional(), url2: z.string().url().optional() }),
  text: z.string().min(1).max(12_100),
  url: z.string().url(),
  provenance: ProvenanceSchema,                            // saved_copy required (refine)
});
LawSchema = z.object({ citation_key: z.string().regex(/^[a-z]{2}:[\w.\-()]+$|^us:[\w.\-()]+$/),
  scope: ScopeSchema, citation: z.string().min(1), versions: z.array(LawVersionSchema).min(1),
  cited_by: z.array(InstrumentIdSchema) });
```

- [ ] **Step 1: Write the failing tests** in `sourceStore.test.ts`:
  - `law: a valid file validates` (one version with an `edition` proof, a saved_copy, `cited_by: ['FL-H-6009-2020']`).
  - `law: a version without saved_copy is refused` (expect a problem naming the file).
  - `law: an unknown proof kind is refused` (`kind: 'summary'`).
  - `law: merge unions versions by (url, saved_copy.sha256) and cited_by as a set` (two staging files; expect 2
    versions and `cited_by` of length 3 for inputs `[a,b]` and `[b,c]`).
- [ ] **Step 2:** `cd backend && npx vitest run scripts/lib/sourceStore.test.ts`. Expected: the 4 new tests fail.
- [ ] **Step 3:** Implement the schema, add `law` to `storePaths`, add `walkJson(join(root,'law'))` to
  `validateStore`, and add the merge rule to `mergeStore`.
- [ ] **Step 4:** Run the same command. Expected: all pass. Then `npm run source-store -- validate`. Expected: exit 0.
- [ ] **Step 5:** Commit `sourceStore.ts`, `sourceStore.test.ts`, `README.md`.

### Task 2: `cited_law.py needs`, finding the cited sections

**Files:**
- Create: `backend/scripts/stage5/cited_law.py` (module docstring in the `bill_readers.py` style; this task adds `needs`)
- Test: `backend/scripts/stage5/check_tools.py` (new check functions, registered like the others)

**Interfaces:**
- Produces:
  - `Need = dict(bill, scope, citation_key, citation, unit, kind, bill_date)`, with `kind` ∈ `repeal | delete-entire | act-repeal` and `unit` such as `section`, `subsection (h)`, `subdivision (a)(4)`, `act`.
  - `find_needs(bill_id: str, operative_text: str) -> tuple[list[Need], list[str]]` returns the needs and the UNPARSED section texts. `bill_date` is filled later.
  - `citation_key(state: str, raw: str) -> str` gives the normalised key: `fl:790.33`, `tn:39-17-1313`, `me:25-2003-A`, `oh:9.68`, `mn:624.712`, `or:166.377`, `ky:237.115`, `ut:53-5-703`, `sc:16-23-420`, `sc:act-111-2024`, `wa:9.41.290`, `ca:penal-12021.5`, `us:18-922`.
  - `bill_date(bill_id: str, ds_root: str, dates_tsv: str | None) -> str | None` is the earliest `texts[].date` of the bill's LegiScan dataset JSON under `<ds_root>/<XX>-<sid>/<XX>/*/bill/*.json`. The dataset bill maps to our id the way `bill_skeletons.py` builds `iid` (line 109). Fallback is the `--dates` TSV (`bill\tdate\tsource`); otherwise None.
  - CLI: `needs --table <bill-table-xx.json> (--flagged | --all | --bills <ids> | --truth <tsv>) [--store <dir>] [--ds <dir>] [--dates <tsv>] --out <needs.tsv> [--audit]`. It writes the TSV columns `bill scope citation_key citation unit kind bill_date`. stderr gets `UNPARSED <bill> <text>` and `NO DATE <bill>`. `--audit` prints every section scanned as `HIT|MISS <bill> <first 120 chars>`. Exit 0.
- Sections are split as the measurement script did: at `SECTION n`, `Section n`, `Sec. n` and `SEC. n`. A section is a need only when it removes a unit **and carries no replacement words**: it matches the removal grammar and its text after the citation is under 200 characters (the act case is the same).

- [ ] **Step 1: Write the failing checks** (fixture bill tables and instruments in a temp store, as the existing
  `bill_readers_*` checks build them):
  - `cited_law_needs_reads_each_states_form`: one fixture bill for each form below. Assert the exact `citation_key` and `kind`:
    - `Section 790.33, Florida Statutes, is repealed.` → `fl:790.33` repeal
    - `Section 1 (s. 870.044, F.S.): Section 870.044, Florida Statutes, is repealed.` → `fl:870.044`
    - `Tennessee Code Annotated, Section 39-17-1366(h), is amended by deleting the subsection in its entirety.` → `tn:39-17-1366`, unit `subsection (h)`, delete-entire
    - `Sec. 1 (25 MRSA §2003-A): repealed.` → `me:25-2003-A`
    - `That section 9.68 of the Revised Code is hereby repealed.` → `oh:9.68`
    - `Minnesota Statutes 2020, section 624.712, is repealed.` → `mn:624.712`
    - `ORS 166.377, 166.390 and 166.392 are repealed.` → three needs
    - `The following KRS section is repealed: 237.115 Construction of KRS 237.110 -- ...` → `ky:237.115`
    - `Section 1: Act 111 of 2024 is repealed.` → `sc:act-111-2024` act-repeal
  - `cited_law_needs_skips_a_section_with_new_words`: a repeal followed by 400 characters of new text gives no need, and `--audit` prints it as MISS.
  - `cited_law_needs_prints_unparsed`: `Chapter 70-3 of the Code is repealed.` with state `zz` gives no need and one `UNPARSED` line.
  - `cited_law_needs_one_key_for_two_forms`: `s. 790.33, F.S.` and `Section 790.33, Florida Statutes` give the same key (Review Focus 3).
  - `cited_law_needs_no_date_is_said`: a bill with no dataset file and no `--dates` row gives `NO DATE <bill>` and an empty `bill_date` column.
  - `cited_law_needs_dates_from_dataset`: a fixture dataset JSON with texts dated 2019-08-16 and 2019-12-02 gives `2019-08-16`.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=cited_law_needs python3 -I scripts/stage5/check_tools.py`. Expected: each new check fails (the tool is missing).
- [ ] **Step 3:** Implement `find_needs`, `citation_key`, `bill_date` and the `needs` CLI.
- [ ] **Step 4:** Run the same command. Expected: all pass. **Positive control:** copy the tools to a temp dir, break the Florida grammar, run `check_tools.py --tools <copy>`, and confirm the two Florida-form assertions fail. Write that output in the commit message.
- [ ] **Step 5: Measure on the real tables.**

  ```bash
  for t in ~/Documents/GitHub/.planning/research/s3-prep-gun-policy/stage5/bill-table-??.json; do
    python3 -I scripts/stage5/cited_law.py needs --table $t --all --audit \
      --ds ~/Documents/GitHub/.planning/research/s3-prep-gun-policy/stage5/legiscan/ds --out /tmp/needs-$(basename $t .json).tsv; done
  ```

  Expected: the bills found include the 31 measured in the spec and the parking-lot and SC families. Write the counts, every UNPARSED line and every NO DATE line to `.planning/research/cited-law/needs-audit.md`. A measured bill that is missing is a detector bug to fix before going on.
- [ ] **Step 6:** Commit `cited_law.py` and `check_tools.py`.

### Task 3: Fetch, save, and extract the wording

**Files:**
- Create: `backend/scripts/stage5/_cited_page.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Produces:
  - `ALLOWED_HOSTS: dict[str, list[str]]`: per state, the spec's closed list. A URL matches by host or a subdomain of a listed host.
  - `host_ok(state: str, url: str) -> bool`
  - `fetch(url: str, dest_dir: str, name: str) -> tuple[str, str]` returns `(path, sha256)`. It uses `curl` with the full browser header set from `CC_0424`, saves the bytes, and refuses a body under 2,000 bytes or one that matches the WAF/blocked phrases list (`Access Denied`, `Request Rejected`, `captcha`, `Just a moment`). It never judges by status alone.
  - `page_text(path: str) -> tuple[str, bool]` returns `(normalised text, has_marks)`. HTML goes through `bill_readers.html_marked` and PDF through `pdftotext -enc UTF-8 -layout`. `has_marks` is True when `[-` or `{+` appear.
  - `norm(s: str) -> str` is the one normaliser used for both anchors and page: Unicode NFKC, curly quotes and dashes to ASCII, whitespace runs to one space.
  - `extract(text: str, number: str, start_words: str, end_words: str, cap: int = 12_000) -> str`. It raises `ProofError(reason)` unless `norm(start_words)` and `norm(end_words)` each occur exactly once in `norm(text)`, start before end, and the cited `number` (for example `790.33`, `2003-A`) occurs in the 300 characters before the start. It returns the page's own text from start through end, cut at `cap` characters with a cut note (`prove` passes 60,000 for the `act` kind).
  - `class ProofError(Exception)`

- [ ] **Step 1: Write the failing checks** (local HTML fixtures, no network; `fetch` is checked with a `file://` URL, which `fetch` allows only when `STAGE5_TEST=1`):
  - `cited_page_extracts_the_wording_between_anchors`: a fixture with the heading `790.33 Field of regulation…` and two paragraphs. The returned text starts with the start words and ends with the end words.
  - `cited_page_refuses_an_anchor_not_on_the_page`: `ProofError` whose reason contains `start_words`.
  - `cited_page_refuses_a_page_that_is_not_the_section`: anchors present, but the number is absent from the 300 characters before them (a search-results fixture). `ProofError` (Review Focus 1).
  - `cited_page_refuses_a_waf_page`: a 200-byte "Request Rejected" fixture. `fetch` raises.
  - `cited_page_refuses_an_unlisted_host`: `host_ok('fl', 'https://law.justia.com/...')` is False; `host_ok('fl', 'https://www.flsenate.gov/...')` is True.
  - `cited_page_cuts_at_12000`: a 20,000-character section gives text of 12,000 characters plus the note.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=cited_page python3 -I scripts/stage5/check_tools.py`. Expected: fail.
- [ ] **Step 3:** Implement `_cited_page.py`.
- [ ] **Step 4:** Run again. Expected: pass. **Positive control:** in a tools copy, widen the heading window to the whole page, and watch `cited_page_refuses_a_page_that_is_not_the_section` fail.
- [ ] **Step 5:** Commit.

### Task 4: `cited_law.py prove`, the four proofs, the store and dead ends

**Files:**
- Modify: `backend/scripts/stage5/cited_law.py` (add `prove`)
- Create: `backend/scripts/stage5/_cited_proof.py`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Consumes: Task 2's `Need` and needs TSV; Task 3's `fetch`, `page_text`, `extract`, `host_ok`, `ProofError`; Task 1's file shape.
- Produces:
  - Located record, one JSON per citation in `<run>/located/<citation_key>.json`, written by `locate` (Task 5) or by a collector:

    ```
    {citation_key, kind: "edition"|"history"|"act",
     url, start_words, end_words,
     # edition: url2 (edition N+1, may be absent), cutoff, cutoff2   (cutoff dates from the site constant)
     # history: quote (the history line as on the page)
     # act:     act_date}
    ```

  - `prove_edition(loc, bill_date, pages, ds_root) -> dict`, `prove_history(...)` and `prove_act(...)` each return a `LawVersion` dict or raise `ProofError`. The rules are exactly the spec's step 3, item 4:
    - `edition`: `cutoff < bill_date < cutoff2`, and the wording of N equals the wording of N+1 under `norm`. Otherwise, the no-session rule: `sessions_active(state, cutoff, bill_date, ds_root) -> list[str]` is empty. That function returns the session ids with any bill action dated strictly inside the window, and None when no dataset covers the window (None means not proof). The version's `proof.detail` says which rule held.
    - `history`: the page shows the section as of a date at or after `bill_date` (the current page, or an edition whose cut-off is after it; an older edition's history says nothing about changes after its cut-off), `quote` is on the page, and every 4-digit year in it is less than the bill's year, and every full date in it is before `bill_date`.
    - `act`: `act_date < bill_date`.
  - `covers(version: dict, bill_date: str) -> bool` is the reuse rule (Review Focus 5). For `edition`, `cutoff < bill_date < covers_until` (a no-session version has `covers_until` = the `bill_date` it was proven for, and is re-proven for any other bill). For `history`, the stored `proof.quote` has no year ≥ the bill's year. For `act`, `as_of`'s act date is before `bill_date`.
  - CLI: `prove --needs <needs.tsv> --located <dir> --research <root> [--store <dir>]`. For each need it first checks the store: a version that `covers` the bill is reused and the bill is added to `cited_by`. Otherwise it proves from the located record. Pages are saved to `<root>/cited-law/raw/<scope-dir>/`. On success it writes or merges `law/<scope-dir>/<key>.json`. On `ProofError`, or with no located record after the collector's tries, it appends one dead end: `{at, scope, topic_key, query_or_url: "cited-law <key> for <bill> (<bill_date>): <reason>", result: "nothing", by: "cited_law.py prove"}`. It prints one line per need (`PROVEN`, `REUSED`, `DEAD END <reason>`). Exit 0, or 2 on a broken input.
- [ ] **Step 1: Write the failing checks.** Each pairs a passing fixture with one tamper, and asserts the tamper is present before asserting the refusal:
  - `cited_proof_edition_bracket`: N (cutoff 2019-06-30) and N+1 (cutoff 2020-06-30) have the same text, and the bill is dated 2019-08-16, so it is PROVEN. Tamper A: N+1's text differs → refused. Tamper B: the bill is dated 2020-08-01, after cutoff2 → refused.
  - `cited_proof_history`: `PL 2015, c. 327, §4 (NEW).` on the current page with a bill in 2017 is PROVEN. Tamper: the same line on an edition whose cut-off is before the bill → refused. Tamper: the bill is in 2015 → refused (same year). Tamper: the quote is not on the page → refused.
  - `cited_proof_act`: act date 2024-03-07 with a bill on 2024-12-11 is PROVEN. Tamper: the bill is dated 2024-03-01 → refused.
  - `cited_proof_no_session_rule`: edition N+1 lacks the section (a fixture of the flsenate index page, HTTP 200), and a fixture dataset whose bill actions all fall outside the window gives PROVEN with detail `no session`. Tamper A: one bill action dated inside the window → refused, naming the session. Tamper B: no dataset for the state → refused.
  - `cited_proof_reuse_covers`: a stored edition version with `covers_until` 2020-06-30 is REUSED for a bill dated 2020-01-10, and is a new proof for a bill dated 2021-01-10.
  - `cited_proof_dead_end_written_once`: a failing proof appends one dead end, and a second run inside 183 days appends none (`source-store validate` stays clean, with no duplicates).
  - `cited_proof_store_validates`: after a PROVEN run, `npx tsx scripts/source-store.ts validate --root <tmp store>` exits 0. This check is skipped with a printed SKIP when `node_modules` is absent.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=cited_proof python3 -I scripts/stage5/check_tools.py`. Expected: fail.
- [ ] **Step 3:** Implement `_cited_proof.py` and `prove`.
- [ ] **Step 4:** Run again. Expected: pass. **Positive control:** in a tools copy, make `sessions_active` return `[]` always, and watch `cited_proof_no_session_rule` tamper A fail.
- [ ] **Step 5:** Commit.

### Task 5: `cited_law.py locate`, the store, fixed patterns, collectors and the guard

**Files:**
- Modify: `backend/scripts/stage5/cited_law.py` (add `locate`)
- Create: `.claude/skills/season-topic-prep/templates/stage5-cited-law-collector-prompt.md`
- Test: `backend/scripts/stage5/check_tools.py`

**Interfaces:**
- Consumes: the needs TSV; the store (`law/`, `instruments/`, `dead-ends.jsonl`); Task 4's `covers`.
- Produces:
  - `EDITION_SITES: dict[str, dict]` gives, for each state, `url(year, section) -> str` and `cutoff(year) -> date`:
    - `fl`: `https://www.flsenate.gov/Laws/Statutes/{year}/{section}`, cutoff `{year}-06-30`
    - `mn`: `https://www.revisor.mn.gov/statutes/{year}/cite/{section}`, cutoff `{year}-07-31`
    - `or`: ORS archive editions, odd years only. The builder confirms the URL form on the live site and writes it in the commit.
    - `us`: `uscode.house.gov` release points. Confirmed the same way.

    Each cutoff is a constant checked against the site's own statement of what an edition includes. Each check's evidence (URL and quoted words) goes in the code comment.
  - `locate --needs <needs.tsv> --out <run dir> [--store <dir>] [--tries-file <run>/tries.json]` resolves each citation key that has no covering store version and no dead end younger than 183 days:
    - (a) `act-repeal`: an instrument in the store whose enrolled saved copy is that act gives a located record of kind `act`, with no agent.
    - (b) an `EDITION_SITES` state gives two edition URLs (N = latest cutoff before `bill_date`, N+1; N+1 is left out when that edition is not published yet or no longer holds the section, and `prove` then tries the no-session rule), a located record of kind `edition`, and its anchors from the edition-N page heading. The anchors are found by the script, by the section-number heading pattern of that site.
    - (c) anything else gives one collector prompt `<run>/collect/<key>.md` and one row in `<run>/collect/jobs.tsv` (`collect-<key>\t<file>\tsonnet\tWebSearch,WebFetch,Write`).
  - The guard: `tries.json` counts the jobs written for each key across re-runs of `locate`. A key at 2 is not written again: it becomes `GUARD <key>` on stderr and exit 3, with nothing spent.
  - Collector prompt slots: `{{CITATION}} {{STATE}} {{BILL_DATE}} {{HOSTS}} {{OUT}}`. It tells the agent to find official pages only, on the listed hosts, and to write only the located-record JSON. It describes each proof kind in one plain paragraph and gives the Ohio and Maine examples from the spec. It says the agent's own words are never shown, so it must copy `start_words`, `end_words` and `quote` exactly from the page. When nothing is found it writes `{"citation_key": ..., "none": "<what was tried>"}`.
- [ ] **Step 1: Write the failing checks.**
  - `cited_locate_uses_the_store_act`: a fixture store holding `SC-H-3594-2024` with an enrolled saved copy writes a located `act` record and no job.
  - `cited_locate_fl_edition_urls`: a need with bill_date 2019-08-16 gets the 2019 and 2020 URLs.
  - `cited_locate_writes_a_collector_job`: a need for `oh:9.68` gives one jobs.tsv row with model `sonnet`, a prompt with no `{{` left, and the hosts list `codes.ohio.gov`.
  - `cited_locate_skips_covered_and_dead`: a covered key and a 10-day-old dead end give no job. A 200-day-old dead end gives a job.
  - `cited_locate_guard_stops_at_two`: three `locate` runs on the same key give two jobs, then exit 3 with `GUARD`.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=cited_locate python3 -I scripts/stage5/check_tools.py`. Expected: fail.
- [ ] **Step 3:** Implement `locate`, `EDITION_SITES` and the template. Confirm the OR and US URL forms and every cutoff on the live sites with `curl`, judging by content.
- [ ] **Step 4:** Run again. Expected: pass. **Positive control:** in a tools copy, set the guard to 3, and watch `cited_locate_guard_stops_at_two` fail.
- [ ] **Step 5:** Commit.

### Task 6: The reader prompt carries the law

**Files:**
- Modify: `backend/scripts/stage5/bill_readers.py` (`prompts`; module docstring)
- Modify: `.claude/skills/season-topic-prep/templates/stage5-bill-reader-prompt.md` (new slot and wording)
- Test: `backend/scripts/stage5/check_tools.py` (new checks; existing `bill_readers_*` checks updated for the slot)

**Interfaces:**
- Consumes: `cited_law.find_needs`, `cited_law.bill_date`, the store's `law/` files and `dead-ends.jsonl`, and Task 4's `covers`.
- Produces: `cited_block(bill: str, inst: dict, store: str, ds: str | None, dates: str | None) -> tuple[str, list[str]]` returns `(block text or "(none)", unresolved citation keys)`.
  - The template, after "### The whole bill", gets the exact heading and lead from the spec's step 5: "### The law this bill repeals or deletes (NOT part of the bill)". Each found item reads: `<citation>, <unit if not section> — <proof detail>, before this bill (<bill_date>).`, then a `Source: <url>` line and a text block. Each not-found item reads: `<citation> — not found: no wording proven to be from before this bill is on file. If the bill cannot be read without it, answer cannot-read.`
  - "What to answer" gains one sentence: `The law section shows what the bill removes; decide what a Yes on the bill supports, and copy your sentence from the bill, never from the law section.`
  - `prompts` takes new options `--ds <dir>` and `--dates <tsv>`. The scrub applies to the block. The bill-naming check is unchanged (the block counts as the bill's own section). A total over 30,000 characters is cut with a note.
  - `prompts` exits 2 and writes nothing when any flagged bill has an unresolved key (no covering version and no dead end): `cited law not looked up for <bill>: <keys>. Run cited_law.py needs / locate / prove first.`
- [ ] **Step 1: Write the failing checks.**
  - `bill_readers_prompts_carry_the_cited_law`: a flagged fixture bill `Section 790.33, Florida Statutes, is repealed.` with a proven store file. The prompt holds the heading, the wording, the source URL and the date line, and `(none)` is absent.
  - `bill_readers_prompts_say_not_found`: the same bill with a dead end instead. The prompt holds `not found` and `answer cannot-read`.
  - `bill_readers_prompts_refuse_unlooked`: neither a law file nor a dead end gives exit 2, the message, and no files written.
  - `bill_readers_prompts_label_the_subsection`: a TN `subsection (h)` need. The line names `subsection (h)` and the text is the whole section (Review Focus 4).
  - `bill_readers_prompts_scrub_the_law`: a roster name inside the law wording shows as `[a person]`.
  - Update the existing `bill_readers_*` checks so their fixtures carry no repeal (the block is `(none)`). They must pass unchanged otherwise.
- [ ] **Step 2:** `CHECK_TOOLS_ONLY=bill_readers python3 -I scripts/stage5/check_tools.py`. Expected: the new checks fail and the old ones pass.
- [ ] **Step 3:** Implement `cited_block`, the slot, the refusal and the template text.
- [ ] **Step 4:** Run the whole suite: `python3 -I scripts/stage5/check_tools.py`. Expected: exit 0. **Positive control:** in a tools copy, remove the refusal, and watch `bill_readers_prompts_refuse_unlooked` fail.
- [ ] **Step 5:** Commit.

### Task 7: Live run on the truth bills, docs, and report

**Files:**
- Modify: `backend/scripts/stage5/README.md` (a "Cited law" section: the four commands in order, where pages and store files go, the guard)
- Create: `.planning/research/cited-law/RESULTS.md` (local, not committed)
- Card wiring: **not on this branch.** The reader steps are on #2240 (`feat/stance-cards-auto`). Write the card A
  addition (the four-line block from the spec's "Where it runs") into `RESULTS.md` as the follow-up to apply after
  #2240 merges.

- [ ] **Step 1:** Run `needs --truth ~/Documents/GitHub/.planning/research/bill-reader-calibration/truth-gun-policy.tsv` across the gun-policy tables. Expected: needs for the 14 truth bills named in the spec. Name any that are missing.
- [ ] **Step 2:** Run `locate`, then `wave.py <run>/collect/jobs.tsv --out <run>/wave --add-dir <run>` for the collectors (no yes needed, per the spec; the guard applies), then `prove`.
- [ ] **Step 3: Check by hand, as an independent control.** For each PROVEN citation, open the saved page, compare the stored wording to the page, and confirm the two dates of the proof. Record which proof kind each used. For FL 790.33, compare against the 2019 PDF of the Florida Statutes, if the site offers one.
- [ ] **Step 4:** Build reader prompts for the 14 truth bills into a scratch folder (`prompts` with a temp table copy whose 14 rows carry a flag), and read two of them in full: one PROVEN and one not-found. **No reader run.** The third calibration waits for Chris.
- [ ] **Step 5:** Write `RESULTS.md` with these sections: counts (needs, proven by kind, reused, dead ends with reasons), the Ohio and Tennessee outcome, lookup cost (from `stage5_usage.py`), the card A follow-up text, and any UNPARSED or NO DATE lines. Run `npm run source-store -- validate` (exit 0). Commit the store files, the README and the plan's last check marks.
- [ ] **Step 6:** Push the branch and open a **draft** PR based on `feat/stance-bill-readers`. The body has the spec link, `RESULTS.md`'s counts, and "stacked on #2238; never merged without Chris". Report to Chris in plain English.
