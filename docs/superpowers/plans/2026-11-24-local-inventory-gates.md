# Local Inventory Gates (Stage L) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the per-city gates (G1–G8), the trust file and the documents that make a local inventory
usable as the census for `season-topic-prep` Stages 0–5.

**Architecture:** Pure TypeScript modules under `backend/scripts/local-inventory/`, each with a thin CLI
`main` and a vitest file beside it, following the existing `schema.ts` / `rollup.ts` pattern (zod shapes,
no database, no network). Judgment work (tagging, second reading, hand-read minutes) is done by briefed
subagents and people; the tools only draw samples, compare files, plant faults, hash and refuse.

**Tech Stack:** TypeScript, zod, vitest, `tsx`, `node:crypto`. No new dependency.

**Spec:** `docs/superpowers/specs/2026-11-24-local-inventory-gates-design.md` (read it first; this plan
argues from it). Background: `docs/superpowers/specs/2026-11-24-local-stance-research-design.md`.

## Global Constraints

- Work only in the worktree `~/Documents/GitHub/_worktrees/ev-accounts/local-inventory`, branch
  `feat/local-inventory`. Never `checkout`/`switch` there. Never commit in the main checkout or the
  workspace root.
- Commit with an explicit pathspec: `git commit -m "…" -- <paths>`. No `git add -A`.
- **No push, no PR, no database write, no migration, no `--season draft` batch** without the owner's
  explicit yes. No task below needs a database.
- Every test is watched failing before its code is written. Every gate's failing case is a test.
- A detector prints the count it examined, not only its verdict.
- No party names in any output, fixture or document.
- Pass marks, copied from the spec, never tuned: G7 at most **1 of 30**; G8 "no topic" kept **≥ 95%**,
  same topic **≥ 90%**, same item kind **≥ 90%**; small stratum = **fewer than 20** items; pattern minimum
  **5** votes cast; G8 quotas **40 / 40 / 20**; G3 **2** known votes, **1** split; G4 **3** faults.
- Run tests from `backend/`: `npx vitest run scripts/local-inventory/<file>.test.ts`. Before each commit
  also run `npx vitest run scripts/local-inventory scripts/lib/gatePrescreen.test.ts` and `npx tsc --noEmit
  -p .` (or the repo's typecheck script if it differs; check `package.json`).
- CLI file arguments are absolute paths (npm switches into `backend/`).
- Research output lives in `<research root>/local-inventory/<city-slug>/`, never in the repo and never in
  the session scratchpad.

## Review Focus

Inputs the spec implies and a reasonable person would expect handled. Each has a test in the task named.

1. **A member's name printed differently in the feed and the roster** (accent, middle initial, "Jr.",
   case). Expected: matched by a normalised name; a name that fits two roster members is an error naming
   both, never a silent match. → Task 1.
2. **A vote on the day a term starts or ends, and a member who left and came back.** Expected: both
   bounds inclusive; two roster rows for one person both honoured. → Task 1.
3. **A stratum smaller than its quota, or empty.** Expected: taken whole; an empty stratum is reported as
   "0 of 0, not measured", never as 100%. → Tasks 4 and 5.
4. **A tally that is not plain `Y-N`** (`7-0-2`, `Passed 6-1`, null). Expected: the planted tally fault
   refuses to build on an item whose tally the checks cannot read, instead of planting a fault nothing can
   catch. → Task 6.
5. **A hashed file deleted or renamed after trust was written.** Expected: `--check` says stale and names
   the file; it does not crash and does not pass. → Task 9.

---

## File structure

All under `backend/scripts/local-inventory/` unless a path says otherwise.

| File | Responsibility |
|---|---|
| `roster.ts` (new) | Roster file shape, name normalisation, who sat on a date |
| `schema.ts` (modify) | New item fields; strict rules (G1) when a roster is given |
| `validate.ts` (modify) | `--roster`, `--strict` flags |
| `known.ts` (new) | Compare `known-votes.json` with inventory files (G3) |
| `sample.ts` (new) | Pre-registration shape and hash, seeded draws (G5 meeting, G7, G8) |
| `agreement.ts` (new) | The three G8 figures and the disagreement list |
| `plant.ts` (new) | Build the three G4 fault copies, assert each is present |
| `confirm.ts` (new) | `confirmations.json` shape; is a worked-out vote confirmed |
| `rollup.ts` (modify) | Records vs leads; one ruled vote rule; provisional patterns |
| `census.ts` (new) | Trust refusal; records → census and `gates.tsv` rows; confirmed patterns |
| `trust.ts` (new) | Gather gate results, hash inputs, write and `--check` the trust file |
| `backend/scripts/lib/gatePrescreen.ts` (modify) | `cityCouncil` option (LR1) |
| `docs/codebook/local-inventory-tagging.md` (new) | The tagging codebook, versioned |
| `.claude/skills/season-topic-prep/LOCAL.md` (new) | Stage L, step by step |
| `.claude/skills/season-topic-prep/SKILL.md`, `RULINGS.md` (modify) | Pointer section; "Local rulings" |
| `.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md` (modify), `BRIEF-second-reader-local.md` (new) | Briefs |

Shared types used across tasks (defined in the task shown):

```ts
// roster.ts (Task 1)
export interface RosterMember { name: string; seat: string; from: string; to: string | null; source_url: string; store_path: string }
export interface RosterFile { city: { name: string; state: string; scope: string }; members: RosterMember[] }
// schema.ts (Task 2) — additions to InventoryItem
status?: 'lead' | 'record'; deciding_quote?: string; text_store_path?: string;
own_item?: { confirmed: boolean; source: string };
members: { name: string; vote: 'yes'|'no'|'abstain'|'absent'|'recused'; derived?: boolean }[];
```

---

### Task 1: Roster by date

**Files:** Create `roster.ts`, `roster.test.ts`.

**Interfaces — produces:**
- `RosterFileSchema` (zod), types `RosterFile`, `RosterMember` (above). `from`/`to` are `YYYY-MM-DD`;
  `to: null` means sitting. `source_url` and `store_path` are non-empty.
- `normName(s: string): string` — NFD, strip combining marks, lower-case, drop punctuation, drop
  suffixes `jr sr ii iii iv`, drop single-letter tokens (middle initials), collapse spaces.
- `seatedOn(roster: RosterFile, date: string): RosterMember[]` — bounds inclusive.
- `matchMember(roster: RosterFile, printedName: string, date: string): { member: RosterMember } | { error: string }`
  — matches on `normName` equality among `seatedOn`; if none, falls back to a unique surname (last token)
  match among `seatedOn`; two candidates → error naming both; none → error.
- `validateRoster(r: unknown): { ok: boolean; errors: string[] }` — shape, `from <= to`, and no two rows
  for the same `normName` with overlapping dates.

- [ ] **Step 1: Write failing tests** in `roster.test.ts`:

```ts
const R: RosterFile = { city: { name: 'Testville', state: 'IN', scope: 'place:1800000' }, members: [
  { name: 'José Peña-Ruiz', seat: 'D1', from: '2024-01-01', to: '2025-06-30', source_url: 'u', store_path: 'p' },
  { name: 'Ann B. Smith', seat: 'D2', from: '2024-01-01', to: null, source_url: 'u', store_path: 'p' },
  { name: 'Al Smith Jr.', seat: 'D3', from: '2025-07-01', to: null, source_url: 'u', store_path: 'p' },
  { name: 'José Peña-Ruiz', seat: 'AL', from: '2026-01-01', to: null, source_url: 'u', store_path: 'p' },
]};
it('normalises accents, initials and suffixes', () => {
  expect(normName('José PEÑA-Ruiz')).toBe('jose pena ruiz');
  expect(normName('Ann B. Smith')).toBe('ann smith');
  expect(normName('Al Smith Jr.')).toBe('al smith');
});
it('bounds are inclusive', () => {
  expect(seatedOn(R, '2025-06-30').map(m => m.seat)).toEqual(['D1', 'D2']);
  expect(seatedOn(R, '2025-07-01').map(m => m.seat)).toEqual(['D2', 'D3']);
});
it('honours a member who left and came back', () => {
  expect('error' in matchMember(R, 'Jose Pena-Ruiz', '2025-09-01')).toBe(true);
  expect('member' in matchMember(R, 'Jose Pena-Ruiz', '2026-02-01')).toBe(true);
});
it('refuses a surname that fits two seated members', () => {
  const r = matchMember(R, 'Smith', '2025-08-01');
  expect('error' in r && r.error).toMatch(/Ann B\. Smith.*Al Smith Jr\./);
});
it('matches a unique surname', () => {
  expect('member' in matchMember(R, 'Smith', '2024-03-01')).toBe(true);
});
it('rejects overlapping rows for one person', () => {
  const bad = structuredClone(R); bad.members[3].from = '2025-01-01';
  expect(validateRoster(bad).ok).toBe(false);
});
it('rejects a member with no source', () => {
  const bad = structuredClone(R); bad.members[0].source_url = '';
  expect(validateRoster(bad).ok).toBe(false);
});
```

- [ ] **Step 2:** Run `npx vitest run scripts/local-inventory/roster.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `roster.ts` to the interfaces above.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit `feat(local-inventory): roster by date with name matching` with the two paths.

---

### Task 2: Schema additions and the strict (G1) rules

**Files:** Modify `schema.ts`, `schema.test.ts`, `validate.ts`, `fixture.ts`.

**Interfaces:**
- Consumes: `RosterFile`, `matchMember` (Task 1).
- Produces:
  - New optional `ItemSchema` fields: `status`, `deciding_quote`, `text_store_path`, `own_item`,
    `members[].derived` (shapes in "Shared types"). Existing pilot files still parse.
  - `validateInventory(file: unknown, topicKeys: string[], opts?: { roster?: RosterFile; strict?: boolean }): ValidationResult`
    — third argument optional, existing behaviour unchanged without it.
  - `isRecord(it: InventoryItem): boolean` — `status === 'record'`.
  - `fixture()` gains a second export `strictFixture(): { file: InventoryFile; roster: RosterFile }`, a
    file that passes strict validation (2 members, one split record with all new fields, one lead).
  - `validate.ts` flags: `--roster <abs roster.json>`, `--strict`. `--strict` without `--roster` is exit 2.
    The OK line prints `N items, M records, K voters checked against the roster`.

**Strict rules** (each error names the item id; all apply only when `strict` is true):
1. every item has `status`;
2. a `record` has non-empty `deciding_quote` and `text_store_path`, and `text_read === true`;
3. `item_kind` is present on every on-topic `record` and absent on every `lead` and every `none` item;
4. `record_type === 'CONSENT'` ⇒ `status === 'lead'` (LR4);
5. an on-topic `record` with `record_type === 'ACTION_ITEM_NAMED'` has `own_item.confirmed === true` with
   a non-empty `source` (G5c);
6. `item_kind === 'statement'` ⇒ `sponsors.length > 0` **or** `notes` contains `sponsors not found:`
   followed by a reason;
7. with a roster: every `members[].name` on a named item resolves through `matchMember` for the item's
   date (the error text is `matchMember`'s); a seated roster member missing from a named item's members is
   an error unless the item's `notes` contains `partial roll call:`;
8. `derived: true` is allowed only when the plain tally (`^\s*\d+\s*-\s*\d+\s*$`) closes with the members
   listed.

- [ ] **Step 1: Write failing tests**, one per rule, each mutating `strictFixture()` once and asserting
  `ok === false` and that exactly one error mentions the rule's subject, plus:

```ts
it('the strict fixture passes', () => {
  const { file, roster } = strictFixture();
  expect(validateInventory(file, ['residential-zoning'], { roster, strict: true })).toEqual({ ok: true, errors: [] });
});
it('pilot-shaped files still pass without opts', () => {
  expect(validateInventory(fixture(), ['residential-zoning']).ok).toBe(true);
});
it('an off-roster voter is rejected with the roster error', () => {
  const { file, roster } = strictFixture();
  file.items[0].members.push({ name: 'Nobody Here', vote: 'yes' });
  file.items[0].tally = null;
  const r = validateInventory(file, ['residential-zoning'], { roster, strict: true });
  expect(r.errors.some(e => /Nobody Here/.test(e))).toBe(true);
});
```

- [ ] **Step 2:** Run `npx vitest run scripts/local-inventory/schema.test.ts`. Expected: new tests FAIL.
- [ ] **Step 3:** Implement the fields, `opts`, the eight rules, `isRecord`, `strictFixture`, and the two
  `validate.ts` flags.
- [ ] **Step 4:** Run `npx vitest run scripts/local-inventory`. Expected: all PASS (the 32 existing tests too).
- [ ] **Step 5:** Commit `feat(local-inventory): lead/record status and strict roster-aware validation (G1)`.

---

### Task 3: Known votes (G3)

**Files:** Create `known.ts`, `known.test.ts`.

**Interfaces:**
- Consumes: `InventoryFile`, `normName`.
- Produces:
  - `KnownVotesSchema`: `{ votes: { item_id: string; source: string; source_url: string; members: { name: string; vote: 'yes'|'no'|'abstain'|'absent'|'recused' }[] }[] }`.
  - `compareKnownVotes(files: InventoryFile[], known: KnownVotes): { ok: boolean; examined: number; split: number; errors: string[] }`
    — for each known vote: the item exists; the same set of `normName`s; the same vote per name. `ok`
    requires `examined >= 2`, `split >= 1` (a known vote with at least one `no`), and no errors.
  - CLI: `known.ts --known <abs> <abs inventory>...`; prints `G3 PASS|FAIL — examined N, split K`; exit 0/1/2.

- [ ] **Step 1: Failing tests:** matching file passes with 2 known, 1 split; two members' votes swapped →
  error naming both members; a missing item id → error; 2 known votes both unanimous → `ok: false` with
  `"no split vote among the known votes"`; 1 known vote → `ok: false` with `"need at least 2"`.
- [ ] **Step 2:** Run; expect FAIL. **Step 3:** Implement. **Step 4:** Run; expect PASS.
- [ ] **Step 5:** Commit `feat(local-inventory): known-vote comparison (G3)`.

---

### Task 4: Pre-registration and seeded draws

**Files:** Create `sample.ts`, `sample.test.ts`.

**Interfaces:**
- Consumes: `InventoryFile`, `InventoryItem`.
- Produces:
  - `PreregSchema`: `{ city_scope: string; codebook_version: string; seed: string; quotas: { on_topic: 40; none_own_vote: 40; consent: 20 }; hidden_sample: 30; marks: { none_kept: 0.95; same_topic: 0.9; same_kind: 0.9; hidden_max_on_topic: 1; small_stratum: 20; pattern_min: 5 }; hand_read: 'one seeded, plus the meeting with the most No votes (ties: earliest)'; excluded_ids: string[] }`
    — the numeric fields are zod **literals**: a prereg with other marks does not parse.
  - `preregHash(text: string): string` — SHA-256 hex of the file's exact bytes.
  - `rng(seed: string): () => number` — deterministic; SHA-256 of the seed → mulberry32.
  - `drawSecondReader(full: InventoryFile, deep: InventoryFile | null, prereg: Prereg): { on_topic: string[]; none_own_vote: string[]; consent: string[] }`
    — ids. On-topic stratum from full + deep (dedup by id); the other two from full only. `none_own_vote`
    = `topic_key === 'none'` and `record_type` is `ACTION_ITEM_NAMED` or `ACTION_ITEM_TALLY`. A stratum
    smaller than its quota is returned whole. `excluded_ids` (codebook worked cases) are never drawn.
  - `drawHidden(full: InventoryFile, prereg: Prereg): string[]` — 30 from `none_own_vote`, drawn with seed
    `prereg.seed + ':hidden'`, disjoint from nothing (may overlap the G8 none stratum).
  - `pickHandReadMeetings(full: InventoryFile, prereg: Prereg): { seeded: string; most_no: string }` —
    meeting dates; `most_no` = date with the most `no` votes summed over its items, ties to the earliest;
    `seeded` drawn from the other dates.
  - `pass1Worklist` / `pass2Worklist(items: InventoryItem[], order: () => number)`: return the rows a
    second reader is handed. Pass 1 rows carry `id, date, title, summary` only. Pass 2 rows carry
    `id, date, title, text_store_path`. **Neither carries** `topic_key`, `subject`, `item_kind`, `status`,
    `notes` or `record_type`.
  - CLI: `sample.ts draw --prereg <abs> --prereg-sha <abs> --full <abs> [--deep <abs>] --out <abs dir>` —
    refuses (exit 1) when the hash file is missing or does not match; writes `draw.json`,
    `pass1-worklist.json`, `pass2-worklist.json`.

- [ ] **Step 1: Failing tests:** same seed → same draw, different seed → different; quotas respected on a
  200-item synthetic file; a 12-item on-topic stratum is returned whole; an empty consent stratum returns
  `[]`; excluded ids never appear; a prereg with `none_kept: 0.9` fails to parse; `pickHandReadMeetings`
  tie goes to the earliest date; worklist rows contain none of the forbidden keys
  (`expect(Object.keys(row)).toEqual([...])`); the CLI function refuses on a hash mismatch.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS.
- [ ] **Step 5:** Commit `feat(local-inventory): hashed pre-registration and seeded draws`.

---

### Task 5: Second-reader agreement (G8)

**Files:** Create `agreement.ts`, `agreement.test.ts`.

**Interfaces:**
- Consumes: the `draw.json` shape (Task 4), `InventoryFile`.
- Produces:
  - Second-reader output shape `SecondTags = Record<string /*item id*/, { subject: string; topic_key: string; item_kind?: 'policy'|'project'|'step'|'statement' }>`, one file per pass.
  - `interface Figure { name: 'none_kept'|'same_topic'|'same_kind'; agree: number; of: number; rate: number | null; mark: number; verdict: 'pass'|'fail'|'small — rule each disagreement'|'not measured' }`
  - `agreement(first: InventoryItem[], draw: Draw, pass1: SecondTags, pass2: SecondTags, hiddenIds: string[]): { figures: Figure[]; reported: { pass1_on_topic: Figure; hidden_called_on_topic: string[] }; disagreements: { id: string; figure: string; first: string; second: string }[]; ok: boolean }`
    - `none_kept`: over drawn `none_own_vote` + `consent` ids that the first reader tagged `none`, from **pass 1**.
    - `same_topic`: over drawn on-topic ids that are records, from **pass 2**.
    - `same_kind`: over ids where both gave the same topic, from **pass 2**.
    - `of === 0` → `rate: null`, verdict `not measured`. `0 < of < 20` → verdict `small — rule each
      disagreement` (counts as not-pass for `ok` until resolved, see below). Otherwise pass/fail on the mark.
    - A drawn id missing from the second reader's file is an error thrown with the id (never counted as agreement).
    - `ok` = every figure's verdict is `pass`, or `small…` **and** every one of its disagreements has an
      entry in the optional `resolved: string[]` argument (ids ruled by the owner).
  - `renderAgreement(r): string` — markdown: the three figures each on its own row with `agree of`, never a
    blended total; then the reported lines; then the disagreement list.
  - CLI: `agreement.ts --first <abs full> [--first <abs deep>] --draw <abs> --pass1 <abs> --pass2 <abs> --hidden <abs> [--resolved <abs>] --out <abs md>`; exit 0 pass, 1 fail.

- [ ] **Step 1: Failing tests** (synthetic 100-item draw), with these fixed cases:
  `none_kept` 57 of 60 → 0.95 → pass; 56 of 60 → fail; `same_topic` 36 of 40 → pass, 35 of
  40 → fail; `same_kind` over 17 items with 1 disagreement → `small…`, `ok` false; same with that id in
  `resolved` → `ok` true; empty consent and none strata → `none_kept` `not measured`, `ok` false; a
  missing id throws; the rendered markdown contains no line matching `/overall|blended|total agreement/i`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS.
- [ ] **Step 5:** Commit `feat(local-inventory): second-reader agreement figures (G8)`.

---

### Task 6: Planted faults (G4)

**Files:** Create `plant.ts`, `plant.test.ts`.

**Interfaces:**
- Consumes: `validateInventory` (strict), `compareKnownVotes`, `RosterFile`, `KnownVotes`.
- Produces:
  - `type Fault = 'tally' | 'off-roster' | 'swap-known'`
  - `plant(file: InventoryFile, fault: Fault, ctx: { roster: RosterFile; known: KnownVotes }): { file: InventoryFile; marker: string }`
    - `tally`: on the first named item with a plain `Y-N` tally, add 1 to Y, members untouched. Throws
      `no item with a plain tally to tamper` if none.
    - `off-roster`: on such an item, add member `{ name: 'Zz Planted Fault', vote: 'yes' }` and add 1 to Y
      so the tally still closes.
    - `swap-known`: on the split known vote, swap the votes of one `yes` and one `no` member (tally unchanged).
      Throws if no split known vote is in the file.
  - `assertPlanted(original: InventoryFile, planted: InventoryFile, marker: string): void` — throws unless
    the two differ and the marker is found in the planted file.
  - `runFaults(file, ctx, topicKeys): { fault: Fault; caught: boolean; fired: string; intended: string }[]`
    plus `clean: boolean` — for each fault: plant, assert, run strict validation and the known comparison,
    record which check produced the first error (`tally`, `roster`, `known`). `intended` is
    `tally→tally`, `off-roster→roster`, `swap-known→known`. A fault caught by a check other than the
    intended one is `caught: false`.
  - CLI: `plant.ts --file <abs> --roster <abs> --known <abs> --topics <abs>`; prints one line per fault
    and `G4 PASS|FAIL — 3 of 3 caught by the check named; clean file passes`; exit 0/1.

- [ ] **Step 1: Failing tests** on `strictFixture()` plus a 2-vote known file: each fault is caught by its
  intended check; the clean file passes; with the roster rule stubbed off (pass `opts.roster` undefined via
  a test seam `runFaults(..., { skip: 'roster' })`), `off-roster` reports `caught: false` — this is the
  watched-failing control for the gate itself; a file whose only tallies are `"7-0-2"` makes
  `plant(..., 'tally')` throw; `assertPlanted(f, f, 'x')` throws.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS.
- [ ] **Step 5:** Commit `feat(local-inventory): planted-fault control (G4)`.

---

### Task 7: Confirmations, the ruled vote rule and patterns in the roll-up

**Files:** Create `confirm.ts`, `confirm.test.ts`. Modify `rollup.ts`, `rollup.test.ts`, `README.md`.

**Interfaces:**
- Produces (`confirm.ts`):
  - `ConfirmationsSchema`: `{ confirmations: { item_id: string; minutes_url: string; store_path: string; date: string; members: { name: string; vote: … }[] }[] }`
  - `confirmedVotes(item: InventoryItem, conf: Confirmations): { confirmed: boolean; mismatch: string[] }` —
    an item with no `derived` member is confirmed; with derived members it is confirmed only when a row
    exists and its names and votes (by `normName`) equal the item's; a difference fills `mismatch`.
  - `countsUnderLocalRule(it: InventoryItem): boolean` — LR1/LR4 as far as the inventory can tell:
    `status === 'record'`, `record_type === 'ACTION_ITEM_NAMED'`, `own_item?.confirmed === true`,
    `topic_key !== 'none'`. (Higher-law duty is judged at Stage 0, not here.)
- Changes (`rollup.ts`):
  - `Cell` drops the three vote-rule fields (find them: the fields added in commit `62756628b`) and gains
    `records_policy`, `patterns_members` (members with a pattern on this topic), `leads`.
  - A `policy` record counts in `records_policy`. `project` records feed patterns only. `step` counts
    nowhere. `statement` is listed in a separate `statements` count.
  - `patterns(files: InventoryFile[], conf: Confirmations | null): Pattern[]` where
    `Pattern = { city: string; topic_key: string; member: string; yes: number; no: number; cast: number; unconfirmed: number; provisional: boolean }`
    — over `project` items passing `countsUnderLocalRule`; `cast = yes + no` (absent, abstain, recused not
    counted); emitted only when `cast >= 5`; `provisional` when `unconfirmed > 0`.
  - `renderMarkdown` prints a pattern as `14 of 15 Yes` and, when provisional, `, 12 not yet confirmed —
    provisional`. It never prints a pattern without its count.

- [ ] **Step 1: Failing tests:** a member with 4 project votes has no pattern, with 5 has one; an absence
  does not count toward the 5; a consent item never enters a pattern; a lead never enters a record column;
  a `step` record counts nowhere; a pattern with derived votes and no confirmations is `provisional` with
  the right `unconfirmed`; with matching confirmations it is not; a confirmation whose names differ yields
  `mismatch`; the rendered pattern line matches `/\d+ of \d+ Yes/`.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement; update the existing rollup tests that asserted the
  A/B/C columns to the new fields (do not delete their cases — re-point them). **Step 4:** Run the folder; PASS.
- [ ] **Step 5:** Update `README.md` (new files, statuses, the trust flow in five lines). Commit
  `feat(local-inventory): ruled vote rule, provisional patterns, vote confirmations`.

---

### Task 8: `cityCouncil` in the gate pre-screen, and the census builder

**Files:** Modify `backend/scripts/lib/gatePrescreen.ts`, `gatePrescreen.test.ts`. Create `census.ts`,
`census.test.ts`.

**Interfaces:**
- `GateOpts` gains `cityCouncil?: boolean`. When true the small-body branch is taken **whatever the size**.
  Default behaviour unchanged.
- `census.ts` produces:
  - `readTrust(cityDir: string): { trusted: boolean; stale: string[] }` (uses Task 9's `checkTrust`; until
    Task 9 lands, define the `trust.json` shape here: `{ trusted: boolean; hashes: Record<string, string> }`
    and move it in Task 9).
  - `buildCensus(input: { topic: string; cities: { dir: string; full: InventoryFile; deep: InventoryFile | null; conf: Confirmations | null; trust: { trusted: boolean; stale: string[] } }[]; duties: Record<string /*item id*/, boolean> }): { refused: { city: string; reason: string }[]; gates: GateRow[]; records: CensusRecord[]; patterns: Pattern[] }`
    - a city with `trusted !== true` or any stale file is **refused** and contributes nothing;
    - `GateRow` has exactly the `gates.tsv` columns in SKILL.md (`instrument_id, vote_date, body, motion,
      kind, yes, no, absent, body_size, own_motion, higher_law_duty, multi_subject, gate, note`), with
      `gate` from `gateForVote(..., { cityCouncil: true, … })`; `multi_subject` is left `false` with note
      `single-subject not yet judged` (it is judged by reading, at Stage 0);
    - an item whose worked-out votes are unconfirmed gets `gate: 'unconfirmed-roll-call'` and is not a record;
    - `records` = ungated `policy` records, one `CensusRecord { item_id, city, date, member, vote }` per
      member who voted yes or no; `patterns` = Task 7's `patterns` with `provisional === false` only.
  - CLI: `census.ts --topic <key> --city <abs dir>... --duties <abs json> --out <abs dir>` writing
    `gates.tsv`, `records.tsv`, `patterns.tsv`, and printing each refusal. Exit 1 if every city is refused.

- [ ] **Step 1: Failing tests:** `gateForVote` on a 12-member body, 12-0, own action item: `near-unanimous`
  without the option, `null` with `cityCouncil: true`; same body on consent with the option → `consent`;
  higher-law duty with the option → `higher-law-duty`. `buildCensus`: an untrusted city is refused with
  the reason and adds no rows; a stale city likewise; a derived-vote item with no confirmation is gated
  `unconfirmed-roll-call`; a `project` record yields no `records` rows; a provisional pattern is left out.
- [ ] **Step 2:** Run both test files; FAIL. **Step 3:** Implement. **Step 4:** Run; PASS (all existing
  `gatePrescreen` tests still green).
- [ ] **Step 5:** Commit `feat(local-inventory): census from trusted cities; cityCouncil gate option (LR1)`.

---

### Task 9: The trust file

**Files:** Create `trust.ts`, `trust.test.ts`. Modify `census.ts` (import the shape from here),
`backend/package.json` (scripts).

**Interfaces:**
- `GateResult = { gate: 'G1'|'G2'|'G3'|'G4'|'G5'|'G6'|'G7'|'G8'; pass: boolean; examined: number; mark: string; detail: string; date: string }`
- City-folder files `trust.ts` reads (names fixed here): `full.json`, `deep.json` (optional),
  `roster.json`, `known-votes.json`, `prereg.json`, `prereg.sha256`, `draw/draw.json`,
  `second-reader/pass1.json`, `second-reader/pass2.json`, `second-reader/agreement.md`,
  `hand-read.json`, `hidden.json`, `calendar.json`.
  - `hand-read.json`: `{ meetings: { date: string; pick: 'seeded'|'most_no'; minutes_url: string; store_path: string; minuted_items: { label: string; item_id: string | null; vote_matches: boolean }[] }[] }` — G5(b) passes when both picks are present, they are the dates `pickHandReadMeetings` returns, and every `minuted_items` row has an `item_id` and `vote_matches`.
  - `calendar.json`: `{ source_url: string; store_path: string; meetings: { date: string; in_file: boolean; gap_reason?: string }[] }` — G5(a) passes when every row is `in_file` or has a `gap_reason`; `trust.ts` re-derives `in_file` from `full.json` and fails on a difference.
  - `hidden.json`: `{ results: { item_id: string; store_path: string; on_topic: boolean; topic_key: string }[] }` — G7 passes when the ids equal `drawHidden`'s and at most 1 is `on_topic`.
- `gather(cityDir: string, topicKeys: string[]): GateResult[]` — runs G1 (strict validate of full and
  deep), G2 (`validateRoster`), G3, G4, G5 (a, b, and c via strict rule 5), G6 (every on-topic item is a
  record, or a lead whose `notes` contains `text not read:`), G7, G8 (recomputes `agreement` from the
  files; does not trust `agreement.md`).
- `writeTrust(cityDir, results, meta: { codebook_version: string; rulings: string[] })` — writes
  `trust.json` `{ trusted, gates, hashes, codebook_version, rulings, written_at, limits }` and `TRUST.md`.
  `trusted` is true only when all eight pass. `limits` always includes the sentence from the spec: two
  names swapped on a vote that is not a known vote are caught only by the hand-read meetings.
- `checkTrust(cityDir): { trusted: boolean; stale: string[] }` — re-hashes every file in `hashes`; a
  changed **or missing** file is listed in `stale`. `confirmations.json` is never hashed.
- CLI: `trust.ts write --city <abs dir> --topics <abs> --codebook-version <v>` (exit 1 when not trusted,
  still writes the files with `trusted: false`); `trust.ts --check --city <abs dir>` (exit 0 fresh and
  trusted, 1 otherwise, printing each stale file).
- `package.json` scripts: `local:validate`, `local:known`, `local:sample`, `local:agreement`,
  `local:plant`, `local:census`, `local:trust`, `local:rollup`, each `tsx scripts/local-inventory/<file>.ts`.

- [ ] **Step 1: Failing tests** using a temp dir (`fs.mkdtempSync`) holding a complete passing city built
  from `strictFixture()`: all eight pass → `trusted: true`; then one mutation per gate (remove a roster
  source; make both known votes unanimous; drop one minuted item's `item_id`; mark 2 hidden items
  `on_topic`; change a pass-1 tag so `none_kept` falls below 0.95; a calendar row with neither `in_file`
  nor reason; an on-topic lead with no `text not read:` note) → that gate alone fails and `trusted` is
  false; after a passing write, editing `full.json` → `checkTrust` lists it; **deleting** `roster.json` →
  `checkTrust` lists it and does not throw; writing `confirmations.json` afterwards → still fresh.
- [ ] **Step 2:** Run; FAIL. **Step 3:** Implement. **Step 4:** Run the whole folder and typecheck; PASS.
- [ ] **Step 5:** Commit `feat(local-inventory): per-city trust file with staleness check`.

---

### Task 10: The tagging codebook and the briefs

**Files:** Create `docs/codebook/local-inventory-tagging.md`,
`.claude/skills/season-topic-prep/templates/BRIEF-second-reader-local.md`. Modify
`.claude/skills/season-topic-prep/templates/BRIEF-inventory-local.md`.

Source material (read-only): `~/Documents/GitHub/.planning/research/local-inventory/TAGGING-RULES.md` and
the three cities' `full.json` for the worked cases.

- [ ] **Step 1: Write the codebook**, version `1.0`, with these sections in this order: purpose (count and
  tag only; never judge a stance); the order of work (subject first, then topic, then note; `item_kind`
  only from full text, only on a record); the tagging rules from `TAGGING-RULES.md` verbatim where they
  still hold; `item_kind` definitions with LR2's consequence of each; LR4 (consent items are leads) and LR6
  (budget) written as tagging rules with the exact subject wording `annual budget adoption`; **worked
  cases**, one short block each (the item as titled, the tag, the reason, the rule it rests on): the annual
  budget; the car-free street (ruled `none`: a rule about how a street is used); a police labor contract; a
  grant acceptance; a single rezoning (`project`); a statement resolution; a police equipment purchase; a
  consent rezoning with no use in its title (a lead; and the G7 reason). End with a **version table**
  (minor = worked case added; major = rule changed, trusted cities go stale) and a `worked-case ids` list,
  which is what a pre-registration's `excluded_ids` is copied from. Put the 🔴 "forbidden to Stage 2
  drafters" line at the top.
- [ ] **Step 2: Second-reader brief.** Two variants in one file (pass 1, pass 2). Each states: you never
  see another reader's tags; read only the worklist file and the codebook pasted below; output shape
  `SecondTags` (Task 5) as one JSON file at the path given; every worklist id exactly once; no party
  names; do not open any other file in the research folder. Slots: `{{CODEBOOK}}`, `{{TOPIC_QUESTIONS}}`,
  `{{WORKLIST_PATH}}`, `{{OUT_PATH}}`, and for pass 2 `{{STORE_ROOT}}`.
- [ ] **Step 3: Collector brief.** Add: the codebook pasted in place of the inline rules; the new item
  fields (`status`, `deciding_quote`, `text_store_path`, `own_item`, `derived`); amendment votes and veto
  overrides are items; sponsors are required for every statement resolution; the meeting calendar
  (`calendar.json`) and the roster (`roster.json`) are deliverables with an official source per row;
  a blocked page is a gap with its reason.
- [ ] **Step 4: Check.** `grep -n -i -E "democrat|republican|\b(GOP|DFL)\b"` over the three files returns
  nothing. Every worked case id exists in a pilot file (a 10-line script printing each id and `found`).
- [ ] **Step 5:** Commit `docs(local-inventory): tagging codebook 1.0 and reader briefs` with the three paths.

---

### Task 11: `LOCAL.md`, the SKILL.md pointer, the local rulings

**Files:** Create `.claude/skills/season-topic-prep/LOCAL.md`. Modify
`.claude/skills/season-topic-prep/SKILL.md`, `RULINGS.md`, `docs/codebook/stance-and-quote-codebook.md`.

- [ ] **Step 1: `LOCAL.md`.** Written like `STAGE5.md`: hard rules first (no database write; drafters
  never read `local-inventory/` or the tagging codebook; marks are never changed after the hash); then the
  nine steps of the spec's "Steps, in order", each with its exact command from Task 9's scripts and the
  file it writes; the gate table from the spec, verbatim marks; "on a fail" for G5(b), G7 and G8 as the
  spec states them; the worked-out-vote rule and `confirmations.json`; the Monday step (one Story per city,
  `S3 local inventory — <city>`, same board and group as topic prep); and "How Stage L feeds Stages 0–5"
  as the spec's table.
- [ ] **Step 2: SKILL.md.** Add a section `## Local topics (city councils and mayors)` after "The path
  decision": four lines pointing to LOCAL.md, stating that Stage 0 refuses a city without a passing,
  non-stale trust file (`npm run local:trust --prefix backend -- --check --city <abs dir>`), that the
  census comes from `local:census`, and that the tagging codebook and the `local-inventory/` folder go on
  every drafter's forbidden list. Add `local-inventory` rows to the command table. Add the trigger words
  `'Stage L'`, `'local inventory'` to the description.
- [ ] **Step 3: RULINGS.md.** Add `## Local rulings` before "Topic-scoped readings" with LR1–LR9, each in
  the file's form (**Ruling**, **Date and source:** 2026-11-24, Chris Andrews, the spec path, **Scope**).
  LR1 carries the line "Chris Cantrell's confirmation owed (stance programme standard §4.12)". Add one
  pointer line under "Small-body rule", "Gating" and "Local records support own words, never seat alone"
  to LR1, stating the narrowing in the spec's words.
- [ ] **Step 4: Codebook V4.1.** In `stance-and-quote-codebook.md`, add a change-log entry for the next
  version (read the header for the current one and its entry format) extending "Small bodies" to any city
  council (LR1, ruling 2026-11-24, Chris Andrews; Chris Cantrell's confirmation owed), and amend the
  "Small bodies" paragraph and the `near-unanimous` table row to say "10 or fewer voting members, or any
  city council". Keep the line that rows under the new version go to review until a gold round covers them.
  🛑 This is a codebook change: show the owner the diff of this file before committing it.
- [ ] **Step 5: Check.** `npx vitest run` for any test that reads these files (search `SKILL.md` and
  `RULINGS.md` in `backend/**/*.test.ts`); every relative link in the three skill files resolves
  (`ls` each target).
- [ ] **Step 6:** Commit `docs(season-topic-prep): local track — Stage L, local rulings, codebook V4.1`.

---

### Task 12: Put the three pilot cities through the gates

Operational, not code. 🛑 Ask the owner before starting: it collects (the allowed top-up) and takes
claims. One city at a time, Bloomington first (smallest). Follow `LOCAL.md` exactly; where it is unclear,
fix `LOCAL.md` in the same pass.

- [ ] **Step 1:** `steward claim place:1805860` (then `2758000`, `3712000` in turn). Copy each city's
  pilot `full.json`/`deep.json` to `<city>/pilot/` untouched before changing anything.
- [ ] **Step 2:** Write and hash `prereg.json` (seed = a fresh random string; `excluded_ids` from the
  codebook) **before** any draw.
- [ ] **Step 3:** Top-up collection only: `roster.json` from official pages; `calendar.json`; amendment
  and override votes; sponsors of statement resolutions; full texts for on-topic items into a staging
  store (`<city>/store-staging`); `own_item` confirmations from agendas; `known-votes.json` with one split
  vote (Charlotte needs a split one).
- [ ] **Step 4:** Re-tag the whole city under codebook 1.0 (one fresh collector subagent with the brief);
  set `status`, `item_kind`, `deciding_quote`.
- [ ] **Step 5:** `local:sample draw`; run pass 1 and pass 2 second readers as fresh subagents; run
  `topic:blindness-check` on each transcript with the city folder's tagged files as `--forbid`.
- [ ] **Step 6:** Read the 30 hidden-sample texts (`hidden.json`) and the two meetings (`hand-read.json`).
- [ ] **Step 7:** `local:trust write`. On any fail, follow LOCAL.md's "on a fail" (whole-city redo, new
  pre-registration and seed; keep the old ones in `<city>/prereg-runs/`). Record every G8 disagreement and
  bring each one that needs a judgment to the owner as a single ruling question.
- [ ] **Step 8:** Report per city to the owner: the eight gates with counts, the disagreements, cost
  (requests, tokens), and what changed in the codebook. 📋 Monday step. Nothing is pushed.

Not in this plan: vetting a topic on the trusted cities (the owner picks it), the other 23 cities, the PR.

---

## Self-review notes

- Spec coverage: LR1 (Tasks 8, 11), LR2/LR3 (7, 8), LR4 (2, 7), LR5 (2, 10), LR6 (10), LR7–LR9 (11);
  G1 (2), G2 (1, 9), G3 (3), G4 (6), G5 (4, 9), G6 (2, 9), G7 (4, 9), G8 (4, 5, 9); trust file (9);
  confirmations (7); codebook and versions (10); Stage 0 link (8, 11); top-up (12).
- Left for the first local topic, as the spec says: the Stage 1 pattern stratum script and any
  `topic:seat-rate` change for pattern-only rows.
