# Indiana city banners — the measured gap, and how to close it

Opened 2026-12-02, after the operator asked "do we have banners for these cities?" and then, correctly,
"can we double check all of the seeded Indiana cities? Not just these two?"

## 🔴 Banners are NOT in this repo

They live in **`C:\Transparent Motivations\essentials`** (separate repo, branch `main`).

| what | where |
|---|---|
| registry | `src/lib/buildingImages.js` — `CURATED_LOCAL` keyed by **city slug**, `CURATED_COUNTY` keyed by **county FIPS** |
| entry shape | `'fishers': { state: 'IN', src: '<url>', focus: '50% 85%' }` — `state` scope matters, because city names repeat across states |
| component | `src/components/SectionBanner.jsx`, rendered once per tier (up to 3 per page) |
| assets | Supabase Storage `politician_photos`, path `cities/<slug>.jpg`, **1700×540**, JPEG q90 progressive |
| docs | `docs/banner-asset-pipeline.md`, `docs/shared-banner-assets.md`; ledger `banner_review.md` |

🔴 **`treasury.municipalities.hero_image_url` is DEAD** — null for every row in prod. It looks like the
banner system and is not.

🔴 **AI image generation is excluded by design (D-09).** A fabricated cityscape risks inventing
landmarks. Real licensed photos only — CC0 / CC BY / CC BY-SA / PD, Wikimedia Commons preferred. The
`banner-design` skill is the WRONG tool here.

## The measurement — CORRECTED 2026-12-02

🔴 **THE FIRST NUMBER IN THIS FILE WAS WRONG, AND THE OPERATOR CAUGHT IT FROM MEMORY.** It said
"1 of 28". The operator replied that Bloomington is an alpha city and he could see its banner in his
mind's eye, then pulled it up in Essentials. He was right. The corrected measurement, taken by
CALLING the registry's own `getBuildingImages()` instead of parsing its source:

| | |
|---|---|
| Indiana municipalities we hold | **30** (production, `essentials.governments`, state IN, 7-char geo_id) |
| with a **city** banner | **3** — Bloomington, Gary, Fort Wayne |
| falling back | **27**, to the **state** image `states/IN-v2.jpg` |

### Three separate defects produced "1 of 28", and each is worth keeping

1. 🔴🔴 **THE EXTRACTOR REQUIRED QUOTED KEYS, AND THE REGISTRY MIXES BOTH STYLES.** `'fort wayne':`
   is quoted; `bloomington:` and `gary:` are **bare**. The regex dropped every bare key silently.
2. 🔴🔴 **AND THE POSITIVE CONTROL PASSED FOR THE WRONG REASON.** The control was "Fort Wayne
   matched, so the matcher works" — but Fort Wayne is a QUOTED key, the only kind the regex could
   ever see. The control was **uniform in the exact property the detector depended on**, so it
   proved the matcher could read quoted keys and nothing more, while a whole class walked through.
   This is the `check-portrait-framing.mjs` failure in a different language: two fixtures that were
   both the wrong colour. ▶ **List what your control holds constant, and vary that.** The probe now
   controls on a bare key, a quoted key with a space, AND a city that must NOT resolve.
3. ⚠ **THE UNIVERSE WAS WRONG TOO.** The count ran over `seeding-queue.json`, which holds **563**
   units from the September census CSV — and **Bloomington, Ellettsville and Stinesville are not in
   it at all**. The queue's own `SEEDED` dict names all three, so those three entries had been
   matching nothing, silently, since the queue was built. Production holds 30 Indiana
   municipalities; the queue knows about 27 of them plus Indianapolis.
   ▶ **Take the universe from the DATABASE, not from the census CSV**, whenever the question is
   "what do we hold".

⚠ **THE FALLBACK TIER WAS ALSO REPORTED WRONG.** This file first said an uncovered city renders its
COUNTY's picture, inferred from seeing Hamilton County's banner on the Fishers page. The module
actually resolves an uncovered Indiana city to the **state** image. The county banner on that page
belongs to the county tier, which is rendered separately. Either way the reader sees a generic
image rather than their city — but the two claims are not the same claim, and only one is true.

🟢 **STOP PARSING THE REGISTRY; CALL IT.** Three hand-rolled regexes over the source produced three
different answers (1, 3, 2). The instrument was the problem. `getBuildingImages(city, state, countyGeoId)`
is exported and answers the real question. The probe lives at
`scratchpad/banner-probe.mjs` in this session; it needs one patch to run under plain node, because
`buildingImages.js` imports `./localityLabel` without an extension and Vite resolves that while node
does not.

## 🔴 The crop is the hard part, and it is why this needs a tool

`SectionBanner` renders **two different aspect ratios**, and the asset is cropped by ratio alone:

| breakpoint | ratio | asset visible |
|---|---|---|
| mobile | 13/4 | **96.9%** |
| `md`+ | 6/1 | **52.5%** — the middle half |

So a desktop reader sees roughly the middle 52.5% of the 1700×540 file, positioned by the entry's
`focus`. **A banner that reviews perfectly on a phone can be a wall of trees on desktop** — that is
exactly how a broken Bend, OR banner shipped. ▶ **Judge a candidate by its RENDERED SLICE, never by
the full frame.** A photo whose subject is a horizontal band (a skyline on a horizon) survives any
crop; one whose subject is distributed vertically (peaks at top, water at bottom) does not.

▶ **OPERATOR REQUIREMENT, 2026-12-02: present candidates in an artifact where the crop can be
ADJUSTED.** Not a static contact sheet. The adjustable parameter is the registry's own `focus`
(e.g. `'50% 85%'`), so the tool should show the full 1700×540 asset with the 6:1 desktop slice and the
13/4 mobile slice drawn over it, let the operator drag the vertical focus, and hand back the `focus`
string to paste into the registry. Both slices must be visible at once, because the two ratios are the
whole problem.

⚠ **Overwriting an asset in place does NOT reliably purge the CDN.** Version the filename
(`cities/<slug>-v2.jpg`) and update the registry.

## Shipping one banner is three artifacts

image · credit line · coverage row. The credit line convention lives in the registry as a comment
above the entry, e.g.

```
//   hamilton-county-in - Downtown Atlanta Indiana | Stickman42 | CC BY-SA 4.0 (4032x1960, anchor 0.3)
```

🔴 **Read the licence on the FILE DESCRIPTION PAGE, never off the article or the host.** And a Commons
"Own work / CC BY-SA" claim can be false — if the filename says *Official*, the dimensions match a
body's published portrait size, or the author is a username rather than a named photographer, diff the
bytes against the official source before trusting it.

## Candidate leads already found (2026-12-02), not yet composed

Commons categories are thin for both cities, and keyword search is known to be unreliable here — the
Bend original was found only by sweeping ~1,328 files and matching on dimensions. These came from the
category listings:

**Noblesville** — `Category:Noblesville,_Indiana`, 63 files. Best leads, all **public domain**, all
2816×1584 (r1.78), photographer **Nyttend**:
- `Conner Street Historic District.jpg`
- `Catherine Street Historic District.jpg`
- `Intersection along Logan Street in Noblesville.jpg`

Noblesville's obvious subject is the **Hamilton County Courthouse square**, which was NOT in this
category — look for it under the courthouse's own category before settling.

**Fishers** — `Category:Fishers,_Indiana`, 31 files, and weak. Leads:
- `Interstate Highway 69 winds its way north through the Indianapolis suburb of Fishers, Indiana.jpg`
  — **public domain, Carol M. Highsmith**, 2020×1346. A genuine aerial of Fishers; Highsmith's
  collection is reliably PD and well exposed. Probably the strongest single candidate for this city.
- `250219 - Fishers Event Center.jpg` — CC BY-SA 4.0, MitchDoner, 4032×3024. Large and current, but
  **r1.33 with a vertically distributed subject**, which is the shape that does not survive a 6:1 crop.
- `FishersIN TownHall 2012.jpg` — CC BY 2.0, Tom Britt, 1848×1177. Dated; the building is now City Hall.
- ⚠ `Fishers-in-town-hall.jpg` is **216×162** — unusable, and listed here only so nobody re-finds it.

⚠ Fishers is a fast-growing suburb with little photographed civic fabric on Commons. Its Nickel Plate
District amphitheatre and new City Hall / Arts Center are the subjects worth hunting; they may be
better served by a city-published photo with a licence that has to be read rather than assumed.

## Where to start

Not with the two cities that prompted the question. **Start with the largest real gaps** —
Indianapolis is covered at county level, and Gary, Bloomington and Fort Wayne are already done, so
the top of the list is **Evansville, South Bend, Carmel, Hammond** — because the work is per-city and the readership
is proportional to population. Fishers and Noblesville are 3rd and 7th on that list.
