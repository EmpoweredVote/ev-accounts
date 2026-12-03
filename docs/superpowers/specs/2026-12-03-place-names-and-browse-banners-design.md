# Place names voters can read, and the banners browse mode loses

**Design — 2026-12-03. Small change, delivered as two separate changes.**

Reported by the operator 2026-12-03: *"Indianapolis is still not showing up as Indianapolis, IN —
it shows up as Indianapolis city (balance), IN. I thought we recently fixed this. It also says
Consolidated City of Indianapolis and Marion County, IN — which is also not right. Neither has a
banner."*

Two of those three complaints have one cause. The third has a different cause, a much wider blast
radius, and ships separately.

---

## Intent

A voter who searches for their city should read its name, and see its picture. Today, for
Indianapolis, they read a Census administrative string and see Marion County's photograph.

## Goals

1. No place name shown to a voter contains `(balance)`. **Eight rows carry it, across two tables** —
   six in `geofence_boundaries`, eight in `gazetteer_places` (which also holds Milford, Connecticut
   and Butte-Silver Bow, Montana). An earlier draft of this document said "six"; that number was
   measured on `geofence_boundaries` alone.
2. The three consolidated city-county governments read as the city, not as the corporate entity.
3. A browsed city shows its own curated banner when we own one.

## Non-goals

- Renaming the 28 `City of <X>, Indiana, US` rows, or their siblings in other states. `City of` is
  **never displayed** — `cleanPlaceName()` strips it, and those rows read correctly today.
- Sourcing any new banner. This is about banners we already own and fail to show.
- Re-opening #1721. Its fix was correct; it could not reach these rows (see below).

## Anti-goals — what would make this a failure even if it worked

- **A shape transform over prose that renames a real place.** #1721 already refused a
  trailing-token strip because it turns Nevada's capital into "Carson". Any rule added here must be
  bounded by a property of the Census's own output, not by the look of the result.
- **Fixing the display and leaving the data wrong**, or the reverse, so the next surface that reads
  the other one reports the same bug again.
- **A silent regression in the 39 cities change.** It alters what picture 39 cities show. If it is
  not measured city by city, a city that currently renders correctly could start rendering its
  county and nobody would see it.

## Constraints

- `geofence_boundaries.name` and `gazetteer_places.name` are loaded from the Census. For
  consolidated city-county governments **TIGER's own `NAME` field carries `(balance)`** — that is
  why #1721, which fixed the suffix class by preferring `NAME` over `NAMELSAD`, could not reach
  these six. There is no clean field to fall back on.
- `essentials.governments.name` is **our own curated string**, not Census output.
- Change 2 lands in a different repository: `C:\Transparent Motivations\essentials`, branch `main`.
- The registry must be **called**, never parsed. Three hand-rolled regexes over
  `buildingImages.js` produced three different answers on 2026-12-02.
- `buildingImages.js` imports `./localityLabel` with no extension, so a plain-node probe needs a
  resolver hook. One is already written at
  `scratchpad/bannerdiff/` in this session.

---

## The measurement this rests on

Taken 2026-12-03 against production and the live registry.

**The eight `(balance)` rows**, all consolidated city-county balances. 🔴 **The strip alone fixes
three of them and leaves five reading as corporate entities** — which is the second thing this
document originally got wrong. The right-hand column is what `cleanPlaceName()` can produce on its
own:

| geo_id | table(s) | stored | to read | strip alone gives |
|---|---|---|---|---|
| 1836003 | both | Indianapolis city (balance) | Indianapolis | **Indianapolis** ✅ |
| 0947515 | gazetteer | Milford city (balance) | Milford | **Milford** ✅ |
| 3011397 | gazetteer | Butte-Silver Bow (balance) | Butte-Silver Bow | **Butte-Silver Bow** ✅ |
| 2148006 | both | Louisville/Jefferson County metro government (balance) | Louisville | Louisville/Jefferson County metro government ❌ |
| 4752006 | both | Nashville-Davidson metropolitan government (balance) | Nashville | Nashville-Davidson metropolitan government ❌ |
| 1303440 | both | Athens-Clarke County unified government (balance) | Athens | Athens-Clarke County unified government ❌ |
| 1304204 | both | Augusta-Richmond County consolidated government (balance) | Augusta | Augusta-Richmond County consolidated government ❌ |
| 2028412 | both | Greeley County unified government (balance) | Greeley County | Greeley County unified government ❌ |

The three that work do so because the Census name happens to reduce: `Indianapolis city` loses its
lowercase suffix, `Milford city` likewise, and `Butte-Silver Bow` is already the common name. The
five that do not share no derivable shape — `X/Y County metro government`,
`X-Y metropolitan government`, `X-Y County unified government`, `X-Y County consolidated government`.
**No rule gets from any of those to the city's name.** They are written by hand, like the three
curated rows below.

**The three curated legal names** in `essentials.governments`. Each already holds the right value in
its `city` column:

| geo_id | stored | `city` |
|---|---|---|
| 18097 | Consolidated City of Indianapolis and Marion County, Indiana, US | Indianapolis |
| 47037 | Metropolitan Government of Nashville and Davidson County, Tennessee, US | Nashville |
| 1319000 | Columbus Consolidated Government, Georgia, US | Columbus |

**Why `cleanPlaceName()` misses both shapes.** The function strips `, {state}, US`, then a leading
`City|Town|Village|Borough of`, then a trailing lowercase ` city|town|village|borough|municipality|CDP`.

- `Indianapolis city (balance)` — the trailing rule requires the name to *end* in the suffix.
  `(balance)` sits after it.
- `Consolidated City of Indianapolis and Marion County` — the leading rule matches `City of`, not
  `Consolidated City of`. Stripping the leading phrase anyway would yield
  `Indianapolis and Marion County`.

🟢 **The trailing rule's case sensitivity is load-bearing and must be preserved.** It strips
lowercase ` city` (the Census's own form) and leaves capital ` City`, which is what keeps
`Carson City`, `Culver City` and `Kansas City` intact. Nothing here may make it case-insensitive.

**The banner defect is separate, and the name fix does not touch it.** Measured by calling
`getBuildingImages()`:

```
today    browse "Indianapolis city (balance), IN"  ->  counties/marion-county-in.jpg
fixed    browse "Indianapolis, IN"                 ->  counties/marion-county-in.jpg   STILL WRONG
address  "Indianapolis"                            ->  cities/indianapolis.jpg          correct
```

`browse_label` is built as `${cleanPlaceName(name)}, ${ST}` — `browseAreaRoute()` strips only the
` · {area_type}` display suffix, never the state. A registry entry marked `match: 'exact'` compares
against that whole string, so it can never fire in browse mode. **39 entries carry `match: 'exact'`**,
including Atlanta, Philadelphia, Miami, Nashville, St. Louis, Charlotte, Anchorage — and, in Indiana,
Gary and Fort Wayne, whose banners we own and do not show:

```
browse  "Gary, IN"  ->  counties/lake-county-in.jpg     (we own cities/gary.jpg)
address "Gary"      ->  cities/gary.jpg
```

Loose-match entries such as `bloomington` are unaffected, because a substring test ignores the
suffix. 🔴 **`match: 'exact'` cannot simply be dropped** — it exists so `South Portland` does not
match `Portland`, and removing it re-opens that class.

---

## Approaches

### Change 1 — the names

| | approach | verdict |
|---|---|---|
| A | **Fix `cleanPlaceName()` for `(balance)`; migrate the three curated rows.** | **Chosen** |
| B | Migrate all nine rows, leave the function alone. | Rejected |
| C | Fix everything in `cleanPlaceName()` with a rule per shape. | Rejected |

**A is chosen, and it needs B alongside it for five rows.** The strip is still the right instrument
for the `(balance)` class: it is one bounded rule, it covers both tables and any state loaded in
future, and it fully resolves Indianapolis — the row that was reported — plus Milford and
Butte-Silver Bow. But it cannot produce `Louisville` from
`Louisville/Jefferson County metro government`, so the other five consolidated rows get hand-written
names in a migration, exactly as the three `governments` rows do. Belt and braces: the strip
generalises to rows nobody has looked at, the migration gets the five names a rule cannot derive.

**B alone** was rejected because a migration over Census columns governs only the rows that exist
today. The strip is what protects a state loaded next month.

**C** was rejected because no rule can derive `Indianapolis` from
`Consolidated City of Indianapolis and Marion County`. The three legal names share no shape — one is
`Consolidated City of X and Y County`, one is `Metropolitan Government of X and Y County`, one is
`X Consolidated Government`. Three regexes over three prose strings is the instrument #1721 refused,
for three rows a person can simply write.

**The operator's call, 2026-12-03:** the three curated rows store the **bare** name
(`Indianapolis, Indiana, US`), not `City of Indianapolis, Indiana, US`. Reason given: *"putting
'city of' before it is not how anyone would find it."* They were told `City of` is never displayed;
the bare form was still preferred, so that a surface which forgets to strip still reads well.

### Change 2 — the browsed banners

| | approach | verdict |
|---|---|---|
| D | **Strip a trailing `, {ST}` where the banner is resolved** (`resolveRepresentingCity`, browse branch). | **Chosen** |
| E | Drop `, {ST}` from `browse_label` itself. | Rejected |
| F | Add a `, {ST}` variant of all 39 exact keys to the registry. | Rejected |

**D is chosen.** The state is already carried separately as `candidate.state`, so the suffix is
redundant exactly where the banner is resolved, and nowhere else. One change, all 39 cities, and the
page's visible heading is untouched.

**E** was rejected because `browse_label` is the heading a voter reads on the results page. Changing
it changes copy on every browsed page to fix a picture.

**F** was rejected as 39 duplicate entries that must be kept in step forever, and it would not help
the 40th.

---

## What gets built

**Change 1** — ev-accounts, one PR.

1. `cleanPlaceName()`: strip a trailing ` (balance)` **before** the existing suffix rule, so
   `Indianapolis city (balance)` → `Indianapolis city` → `Indianapolis`. Leave every other rule,
   and its case sensitivity, exactly as it is.
2. **`CC_0583`** — rename the three `essentials.governments` rows to the bare form.
3. **`CC_0584`** — give the five underivable consolidated rows a readable name in
   `geofence_boundaries` and `gazetteer_places`: Louisville, Nashville, Athens, Augusta,
   Greeley County.

Both slots are already reserved with `steward slot CC` — author is Chris Cantrell. 🔴 Each header
records every value its file overwrites.

**Change 2** — essentials, its own PR. `resolveRepresentingCity()` strips a trailing `, {2 letters}`
in the browse branch before returning.

## What is left to the builder

- The exact placement of the `(balance)` strip inside `cleanPlaceName()`, and whether it is one
  regex or two statements. Both are fine; it must run before the suffix rule.
- Whether change 2 strips with a regex on the returned label or rebuilds from `candidate.state`.
- Test file placement, following each repo's existing convention.

---

## Verification — the operator asked for this explicitly

> *"we should double check when we're done that it all works as we intend"*

🔴 **Every detector below needs a positive control that is watched failing first**, and each control
must vary the property the detector depends on. A uniform pass is a broken detector until then.

**Change 1**

| check | passes when |
|---|---|
| the six Census rows | each renders its clean name through `cleanPlaceName()` |
| the three curated rows | production reads the bare name; `city` unchanged |
| control — a name containing "balance" that is not the suffix | untouched |
| control — `Carson City`, `Culver City`, `Kansas City` | unchanged, proving case sensitivity survived |
| control — the tamper | a deliberately wrong expected value is reported as a failure |

**Change 2** — this is the one that can regress silently.

- Enumerate **every** `CURATED_LOCAL` key, not the 39. For each, resolve in both forms — address
  (`"Gary"`) and browse (`"Gary, IN"`) — before and after, and diff the resolved asset.
- Pass condition is a **partition**, not a count: 39 exact-match cities change from county/state to
  their own city asset; every other key resolves to exactly what it resolved to before; nothing
  resolves to null that did not before.
- 🔴 Print every key scanned, not only the ones that changed. A predicate of several conditions
  fails for one reason and prints none.
- Control: a city that must NOT resolve, a right-city-wrong-state pair, and a loose-match key, so
  the probe is not uniform in the property it tests.

**End to end, both changes.** ▶ Load the live Essentials page for Indianapolis and **read the
rendered `<img>`**, not the API response. A correct API is not evidence the picture landed. Send
`Cache-Control: no-cache` — `?cb=` does not bypass Cloudflare's HTML cache.

**Delivery check, carried over.** On 2026-12-03 a diff of `essentials.county_banner_review` against
the live registry found **92 of 93** operator decisions delivered with matching `focus`; the
undelivered one is **Kent County, Delaware**, a `CC_0457` control row pending since 2026-11-20.
Nothing watches for this. The probe is about fifteen lines and belongs in plan 3 of the county
banner programme, not here.
