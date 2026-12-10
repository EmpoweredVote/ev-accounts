# Nebraska county banners — pick up here

**One job: re-sweep Commons for Nebraska, then diff the operator's 73 saved picks against the
fresh shortlists and report how many still point at a photograph that exists.**

Nothing downstream is worth starting until that number is known. This step writes nothing to
production and needs no decisions from the operator.

✅ **DONE 2026-12-05 — the number is 7 survive / 19 moved / 47 gone, and NO photograph has
vanished. Read the next section before re-running anything.** The method below is kept because
the next state will need it.

---

## ✅✅ 80 ASSETS ARE CROPPED AND LIVE ON THE CDN — 2026-12-07

**`politician_photos/counties/<slug>-county-ne.jpg`, 80 of them, all 1700x540, all 80
distinct, every one re-downloaded from the public URL and compared byte for byte against the
local crop.** The per-asset record — slug, bucket path, sha256, source file, source size,
licence, author, the operator's anchor and focus — is `shipped-assets.json`, beside this file.

Built by the Essentials repo's own `scripts/banners/process_banner.py` and uploaded by its
`scripts/banners/upload_banner.py`, the same two scripts that shipped Indiana's 92, so these
assets went through the EXIF step that caught `cities/glendora.jpg` upside down.

🟢 **The negative control was taken BEFORE the uploads and it was cold:** every
`counties/*-county-ne.jpg` key answered HTTP 400 with an 88-byte JSON body, while
`counties/adams-county-in.jpg` answered a 278KB JPEG. So "it serves" afterwards is evidence
of this upload and not of something that was already there. ▶ `pawnee-county-ne` is STILL
cold, deliberately, and it is the control that keeps this sweep honest.

### 🔴🔴 PAWNEE COUNTY'S PHOTOGRAPH IS OF COLORADO, AND THE COUNTY HAS NOTHING

`File:Pawnee Butte Nebraska.jpg` is **the Pawnee Buttes, in the Pawnee National Grassland —
Weld County, COLORADO.** Its own Commons categories say so (`Pawnee National Grassland`), and
the Flickr original it was copied from is titled *"pawnee buttes | northeastern colorado,
closer to nebraska th…"*. The Commons re-upload's description turned that into *"The Pawnee
Buttes in Nebraska"*, and somebody filed it under
`Category:Geography of Pawnee County, Nebraska` on the strength of it.

🔴 **IT IS THE ONLY ONE OF THE 81 THAT WAS NOT PLACED BY COORDINATE.** Measured:
`located_by = 'geometry'` for 80, `'caption'` for 1 — and the 1 is this. The file carries no
coordinates at all (`lat`/`lon` NULL), so the polygon gate never had anything to refuse. The
design doc's rule was right and is now paid for: *"Commons category traversal is useful for
recall and is not evidence of location."*

🔴🔴 **AND THIS WAS THE CAPTION LANE'S FIRST LIVE PROMOTION. ONE OF ONE IS WRONG.** The lane
was never exercised before — Delaware's three counties filled every slot from geometry — and
Nebraska's thin counties are what finally ran it. Its second leg is a "confirming source", and
the confirming source here is the Flickr page that says **Colorado**. ▶ **The leg checks that
a second source MENTIONS the place name, not that it PLACES the photograph there.** A page
titled "northeastern colorado, closer to nebraska" contains "nebraska" and passes.

**Pawnee has three candidates and not one is a banner.** All three were cropped and looked at:

| Candidate | | Why not |
| --- | --- | --- |
| Pawnee Butte Nebraska | 1478x1971 | **Colorado.** Also 222px narrower than the banner |
| Barneston bridge | 4288x2848 | A **STOP sign** with ROAD CLOSED and BRIDGE OUT across a derelict crossing — signage, not a place (Howard County's failure mode) |
| Mission Bridge | 1200x1800 | Brush and a creek, no subject, and 500px too narrow |

✅ **RULED 2026-12-07: PAWNEE IS `exhausted`.** The operator read the finding and marked it.
`CC_0603` moves 31133 `keep` → `exhausted` and clears `chosen_title`, `vertical_anchor` and
`focus` — the `blank_ships_blank` guard refuses an exhausted row that still names a
photograph, so the status change alone would abort. Nebraska now reads **80 shipping / 13 with
nothing**, and nothing in the state is open.

⚠ **Three things were deliberately LEFT ALONE, and each is evidence:**

- `caption_sighted`, `decided_at` and `decided_by` still carry the 2026-12-06 review stamp. The
  operator did look at the caption. The caption is what lied, and erasing the stamp would erase
  the record of how this got in.
- **The three candidate rows are NOT deleted.** An exhausted county with a full shortlist of
  unusable photographs is the ordinary case — Howard County's five licence plates are still
  there. Deleting is for a candidate that can never be a banner for ANYBODY (`CC_0600`'s
  orbital frames), not for one that is merely bad here.
- `counties/pawnee-county-ne.jpg` is still cold. Nothing was uploaded, so there is nothing to
  withdraw, and the key stays usable as the negative control for the next upload sweep.

🔴 **The credit line is withdrawn, not shipped.** `credit-lines.md` says DO NOT PASTE it.

### What is left after this

1. The Essentials PR: 80 `CURATED_COUNTY` entries keyed by geoid, each above its credit line,
   plus the coverage rows. 🔴 Three artifacts, not one — image, credit line, coverage row.
2. `node scripts/gen-banners-json.mjs` and **read the counts**: `credited` must rise by 80 and
   `uncredited` must not move.
3. Deploy Essentials, then check a rendered `<img>`, not the API.

---

## ✅✅ THE REVIEW HAS SINCE BEEN DONE ON THE PAGE — MEASURED ON PROD 2026-12-07

🔴 **READ THIS BEFORE THE 2026-12-05 SECTION BELOW, WHICH IS NOW HISTORY.** That section ends
"Next step is unchanged: import, then the operator re-decides the 47." The import ran on
2026-12-05 and the re-deciding has largely happened: decisions were recorded on
`/admin/county-banners` by a single reviewer account between **2026-12-06 06:02** and
**2026-12-07 15:11 UTC**.

| `essentials.county_banner_review` where geoid LIKE '31%' | |
|---|---|
| rows | **93** (every Nebraska county) |
| `keep`, with a chosen title | **81** |
| `needs_another_look` | **11** |
| `pending` | **1** (Pierce) |

🟢 **ALL 81 KEEPS STILL NAME A PHOTOGRAPH THAT IS ON OFFER TODAY.** Checked by joining
`chosen_title` to `county_banner_candidates` on the normalised title — the `File:` prefix and
underscores stripped on both sides, because that trap is what this file warns about — with a
fabricated title planted as a control, which the join correctly reported as absent. **0 of 81
name a photograph that is gone.** The Allen County shape has not happened here.

### 🔴 FIVE COUNTIES NOW HAVE NOTHING TO REVIEW, AND THREE OF THEM ARE `CC_0600`'S DOING

The candidate count fell from the 416 this file records at import to **399 across 88 counties**.
The difference is exactly the 17 orbital frames `CC_0600` deleted, and it emptied three counties:

| County | geoid | status | candidates at import | today |
|---|---|---|---|---|
| Arthur | 31005 | needs_another_look | 1 | **0** |
| Logan | 31113 | needs_another_look | 1 | **0** |
| Pierce | 31139 | **pending** | 5 | **0** |
| Loup | 31115 | needs_another_look | 0 | 0 |
| Stanton | 31167 | needs_another_look | 0 | 0 |

⚠ **PIERCE IS STILL `pending`, NOT `needs_another_look`** — it had five options, all five were
NASA frames, and the migration took them after the row was created. Nobody declined it; there is
simply nothing on its page. ▶ These five are the caption lane's and the map tier's case. They
are NOT a review task and must not be counted as one.

🟢 **The orbital filter is clean now:** `commons_title ~* '^File:(ISS|STS|SL|AS)[0-9]+-(E-)?[0-9]+'`
returns **0** rows for Nebraska.

### ✅ THE SEVEN WERE REVIEWED AND ALL SEVEN WERE DECLINED — 2026-12-07

🔴🔴 **AN AERIAL PHOTOGRAPH IS NOT A BANNER, AND THAT IS WHY THESE SEVEN WERE THE LEFTOVERS.**
All 23 remaining candidates were rendered in the 1700x540 band and looked at. Two were put to
the operator — Frontier's Harry Strunk Lake and Blaine's Purdum Sandhills — and both were
declined in one line: *"none work for a banner"*, then *"the two you suggested were ariel
photos."*

Both proposals measured clean: inside their own county, correctly licensed, large enough to
crop without upscaling, rendered before they were proposed. **Every measurement passed and the
subject was still wrong.** Nothing in this pipeline asks whether a photograph is of a PLACE.

🟢 **THE RULE WAS ALREADY IN THE DATA AND NOBODY HAD TO WRITE IT DOWN.** Of the 81 banners the
operator had already chosen for Nebraska, **not one is an aerial**. The only title that matches
an aerial pattern — Keya Paha's `Keya Paha River from above Lewis Bridge` — was shot from the
bridge. Streets, bridges, rivers, main streets, courthouses: ground level, all 81.
▶ **Read what a programme has already ACCEPTED before proposing anything to it.**

⚠ **AND THE RANKER PUSHES TOWARD THE REJECTED THING.** Ranking is shape, size and geotag
precision. An airplane-window frame is wide, enormous and precisely placed, so it rises to the
top. Eight of these 23 are aerials; they were ranked first and are unusable.

| County | geoid | options | why none works |
| --- | --- | --- | --- |
| Blaine | 31009 | 1 | aerial |
| Frontier | 31063 | 2 | aerials |
| Gosper | 31073 | 1 | aerial — **and its title names FURNAS County**, centred on Arapahoe, which is Furnas's own chosen banner |
| Greeley | 31077 | 4 | aerials; two are half cloud, two name Ord and eastern **Valley** County |
| Howard | 31093 | 5 | **five photographs of licence plates**, each filling the frame |
| Dixon | 31051 | 5 | one car show, one afternoon — and all five are **red/cyan anaglyph 3D** |
| Box Butte | 31013 | 5 | **one indoor USDA press visit** to a feed store; two are posed portraits of identifiable private people, one including a child |

Contact sheet with every frame, the two rendered bands and the reasons:
**https://claude.ai/artifact/GEHcL3q36fTHvkKJogNuVW**

### ✅ TWELVE OF 93 COUNTIES HAVE NOTHING, AND THE SCHEMA CAN NOW SAY SO — `CC_0602`, APPLIED 2026-12-07

`county_banner_review.status` allows only `pending`, `keep` and `needs_another_look`
(`county_banner_review_status_check`). **There is no value for "looked at, nothing usable",**
so a county that has been exhaustively reviewed reads exactly like one nobody has opened. All
seven above are still `needs_another_look`, and nothing in the database distinguishes them
from a county awaiting a first look. ⚠ This is the same shape as the Marion Superior trap: a
finished state that no detector we own can see.

✅ **FIXED THE SAME DAY. `CC_0602` ADDED AN `exhausted` STATUS AND MARKED ALL TWELVE** (#1940,
merged `99c4c9995`, applied 2026-12-07). The live page now reads **NE 81/93 kept · 0 to do ·
12 exhausted**, where it used to read "1 to do" — the count had been wrong as well, because
"to do" counted only `pending` and ignored every `needs_another_look`.

🔴 **`ev_api` CANNOT RUN THIS CLASS OF MIGRATION.** `apply-migration-file.mjs` connects as
`ev_api` and failed with `must be owner of table county_banner_review`, rolling back cleanly.
DDL goes through the Supabase MCP as `postgres`, which is how `CC_0600` was applied too.

⚠ The old `needs_another_look` reading is gone from Nebraska entirely, so a future reviewer
opening this state sees nothing waiting. That is the point: these twelve are finished work.

| | counties |
| --- | --- |
| keep, with a photograph | **81** |
| no candidate at all | 5 — Arthur, Logan, Pierce, Loup, Stanton |
| candidates, none usable | 7 — Blaine, Box Butte, Dixon, Frontier, Gosper, Greeley, Howard |
| **nothing to ship** | **12 of 93** |

### 🔴 Four things the sweep cannot currently see

1. **An aerial ranks well and is always rejected.** Title tells: `Aerial view`, `View down from
   an airplane`, a Famartin `YYYY-MM-DD HH MM SS Aerial view …` filename.
2. **An object close-up passes.** Howard's whole shortlist is licence plates.
3. **An anaglyph 3D image passes.** Dixon's five are red/cyan and unusable without glasses; a
   colour-cast check would catch them and there is none.
4. **A title naming a DIFFERENT county is not read.** Gosper's only option says "Furnas County";
   two of Greeley's say "Valley County".

⚠ The geographic-spread rule cannot help a county whose whole corpus is one cluster: Box Butte's
five all come from a single venue, so there was nowhere to spread to.

---

### The seven that wanted another look — the options as they stood

Blaine 31009 (1 option) · Gosper 31073 (1) · Frontier 31063 (2) · Greeley 31077 (4) ·
Box Butte 31013 (5) · Dixon 31051 (5) · Howard 31093 (5).

### ✅ THE CREDIT LINES ARE WRITTEN — `credit-lines.md`, beside this file (2026-12-07)

All 81, stripped from raw HTML and each parsed back with the generator's own reading rules
before it was written. Reproduce with `npm run banners:credits --prefix backend -- <rows.json>`;
the formatter and its 35 tests are `scripts/county-banners/creditLine.ts`.

🔴 **PAWNEE COUNTY (31133) CANNOT MAKE A 1700x540 BANNER.** Its chosen source is 1478x1971 —
portrait, and 222px narrower than the banner itself. Measured against all 81: it is the ONLY
one that cannot be cropped without upscaling. The crop step has to deal with it; the credit
line exists because the photograph was chosen.

⚠ **AND THE SIZE IS THE SMALLER OF ITS TWO PROBLEMS — the photograph is of COLORADO.** Found
on 2026-12-07 by looking at the crop. See the section at the top of this file; the line stays
here, struck through in effect, until the operator rules on the county.

#### What the credit lines were made from

### 🔴 THE CREDIT LINES ARE NOT READY, AND THAT BLOCKS THE STEP AFTER THIS

Of the 81 chosen photographs, **76 carry an author that is still raw HTML** (`<a ...>Name</a>`)
and **9 of those contain a `redlink` anchor**. None is missing an author or a licence. The
credit line is load-bearing — `generate-banners.mjs` drops any asset whose path is in
`uncredited` — so every one needs stripping to `title | author | licence` before upload.
▶ This is a known, measured blocker, not a surprise to discover during the upload.

---

## ✅ THE MEASUREMENT IS DONE — 2026-12-05

Fresh sweep: **93 counties, 93 swept, 91 with at least one candidate, 0 category errors, none
unswept.** Rejections: `too_small` 470, `author_absent` 6, no licence failures.

| Bucket | Count |
| --- | --- |
| 1 Survives (same position) | **7** |
| 2 Moved (present, new position) | **19** |
| 3 Gone (no longer a candidate) | **47** |

73 of 73 accounted for.

🟢🟢 **NO SAVED CROP IS INVALID. Not one of the 73 picks names a photograph that has vanished.**
The Allen County failure this file warns about did NOT happen in Nebraska. Bucket 3 splits:

- **45 — still in the swept corpus, merely outranked off the shortlist.** Every one of them now
  offers exactly 5 candidates, the cap: the coordinate lane added material and pushed the
  operator's pick below the line. The file, its licence and its author are all still in
  `allCandidates`. 🔴 **This is a BETTER shortlist, not a loss** — and the old pick is still
  there to re-select if the operator wants it back.
- **2 — not returned by this sweep at all: Douglas (31055) and Lancaster (31109).** 🔴 **BOTH
  FILES STILL EXIST ON COMMONS** — asked the API 2026-12-05: pageids 52912846 and 190289246,
  3872x2592 and 4032x3024, neither `missing`. These are the two largest corpora swept (1,089 and
  887 files), so this is a RECALL limit, not loss. ⚠ Do not record them as deleted.

**The 45 (`*` = round2):** 31001 Adams · 31003 Antelope · 31013 Box Butte · 31015 Boyd · 31019
Buffalo · 31021 Burt · 31025 Cass · 31027 Cedar · 31031 Cherry · 31033 Cheyenne · 31035 Clay ·
31039 Cuming · 31041 Custer* · 31045 Dawes · 31047 Dawson · 31049 Deuel · 31053 Dodge · 31059
Fillmore · 31067 Gage · 31069 Garden · 31079 Hall · 31083 Harlan* · 31089 Holt · 31093 Howard ·
31095 Jefferson · 31097 Johnson · 31099 Kearney · 31101 Keith · 31105 Kimball · 31107 Knox ·
31119 Madison · 31121 Merrick · 31127 Nemaha · 31135 Perkins · 31151 Saline · 31153 Sarpy ·
31155 Saunders* · 31157 Scotts Bluff · 31159 Seward · 31165 Sioux · 31171 Thomas · 31173
Thurston · 31177 Washington · 31181 Webster · 31185 York

**Survives (7):** Boone · Butler · Franklin · Greeley* · Hitchcock · Keya Paha · Wheeler

**Moved (19):** Banner #0→#1 · Brown #0→#1 · Dundy #0→#2 · Frontier* #1→#2 · Furnas #0→#4 ·
Garfield #1→#0 · Lincoln #4→#1 · Morrill #3→#0 · Nance #0→#1 · Nuckolls #0→#1 · Phelps #0→#1 ·
Platte #2→#1 · Polk #0→#2 · Red Willow #2→#4 · Richardson #0→#1 · Rock #1→#0 · Sherman #1→#0 ·
Thayer #0→#1 · Valley #1→#2

### 🔴🔴 THE TRAP THAT CAUGHT THIS SESSION: THE `File:` PREFIX

**The sweep stores `File:X.jpg`; the decisions store bare `X.jpg`. A raw `===` comparison reports
ALL 73 PICKS GONE** — a uniform, alarming, entirely manufactured finding. Normalise with
`t.replace(/^File:/,'').replace(/_/g,' ').trim()` before comparing. Underscores were measured and
contribute **nothing** (0 extra matches); normalising them anyway is harmless.

⚠🔴 **A POSITIVE CONTROL PASSED ANYWAY**, because every fixture lacked the prefix on BOTH sides —
uniform in the one property the detector depended on. It only caught the defect once two fixtures
were added that VARY the prefix: a prefixed candidate that must MATCH a bare decision, and a
genuinely absent title in a prefixed corpus that must STAY gone, so normalising cannot over-match.
**Independent cross-check: survives + moved = 26 = the count of prefix-only matches.**

### Also settled on 2026-12-05, so nobody re-derives it

- 🟢 **The artifact IS readable from the Lincoln account now** that it is shared to the org, so
  the decisions file's `_reaching_it_again` warning no longer bites. Read it with `db_list`.
- ✅ **The transcription is faithful: 438 fields (6 × 73), ZERO differences**, and no row missing
  in either direction. The decisions file's own note says its check covered only three slices and
  46 of 73 rows; that is now CLOSED. 🔴 **A field-by-field loop CANNOT see a dropped row** — only
  the geoid set check can. Run both; they are complementary, not redundant.
- 🔴 **`author` arrives as RAW HTML** (`<a ...>David Wilson</a>`, and one `redlink` anchor). The
  credit line is load-bearing and must parse to `title | author | licence`, so it needs stripping
  before anything is uploaded.
- ✅ The sweep did not touch the decisions file, as promised: git reports it unmodified.

❌ **SUPERSEDED 2026-12-07 — this line said "Next step is unchanged: import, then the operator
re-decides the 47." BOTH HALVES HAVE SINCE HAPPENED.** The import ran on 2026-12-05 and 92 of
93 counties were decided on the page by 2026-12-07. Read the 2026-12-07 section at the top of
this file for the measured state. 🔴 A stale "next step" is the shape that poisoned a whole
session once already, two sections below this one.

---

## Why this file exists

The operator decided 73 of Nebraska's 93 counties on **2026-11-19**, in a published review
artifact, on a laptop. Those decisions reached **no** place production could see:

- not `essentials.county_banner_review` (92 IN + 3 DE only)
- not `essentials.county_banner_candidates` (IN 435, DE 15)
- not the `county_banner_frames` bucket — 465 objects in two bursts, 30 DE on 2026-11-20 and
  435 IN on 2026-12-02; frame keys are prefixed with the county geoid and **none begins `31`**
- not any branch of ev-accounts or essentials

On 2026-12-05 a session reported Nebraska county banners as zero. That was true of every place
it looked and false about the work. 🔴 **Nearly every rescued row carries
`"restoredBy": "rescue/all v2"` — the artifact had already lost and recovered this data once
before.** Do not let it live in one place again.

## The inputs

| What | Where |
| --- | --- |
| The 73 decisions | `review-decisions-2026-11-19.json`, beside this file, tracked in git |
| The authority | Artifact `Nebraska County Banners`, slug `d94d8570-3e4f-47e2-9c08-4646af6f0b74`, collection `review`. **Shared to the org on 2026-12-05**, so any account in the org can read it — read it with the artifact `db_list` / `db_query` tools, not by fetching the URL |
| Design doc | `docs/superpowers/specs/2026-11-19-county-banner-sourcing-design.md` — read it first |
| Programme notes | memory `project_county_banner_programme`, and `backend/data/in-headshots-2026/NOTES.md` for the Indiana precedent |

## Run it

```
npm run banners:candidates --prefix backend -- NE
```

Writes `data/county-banners/NE/<geoid>.json` (93 of them) plus `NE/img/`. Both are gitignored by
name; this file and the decisions file are not.

- ✅ **It will not clobber the decisions.** `buildStateCandidates` only `mkdir`s `img/` and writes
  `<geoid>.json` atomically via a temp file and rename. It never clears `outDir`. Verified
  2026-12-05 by reading it, before anyone ran it.
- It is **resumable** and skips a county already swept at the current `PIPELINE_VERSION`.
  🔴 **NE IS NOW FULLY SWEPT ON THIS MACHINE (all 93, 2026-12-05, `PIPELINE_VERSION` 2), so a
  re-run is a NO-OP that exits 0 and prints "93 swept" without touching the network.** That is a
  green run that did nothing — exactly the shape the rules warn about. To force a genuine
  re-sweep, delete the `<geoid>.json` files first. The original run took ~50 minutes.
- 🔴 **Read the numbers it prints, not its exit code.** Its own comment says so: `counties`,
  `swept`, `with at least one candidate`, `rejected`, `unswept`. A green exit is not evidence it
  did anything.

## Then do the diff — this is the actual deliverable

For each of the 73 rows in `review-decisions-2026-11-19.json`, find its county's fresh
`<geoid>.json` and decide which bucket it falls in:

1. **Survives** — `optionTitle` is still in that county's candidate list.
2. **Moved** — still present, but at a different position. Fine, and expected.
3. 🔴 **Gone** — `optionTitle` is no longer a candidate. The saved crop was measured against a
   photograph that is no longer on offer, and it must not ship.

🔴🔴 **MATCH ON `optionTitle`, NEVER ON `optionIndex`.** Indiana paid for this: seven counties were
re-swept after review, which replaced their shortlists, and Allen County's saved keep still named
a file the re-sweep had removed — with a crop measured against that image, and a **green tick on
the page**. A saved choice can outlive the photograph it named and still read as done.
`optionIndex` is a position in a list that moves; `optionTitle` is the only durable key.

Report the three counts, and name every county in bucket 3. That is the number this whole step
exists to produce.

## What this step is NOT

- ✅ **DONE 2026-12-05 — the import has now run.** 93 counties, 416 candidates, 416 frames.
  🔴 **THE COMMAND NEEDS THE DIRECTORY TOO**, or it prints usage and exits 2:
  `npm run banners:import --prefix backend -- NE data/county-banners/NE`.
  ⚠ It also could not run at all until `0f72275d9`: the CLI never loaded `.env` and died on
  `SUPABASE_URL is not set` with the variable present the whole time.
- **Do not write a migration**, crop, upload, or touch the essentials repo yet.
- **Do not re-decide anything on the operator's behalf.** Bucket 3 counties need the operator to
  choose again, in a review surface, looking at the rendered band.

## 🔴 THE REVIEW SURFACE IS A REAL ADMIN PAGE, NOT AN ARTIFACT

**https://accounts.empowered.vote/admin/county-banners** — `admin/src/pages/admin/CountyBannerReviewPage.tsx`,
route at `App.tsx:110`. It picks the photograph, carries both crop sliders (`verticalAnchor` for
mobile, `focus` for desktop) with a live preview, and **writes every decision to
`essentials.county_banner_review` as you make it.** No submit step and no export.

🔴 **A STATE IS INVISIBLE THERE UNTIL IT IS IMPORTED.** That, and nothing else, is why the
operator's 73 artifact decisions of 2026-11-19 never reached production: the page had no Nebraska
rows to show. Decisions made anywhere other than this page do not exist as far as the banner
generator is concerned.

## ⚠ The orbital filter leaked, and it will leak again in the next state

`CC_0600` deleted **17 NASA frames** that reached 12 Nebraska shortlists — five at option 0, the
ONLY option in Arthur and Logan, and all five options in Pierce. `isPlacePhotograph` matched
`ISS` only; Shuttle (`STS`), Skylab (`SL`) and Apollo frames went straight through. Fixed in
`bbec72021`, with the caption lane's missing kind-screen fixed in `4c992e559`.

▶ **Before reviewing any new state, ask the database first:**
`SELECT geoid, commons_title FROM essentials.county_banner_candidates
  WHERE commons_title ~* '^File:(ISS|STS|SL|AS)[0-9]+-(E-)?[0-9]+';`
🔴 **The importer NEVER deletes a candidate**, so a corrected re-sweep cannot clean one up — it
takes a migration, applied as `postgres` through the Supabase MCP, because `CC_0457` deliberately
revoked DELETE from `ev_api` on these tables.

## Scope, so nobody reports this as finished when it is not

- Nebraska has **93** counties. The operator decided **73**. The ceiling today is **68 keep**;
  5 are `round2` (Custer, Frontier, Greeley, Harlan, Saunders) and want another look.
- The **20 counties with no row at all** are the ones the geometry lane found no candidate for.
  They are the caption lane's and plan 4's map tier's case. Nebraska also has **no
  `G4110` place polygons** (only 32 states do), so its rows carry `place_list_available = false`
  and the provenance is weaker than Indiana's. Expect that; do not treat it as a defect.
  - ❌ **CORRECTED 2026-12-05 — THIS FILE USED TO SAY "the caption lane's promotion path has
    never run live" AND THAT IS FALSE.** Measured on prod: **8 caption-located candidates — 6 in
    Indiana, 2 in Nebraska — and ONE OF THE INDIANA SIX IS A LIVE COUNTY BANNER TODAY.** The lane
    has a track record. 🔴 The wrong line was read as fact by a whole session's reasoning before
    anyone asked the database, and it made every caption-lane option look like a first flight.
    ▶ Ask prod: `SELECT located_by, count(*) FROM essentials.county_banner_candidates GROUP BY 1`.

## After the diff, the rest of the path

Import → operator re-decides bucket 3 → crop to **1700x540** → upload → migration into
`essentials.county_banner_review` (`CC_0572` is the pattern; ask the allocator for the slot, author
first) → essentials PR adding `CURATED_COUNTY` entries → regenerate the Civic Spaces table → deploy
→ verify a live render.

Two things already verified on 2026-12-05, so they need not be re-derived:

- **Civic Spaces needs no coverage row for a county.** `scripts/generate-banners.mjs:159` adds every
  `CURATED_COUNTY` geoid not already claimed by a place: `if (!places.has(geoid)) add(...)`. That
  matters because Nebraska has no seated county governments and will never get coverage rows.
  Essentials' own county tier is likewise keyed on `countyGeoId` alone. No `31xxx` geoid appears
  anywhere in essentials `coverage.js`, so the Marion-County collision hazard does not apply.
- 🔴 **The credit line IS load-bearing.** `add()` drops any asset whose path is in `uncredited`,
  and three banners are being skipped for exactly that reason right now (Portland ME,
  Springfield MO, West Valley City UT). Every Nebraska entry needs a credit line that parses to
  `title | author | licence`, or it reaches storage and never reaches Civic Spaces.

🔴 **The database is the destination, not this folder.** The decisions file is the bridge between
"the operator decided" and "the migration ran". For Nebraska that bridge was sixteen days long and
had nothing standing on it.
