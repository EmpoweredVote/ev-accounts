# Local Inventory (first three cities) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce a topic-blind inventory of council action and local coverage for Bloomington IN, Saint Paul MN and Charlotte NC, and a city × topic table that shows where evidence exists and from which source.

**Architecture:** Collectors write one JSON inventory file per city and pass into a local research folder. A small zod schema and two CLIs in `backend/scripts/local-inventory/` validate those files and roll them up into one markdown table. Nothing is written to the database; nobody is seated.

**Tech Stack:** TypeScript (`tsx`), zod, vitest, the existing `stance-news` tools and On the Record API, `source-collector` subagents for collection.

**Spec:** `docs/superpowers/specs/2026-11-24-local-stance-research-design.md` (Phase 1 only, first three cities). Phases 2–4 and the other 23 cities get their own plans after the gate in Task 8.

## Global Constraints

- No database write, revision row, migration or `--season draft` batch. Read-only `SELECT`s only.
- The inventory counts and tags. It never judges, rates or places a person on a scale.
- No party names in any output file.
- Fetching: one item at a time for meeting and bill portals; no loops or scripted bulk requests. An open data API may be read in bulk. A blocked portal is a gap, never "none".
- Never source a name, a date or a count from a WebFetch summary. Confirm it in the downloaded page text (`curl` once, then `grep`; `pdftotext -layout` for a PDF).
- A council item counts as a record only once its operative text has been read (`text_read: true`).
- Research folder: `~/Documents/GitHub/.planning/research/local-inventory/`, one subfolder per city (`bloomington-in/`, `saint-paul-mn/`, `charlotte-nc/`). Local, never pushed. 🔴 Topic-prep drafters must not read it: it names instruments and votes.
- Repo code: worktree `~/Documents/GitHub/_worktrees/ev-accounts/local-inventory`, branch `feat/local-inventory`, from `origin/master`. Commit with an explicit pathspec (`git commit -F msg -- <paths>`). Opening the PR needs the owner's yes.
- Every file path passed to an `npm run … --prefix backend` command is absolute.
- Jurisdiction claims before a city is worked: `place:1805860` (Bloomington), `place:2758000` (Saint Paul), `place:3712000` (Charlotte). Confirm each GEOID against `essentials.governments.geo_id` before claiming.
- Before Task 6 and Task 7, the owner has agreed the split of work with Chris Cantrell (both cities are in the Knight programme). Reuse his corpora and batches; do not re-collect them.

## Review Focus

1. A city whose minutes portal was blocked: the table must print `blocked`, not `0`, for that city's council columns.
2. A `topic_key` that is not in the Season 3 draft list and is not `none`: the validator must reject the file.
3. An item with `text_read: false`: it must not be counted as a named record.
4. The same item present in both the full and the deep pass file: it must be counted once.
5. A city where every vote is unanimous, or every count is zero: the table must print a warning line for that city (a uniform answer may be a broken collector).

---

## File Structure

| File | Responsibility |
|---|---|
| `backend/scripts/local-inventory/schema.ts` | zod schema and types for one inventory file |
| `backend/scripts/local-inventory/validate.ts` | CLI: validate files against the schema, the topic list and the window |
| `backend/scripts/local-inventory/rollup.ts` | Pure `rollup()` plus CLI: inventory files → markdown table |
| `backend/scripts/local-inventory/schema.test.ts`, `rollup.test.ts` | vitest |
| `backend/scripts/local-inventory/README.md` | How to run a city |
| `.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md` | The collector brief |
| `<research>/topics.json` | Season 3 draft topic keys (exported, read-only) |
| `<research>/<city>/full.json`, `deep.json`, `run-log.json`, `dl/` | Per-city output |
| `<research>/REPORT.md` | Table plus findings for the owner |

---

### Task 1: Inventory schema and validator

**Files:**
- Create: `backend/scripts/local-inventory/schema.ts`, `validate.ts`
- Test: `backend/scripts/local-inventory/schema.test.ts`

**Interfaces:**
- Produces:
  - `InventoryFileSchema` (zod) and `type InventoryFile`
  - `validateInventory(file: unknown, topicKeys: string[]): { ok: boolean; errors: string[] }`
  - CLI: `npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> <abs file>…` — exit 0 when all pass, exit 1 naming each error.

Shape (field names are fixed; later tasks rely on them):

```ts
InventoryFile = {
  city: { name: string; state: string; scope: string /* "place:<7 digits>" */ };
  pass: 'full' | 'deep';
  window: { from: string; to: string };            // YYYY-MM-DD
  collected_at: string; collector: string;
  portals: { name: string; url: string; status: 'works' | 'blocked' | 'needs-browser'; note: string }[];
  council_source: 'read' | 'blocked';              // could the council record be read at all
  items: {
    id: string;                                    // "<scope>:<date>:<item_no>"
    date: string; body: string; item_no: string; title: string;
    instrument: 'ordinance' | 'resolution' | 'motion' | 'budget' | 'appointment' | 'contract' | 'other';
    record_type: 'ACTION_ITEM_NAMED' | 'ACTION_ITEM_TALLY' | 'CONSENT' | 'OTHER';
    split: boolean | null; tally: string | null;
    members: { name: string; vote: 'yes' | 'no' | 'abstain' | 'absent' | 'recused' }[];
    sponsors: string[];
    mayor_act: 'signed' | 'vetoed' | 'proposed' | 'none' | 'unknown';
    subject: string;                               // plain words, written BEFORE topic_key
    topic_key: string;                             // a Season 3 draft key, or "none"
    text_read: boolean;
    url_item: string | null; url_minutes: string | null;
    names_from: 'page text' | 'pdf text' | 'open data' | 'reader summary' | 'news';
    notes: string;
  }[];
  coverage: {
    outlet: string; url: string; date: string; headline: string;
    subject: string; topic_key: string;
    members_quoted: string[]; direct_quote: boolean;
  }[];
  searched: string[]; blocked: string[];
}
```

- [ ] **Step 1: Write the failing tests** in `schema.test.ts`, each on a minimal valid fixture changed in one way:

```ts
it('accepts a minimal valid file', …)                       // ok === true
it('rejects a topic_key that is neither listed nor "none"', …) // errors[0] contains 'topic_key'
it('rejects ACTION_ITEM_NAMED with no members', …)
it('rejects an empty subject', …)
it('rejects an item dated outside the window', …)
it('rejects names_from "reader summary" on ACTION_ITEM_NAMED', …) // names must come from the record
it('rejects a scope that is not place:<7 digits>', …)
it('rejects council_source "blocked" with items present', …)
```

- [ ] **Step 2: Run** `npm run test:unit --prefix backend -- scripts/local-inventory/schema.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `schema.ts` and `validateInventory`; cross-field rules go in `validateInventory`, not in zod refinements, so each error names the item `id`.
- [ ] **Step 4: Implement** `validate.ts` (argv parsing only; reads `topics.json` as `string[]`).
- [ ] **Step 5: Run the tests** — expect PASS. Then run the CLI on a deliberately broken copy of the fixture and confirm exit 1 with the item id printed (watch the control fail before trusting a pass).
- [ ] **Step 6: Commit** `git commit -F msg -- backend/scripts/local-inventory/schema.ts backend/scripts/local-inventory/validate.ts backend/scripts/local-inventory/schema.test.ts`

### Task 2: Rollup table

**Files:**
- Create: `backend/scripts/local-inventory/rollup.ts`
- Test: `backend/scripts/local-inventory/rollup.test.ts`

**Interfaces:**
- Consumes: `InventoryFile` from Task 1.
- Produces:
  - `rollup(files: InventoryFile[]): Rollup` where

```ts
Rollup = {
  cells: { city: string; topic_key: string;
           named_split: number; named_unanimous: number; tally_only: number; consent: number;
           members_with_named_record: number;
           coverage_items: number; direct_quote_items: number }[];
  none_subjects: { city: string; subject: string; items: number }[];
  city_notes: { city: string; council: 'read' | 'blocked'; warnings: string[] }[];
}
```
  - `renderMarkdown(r: Rollup): string`
  - CLI: `npx tsx scripts/local-inventory/rollup.ts --out <abs REPORT-table.md> <abs file>…`

- [ ] **Step 1: Write the failing tests** (these are the Review Focus lines):

```ts
it('counts an item present in full and deep once (same id)', …)
it('does not count text_read:false as a named record', …)          // lands in no named_* column
it('prints "blocked" for a city whose council_source is blocked', …) // renderMarkdown contains '| blocked |'
it('warns when every named vote in a city is unanimous', …)         // warnings includes 'all named votes unanimous'
it('warns when a city has zero items and council_source is read', …)
it('groups topic_key "none" items under none_subjects by subject', …)
it('counts distinct members across items for members_with_named_record', …)
```

- [ ] **Step 2: Run** the test file — expect FAIL.
- [ ] **Step 3: Implement** `rollup` and `renderMarkdown`. One table row per city × topic with at least one count; a second table for `none_subjects`; a third for `city_notes`.
- [ ] **Step 4: Run the tests** — expect PASS.
- [ ] **Step 5: Commit** with an explicit pathspec for the two files.

### Task 3: Collector brief, topic list and README

**Files:**
- Create: `.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md`, `backend/scripts/local-inventory/README.md`
- Create (research folder, not committed): `<research>/topics.json`

- [ ] **Step 1: Export the topic list.** Write one SQL file selecting `topic_key` for the Season 3 draft (`inform.season_questions` joined to `inform.compass_topics`, season `number = 3`), run it with `npm run db:ro --prefix backend -- --file <abs .sql> --json`, and save the keys as a JSON array to `<research>/topics.json`. Check the count against `npm run source-store --prefix backend -- topic-list-hash --season draft`.
- [ ] **Step 2: Write the brief**, modelled on `templates/BRIEF-census-local.md`, with these differences stated in it:
  - It is topic-blind: record every item taken up on its own, on any subject.
  - `subject` is written in plain words first; `topic_key` is chosen second, from the list pasted into the brief, or `none`.
  - Output is one file matching Task 1's shape, at the path the task line names; write it early and update it per meeting.
  - The fetching and no-invention rules from Global Constraints, verbatim.
  - Coverage section: use `backend/scripts/stance-news/` (`sweep.py` and `small_outlet.py`, both, then `funnel.py`); a quote counts as `direct_quote` only when attributed to the member next to a speech verb, and identity is confirmed from the article's own introduction (README rules 3 and 4).
  - Caps as placeholders: `{{WEBSEARCH_CAP}}`, `{{WEBFETCH_CAP}}`.
  - Return a summary of at most 150 words: counts per record type, portals blocked.
- [ ] **Step 3: Write the README**: the three commands (validate, rollup, and the `run-log.json` fields `hours`, `websearches`, `webfetches`, `agent_tokens`), and where output lives.
- [ ] **Step 4: Commit** the brief and the README with an explicit pathspec.

### Task 4: Bloomington — full pass

**Files (research folder):** `bloomington-in/full.json`, `run-log.json`, `dl/`

- [ ] **Step 1:** Confirm the GEOID in `essentials.governments`, then `npm run steward --prefix backend -- claim place:<geoid> --purpose "local inventory pilot"`.
- [ ] **Step 2: Find the record.** Locate the city's own legislation and minutes pages for the Common Council; record each portal in `portals` with its status. Read On the Record first for 2026: `GET https://accounts-api.empowered.vote/api/meetings` (filter city Bloomington), agenda items and votes per meeting.
- [ ] **Step 3: Set the window** to the last full council year, 2025-11-24 to 2026-11-23.
- [ ] **Step 4: Collect council action** with the brief (one `source-collector` agent, or inline). Every item taken up on its own, with members' votes as the minutes name them.
- [ ] **Step 5: Collect coverage** with the `stance-news` tools; config lists the ten officials' exact names and aliases and the local outlets found.
- [ ] **Step 6: Identity check.** Match every printed member name to the council roster by whole name; list any that do not match in `notes`. Do not match on surname alone.
- [ ] **Step 7: Validate.** `npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> <abs full.json>` — expect exit 0.
- [ ] **Step 8: Positive control.** Pick one vote already in `meetings.votes` (for example the 5–4 vote of 2026-06-10) and confirm the collected file holds it with the same nine names and positions. A file that lacks it is not trusted.
- [ ] **Step 9:** Fill `run-log.json`.

### Task 5: Bloomington — deep pass

**Files (research folder):** `bloomington-in/deep.json`

- [ ] **Step 1: Set the window.** From the longest-serving sitting member's first term start (read `essentials.office_terms`; cap at 2020-11-24) to 2025-11-23.
- [ ] **Step 2: Collect**, limited to subjects that Task 4 tagged with a topic key or put on the `none` list. Same brief, same checks.
- [ ] **Step 3: Validate** — expect exit 0.
- [ ] **Step 4: Per-year yield.** Count named records per topic per year across `full.json` and `deep.json`, and how many sitting members each year adds a first named record for. Save as `bloomington-in/depth.md`. This is what the owner uses to set the depth for other cities.

### Task 6: Saint Paul — full pass

- [ ] **Step 1:** Confirm with the owner that the split with Chris Cantrell is agreed. Read his batch `2026-10-04-knight-mn-cities` and its corpus; list what it already holds in `saint-paul-mn/already-held.md`.
- [ ] **Step 2:** Claim `place:<geoid>` after confirming it.
- [ ] **Step 3–8:** As Task 4 Steps 2–9, with council action from the city's Legistar (`backend/scripts/stance-news/legistar_matters.py`, `legistar_votes.py`) where it serves votes, and coverage reused from the existing corpus before any new sweep.
- [ ] **Step 9: Positive control.** One ordinance vote already cited in an approved Saint Paul row must appear in `full.json` with the same members.

### Task 7: Charlotte — full pass

- [ ] **Step 1–2:** As Task 6 Steps 1–2, with batch `2026-10-02-knight-clt-city`.
- [ ] **Step 3–8:** As Task 4 Steps 2–9. `charlottenc.gov` returned 403 to `curl` on 2026-11-24: send the full browser header set first (Accept, Accept-Language, `sec-ch-ua*`, `Sec-Fetch-*`, Upgrade-Insecure-Requests); if still blocked, use the browser and mark the portal `needs-browser`.
- [ ] **Step 9: Positive control.** The data-centre moratorium (passed 11–0 twice, per the `stance-news` README) must appear as `ACTION_ITEM_NAMED`, `split: false`.
- [ ] **Step 10:** While in the city's election pages, confirm the 2027 election date and record the page and quote for the design's table.

### Task 8: Report and gate

**Files:** `<research>/REPORT-table.md`, `<research>/REPORT.md`

- [ ] **Step 1: Roll up.** `npx tsx scripts/local-inventory/rollup.ts --out <abs REPORT-table.md> <abs full.json × 3> <abs deep.json>` — read every warning line and resolve or explain it.
- [ ] **Step 2: Write `REPORT.md`**, in plain English, leading with the answers:
  - which topics have named records in two or three of the three cities, and which in none;
  - how many named records are unanimous and how many split — what rule R1 (unanimous counts) would add;
  - which source produced the records per city (minutes, open data, On the Record, news);
  - the `none` list: local issues with records that fit no topic;
  - what the Bloomington deep pass added per year, with a recommended depth;
  - cost per city from the three `run-log.json` files, and what was blocked;
  - a proposed order for vetting topics, and any change to the brief or schema before the other 23 cities.
- [ ] **Step 3: Run the full unit suite** `npm run test:unit --prefix backend` — expect PASS.
- [ ] **Step 4:** Ask the owner for a yes to open the PR for `backend/scripts/local-inventory/` and the brief. The research folder is not pushed.
- [ ] **Step 5: Stop.** The owner reads `REPORT.md` and decides the depth, the rule list for ruling, and whether the method runs unchanged on the other 23 cities. That is a new plan.
