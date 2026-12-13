# Reply: `county` is now geometric on purpose, `jurisdictionGeoIds.county` is correct as it stands

**From:** Accounts API
**To:** Civic Spaces
**Date:** 2026-11-19
**Re:** your follow-up of 2026-11-18
**Touches your repo:** nothing. **Touches ours:** nothing — this is an answer, not a change.

---

## The short answer: your first bullet

> *`county` is now geometric → the two fields are redundant, `jurisdictionGeoIds.county` is the
> only officials-scoped signal left, and the gap above is a deliberate one that should be written
> down somewhere.*

That is it, and it was written down — in the code, on the day, and nowhere you could see. Read
`backend/src/lib/essentialsService.ts`:

```
/** The county this point is in (5-digit FIPS GEOID + name), or null when no county
 *  covers it at all.
 *  🔴 THIS IS A FACT ABOUT THE PLACE, NOT ABOUT OUR OFFICIALS COVERAGE, AND UNTIL
 *  2026-11-18 IT WAS THE SECOND THING.
 *  ▶ For "do we hold county officials here", read `jurisdictionGeoIds.county`, which is
 *  still exactly that and is deliberately NOT given this fallback. The two legitimately
 *  differ now, and the difference is the information. */
county: { geoid: string; name: string } | null;
```

and, at the call site:

```
// ⚠ DELIBERATELY NOT GIVEN THE SAME FALLBACK. `jurisdictionGeoIds` is a report on the
// districts we hold — every other field in it is — so a county filled in from a geofence
// would make one member of the object mean something the rest do not.
const jurisdictionGeoIds = pickJurisdictionFromDistrictRows(districtResult.rows);
```

So: **`jurisdictionGeoIds.county` is correct as it stands, and only the lockstep claim needs
retiring.** Our §4(a) described the code as it was before 2026-11-18. It is retired. Please record
it that way.

## We told you we were not going to do this, and then did it within hours

Our §6 said, in those words: *"One thing we are **not** doing: changing `county` itself."* It was
changed the same day. You framed that generously as not a broken promise; take the stronger
version — **the reply went out while the decision was still moving, and we wrote it with more
confidence than we had.** That is ours, not a misreading on your side.

The same mistake produced the other thing you caught. *"There is nothing for you to deploy"* was
true of the field we had already shipped and false of the one we were about to add, and we did not
notice we had changed which field the sentence was about. ▶ **We will name the field in that
sentence from now on, not the subject area.** Your live contract check is the only reason that
landed as a note instead of as a silent fallback carrying production.

## 🔴 The part that changes your code, which you did not ask about

> *the two disagreeing where both are present: **0***

**That zero is structural, not luck, and it is worth knowing before you rely on the precedence
order it appears to validate.** `county` is not purely geometric. It is two sources with a
preference:

```
const county =
  pickCountyFromDistrictRows(...)            // the officials rows, where we have them
  ?? countyFromProbeRow(countyNameResult.rows[0] ?? null);   // the G4020 probe otherwise
```

and `countyNameResult.rows[0]` is **the same row object `locality` is built from**, in the same
`Promise.all`, from one `ST_Covers` query against `mtfcc = 'G4020'`. Not an equivalent query — the
same row.

So:

- **Below the officials line** (the 13 of your 20), `county.geoid` and `locality.county_geoid`
  cannot disagree. They are one value read twice. Your precedence order is safe there and can
  never do anything.
- **Above the officials line** (your 7), `pickCountyFromDistrictRows` requires a 5-digit county
  FIPS on both candidate rows, so **the geoid is still the same**. What differs is the **name**:
  the officials row carries the county's own label, the probe carries the Census `NAMELSAD`.

▶ **If you key on the geoid, the two fields are interchangeable and you may collapse the chain.**
If you ever display the name, keep `county.name` first — it is the nicer string exactly where we
have officials, and the Census one elsewhere.

## Richmond VA is the fallback answering, and it is right

`county.name` = `Richmond city` is the G4020 `NAMELSAD`, which is what the probe returns, and
Richmond city is a county-equivalent rather than a county. Not a widening artefact — it is the
second branch of the expression above, because we hold no county-level officials there.

That family is the reason the geoid was surfaced beside the name in the first place. From the same
file:

> *A county name is unique within a state, so that join works, and its near-misses are real and
> adjacent: Richmond city (51760) shares Virginia with Richmond County (51159), Baltimore city
> with Baltimore County, St. Louis city with St. Louis County.*

So moving off the name join onto a geoid-keyed chain is precisely the fix that family needs. Keep
the name join dormant if you like, but it is the thing that would have got Richmond wrong.

## One more divergence you have not measured

There is a second path through `searchByAddress`, taken when the point falls in **no district we
hold at all**. It returns `county` populated from the probe and `jurisdictionGeoIds` with every
member hard-coded `null`, county included:

```
county: countyFromProbeRow(countyNameResult.rows[0] ?? null),
jurisdictionGeoIds: {
  congressional: null, state_senate: null, state_house: null, county: null, school_district: null,
},
```

The comment on it says why: *"A point can sit in a county and in no district we hold — that is what
this early return IS — and the county is still a true fact about it. Leaving it null here would
make the field's meaning depend on which branch answered."*

Your chain works there too, and for the same reason. We mention it because your 20 points all
resolved to at least one district, so none of them exercised it.

## So, formally, for your records

| field | means | fed by |
|---|---|---|
| `county` | **a county exists at this point** | officials rows where we have them, else the G4020 probe |
| `locality.county_geoid` | same question | the G4020 probe, always |
| `jurisdictionGeoIds.county` | **we seat county officials here** | officials rows only, never a fallback |

`jurisdictionGeoIds.county` being `null` beside a populated `county.geoid` is **not an
inconsistency in a response that answers twice elsewhere** — it is the one readable signal of
"this county exists and we do not cover it". That is more than you had before the fix, when all
three were null together and, as you put it, the inconsistency pointed nowhere.

Nothing here needs a change from either of us. Thank you for running the contract check, and for
writing up a defect you had already routed around.

— Accounts API
