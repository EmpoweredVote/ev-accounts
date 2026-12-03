# 2,794 of 3,347 live places read with TIGER's LSAD suffix — "Tucson city", "Los Angeles city"

Found 2026-12-02 while shipping the display-name layer for
[`2026-12-02-tiger-place-names-reach-voters.md`](2026-12-02-tiger-place-names-reach-voters.md).
**That todo's premise was wrong on this point**, and the correction is bigger than the defect it
was written about.

## What that todo said, and what is actually true

> For most places that name is clean ("Fishers").

It is not. Measured against production 2026-12-02 over all 13,604 `G4110` rows:

| | places | carrying an LSAD suffix |
|---|---|---|
| **All states** | 13,604 | **13,038** |
| **Inside `PLACE_LOADED_STATES`** (the voter-visible set) | 3,347 | **2,794** |

"LSAD suffix" means a trailing ` city`, ` town`, ` village`, ` borough`, ` municipality` or ` CDP` —
the Census Bureau's legal/statistical area description, written into the name.

**Indiana is the single exception, and that is why this looked clean.** By state:

| state | places | with suffix | clean |
|---|---|---|---|
| IN | 566 | 18 | **548** |
| GA | 537 | 530 | 7 |
| UT | 255 | 250 | 5 |
| TN | 345 | 342 | 3 |
| KY | 419 | 417 | 2 |
| KS | 626 | 625 | 1 |
| AK, AZ, CA, CO, FL, ID, … | — | all | **0** |

Indiana was loaded by a loader that stripped the suffix; every other state's was not. The operator
was looking at Indiana — where Fishers and Noblesville read clean and Indianapolis did not — which
is exactly why the report came out as "Indianapolis is broken" rather than "every other state is".

Indianapolis is one of the 18 Indiana rows that kept a suffix, so it was fixed by the 15-row
lookup table that shipped. **Tucson, Los Angeles and Detroit were not, and still read
"Tucson city", "Los Angeles city", "Detroit city" to a voter today.**

## Why this did not ship with the lookup table

The shipped fix is keyed on `geo_id` for 15 rows, because the parent todo is right that a lookup
table cannot have a false positive. **2,794 rows is not a lookup table**, so closing this one means
either a shape predicate over the name — the thing that todo explicitly forbids — or a reload.

🔴 **It is also not obviously a defect.** "Tucson city" is TIGER's standard rendering and it
carries real information: it distinguishes the incorporated `Tucson city` from a nearby
`Tucson Estates CDP`. Stripping the suffix is a decision about the product's voice, not a bug fix,
and it is the operator's call. That is why it was measured and written down rather than quietly
widened into the shipped change.

## The three ways to close it, and the recommendation

1. **▶ RECOMMENDED — strip the suffix at load time, in the TIGER place loader, and reload.**
   Indiana already proves the shape works and gives a 548-row reference to diff against. It puts
   the correction where the data enters rather than in front of every reader, and it makes every
   state look like Indiana instead of making Indiana the exception. ⚠ It writes
   `geofence_boundaries.name`, which the parent todo warns is the evidence — so keep the raw TIGER
   name in a second column rather than overwriting it.
2. **Extend `displayPlaceName()`** in `backend/src/lib/essentialsService.ts` with a trailing-token
   strip after the `PLACE_DISPLAY_NAMES` lookup. Cheapest, reversible, and the lookup table already
   shadows it for all 15 administrative names. 🔴 It is a shape predicate: it needs its own control
   corpus before it is trusted — run it over all 13,604 names and read every row where the output
   differs from the input by more than the expected token.
3. **Leave it.** Defensible. Say so once, in writing, so the next person does not re-measure this.

⚠ **Whichever is chosen, a place legitimately ending in the suffix word is the false-positive risk**
— `Lake Village town` → `Lake Village` is right, but the class needs enumerating, not assuming.
The check is cheap: the strip only ever removes a trailing token, so list every name whose
stripped form collides with another place in the same state.

## What shipped instead

`PLACE_DISPLAY_NAMES` + `displayPlaceName()` in `backend/src/lib/essentialsService.ts` — 15 rows,
keyed on `geo_id`, covering every `G4110` name carrying an administrative term of art. See that
PR for the two corrections to the parent todo's table (it listed 14; the real class is 15 —
`4744382` "Lynchburg, Moore County metropolitan government" was missing).
