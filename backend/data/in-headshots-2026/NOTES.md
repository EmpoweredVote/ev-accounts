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

## Next

1. **Find the roster URL for the cities still unfound** — the yield per city is 0 to 9 portraits
   and the cost is one page read.
2. **Import Randy Retter** (and re-test `iga.in.gov` for Reed and Streeter after the 2027 session
   organises; the dome is what a member with no portrait on file gets).
3. 🔴 **2027-01-01: re-run the COUNTY harvest.** 344 new county officials take office that day and
   their counties' own directories are the source that does not exist yet.
4. The judicial tier (27) has never been swept; Indiana courts publish judge portraits.
