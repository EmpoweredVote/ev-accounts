# Voters are shown TIGER's administrative place names — "Indianapolis city (balance), IN"

Found 2026-12-02 by the operator, in Essentials: *"Indianapolis doesn't even pull up properly on
Essentials. It calls it 'Indianapolis city (balance), IN' — that doesn't seem right clean or clear."*

He is right, and it is **not one city**.

## What is happening

`essentials.geofence_boundaries.name` holds the Census Bureau's own TIGER name for each `G4110`
place polygon. For most places that name is clean ("Fishers"). For a **consolidated city-county** it
is an administrative term of art: *"(balance)"* means the consolidated government minus the separately
incorporated towns inside it — in Indianapolis's case Speedway, Lawrence, Beech Grove and Southport.
It is technically exact and it is not what a resident calls where they live.

`buildLocality()` in `backend/src/lib/essentialsService.ts` passes that string straight through:

```ts
if (placeRows.length > 0) {
  return { incorporated: true, place_name: placeRows[0].name ?? null, county_name, county_geoid };
}
```

There is **no display-name layer anywhere** — not in the backend, not in the frontend's
`localityLabel`. Whatever TIGER wrote is what the voter reads.

## The full class — 14 places, measured 2026-12-02

Not a one-off. `G4110` names carrying an administrative suffix:

| geo_id | state | TIGER name | should read |
|---|---|---|---|
| 1836003 | IN | Indianapolis city (balance) | Indianapolis |
| 2148006 | KY | Louisville/Jefferson County metro government (balance) | Louisville |
| 4752006 | TN | Nashville-Davidson metropolitan government (balance) | Nashville |
| 2146027 | KY | Lexington-Fayette urban county | Lexington |
| 1303440 | GA | Athens-Clarke County unified government (balance) | Athens |
| 1304204 | GA | Augusta-Richmond County consolidated government (balance) | Augusta |
| 0236400 | AK | Juneau city and borough | Juneau |
| 0270540 | AK | Sitka city and borough | Sitka |
| 0286380 | AK | Wrangell city and borough | Wrangell |
| 1321017 | GA | Cusseta-Chattahoochee County unified government | Cusseta |
| 1326156 | GA | Echols County consolidated government | *(see below)* |
| 1332528 | GA | Georgetown-Quitman County unified government | Georgetown |
| 1381128 | GA | Webster County unified government | *(see below)* |
| 2028412 | KS | Greeley County unified government (balance) | *(see below)* |

⚠ **The last three have no obvious short name** — Echols, Webster and Greeley are county-wide
governments with no distinct city. Do not invent one. They may be right as they are, or want the
county's own name; that is a reading, not a transform.

## 🔴 How to fix it, and how NOT to

**Key the map on `geo_id`, never on a name pattern.** A regex that strips `(balance)`, `city and
borough`, `unified government` and so on is a predicate over the SHAPE of a string, and it will
eventually mangle a place legitimately named that way. Fourteen rows is a lookup table, and a lookup
table cannot have a false positive.

Put it in `buildLocality()` in `backend/src/lib/essentialsService.ts`, because:
- it is the single place every consumer reads `place_name` from, and
- it already has a test file, `backend/test/essentialsService-locality.test.ts` (Phase 216, LOC-01/02).

⚠ **That test file currently FAILS in a linked worktree** — `process.exit` from `src/lib/env.ts:172`,
an environment-validation failure, not a real defect. Confirm the pre-existing failing-file list at
your base commit before reading a red as yours.

▶ Keep the raw TIGER name available rather than overwriting it. The boundary row is the record of
what the Census says; the display name is a separate claim. Do not UPDATE
`geofence_boundaries.name` — other things key on it, and it is the evidence.

## Also worth checking in the same pass

- `essentials.governments.name` for 18097 is **"Consolidated City of Indianapolis and Marion County,
  Indiana, US"**, which is correct and formal but is also what a heading may render. Check what the
  city tier actually prints before changing anything.
- Indianapolis has **no `G4110`-keyed government row** (`has_place_gov = false` for 13 of the 14):
  we hold it at the county geoid `18097`. That is deliberate — see trap 3 in
  `backend/data/in-municipal-deep-dive/PROGRAM.md` — and it is why the place name is the only thing
  the locality block has to show.
- Lexington (2146027) is the one that **does** have a place-keyed government row. Worth knowing why
  it differs before touching the others.
