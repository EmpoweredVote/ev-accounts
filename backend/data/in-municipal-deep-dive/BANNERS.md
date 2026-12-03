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

## The measurement (2026-12-02)

Counted against the 28 seeded Indiana places in `seeding-queue.json`:

| | |
|---|---|
| seeded Indiana places | **28** |
| with a **city** banner | **1** — Fort Wayne |
| without | **27**, covering **2,295,145 people** |
| Indiana **county** banners | **92 — all of them** |

⚠ **THE GAP IS A QUALITY GAP, NOT A BLANK PAGE, AND SAYING OTHERWISE WOULD BE WRONG.** Every Indiana
county has a banner, so a city with no entry of its own still renders its county's image. Measured on
the live site: the Fishers page shows **Hamilton County's** banner (`counties/hamilton-county-in.jpg`,
"Downtown Atlanta Indiana") above the heading "Fishers, IN". A reader is not looking at a hole; they
are looking at a picture of somewhere else in the county.

⚠ **Indianapolis is covered and is NOT one of the 27 in the way the list implies.** It is held as the
consolidated city-county at `18097`, which has a county banner (`counties/marion-county-in.jpg`). It
appears in the missing-city list because the list is keyed on city slugs — the same shape as trap 3
in `PROGRAM.md`. It wants a city banner no more urgently than any other county seat.

🟢 **The count was controlled rather than trusted.** 27 of 28 missing is a nearly uniform answer, which
is the signature of a broken detector. Fort Wayne matching is the built-in positive control — the
matcher demonstrably can match — and the largest "missing" names were then grepped directly: `carmel`,
`evansville`, `south bend`, `gary`, `muncie`, `fishers` and `noblesville` return **zero** occurrences
anywhere in the registry. The gap is real.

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

Not with the two cities that prompted the question. **Start with the largest gaps that are real
cities** — Evansville, South Bend, Carmel, Hammond — because the work is per-city and the readership
is proportional to population. Fishers and Noblesville are 3rd and 7th on that list.
