# Indiana headshots — the queue, what is reachable, and batch 1

Opened 2026-12-04, after the MadVoters meeting made Indiana headshots an operator priority.

## The gap, measured 2026-12-04

| | people with no face anywhere |
| --- | --- |
| a term starting after 2026-11-03 | **348** — 345 county officials taking office 2027-01-01, 3 state representatives |
| **in office today** | **1,659** — county 1,335 · local 276 · judicial 27 · local_exec 8 · school 8 · state_lower 3 · state_exec 2 |

"No face anywhere" is three places, not one: `photo_custom_url`, a `politician_images` row of any
type, and `photo_origin_url`. `scripts/build-in-headshot-queue.mjs` builds the first table and
carries the control; the second is the same predicate over `office_current_holder`.

🔴 **The second number is the one a visitor sees, and it was not on record.** The 2026-12-01
measurement counted the *incoming* cohort, which is right for the transition tracker and wrong for
"who is faceless on the live site today".

### 🔴 `districts.state` IS MIXED CASE, AND THE CONTROL IS WHAT PROVES THE QUERY SAW BOTH

Indiana's district rows use **two** spellings. The builder asserts the queue contains rows from
both, and separately that Indiana holds people who DO have `photo_custom_url` set (811 of them) —
otherwise "nobody has a face" would be a property of the join rather than of the data.

### 🔴 INDIANA'S SITTING COUNTY OFFICIALS MOSTLY HAVE NO `term_start`

The county seeds read each county's staff directory, which publishes **who** holds a seat and not
**when** they arrived. So a "does this person already hold a seat?" test written as
`cur.term_start <= CURRENT_DATE` answers NULL and the row silently drops out: it reported **1**
sitting official among the 345 incoming county people when the true figure is **32**. Ask
`office_current_holder`, which is defined on the term row and not on its dates.

## Where the work is, and where it is not

**The county tier is not where the reachable work is, and that is measured.** `in-county-deep-dive`
swept all 92 counties' own sites three times (`CC_0548`, `CC_0552`, `CC_0576`) and took 274 of
1,768; what is left is not published by any government body. The 344 incoming county officials are
overwhelmingly new people, and their counties update their own directories when they take office.

▶ **That makes it a DATED ACT for 2027-01-01, not a backlog item:** re-run the county harvest once
the new officeholders are in the seats and the directories have caught up.

**The local tier had never been swept**, and it has the cheap shape — whole councils of 8 to 11
people on one roster page:

> Carmel 11 · Hammond 11 · Elkhart 11 · Kokomo 11 · Lafayette 11 · South Bend 11 · Terre Haute 11 ·
> Michigan City 11 · Mishawaka 11 · New Albany 11 · Jeffersonville 11 · Greenwood 11 · Lawrence 11 ·
> Muncie 10 · Evansville 10, then a tail

## ⚠ A PAGE THAT NAMES PEOPLE IS NOT A PAGE THAT PICTURES THEM

23 cities were probed (`city-candidates.json`, `city-candidates-2.json`, `test-candidates.mjs`).
The verdict for a candidate URL is **named-person membership**, never HTTP 200 and never an image
count — a city home page answers 200 and carries thirty images.

Then the second question, which is the one that decides the yield:

| city | names our people | images | portraits |
| --- | --- | --- | --- |
| Kokomo | **10 of 11** | 16 | **none** — every image is a chrome icon |
| Lawrence | **11 of 11** | 10 | **none** — one GROUP photograph |
| New Albany | **9 of 11** | 2 | **none** |
| Goshen | 7 of 9 | 4 | none |
| Carmel | 9 of 11 | 18 | **9** |
| Hammond | 10 of 11 | 25 | **9** |
| Elkhart | 9 of 11 | 14 | **8** |
| Warsaw | 8 of 9 | 15 | **4** |

Still unfound (a custom 404 page answers with a large body, so "404" here means the URL guess was
wrong, not that the city has no roster): Lafayette, Terre Haute, Mishawaka, Muncie, Westfield,
Beech Grove, New Haven, Bluffton, Jasper, Greensburg, Michigan City, Evansville, Greenwood,
South Bend, Jeffersonville (connection refused), Gary.

## Batch 1 — `CC_0595`, applied to production 2026-12-04

**30 portraits** — Carmel 9, Hammond 9, Elkhart 8, Warsaw 4. Every one of them in office today and
rendering no face. Indiana's live gap goes **1,659 → 1,629**, all of it from LOCAL (276 → 246).

**The binding rule:** a portrait is accepted for a person only where the image's own `alt`
attribute carries that person's **full name**. Never position, DOM ancestry, filename or size.
Controls in `harvest-cities.mjs`, each able to fail alone: a person from another Indiana city must
not match this page (0 did); a name nobody holds must not match (0 did); no image may bind to two
people and no person to two images; at least one city must yield.

**Looked at, not counted.** All 30 sources on two contact sheets, all 30 finished crops on a proof
sheet. 27 are enlarged, up to ×5.00. 13 carry a source filename that names nobody and were badged
"verify face" on the sheet the operator approved.

### 🔴 THE HEADROOM NUMBER IS WRONG ON HALF OF THEM, WHICH IS WHY `framing.mjs` DRAWS IT

The head-top scan takes the frame's own top corners as the backdrop, so against an Indiana flag or
a dark studio sweep it returns 0% — it flagged 16 of 30. The drawn line on `sheets/framing-01.png`
shows every head whole with real headroom. **The picture is the check; the number is a prompt to
look.**

### ⚠ CivicPlus `ImageRepository` IGNORES EVERY RESIZE PARAMETER

`&maxWidth`, `&width`, `&size`, `&w` all return byte-identical output, so Carmel's and Warsaw's
200 px files **are** the originals rather than thumbnails we failed to escape.

### Controls on the migration — ten tampers, ten different gates

| # | fault injected | gate |
| --- | --- | --- |
| A | two people swapped, a name on the wrong id | P2 |
| B | one person dropped | P1 count |
| C | a source page quietly repointed | P1 digest |
| G | an image row pointing at another person's file | P4 |
| I | one of the thirty already carries a photo | P3 |
| J | a county officeholder substituted for a city one | P5 |
| D | the licence upgraded to `public_domain` | V1 licence arm |
| E | the image row written as the wrong type | V1 type arm |
| F | the provenance column left unwritten | V2 |
| H | an unrelated Indiana officeholder changed | V4 |

🔴 **G and J first fired on P1's digest, not on the gate they were aimed at**, because the pin is
computed inside the transaction from the derived URL and the VALUES block. A gate no control
reaches is untested, so both were re-run with the pin recomputed to match the tamper. V3 (the
scalar and the default image row agreeing) is reached only by construction; no tamper isolates it
from V1 and V2.

### Verified live, not just in the API

`essentials.empowered.vote` was loaded in a browser for a Hammond address and the rendered `<img>`
elements read: Katrina Alexander, Dan Spitale, Barry Tyler and Janet Venecz each serve their own
`politician_photos/<id>-headshot.jpg` at **600×750**, `complete = true`. Screenshot:
`live-hammond-2026-12-04.png`. ⚠ Mayor Thomas McDermott still shows initials — he is one of the
two Hammond people this batch did not bind.

## The three state representatives

`fetch-iga-portraits.mjs`, with the paired control and the dome-placeholder pin that
`scripts/fetch-in-2027-transition-portraits.mjs` paid for:

- **Randy Retter** — a real portrait, 366,919 B JPEG. Not yet imported.
- **John Reed** and **Kellie Streeter** — both get the Indiana statehouse-dome graphic, 403,152 B,
  **byte-identical to each other**. It decodes perfectly and it is not a face.

---

# Batch 2 — `CC_0596`, applied 2026-12-04: Lafayette 9, South Bend 9

Indiana's live faceless count: **1,629 → 1,612** (LOCAL 246 → 228; the COUNTY tier moved +1 on its
own between the two reads, which is ordinary churn, not this file).

Pipeline directory: `pipeline2/`. 🔴 **Each batch keeps its own**, because `matches.json` is what
fetch, crop, upload and the generator all read: a second harvest written over the first quietly
rewrites the evidence behind a migration that has already been applied.

## Two new page shapes, and neither is the alt rule

Batch 1 bound everything on **mode 1** — the image's own `alt` carries the person's full name.
Neither of these cities publishes that shape, and "they publish no portraits" would have been false.

**Mode 3 — Lafayette (CivicPlus).** The `alt` is part of the surname alone (`"Ahlersmeyer"`,
`"Williamson"`, `"Hession-Weiss"`) and the whole name sits in the text immediately after the image.
The rule: every word of the alt must be a word of this person's name, their last name-word must be
among them, **and the person's whole name must be at the FRONT of the text beside the image.**

> 🔴 **The front is the whole point.** The text after ONE image runs on into the names of everyone
> further down the list — read the probe output: Ahlersmeyer's adjacent text continues into Brown
> and then Downing. A `contains` test binds one face to the whole council.

⚠ The alt test began as `alt === surname` and refused two people whose alt is only *part* of the
surname. Widening it to the word-subset rule above took Lafayette from 7 of 11 to 9 of 11.

**Mode 2 — South Bend.** No roster of portraits exists at all; each official has a page at
`/official/<their-name>/` and the portrait on it has an **empty** alt. The slug must carry the whole
name, and the image must appear on **no other** of the city's person-pages — an image shared between
two of them is chrome or a group photograph. 4 of 9 also carry the name in the filename
(`page-per-person`); the other 5 do not (`page-slug-only`) and are always badged "verify face".

⚠ The first version of mode 2 demanded that the filename name them too, and bound 4 of 11. Five
South Bend portraits have positional filenames (`IMG_8577.jpeg`,
`2025-SB-City-Council-and-Clerk-43-scaled.jpg`). The cross-page collision test does the work the
second carrier would, and reaches 9 of 11.

## 🔴🔴 The control said the front-of-text rule was working. It was not.

Changing `startsWith` to `includes` and re-running Lafayette produced a **byte-identical** binding.
The front test decided nothing there: no two Lafayette officials share a surname, so the alt test
alone separated all nine. **A control set uniform in the property a test depends on cannot test
that property.**

Both halves were fixed, and neither is cosmetic:

- CONTROL 5 in `harvest-cities.mjs` now measures how many of a city's people pass the alt test on
  one image — the only situation in which the front test decides anything — and prints, in plain
  words, that the rule changed nothing when no two surnames collide. It no longer claims a
  safeguard it has not watched work.
- **`fixture-surname-collision.mjs`** varies that property: two councillors surnamed Brown on one
  page, with the portraits in a different order from the names, **served over real HTTP on
  127.0.0.1 so the unchanged harvest runs against it** — same fetch, same parser, same binder,
  nothing stubbed. Arm 1: each Brown takes their own face. Arm 2: one change, `startsWith` →
  `includes`, and the duplicate-binding guard throws. Both arms behaved.
  - ⚠ It deadlocked first: `execFileSync` blocks the parent's event loop, so the fixture server
    could never answer the child it had just spawned. The control **hung**, which reads as neither
    a pass nor a fail. The child runs async now.

▶ Run the fixture before trusting mode 3 on a new city.

## Framing: the detector is blind on these pages, so the ruler is drawn instead

Lafayette's nine are a seated council-chamber shot. The head measured **20–25% of the frame**
against **38–42%** on two crops already live from `CC_0595` — a straight 4:5 cut would have put nine
tiny faces on the grid beside Carmel's.

🔴 `framing.mjs` could not measure them. It scans down from the frame's own top corners, and there
is a US flag and an Indiana flag behind every head: it answered **"0%" for eight of the nine**.
That is a blind detector, not a small headroom, and the number alone reads as a finding.

**`grid.mjs`** is the answer: it draws a labelled 10% rule over each production crop **and over two
crops already live**, so geometry is read off coordinates against production rather than judged by
eye. A per-person zoom and vertical centre were computed from those readings, applied, and
re-measured twice. All nine Lafayette heads now sit at **37–39% of frame with 11.7–15.9% headroom**,
inside the house band and matching the baseline. Six tiles still read "0%" — every one is the blind
detector against a flag or a dark studio sweep, confirmed by looking at the drawn line.

## Two tools lied about this batch until they were fixed

- **`build-sheet.mjs`** told the reviewer every portrait was bound "by the image's own alt text".
  That is mode 1, and batch 2 uses none of it. A reviewer approving a face has to be told which
  evidence they are trusting. Each card now names its real binding and shows the alt separately.
- **`gen-city-migration.mjs`** reproduced batch 1's entire header prose over batch 2 — Carmel,
  Hammond, Elkhart and Warsaw; mode 1 stated as THE rule; a gap of 1,659; those four cities'
  copyright footers. 🔴 **A migration header is the only place the claim behind its rows can ever
  be checked again, so one describing somebody else's batch is worse than none — it reads as
  evidence.** The generator now takes a batch name and carries a loud warning that the prose must
  be rewritten per batch; `CC_0596`'s header was rewritten and then checked: every batch-1 city
  name in it sits on a line that also says `CC_0595`.

## Ten tampers, ten gates, and two had to be re-aimed twice

| gate | tamper |
| --- | --- |
| P1 count | drop a row |
| P1 digest | change only the reviewed pin |
| P2 | rename one person |
| P3 | give one person a photo first, inside the transaction |
| P4 | break the URL **derivation** so every file name points at one id |
| P5 | a real, active, **faceless** politician who holds no Indiana city seat |
| V1 licence | claim `public_domain` |
| V1 type | write `gallery` instead of `default` |
| V2 | write `photo_origin_url` only |
| V4 | move an Indiana officeholder this file never names |

🔴 **P4 and P5 both fired on the wrong gate twice before they were right**, and each miss looked
like a pass in the raw output:

1. Swapping a row's pid for another's breaks the name/pid pair, so **P2** fired and P4 was never
   reached. The URL is derived from the pid inside the migration, so the only way to aim a file at
   the wrong person without disturbing the name is to break the derivation itself.
2. Re-pinning P4 with the ordinary URL formula produced the wrong digest, so **P1** fired. That
   tamper needs its own pin, computed from the derivation it installed.
3. P5's first stand-in already carried a photo, so **P3** fired. The stand-in must be active,
   correctly named, out of scope **and faceless**.

The runner now prints which `CC_0596` gate each tamper actually reached and fails the control
unless that is the gate under test. Script: the session scratchpad's `tamper96.mjs`.

## Verified live, not just in the API

`essentials.empowered.vote` was loaded in a browser for **227 W Jefferson Blvd, South Bend** and
**20 N 6th St, Lafayette**. The rendered `<img>` elements read: James Mueller, Oliver Davis,
Ophelia Gooden-Rodgers, Rachel Morgan and Karen White; Perry Brown, Kevin Klinker, Nancy Nargi and
Steve Snyder — each serving their own `politician_photos/<id>-headshot.jpg` at **600×750**,
`complete = true`, and each face is the one that was approved for that name. Screenshots:
`live-southbend-2026-12-04.png`, `live-lafayette-2026-12-04.png`. ⚠ Tony Roswarski still shows
initials: he is one of the four this batch did not bind.

## Who batch 2 did not reach, and why

- **Lafayette's mayor (Tony Roswarski) and clerk (Cindy Murray)** — no page exists. The city
  homepage does not contain the word "Mayor" at all (its navigation is built in the browser), and
  `/160/Mayors-Office` and `/157/City-Clerk` both answer 404.
- **South Bend's Bianca Tirado and Heidi Beidinger** — not on `southbendin.gov/official/`.

🔴 Each is a finding about those pages on 2026-12-04, not a claim that no portrait exists.

## Licence

`unknown` for all 18, a read result and not a default. South Bend's pages carry "© 2026 City of
South Bend, Indiana", a positive reservation and not silence; Lafayette links a "Copyright Notices"
page. Neither city publishes a photo policy and neither grants anything.

## Next

1. **Find the roster URL for the cities still unfound.** The yield per city is 0 to 9 portraits and
   the cost is one page read. Still unfound: Terre Haute, Mishawaka, Muncie, Evansville, Michigan
   City, Greenwood, Jeffersonville (connection refused), Westfield, New Haven, Beech Grove,
   Bluffton, Jasper, Greensburg, Gary. Kokomo, Lawrence, Goshen and New Albany were probed and
   publish no portraits — ⚠ do not re-probe them on a name count.
2. **Import Randy Retter** (and re-test `iga.in.gov` for Reed and Streeter after the 2027 session
   organises; the dome is what a member with no portrait on file gets).
3. 🔴 **2027-01-01: re-run the COUNTY harvest.** 344 new county officials take office that day and
   their counties' own directories are the source that does not exist yet.
4. The judicial tier (27) has never been swept; Indiana courts publish judge portraits.
5. **County banners** — the second MadVoters deliverable, untouched.

---

# `CC_0597`, applied 2026-12-04: Juergen Voss (Warsaw) recropped

The operator read the published crop as sitting too low in the frame. It did, and the amount is
measurable. `ruler.mjs` (new, in this directory) draws a labelled 10% rule over named crops so one
tile can be read against production without rebuilding a sheet:

| crop | top of hair | eye line | chin | head height |
| --- | --- | --- | --- | --- |
| Voss as published | 20% | 48% | 78% | 58% |
| Voss recropped | 15% | 43% | 73% | 58% |
| Downing (live) | 10% | 33% | 57% | 46% |
| Reynolds (live) | 8% | 32% | 55% | 46% |

The recrop lifts the head 5 points and brings the headroom inside the band the live portraits sit
in (11.7–15.9%). His shoulders appear instead of being cut at the tie knot.

⚠ **His head still fills 58% of the frame against 46%, and that gap cannot be closed.** Warsaw's
file is 1151×1535; a 4:5 crop at full width is 1151×1439, so the crop **already uses every pixel of
width** and there is nothing beside him to zoom out into. The only correction available is sliding
the window down, and the limit is `1535 − 1439 = 96` px. The recrop uses all 96. Anything further
would mean inventing background the photographer never took.

## 🔴 A REPLACEMENT NEEDS A NEW OBJECT NAME, NOT NEW BYTES

Every object in `politician_photos` is stored with `Cache-Control: max-age=31536000`. Overwriting in
place keeps the URL and lets the CDN serve the **old** picture for up to a year — which reads as
"the fix did not work" and cannot be told apart from one that truly did not. `upload.mjs` already
refuses an upsert for the neighbouring reason (it would silently replace a reviewed picture), so
`upload-one.mjs` (new) uploads one crop under a name you choose and byte-verifies the public copy.
The repoint is then a migration over the two places a face is read from.

⚠ **The old object is left in storage.** A revert is `CC_0597`'s two UPDATEs with the URLs swapped,
and the picture they name is still there to be served.

## Controls

Nine tampers, nine distinct gates, each asserted present before the run and each required to fail on
its **own** gate by name (`tamper-cc0597.mjs`): P1 name, P1 custom-url, P1 origin, P2 licence, P3
(empty the bystander pin, which would let V3 pass vacuously), V1 (drop the scalar UPDATE), V2 (drop
the image-row UPDATE), V2 count (add a second image row instead of moving the one that exists), V3
(move a bystander inside the transaction). 9 of 9 fired where they should, first run.

## Verified live

`essentials.empowered.vote/politician/ad06d2f7-…` renders
`<img alt="Juergen Voss portrait">` serving `…-headshot-v2.jpg` at 600×750, loaded.
Screenshot: `live-voss-recrop-2026-12-04.png`.
⚠ The Warsaw address page does not show him — he holds District 1 and 102 S Buffalo St is not in it.
Three Warsaw councillors still show initials there (Dobbins, Frush, Wilhite): batch 1 bound 4 of 7.

---

# Batch 3 scope, measured live on 2026-12-05

🔴 **`measure-gap.mjs` (new) replaces the hand-made gap file.** The roster every harvest tool scores a
page against was `local-live-gap-2026-12-04.json`, produced by an ad-hoc query that was never
committed — so it could not be re-run or checked. It is stale by construction (it still listed all 48
people batches 1 and 2 had already given faces), it holds the LOCAL tier only, and its `place` is
blank for all 47 township officers, so a township cannot be harvested by name at all.

```
node data/in-headshots-2026/measure-gap.mjs        # from backend/
```

**Indiana, rendering no face, 2026-12-05: 1,611.**

| tier | people |
| --- | --- |
| COUNTY | 1,335 |
| LOCAL | 228 |
| JUDICIAL | 27 |
| LOCAL_EXEC | 8 |
| SCHOOL | 8 |
| STATE_LOWER | 3 |
| STATE_EXEC | 2 |

## The LOCAL seam, by place

| 11 each | Terre Haute · Kokomo · Michigan City · Lawrence · Jeffersonville · New Albany · Greenwood · Mishawaka |
| --- | --- |
| 10 each | Muncie · Evansville |
| 9 each | Goshen · Jasper · Beech Grove · Greensburg · New Haven · Westfield |
| 8 | Bluffton |
| **5** | **Warsaw** |
| 3 each | Elkhart · and nine Monroe/Morgan County townships |
| 2 each | Carmel · Hammond · Lafayette · South Bend · Gary · Ellettsville · four more townships |

⚠ **Kokomo, Lawrence, Goshen and New Albany are on this list and publish no portraits.** They were
probed in batch 2 and the finding stands: Kokomo names 10 of its 11 and all sixteen of its images are
chrome; Lawrence names 11 of 11 and carries one group photograph. 🔴 **Do not re-probe them on a name
count.** The count is what made them look harvestable the first time.

## 🔴 Warsaw is NOT finished — five, not three

Batch 1 took 4 of Warsaw's 9 from `warsaw.in.gov/Directory.aspx` on binding mode 1. Five are still
faceless, and the three visible on an address page were only the three whose seats that address
happens to hold:

| | |
| --- | --- |
| Cindy A. Dobbins | Council Member, At Large |
| Jack Wilhite | Council Member, At Large |
| Michael Klondaris | Council Member, District 3 |
| William G. Frush | Council Member, District 4 |
| Diane L. Quance | Council Member, District 5 |

▶ Re-read the Warsaw directory before assuming they have no portrait: mode 1 binds on
`alt="Profile picture of <name>"`, so a councillor whose entry carries no photograph produces no
candidate at all, and that is indistinguishable in the harvest output from a page we failed to read.

---

## The rendered-DOM step, added 2026-12-04

### What it is

`render.mjs` fetches a roster page **as a browser sees it** and returns the same shape
`probe.mjs`'s `fetchPage` returns, so `images()`, the three binding rules and every gate in
`harvest-cities.mjs` work on it unchanged.

No npm dependency. It drives Chrome (or Edge) over the DevTools protocol with Node's built-in
`WebSocket`, in its own throwaway profile. 🔴 Playwright's browsers on this machine belong to an
MCP server shared with other sessions; launching into that profile would be running code out of a
workspace this session does not own.

| tool | what it does now |
| --- | --- |
| `find-roster.mjs` | escalates to the browser when the static page names **0 of ours**, prints BOTH rows |
| `test-candidates.mjs` | same escalation; each row carries `via: 'static' \| 'rendered'`. `--no-render` turns it off |
| `harvest-cities.mjs` | **opt-in per URL**: write `render:https://…` in `city-rosters.json`. Never automatic |

### 🔴 The failure this step is most likely to have is silent

If the renderer returns the pre-render shell — because it gave up before the page's own JavaScript
ran — the answer is "no roster here", the same answer the static fetch already gave, and nothing
errors. So every render is measured against the static fetch of the **same URL** and the delta is
carried in `page.render`:

- `changed: false` is **not** "this city has no roster". It is "rendering is not the answer here".
- `settled: false` is **not a result at all** — the DOM was still changing when the cap hit. Raise
  `--wait` and run it again.
- ⚠ `changed: true` is **necessary, not sufficient**. Every page on `evansvillegov.org` renders
  `+5 images and ~5,000 characters` — all of it a Google Translate language list. The verdict stays
  named-person membership.

### The two defects the controls found before any city was probed

1. **A two-tick stability test settles on the shell**, because an empty page is perfectly stable.
   The `late` fixture appends its roster 1.2 s after `load`; the first rule returned at 615 ms and
   reported no roster. Replaced with a quiet window (2 s with no change) and a floor (2.5 s).
   ⚠ Any window is a bet. A page that fills after the window is still a false negative — which is
   why `changed:false` is reported and never concluded.
2. **Raw bytes cannot answer "did rendering add anything".** The parser rewrites the markup it was
   given — quoting bare attributes, inserting `<html>`/`<head>`/`<body>` — so the `plain` fixture's
   613 served bytes became 1,100 rendered bytes with identical content, and the byte test called
   that a change. Now compared on **visible text and image count**.

### Controls

- `node render.mjs --controls` — **8 of 8**, offline, on a local fixture server. Three fixtures,
  each isolating one property, each watched failing first with the knob that catches it turned off:
  `shell` (roster exists only after JS), `late` (roster appended 1.2 s after `load`), `plain`
  (roster already in the HTML — `changed` must be **false**; this is the arm that makes
  "RENDERING ADDED NOTHING" believable when a real city prints it).
- `node control-render-equivalence.mjs` — **6 of 6**, needs the network. Runs the **real**
  `harvest-cities.mjs` twice over Westfield, once static and once with `render:`, and diffs the
  person→image pairs. A browser normalises markup, runs lazy-loaders and swaps `data-src` into
  `src`; any of those would quietly change WHICH face is bound to WHICH person, and a count of
  bindings cannot see it. Gate 0 refuses a subject that binds nothing statically — two empty sets
  are identical and prove nothing.

### 🔴 What the rendered step did NOT do: it rescued none of the four cities

Evansville, Westfield, New Haven and Jeffersonville were recorded as "JS-driven, the static
pipeline cannot see them". **That was wrong, and the browser is what proved it wrong.** Every one
of them was a **wrong URL**, not a client-rendered page:

| city | what was actually the matter | the real page | result |
| --- | --- | --- | --- |
| Westfield | the documented path 404s **with an 82 KB body** | `westfieldin.gov/Directory.aspx?DID=7` | **7 `alt="Profile picture of <name>"`, 6 of our 9 — mode 1** |
| New Haven | CivicPlus numbered path never found | `newhaven.in.gov/Directory.aspx?did=22` | **names 9 of 9, 8 in alt — mode 1** |
| Evansville | probed `structureid=15` and the staff directory; the roster is a *topic* under 16 | `evansvillegov.org/city/topic/index.php?topicid=749&structureid=16` | names 8 of 10, **all 7 images are chrome** |
| Jeffersonville | the fetch failed once and was recorded as blocked | `cityofjeff.net/city-council/` | names 10 of 11, 5 images, **one group photograph, no portraits** |

⚠ **A 404 with a full-sized body is the shape that cost the most time here** — Terre Haute (115 KB)
and Westfield (82 KB) both answer 404 with a complete-looking page. Neither a status check nor a
byte count separates it from a roster; only named-person membership does.

The renderer is still worth having: it is what let each of those four be *ruled out* as a rendering
problem in one run instead of being argued about, and the next CivicPlus-free city that really does
build its roster client-side will need it. But it added **no new portraits** on 2026-12-04.

## The fourth binding rule, added 2026-12-04

**What it binds.** A page about an **OFFICE**, not about a person. Lafayette publishes its mayor's
portrait at `/3797/About-the-Mayors-Office` and labels it `alt="Mayor - portrait - 073026 resize
small"`. Mode 1 refuses that — the alt names the seat. Mode 2 refuses it — that mode needs the page
slug to carry the whole name, and this slug names the seat too. So the city published Tony
Roswarski's face and we could not take it.

**Why this mode is different in kind from the other three.** Modes 1–3 bind when two things the
*city* published agree. Mode 4 binds when one thing the city published (this page is about the
Mayor) agrees with one thing *we* hold (our records seat this person as Mayor). If our occupancy
row is stale, the rule binds a face to the wrong person and nothing on the page contradicts it.
`office_current_holder` is mostly candidates and LEFT JOINs from `offices`, so that is not a
hypothetical. The mode therefore carries three gates, all of which must pass:

| gate | what it refuses |
| --- | --- |
| our records put **exactly one** faceless person in that titled seat | Michigan City has three `Council Member, At Large` — there is no way to pick, so nobody is picked |
| the page's **own text names that person** | a mayor's-office page that never writes "Roswarski" is a page about somebody else, or our row is stale. This is the only carrier that is not our own data |
| **exactly one image** on the page appears on no other page of this city | site chrome and logos repeat; a portrait does not. With fewer than two pages read for a city, nothing can be shown to be chrome and the mode refuses — fail closed |

Every mode-4 binding carries `verify: 'face'`. The alt still names a seat; the sole claim that these
pixels show this man is the page they sit on.

**The control, and the defect it found in itself.** `fixture-office-seat.mjs` serves four office
pages over real HTTP on 127.0.0.1 and runs the unchanged harvest against them — one arm per gate,
plus a clean arm. 10 of 10 checks pass. Each gate was then tampered, one at a time, and watched
failing:

- seat uniqueness `!== 1` → `< 1`: ARM 2 went red, CONTROL 8 counted 2 bound.
- the page-names-the-person test disabled: ARM 3 went red.
- the chrome filter `onPages.get(src) === 1` → always true: **nothing went red.**

🔴 That third result is the finding. ARM 4's page had been written with the usual two chrome images,
so `own.length !== 1` refused it whatever the chrome filter did — the arm was green for the wrong
reason and tested nothing. Rewritten to carry **one image and no other**, the same tamper turns ARM 1
and ARM 4 red together. A control can fail correctly, for the wrong property; this one was passing
correctly, for the wrong property, which is harder to see.

**Michigan City did not need this rule, and the earlier note saying it did was wrong.** Re-probed
2026-12-04: the ward pages that carry a portrait label it with the councillor's own name —
`alt="Tracie Tillman"`, `alt="Gregory Coulter"` — so mode 1 binds them and always could have. The
at-large page carries three named portraits, and the mayor and clerk pages one each. What was
missing was the URLs, not a rule. Four of the six wards publish no portrait at all, which is the
page's answer. Two cautions worth carrying forward: the council pages answer on `emichigancity.com`
while the mayor and clerk answer on `michigancityin.gov`, and `/government/mayors-office/` on the
first host is **a 404 with a 338 KB body**.

**Mode 4's customer list is one person.** It was built for two cities and one of them turned out not
to need it. That is worth stating plainly: the rule earns its place on Roswarski alone, and the cost
of it is a binding whose second carrier is our own database.


## Batch 3 review, 2026-12-05 — six declined, one re-framed

The operator read the batch-3 contact sheet and named seven portraits that miss the quality bar:
John Schroeder and Nancy Eckerle (Jasper), Bryant Dabney (Michigan City), and Amelia Gascoigne,
Craig Dellinger, Steve McMichael and Matt Newbauer (New Haven). The instruction was to find a
better source or leave the person blank. **Six are now blank and one is re-framed.**

### The one that was never a source problem

Bryant Dabney's upload is **1700x2560** and there is nothing wrong with it. His crop began at
y=364, which is 14.2% of the source height, while his hair-top is at 7.8% — the window started
**6.4% of the source below his hairline**, so it cut his forehead. `ax` was 0.5 while his face
centres on 0.41, so he was off-centre as well. Re-measured on a 760px render under a 2% ruler
(hair-top 0.078, chin 0.360, centre x 0.410) and recomputed, never judged:

    ch   = (chin - hairtop) / 0.45 * H = 1604      zoom = min(H, W/0.8) / ch = 1.325
    top  = hairtop * H - 0.10 * ch     = 39        ay   = (top + ch/2) / H   = 0.3286

The new crop puts his hair-top on the 10% line and his chin on the 55% line, checked against a
crop already live from `CC_0595`. 🔴 **Read a "bad crop" report as a question about the source
first.** Five of the seven complaints were about resolution and one was about geometry, and they
need opposite work.

### Jasper: a bigger file that is not a better file

`jasperindiana.gov` serves **three** renditions of one upload: `_t` 40x50, `_o` 120x150 and
**`_m` 256x320**. So `_o` is not the original despite the suffix, and `_m` is 4.5x its pixels.
That looked like the answer.

🔴 **It was not, and the measurement said it was.** Mean |Laplacian| on `_m` scored **12.87**
against **3.80** for the same file enlarged by us and **15.38** for a real capture taken down to
the same size — a clear "this is real detail". It is not. `_m` is the 120x150 file enlarged by the
CMS **with sharpening**, and sharpening is exactly what that measure rewards; the negative control
was a plain bilinear upscale, which is the soft kind, so the control could not see the failure it
was built for. Rendered at 400px the two sit side by side and `_m` is visibly worse: grain across
the background and skin, JPEG blocking in the suit, haloes on every strong edge, and not one extra
hair or eyelash.

**A sharpness metric cannot tell detail from sharpening. Look at the two pictures.** The same trap
as the chrome-filter arm above, in a different coat: a number that moves for the wrong reason.

Phil Mundy (not flagged) sits on the identical 120x150 upload and would get the identical answer.

### New Haven: swept, and the city really has nothing larger

Not just the directory page — **all 305 pages in `newhaven.in.gov`'s own sitemap, 551 distinct
images**, every `<img>` collected with its alt text and every portrait-named one measured. The
largest file of any of the four is 130x150. Two things the sweep found that a single page could
not:

- 🔴 The **Mayor's Office page `/577`** carries a *different* file of Steve McMichael,
  `documentID=1620`, not the directory's `383`. It is **also 130x140**. A second file is not a
  second size, and without the sweep the obvious next guess ("the directory serves a thumbnail")
  would have been wrong in a way that looks right.
- The **2025 Annual Report** (`DocumentCenter/View/3055`, 28 pages) carries no portrait of any of
  the four: its large images are artwork spreads, event photographs and page furniture.

Angie Hamrick's 1254x1254 is the single exception in that city and is already in use.
Jeff Turner, Terry Werling and Mike Mowery (not flagged) sit on the same 130x140/130x150 files.

### What this leaves

| | |
| --- | --- |
| Accepted and cropped | **46** across 9 cities |
| Declined — city publishes nothing larger | **6** (2 Jasper, 4 New Haven) |
| Re-framed from its own original | **1** (Dabney) |
| No portrait published at all | 32 |

🔴 **A declined person is written into `decisions.json` as `{ok:false, why}` and shown on the
contact sheet under "Declined", never deleted.** They have a candidate, so the "found nothing" list
does not hold them, and they have no crop, so no city grid holds them — without a section of their
own, six people would simply stop appearing and the sheet would read as if their cities had never
published a face. The opposite is true: the city published one and we refused it. Each `why`
records **what was searched**, so the next run of this pipeline does not spend the hunt again.


## Batch 3 — `CC_0598`, applied to production 2026-12-05

**35 portraits across seven cities: Bluffton 6, Greensburg 6, Lafayette 2, Michigan City 6,
Mishawaka 4, New Haven 5, Westfield 6.** Licence `unknown` on all 35, both photo columns written,
2,354 other Indiana officeholders unchanged.

The operator approved 46 on quality. **Eleven of those 46 never reached production, and the reason
is the finding of this batch.**

### 🔴🔴 "All rights reserved" is not an answer. A clause about images of people is.

Reading each city's copyright page to record the licence — the step that makes `unknown` a read
result rather than a default — turned up something no earlier batch had hit. **Greenwood and Jasper
publish a Terms of Use §7.2, "Use Of Images":**

> "Images of people or places displayed on the Site are either the property of, or used with
> permission by, &lt;host&gt;. The use of these images by you, or anyone else authorized by you, is
> **prohibited** unless specifically permitted by these Terms of Use."

I put it to the operator with a recommendation to write all 46 anyway, reasoning that we record
`unknown` either way and that "all rights reserved" reserves the same rights. **That reasoning was
wrong and the operator rejected it in one line:** *"If Greenwood and Jasper don't allow reuse of
images, why would we use them?"*

🔴 **The distinction that matters is not how strong the reservation is, it is whether the publisher
considered THIS use.** A boilerplate footer is silence about reuse of a councillor's portrait. A
clause that names images of people and says *prohibited* is an answer to the question we are asking.
Flattening the two into "everything is copyrighted anyway" is how a licence check becomes a
formality. Seven of the nine cities in this batch are the first kind and shipped; two are the second
kind and are out entirely, with 11 people.

🔴 **Declining the database rows is not enough — delete the files.** `politician_photos` is a PUBLIC
bucket, so uploading already published those eleven portraits at a guessable URL. Hosting a public
copy IS the use the cities refuse. All eleven objects were deleted and **each delete was verified by
re-fetching the public URL** (now HTTP 400); a 200 from the storage API is not evidence an object is
gone. `pipeline3/unupload.mjs` is the counterpart to `upload.mjs` and does this.

**Nothing already live had to be unwound, and that was checked rather than assumed.** No city in
`CC_0595` or `CC_0596` carries a clause of that kind: Carmel's "Copyright Notices" body is a
CivicPlus widget shell with no readable policy, Warsaw's and Lafayette's say only "All rights
reserved", Elkhart and Hammond 404 on all three policy paths, and South Bend's single mention of
images is a warranty disclaimer. ⚠ A regex for Greenwood's exact heading could not have cleared a
city that words it differently, so the second pass looked for any sentence joining images to
prohibition.

🔴 **GREENWOOD (7) AND JASPER (4) ARE CLOSED. DO NOT PROPOSE WRITING TO THEM.** I ended the batch
report by offering to draft a permission letter to both cities. Operator ruling 2026-12-05: *"No,
let's not do that. I don't like sending letters, in general."* That is a standing preference about
outbound contact, not a judgement about these two cities — the cost is not the drafting, it is the
follow-up and the relationship it opens, and it is the operator's call to initiate, every time.

So these eleven people are finished work, not a backlog. Nothing reopens them short of the operator
asking. ⚠ Do not let a future licence refusal end with "we could ask" either — record the clause and
what was searched, and stop there.

### Six more are blank on quality

New Haven's Amelia Gascoigne, Craig Dellinger, Steve McMichael and Matt Newbauer, plus Jasper's
John Schroeder and Nancy Eckerle — the Jasper two now moot inside the licence refusal. The hunt
behind each is recorded in `decisions.json` and on the contact sheet, so it is not spent again.

### The header guard earned its place

`gen-city-migration.mjs` emits batch 1's prose and warns to rewrite it. The rewrite is spliced **by
line index, never by regex replace** (`$'` in a replacement duplicates the rest of the file,
silently), and then asserted: the old prose gone, the new prose present, one `BEGIN` and one
`COMMIT`, and **no other batch's city named on a line that does not also carry that batch's slot**.
That last assertion fired on my own cross-reference to the live cities above, which is exactly what
it is for — a bare city name in this prose poisons the `LIKE`-on-header recovery query that finds
which migration wrote a city's rows. Rewritten one city per line with its slot, it passes.

### Verified live, not just in the API

`essentials.empowered.vote/politician/<id>` was loaded in a browser. Tony Roswarski renders
`<img alt="Tony Roswarski portrait">` serving his own `…-headshot.jpg` at **600×750, complete** —
the only mode-4 binding in production. Bryant Dabney renders the same, forehead whole, which was the
point of the re-frame. Screenshot: `evidence/live-dabney-batch3-2026-12-05.png`. One person from each of the
seven cities was then loaded from storage in the page context: all seven **600×750, loaded**.

### Running total

| | |
| --- | --- |
| `CC_0595` batch 1 | 30 across 4 cities |
| `CC_0596` batch 2 | 18 across 2 cities |
| `CC_0598` batch 3 | **35 across 7 cities** |
| **Indiana city portraits live** | **83** |
