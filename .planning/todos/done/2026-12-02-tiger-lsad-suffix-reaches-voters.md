# RESOLVED 2026-12-02 — voters read "Tucson city". Fixed by reading TIGER's `NAME`.

Filed and closed the same day. The operator chose "strip the LSAD suffix, do the loader reload";
measuring it turned up a better mechanism than stripping, and a reason the reload alone could
never have worked.

## What was wrong

The TIGER loader wrote `NAMELSAD` into `essentials.geofence_boundaries.name`. That field carries
the Census's legal/statistical area description, so a voter read **"Tucson city"**,
**"Los Angeles city"**, **"Detroit city"**. Measured against production: **13,038 of 13,604**
place rows, **2,794 of the 3,347** inside `PLACE_LOADED_STATES`. Indiana was the lone exception —
548 of 566 clean — which is why this surfaced as "Indianapolis is broken" rather than "every
other state is".

## What it was fixed with, and why not a regex

🟢 **TIGER ships `NAME` beside `NAMELSAD`** — `NAME` "Tucson", `NAMELSAD` "Tucson city". The fix is
to read the Census's own unsuffixed field. **It is a field choice, not a transform**, so it has no
false-positive class at all. Indiana had already been loaded from `NAME`, which gave a 566-row
working reference to prove it against.

🔴 **A trailing-token regex would have renamed Nevada's capital.** `Carson City` is LSAD 00 and its
`NAMELSAD` *is* "Carson City", so the strip yields **"Carson"** — in a place-loaded state, live.
It also disagrees with `NAME` on Alaska's three "city and borough" rows, Utah's five "metro
township" rows and the consolidated governments: **15 rows wrong**.

⚠ **And the result cannot be checked by shape either.** The first post-verify gate asserted that no
place name ends in a suffix word. It fired on **405 real names across 31 states** — Culver City,
Daly City, Redwood City, Foster City, Yuba City, Westlake Village, Crescent City, Nevada City,
King City, Lake Havasu City, Mountain Village. A predicate over the shape of the *output* is the
same mistake one step later. The gate now asserts the partition: every row carries TIGER `NAME`,
and `name = namelsad` on exactly the 9 `LSAD = '00'` rows.

## 🔴 The reload alone was a no-op, and would have looked like success

`upsertGeofence` in `load-state-tiger-boundaries.ts` ends in **`ON CONFLICT (geo_id, mtfcc) DO
NOTHING`**. Re-running the loader over an already-loaded state changes **nothing** — it reports
`already_exists` and exits 0. The loader fix governs future loads only; the 13,604 existing rows
needed a migration.

## What shipped

- `resolveLayerName()` in `backend/scripts/load-state-tiger-boundaries.ts` — place reads `NAME`,
  every other layer keeps `NAMELSAD` (county names like "Marion County" are right as they are, and
  `slugifyName` strips that token for OCD-IDs).
- **`CC_0581`** — adds `geofence_boundaries.namelsad`. Split out because the table is owned by
  `postgres` and the apply tool connects as `ev_api`, which cannot `ALTER` it. Applied via the
  Supabase MCP.
- **`CC_0582`** — 13,604 rows: `name` := TIGER `NAME`, `namelsad` := the overwritten value.
  13,030 names changed. Header records every overwritten value as a per-state md5 verified against
  production, so the claim stays testable without a clone.
- `PLACE_DISPLAY_NAMES` cut from 15 rows to 12 and re-bounded on TIGER's `LSAD` instead of a word
  list. The word list had missed Macon-Bibb and Hartsville/Trousdale, and matched **Government
  Camp, Oregon**, which is a real place.

## ⚠ Two things worth knowing next time

- **Decode a TIGER DBF as UTF-8, per its `.cpg`.** Read as latin1, `Utqiaġvik` becomes
  `UtqiagÌvik` and three states appear to disagree with TIGER when they do not. That cost a
  detour and looked exactly like a real finding.
- **18 pairs of places in a state now share a display name** (Illinois holds both "Wilmington
  village" and "Wilmington city"). That is the Census's own answer for both, nothing keys on this
  column, and the locality block prints the county beside the place.
