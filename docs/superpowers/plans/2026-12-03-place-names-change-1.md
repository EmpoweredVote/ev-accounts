# Place Names (Change 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No place name shown to a voter contains `(balance)`, and the three consolidated city-county governments read as the city.

**Architecture:** Three fixes. `(balance)` is genuine Census output, so it is stripped in presentation by `cleanPlaceName()` — one bounded rule covering both Census tables and any state loaded later. That alone fully resolves three of the eight rows (Indianapolis, Milford, Butte-Silver Bow); the other five reduce to corporate names no rule can turn into a city, so `CC_0584` writes those five by hand. The three legal names in `essentials.governments` are our own curated strings, so `CC_0583` rewrites them to the bare form.

**Tech Stack:** TypeScript (strict), Vitest, PostgreSQL via Supabase.

**Spec:** `docs/superpowers/specs/2026-12-03-place-names-and-browse-banners-design.md`

## Global Constraints

- 🔴 The trailing-suffix rule in `cleanPlaceName()` is **case-sensitive on purpose** — it strips the Census's lowercase ` city` and leaves capital ` City`, which is what keeps `Carson City`, `Culver City` and `Kansas City` intact. Nothing in this plan may make it case-insensitive.
- The migration slots are **`CC_0583`** (governments) and **`CC_0584`** (the five Census rows), both already reserved via `steward slot CC`. Do not count, rename or renumber them.
- 🔴 One migration per file. The header records every value the file overwrites.
- The three target rows keep their `city` column exactly as it is; only `name` changes.
- `essentials.governments` is DML-only here, so the ordinary tool applies it: `backend/scripts/dry-run-migration.mjs`, then `backend/scripts/apply-migration-file.mjs`.
- Commit with an explicit pathspec: `git commit -F msg -- <path>`.
- Change 2 (the 39 browsed city banners, in the `essentials` repo) is **out of scope for this plan**.

## Review Focus

1. **`(balance)` arriving with the `, {state}, US` tail** (`Indianapolis city (balance), Indiana, US`) — rule order decides whether it cleans to `Indianapolis` or stalls at `Indianapolis city (balance)`. Pinned in Task 1.
2. **A real name containing the word "balance"** (`Balance Rock`, `Balanced Rock CDP`) — a strip bounded by the wrong property would eat it. Pinned in Task 1.
3. **A name that reduces to nothing** (`(balance)` alone) — the function's existing `|| name.trim()` fallback must still return something rather than an empty label. Pinned in Task 1.
4. **Census casing is not guaranteed** (`(Balance)`) — the parenthetical is not part of any real place name in either casing, so the strip is case-insensitive while the suffix rule stays case-sensitive. Pinned in Task 1.
5. **A migration touching more rows than it names** — `governments` holds 28 other Indiana cities and their siblings nationwide. Pinned by exact-count post-verify in Tasks 2 and 3.
6. **The strip and `CC_0584` overlapping** — if the migration also rewrote Indianapolis, Milford or Butte-Silver Bow, a broken strip would look like a pass. Task 3 deliberately leaves those three to the rule, and Task 4 reads them back through it.

---

### Task 1: `cleanPlaceName()` strips the Census balance parenthetical

**Files:**
- Modify: `backend/src/lib/locationSearchService.ts:149-156`
- Test: `backend/src/lib/locationSearchService.test.ts` — add to the existing `describe('cleanPlaceName (D-05 bare-label normalization, 2026-07-23)')` block at line 219

**Interfaces:**
- Consumes: nothing from earlier tasks.
- Produces: `cleanPlaceName(name: string): string` — signature unchanged. Task 2 does not use it.

- [ ] **Step 1: Write the failing tests**

Add a new `it` block inside the existing `cleanPlaceName` describe:

```ts
  it('strips the Census balance parenthetical from consolidated city-county names', () => {
    // The six rows that carry it in production, measured 2026-12-03.
    // The three the rule resolves on its own.
    expect(cleanPlaceName('Indianapolis city (balance)')).toBe('Indianapolis');
    expect(cleanPlaceName('Milford city (balance)')).toBe('Milford');
    expect(cleanPlaceName('Butte-Silver Bow (balance)')).toBe('Butte-Silver Bow');
    // The five whose readable name CC_0584 writes by hand. The function's job here is
    // only to remove the parenthetical — it cannot and must not invent "Louisville".
    expect(cleanPlaceName('Louisville/Jefferson County metro government (balance)'))
      .toBe('Louisville/Jefferson County metro government');
    expect(cleanPlaceName('Nashville-Davidson metropolitan government (balance)'))
      .toBe('Nashville-Davidson metropolitan government');
    expect(cleanPlaceName('Athens-Clarke County unified government (balance)'))
      .toBe('Athens-Clarke County unified government');
    expect(cleanPlaceName('Augusta-Richmond County consolidated government (balance)'))
      .toBe('Augusta-Richmond County consolidated government');
    expect(cleanPlaceName('Greeley County unified government (balance)'))
      .toBe('Greeley County unified government');
  });

  it('strips the balance parenthetical before the state tail and the lowercase suffix', () => {
    expect(cleanPlaceName('Indianapolis city (balance), Indiana, US')).toBe('Indianapolis');
  });

  it('is case-insensitive on the parenthetical, which no real place name carries', () => {
    expect(cleanPlaceName('Indianapolis city (Balance)')).toBe('Indianapolis');
  });

  it('CONTROL: a real name containing "balance" is untouched', () => {
    expect(cleanPlaceName('Balance Rock')).toBe('Balance Rock');
    expect(cleanPlaceName('Balanced Rock CDP')).toBe('Balanced Rock');
    expect(cleanPlaceName('Balance Rock, California, US')).toBe('Balance Rock');
  });

  it('CONTROL: a name that reduces to nothing falls back to the original', () => {
    expect(cleanPlaceName('(balance)')).toBe('(balance)');
  });

  it('CONTROL: case sensitivity of the lowercase suffix rule survives the change', () => {
    expect(cleanPlaceName('Carson City')).toBe('Carson City');
    expect(cleanPlaceName('Culver City')).toBe('Culver City');
    expect(cleanPlaceName('Kansas City city')).toBe('Kansas City');
  });
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/locationSearchService.test.ts -t "balance" --root backend`
Expected: FAIL — `'Indianapolis city (balance)'` received where `'Indianapolis'` expected. 🔴 Read the received values; the two CONTROL blocks for "balance"-containing names and case sensitivity must PASS already. A control that fails here is testing the wrong thing.

- [ ] **Step 3: Add the strip to `cleanPlaceName` in `backend/src/lib/locationSearchService.ts`**

One statement, placed **after** the `, {state}, US` strip and **before** the trailing lowercase-suffix strip, removing an optional-space `(balance)` anchored to end of string, case-insensitive. Signature, the other three rules, and their ordering are unchanged. Update the function's doc comment to say why the parenthetical cannot come from TIGER's `NAME` field (see the spec).

- [ ] **Step 4: Run the whole file to verify it passes and nothing else moved**

Run: `npx vitest run src/lib/locationSearchService.test.ts --root backend`
Expected: PASS, with the pre-existing `cleanPlaceName` and `searchPlaceNames` tests still passing.

- [ ] **Step 5: Commit**

```bash
git add backend/src/lib/locationSearchService.ts backend/src/lib/locationSearchService.test.ts
git commit -F msg -- backend/src/lib/locationSearchService.ts backend/src/lib/locationSearchService.test.ts
```

---

### Task 2: `CC_0583` — the three consolidated governments take their bare name

**Files:**
- Create: `backend/migrations/CC_0583_governments_bare_consolidated_names.sql`

**Interfaces:**
- Consumes: nothing from Task 1. The two tasks are independent and may land in either order.
- Produces: no code interface. After apply, `essentials.governments.name` reads `Indianapolis, Indiana, US` / `Nashville, Tennessee, US` / `Columbus, Georgia, US` for geo_ids `18097`, `47037`, `1319000`.

- [ ] **Step 1: Write the migration**

Header must carry, per `backend/migrations/CLAUDE.md`:
- 🔴 **the old value of every row it overwrites**, verbatim:
  - `18097` → `Consolidated City of Indianapolis and Marion County, Indiana, US`
  - `47037` → `Metropolitan Government of Nashville and Davidson County, Tennessee, US`
  - `1319000` → `Columbus Consolidated Government, Georgia, US`
- why the bare form and not `City of <X>` (the operator's call, 2026-12-03 — recorded in the spec)
- that `city` already holds the right value on all three rows and is not touched
- no RLS or GRANT work is owed: this creates no table and no view

Body: one `UPDATE` keyed on the three `geo_id` values, setting `name` only, with each new value written literally. 🔴 Key on `geo_id`, never on a `LIKE` over `name`.

- [ ] **Step 2: Dry-run it**

Run: `node backend/scripts/dry-run-migration.mjs backend/migrations/CC_0583_governments_bare_consolidated_names.sql`
Expected: reports **3** rows affected. Any other number stops the task — read the rows with a `SELECT` before changing the file.

- [ ] **Step 3: Record the pre-state, then apply**

Before applying, capture the three rows and the control counts:

```sql
SELECT geo_id, name, city FROM essentials.governments
WHERE geo_id IN ('18097','47037','1319000') ORDER BY geo_id;

SELECT count(*) FROM essentials.governments WHERE name LIKE 'City of %';
```

Run: `node backend/scripts/apply-migration-file.mjs backend/migrations/CC_0583_governments_bare_consolidated_names.sql`

- [ ] **Step 4: Post-verify in the migration's own terms**

```sql
-- 1. the three rows read bare, and city is untouched
SELECT geo_id, name, city FROM essentials.governments
WHERE geo_id IN ('18097','47037','1319000') ORDER BY geo_id;

-- 2. CONTROL — no row anywhere still carries a consolidated legal name
SELECT count(*) FROM essentials.governments
WHERE name ILIKE '%consolidated%' OR name ILIKE '%metro government%'
   OR name ILIKE '%unified government%' OR name ILIKE '%metropolitan government%';

-- 3. CONTROL — the 'City of %' rows are untouched; this count must equal step 3's
SELECT count(*) FROM essentials.governments WHERE name LIKE 'City of %';
```

Expected: (1) the three bare names, `city` unchanged; (2) **0**; (3) identical to the count taken in Step 3. 🔴 A count that matches is not a claim about which row — read the three rows in (1), do not infer them from (2).

- [ ] **Step 5: Commit**

```bash
git commit -F msg -- backend/migrations/CC_0583_governments_bare_consolidated_names.sql
```

---

### Task 3: `CC_0584` — the five underivable Census rows get a readable name

**Files:**
- Create: `backend/migrations/CC_0584_consolidated_place_display_names.sql`

**Interfaces:**
- Consumes: nothing. Independent of Tasks 1 and 2.
- Produces: after apply, `geofence_boundaries.name` and `gazetteer_places.name` read `Louisville`, `Nashville`, `Athens`, `Augusta`, `Greeley County` for geo_ids `2148006`, `4752006`, `1303440`, `1304204`, `2028412`.

- [ ] **Step 1: Write the migration**

Header records, verbatim, the old value of every row it overwrites — five geo_ids × the tables each appears in — and states why a rule cannot derive these five (the spec's table). It also records that `namelsad` on `geofence_boundaries` keeps the TIGER original, so the overwrite stays reversible.

🔴 Key on `geo_id`, never on a `LIKE` over `name`. Two `UPDATE` statements, one per table, both scoped to the five ids.

🔴 **Do not touch `1836003`, `0947515` or `3011397`.** Those three are resolved by Task 1's strip; rewriting them here would hide whether that rule works.

- [ ] **Step 2: Dry-run it**

Run: `node backend/scripts/dry-run-migration.mjs backend/migrations/CC_0584_consolidated_place_display_names.sql`
Expected: **5** rows in `geofence_boundaries`, **5** in `gazetteer_places`. Any other number stops the task.

- [ ] **Step 3: Record the pre-state, then apply**

```sql
SELECT 'gf' t, geo_id, name, namelsad FROM essentials.geofence_boundaries WHERE name LIKE '%(balance)%'
UNION ALL
SELECT 'gz', geo_id, name, null FROM essentials.gazetteer_places WHERE name LIKE '%(balance)%'
ORDER BY 1, 2;
```

Run: `node backend/scripts/apply-migration-file.mjs backend/migrations/CC_0584_consolidated_place_display_names.sql`

- [ ] **Step 4: Post-verify**

Re-run the Step 3 query. Expected: **exactly three rows remain** — `1836003`, `0947515`, `3011397` — and they are the three Task 1's strip handles. Then read the five renamed rows by id and confirm each name and that `geofence_boundaries.namelsad` still holds the TIGER original.

🔴 A count of remaining rows is not a claim about which rows. Print the three ids.

- [ ] **Step 5: Commit**

```bash
git commit -F msg -- backend/migrations/CC_0584_consolidated_place_display_names.sql
```

---

### Task 4: prove every name reads clean end to end

**Files:**
- Create: `backend/scripts/verify-place-name-labels.mjs`

**Interfaces:**
- Consumes: `cleanPlaceName` from Task 1, the applied state from Tasks 2 and 3.
- Produces: a script that exits non-zero on any unclean label. Not wired into CI by this plan.

- [ ] **Step 1: Write the probe**

Reads every row from `essentials.geofence_boundaries` and `essentials.gazetteer_places` whose `name` matches `%(balance)%`, plus the three `essentials.governments` rows, runs each through `cleanPlaceName`, and prints **every row scanned with its before and after**, not only the failures. Exits 1 if any output still contains `(balance)`, begins with a consolidated legal phrase, or ends in ` government`.

Expected clean state: the three strip-resolved rows produce `Indianapolis`, `Milford`, `Butte-Silver Bow`; the five renamed rows no longer match the `%(balance)%` filter at all, so the probe also asserts their five geo_ids read their new names.

🔴 It must also print the number of rows it examined. A control proves the probe can fail; the count proves it read the right rows.

- [ ] **Step 2: Run a positive control before trusting the pass**

Feed the probe one fabricated row whose cleaned output still contains `(balance)`, and one whose name is `Balance Rock`. Assert the tamper is present in the input first, then confirm the probe reports the first as a failure and leaves the second alone.
Expected: exit 1, naming only the fabricated row.

- [ ] **Step 3: Run it for real**

Run: `node backend/scripts/verify-place-name-labels.mjs`
Expected: exit 0, with all six Census rows and all three curated rows printed, cleaned, and the examined-row count stated.

- [ ] **Step 4: Read the live page**

Open Essentials and search for Indianapolis. Confirm the result row and the results header both read **Indianapolis, IN**. Send `Cache-Control: no-cache` — `?cb=` does not bypass Cloudflare's HTML cache.

🔴 The banner on that page will still be Marion County's. That is change 2, and it is expected to be wrong until then. Do not "fix" it here.

- [ ] **Step 5: Commit**

```bash
git commit -F msg -- backend/scripts/verify-place-name-labels.mjs
```
