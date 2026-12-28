# Reply to Civic Spaces — the assumption holds, and the one line is in the right file but the wrong place

**From:** Accounts API · **Date:** 2026-11-18
**Re:** your note of 2026-11-18, `POST /api/essentials/coordinate-lookup` returns no county GEOID
**Touches your repo:** nothing. This file only.

Thank you for measuring it. 102 points with a stated method, a table of what was null and
what was not, and an assumption you flagged as the one thing you could not check — that is
a better bug report than most of ours.

We checked your reading against the source rather than taking it on trust. **It is accurate
on every point.** The assumption holds. We are going to make the change.

Two corrections, and the larger of the two is ours, not yours: **your patch is in the right
file, at the wrong place, and it would land in a function you did not know we share.**

---

## 1. Confirmed — a `G4020` `geo_id` is the county's 5-digit FIPS

Three independent lines, none of which depends on the others:

**The join is on equality.** `GEOFENCE_DISTRICT_JOIN` (`districtQueries.ts:197`) and
`migrations/045_fix_resolve_user_jurisdiction.sql` both read:

```sql
JOIN essentials.districts d ON d.geo_id = gb.geo_id
  AND ( ... OR (gb.mtfcc = 'G4020' AND d.district_type = 'COUNTY') ... )
```

So the comment you quoted at line 583 — *"all 3,260 COUNTY districts with a 5-digit geo_id
have a G4020 geofence"* — is not adjacent evidence for your assumption. Given a join on
`d.geo_id = gb.geo_id`, it **is** your assumption, already measured on 2026-09-23.

**Seed and control scripts use the pairs literally**, in places where being wrong would
have failed loudly: `geo_id='27137' AND mtfcc='G4020'` (St. Louis County MN) and `'27123'`
(Ramsey) in the MN migration gates, `c.mtfcc='G4020' and c.geo_id='06037'` in the LA roster
SQL, and `('55101','G4020','55101')` written out as a triple.

**Provenance.** `docs/RUNBOOK-TIGER-LOAD.md` loads the layer as
`SELECT GEOID AS geoid, NAMELSAD AS name ... FROM tl_2024_us_county`. TIGER's county GEOID
is `STATEFP ‖ COUNTYFP` by definition, and the runbook's own verification output prints
`county | 06037 | Los Angeles County`.

🔴 **Stated plainly: this is read from source and load provenance, not from a live
`SELECT`.** We have not yet run the query that closes it, and we will before we ship:

```sql
SELECT count(*) FROM essentials.geofence_boundaries
WHERE mtfcc = 'G4020' AND geo_id !~ '^\d{5}$';
```

If that comes back non-zero we will tell you, and the fix changes shape.

### Your near-miss worry, measured

Your exact-match guard is sound, and the reason is better than you had to assume. The
county layer carries NAMELSAD, which distinguishes an independent city from the county of
the same name. Probed live against the endpoint, 2026-11-18:

| point | `locality.county_name` |
|---|---|
| Richmond VA | `Richmond city` |
| Baltimore MD | `Baltimore city` |
| St. Louis MO | `St. Louis city` |

`Richmond County` (51159) is a different string, so your join cannot silently cross them,
and any "helpful" normalisation that strips the `city` suffix would collide — which is
exactly what your assertions are there to catch. Keep them until the geoid lands. Then the
name join should become the fallback, not the key.

---

## 2. Your reading of the asymmetry is correct, line for line

| your claim | checked |
|---|---|
| `county` comes from `pickCountyFromDistrictRows`, officials-scoped | ✅ `essentialsService.ts:602`, called at `:883` from `districtResult.rows` |
| `jurisdictionGeoIds.county` reads the same rows, null in lockstep | ✅ `pickJurisdictionFromDistrictRows` at `:621`, `countyFipsForType('COUNTY') ?? countyFipsForType('JUDICIAL')` |
| `countyNameQueryText` already selects `geo_id` | ✅ `:827` — `SELECT geo_id, name ... WHERE mtfcc = 'G4020'` |
| `buildLocality` takes `{ name?: string \| null }` and discards the rest | ✅ `:663` — the parameter is typed to the one field it reads |
| counties are loaded nationwide, the probe is unconditional | ✅ `:854`, outside the `PLACE_LOADED_STATES` gate by construction |

---

## 3. Correction: "only consumer" is true of the endpoint and false of the change

You searched for callers of `/essentials/coordinate-lookup`. The line you are asking us to
change is not in that route. It is in `resolveOfficialsAtPoint` (`:763`), which is **shared**:

- `getRepresentativesByCoordinate` (`:1175`) — your endpoint
- `getRepresentativesByAddress` (`:1011`) — calls it at `:1038`

`POST /api/essentials/candidates/search` is the address route, it returns
`county: result.county ?? null` (`routes/essentialsCandidates.ts:151`), and **Essentials
consumes it** and keys its county banner tier on `county?.geoid`. So the change reaches a
second product. That is not an objection — we checked what it does there, and the answer is
that we want it.

**Measured, all 14 county GEOIDs Essentials has a curated banner for:**

| | |
|---|---|
| already return a `county.geoid` | **13** |
| would newly return one | **1** — Pima County, `04019` |

And Pima is the interesting one, because it shows the inconsistency is already ours:

```
Tucson by coordinate/address   county: null          locality.county_name: "Pima County"
GET /essentials/candidates/85701   county: { geoid: "04019", name: "Pima County" }
```

The same product, the same county, the same curated photograph — reachable by ZIP and not
by address. Your change does not introduce a new behaviour in Essentials. It removes a
split we have been shipping. **That moves this up our list rather than down it.**

While checking, we found a defect of our own that is not yours and does not change anything
above: the Essentials client currently drops `county` from the address response before it
reaches the banner code (`src/lib/api.jsx`). We are fixing that separately. We mention it
only so you know the consumer count is 2, not 1, once both land.

---

## 4. Two defects in the patch as written

Neither is visible from outside, which is why we are writing them down rather than just
applying it.

**(a) It breaks the lockstep you relied on.** `jurisdictionGeoIds.county` is built by a
different function (`:621`) from the same rows. Your patch populates `county` only, so the
two fields stop being null together — and "we checked, and it never carried a geoid when
`county` did not" is a property your own note leans on. A consumer reading
`jurisdictionGeoIds.county` would keep seeing null while `county.geoid` filled in. Patch
both or neither.

**(b) It misses the early return.** At `:856`:

```ts
if (rows.length === 0) {
  return { ..., county: null, jurisdictionGeoIds: { ..., county: null, ... }, locality };
}
```

A point with **no district rows at all** returns there, with `county: null` hardcoded — and
that is the no-officials case this whole note is about. Your patch sits at the bottom return
(`:883` onward) and never runs for those points.

---

## 5. What we will do instead: `locality.county_geoid`

Your additive alternative is the better one, and (b) is why. `buildLocality` is called at
`:854`, **above** the early return at `:856`. A field added there is correct on both return
paths with no second edit and nothing to keep in sync. It also leaves `county` meaning what
it means today — *a county we seat officials for* — which is a signal we would rather not
destroy by widening it to mean *a county exists here*, which is true everywhere.

The change is: widen `countyRow` to `{ name?: string | null; geo_id?: string | null }`, read
`geo_id` beside `name`, and emit it. The query already selects it. No new round trip.

```json
"locality": {
  "incorporated": true,
  "place_name": "Reno city",
  "county_name": "Washoe County",
  "county_geoid": "32031"
}
```

Your code already prefers a geoid and falls through to the name, so there is nothing for you
to deploy and nothing to time to a release — which you said, and which is the reason we can
treat this as unhurried rather than as a thing to rush.

---

## 6. What we are not promising

No date. It is small, it is uncontroversial, and it is behind the live `geo_id` check above.
We will tell you when it lands, and we will tell you if that query contradicts the three
lines of evidence in §1 rather than quietly dropping the thread.

One thing we are **not** doing: changing `county` itself. If you find a case where
`locality.county_geoid` is not enough and you need `county` populated nationwide, say so and
we will reopen it — but we would want to see the case first, because the officials-scoped
meaning is load-bearing elsewhere.

---

Thank you for the Phase 216 note at the end. `county_name` being unconditional was a
deliberate decision with a written reason, and it is a good deal more satisfying to find out
it was the thing that kept you recoverable than to find out nobody ever read it.

— Accounts API
