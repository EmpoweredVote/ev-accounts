# County banners — the top-100-by-population batch, opened 2026-12-09

**One job: put a photograph behind the 100 uncovered counties that the most people live in.
That single batch moves the programme from 17.6% of Americans to about 51%.**

This file is the batch's own record: what was measured to choose it, what is in it, how it runs,
and the traps found on the way. The programme-wide notes stay where they are
(`NE/PICKUP.md` for the method, the memory index for the doorbell).

---

## Why this batch exists: the denominator was wrong

Counting counties made the programme look stalled — 248 of 3,144 is 7.9%, and 2,896 counties
sounds like years of work. Counting **people** tells a different story, because Loving County,
Texas has 48 residents and Los Angeles has 9.8 million.

Measured 2026-12-09 by running the real `getBuildingImages()` resolver over all 3,144 counties in
the Census file `co-est2024-alldata.csv` (`POPESTIMATE2024`), with one county that must resolve
(31109 Lancaster NE) and one that must not (48301 Loving TX) as controls:

| | |
| --- | --- |
| counties that resolve to a local banner | **248** — 225 county tier, 23 through a city key |
| **people behind them** | **59.8M of 340.1M — 17.6%** |

And the curve ahead is steep, because county population is extremely skewed:

| next uncovered counties, in population order | cumulative reach |
| --- | --- |
| **+100** | **51.3%** |
| +200 | 63.8% |
| **+300** | 71.2% |
| +500 | 80.1% |
| +1,000 | 90.5% |

🔴 **Working alphabetically through whole states is the most expensive possible order.**
Nebraska's 93 counties bought 1.6 million people. Cook County alone buys 5.2 million.

## Why the human stays in the loop: the ranker cannot pick

Measured over all 229 `keep` rows in `essentials.county_banner_review`, matching each
`chosen_title` against the saved sweep's own shortlist by `md5` (226 of 229 had a sweep file on
this machine; the other 3 are Delaware, which was never swept here):

| the operator chose the ranker's… | share |
| --- | --- |
| #1 | **23.0%** |
| #2 | 23.9% |
| #3 | 17.3% |
| #4 | 17.7% |
| #5 | 12.4% |
| outside the shortlist of 5 | 5.8% |

🔴 **That spread is flat. The ranker's ORDER inside its own shortlist carries no signal about
which photograph is right** — picking its #1 automatically would be wrong three times in four.

🟢 **But the shortlist itself is excellent: the right photograph is inside those five 94.2% of the
time, out of a mean 544 files the sweep examined per county.** That is the division of labour the
programme should keep: the machine narrows 544 to 5, and only a person can choose between the 5.

## And the choosing is not the bottleneck

From the gaps between consecutive `decided_at` values, excluding gaps over 10 minutes as breaks:

| state | decisions in session | median gap | p90 | real working time |
| --- | --- | --- | --- | --- |
| California | 50 | **14 s** | 26 s | **14 minutes** |
| Nebraska | 88 | **14 s** | 43 s | **33 minutes** |

California's 58 decisions looked like they spanned two days. They were 14 minutes of work and
three breaks. At 14 seconds a county, **every remaining county in the United States is about 12
hours of review in total.**

🔴 **The cost is everything AROUND the decision.** The 57 California and Delaware decisions sat
three days with no images behind them, because cropping, uploading, writing the registry, writing
the tests and opening the PR is a session of work per state. That gap — not the reviewing — is
what makes the programme feel slow.

---

## What is in the batch

**100 counties · 115,893,442 people · 33 states.** The smallest is Lancaster County, PA at
563,293. The list is `uncovered`, sorted by `POPESTIMATE2024` descending.

Two counties were deliberately handled differently:

- **47037 Davidson County, TN was taken OUT.** ⚠ The Census calls it "Davidson County"; our own
  government row calls it "Nashville, TN", and that is the string the browse path passes to the
  resolver — so it already matches the `nashville` city key and shows Nashville's banner. A scan
  keyed on Census names cannot see this. The 101st county took its place.
- **06071 San Bernardino County, CA is IN the batch but is NOT re-swept.** It was swept on
  2026-12-06 and already carries five candidates; it needs a different pick, not a new search.
  🔴 Its row still reads `keep` with the photograph that was rejected — a bright yellow border
  baked into the source. It is a re-decision, not a dead end.

### Precondition, checked before any machine time was spent

`listCounties()` refuses a state with no `G4020` polygons rather than reporting zero candidates
for a state it cannot test against. All 52 state/territory FIPS codes hold complete, valid county
polygons — **0 null, 0 invalid** — and **all 100 batch geoids resolve to one**, Connecticut's
three planning regions (09110, 09170, 09190) and Baltimore city (24510) included. The check was
run with a deliberate miss (`99999`) present, and reported it.

### The counties, by state

```
AL 01073                                     MO 29189,29095
AZ 04013                                     NC 37183,37119
CA 06071  (already swept — re-decide only)   NJ 34003,34023,34013,34017,34029,34025,34039
CO 08031,08005,08059                         NM 35001
CT 09110,09190,09170                         NV 32003
DC 11001                                     NY 36047,36081,36061,36103,36059,36005,36119,36029,36055
FL 12086,12057,12095,12031,12103,            OH 39049,39035,39061
   12071,12105,12101,12009,12127             OK 40109,40143
GA 13121,13135,13067,13089                   OR 41051,41067
IL 17031,17043,17097,17197                   PA 42101,42003,42091,42017,42045,42071
KS 20091                                     RI 44007
KY 21111                                     SC 45045
MA 25017,25009,25025,25021,25005             TN 47157
MD 24031,24033,24005,24003,24510             TX 48201,48113,48439,48029,48085,48121,
MI 26163,26125,26099,26081                      48157,48215,48141,48339,48491
MN 27053                                     UT 49035,49049
                                             VA 51059
                                             WA 53053,53061
                                             WI 55079
```

## How it runs

Two commands per state, both already in the repo:

```
npm run banners:candidates --prefix backend -- <ST> data/county-banners/<ST> --only <geoids>
npm run banners:import     --prefix backend -- <ST> data/county-banners/<ST>
```

The import is run **per state, as soon as that state's sweep finishes**, so the review queue
fills while the rest is still searching. A re-import cannot erase a decision: the upsert's `SET`
list names only the sweep's own columns.

⏱ **Measured on DC, the smoke test: 3m 12s for one county, 6,579 files swept, 5 candidates,
5 frames uploaded.** On that rate the 98 counties still to sweep are roughly 5–8 hours of
unattended machine time.

🔴 **A green exit code is not evidence a state did anything.** The per-state counts
(`N counties, N swept, N with at least one candidate`) go to the batch log and must be read.

## ⚠ A caveat on "population", written down before anyone quotes it

A county banner is only shown where **no city key matched** — a city banner always wins. So an
address inside a curated city never sees its county's banner, and the people a county banner
actually reaches is the county's population **minus** the curated cities inside it. The batch is
still ordered correctly (Cook County has millions outside Chicago), but 51% is the upper bound of
the reach, not a measurement of it.

## ⚠ Three counties are showing another place's photograph — found, not fixed

Loose substring keys in `CURATED_LOCAL` fire on county names that contain a curated city's name:

| county | people | shows | why |
| --- | --- | --- | --- |
| **Parker County, TX** | 179,707 | `cities/parker.jpg` | Parker is a city in COLLIN county, 50 miles away |
| Austin County, TX | 32,546 | `cities/austin.jpg` | the county is near Houston, not Austin |
| Boise County, ID | 8,581 | `cities/boise.jpg` | Boise is in ADA county; `boise` is deliberately loose because the city's legal name is "Boise City" |

Worcester County, MA → `cities/worcester.jpg` is the same mechanism but defensible: the city is
in the county.

🔴 **The fix is `match: 'exact'` on those keys, which changes behaviour for the CITIES too — it is
not a one-line edit, and it is not part of this batch.**

---

## 🔴 The runner imports PER COUNTY, not per state — and why that changed

The first runner swept a whole state, then imported it. It was stopped part-way through
Connecticut, and **09110 Capitol Planning Region was fully searched on disk and delivered
nothing to the review queue**, because its state's import had not run yet. An interruption must
never cost review work that has already been paid for.

⚠ **`banners:import <ST> <dir>` walks the WHOLE directory and re-uploads every frame in it.**
Importing the state directory after each county would re-upload the whole state each time — 330
frame uploads instead of 55 for Texas. So each county is staged alone first, in the shape the
importer expects:

```
<stage>/<geoid>/<geoid>.json
<stage>/<geoid>/img/<geoid>-<i>.jpg
```

and imported from there. The state directory still accumulates every county, which is what a
later re-import or a sweep diff needs.

**Positive control, run before the batch resumed:** 09110 was already swept, so the sweep
correctly did nothing, and the staged import took **4 seconds** and wrote **exactly one**
Connecticut row — not the state. Had the staging leaked, two more CT rows would have appeared.

**Counties run in population order**, so an interruption keeps the biggest wins.

## Timing, measured rather than guessed

| county | time |
| --- | --- |
| Jefferson, AL | 1m 52s |
| **Maricopa, AZ** | **15m 48s** |
| Denver + Arapahoe + Jefferson, CO | 7m 37s for three |
| District of Columbia | 3m 12s |

Mean about **5 minutes a county**, but the spread is wide and this batch is almost all large
metropolitan counties. Budget **8 hours or more** for the 92 remaining.

## The batch finished — 2026-12-09 14:11

**75 of 75 counties, 0 failed.** The per-county runner survived three background-kill
notifications, none of which reached the process. That is worth recording on its own: the
notification said the job was stopped and the job was running each time, so the kill report is
not evidence and the log is.

## The end-of-sweep re-choice

`banners:rechoose` ran over every state holding swept counties, after `MAX_PER_AUTHOR` was
corrected from an implicit 1 to 2.

| | counties |
| --- | --- |
| left alone — the operator had already decided them | **259** |
| already correct, swept after the rules changed | **74** |
| re-chosen | **9** |

The 9: `06037` Los Angeles, `06065` Riverside, `06087` Santa Cruz, `48439` Tarrant,
`12105` Polk FL, `36081` Queens, `42101` Philadelphia, `26163` Wayne MI, `13089` DeKalb GA.

Polk FL got **Davenport City Hall** back — the photograph the cap-of-1 bug had displaced with a
police car. That is the fix doing exactly what it was written for.

### 🔴 A RE-CHOICE IS NOT FINISHED UNTIL THE IMPORT RUNS

`rechoose` rewrites the shortlist on disk and PRUNES the superseded rows from
`county_banner_candidates`. It does not INSERT the new option. Measured straight after the run:
all six re-chosen counties that already had rows showed **four**, not five — the option that
left had been pruned and the option that arrived had never been written. The three California
counties showed **zero** rows.

▶ Stage each re-chosen county and run `banners:import` on it, exactly as the batch runner does.
After that: 5 rows at 5 distinct ranks on all nine.

### 🔴 COMMONS RATE-LIMITS A RE-CHOICE THAT FOLLOWS A SWEEP

The first live run died on **HTTP 429** in five of seven states, minutes after a 75-county sweep
finished. `renderFrame` throws on `!res.ok`, so the run stops mid-county.

⚠ **The frame loop writes before the JSON does.** Frames are written one at a time and the JSON
only after all five succeed, so a 429 on frame *i* leaves frames `0..i-1` holding the NEW
photographs while the JSON still names the OLD ones. Polk FL was left in exactly that state —
frame 0 rewritten at 14:44, JSON still from 09:03. Nothing detects this but a timestamp
comparison. ▶ After any interrupted re-choice, compare each county's frame mtimes against its
JSON mtime, and re-run the state.

The limit cleared in about 30 minutes. A single probe fetch tells you, and costs one request.

## What the review table holds now

| status | counties |
| --- | --- |
| keep | 249 |
| pending | 81 |
| exhausted | 13 |
| needs another look | 1 |

**Every pending county holds exactly 5 options at 5 distinct ranks.** 44 counties carry more
than five candidate rows and 19 carry two at one rank — all of them already `keep`, so they are
untidy rather than harmful, and the decision lives in `chosen_title` either way.

## 🔴 The subject filter still does not know what a photograph is OF

Looked at, not inferred. The re-chosen Los Angeles page offers **a parked blue Toyota pickup**
at slot 1, and Philadelphia offers **a 1915 World Series ticket stub** at slot 0. The filter
dropped 62 Los Angeles files as not-a-place and what survived is still not a banner.

Title rules cannot fix this. `TOYOTA Hi-LUX.jpg` and `19151009WSG2PHILA.jpg` name no retailer,
no event and no drawing. The only thing that would catch them is looking at the rendered frame
and asking whether it shows a place — the same hole the headshot programme has.

---

## ✅ "KEEP LOOKING" NOW DOES SOMETHING — 2026-12-09 (CC_0607)

**Standing instruction, Chris Cantrell, 2026-12-09:** *"When I say we need to keep looking
for options, I'd love to remember the 5 we passed on, find 5 more that are different and hit
our criteria, and update the options. If one is selected in the meantime, then that can stay
up as the temporary one, but if none are selected, it just remains blank."*

### 🔴🔴 IT HAD NEVER CHANGED WHAT THE OPERATOR WAS SHOWN

`choose` is a pure function of the stored pool, so re-choosing a county whose pool has not
moved returns the same page. The only reason a re-choice ever moved anything is that the
selection RULES changed underneath it earlier the same day. Measured on Polk County FL:

```
pool 1,557 files · re-choose gives 5 of 5 IDENTICAL
```

So `needs_another_look` was a label, not an action, and nothing anywhere recorded a rejection
— `county_banner_review.rejected` is the SWEEP's reject histogram, not a memory of what a
person turned down. 🔴 **Do not confuse those two columns.**

### What exists now

`essentials.county_banner_candidates.passed_over_at` (CC_0607), and
`npm run banners:keep-looking --prefix backend -- <ST> <geoid> [--dry-run] [--rebuild]`,
which marks the page the operator saw, chooses the next page from what is left, renders it,
writes it **and imports it** — because a re-choice that was never imported is not finished,
which cost nine counties this morning.

- ⚠ **`passed_over_at` IS NOT `ARCHIVED_RANK`.** The archive records "a later sweep stopped
  offering this", and import-state.ts explicitly lets such a file back. An operator rejection
  must never come back. A rank cannot hold both facts.
- 🟢 **NO NEW STATUS AND NO CHANGE TO THE BLANK RULING WERE NEEDED.** A `keep` county's chosen
  photograph is refused by `MARK_SQL` (read fresh from the review table, not trusted from the
  caller), so it stays live and the importer carries it onto the new page at
  `CARRIED_CHOICE_RANK` — which is the 2026-12-06 requirement already answered. A county with
  no choice still ships blank.
- 🔴 **IT WRITES NO STATUS.** `exhausted` is a recorded human decision (CC_0602). When nothing
  is left the tool says so and stops.
- 🔴 **A SHORT SECOND PAGE IS ALLOWED, DELIBERATELY.** On a first page a thin page reads as
  "this county has little"; on a second page three options is a true fact, and padding could
  only re-offer a rejection. **313 of 350 stored pools (89%) can fill a second page; 37
  cannot.**
- 🔴 **THE DELETE IS GONE AGAIN.** CC_0607 revokes the grant CC_0604 added. Archiving to
  `ARCHIVED_RANK` does the job with UPDATE alone and loses no evidence. A test now asserts the
  property — no `DELETE FROM essentials.county_banner_*` anywhere in these scripts — with a
  control that finds a planted one and ignores prose about it.

### 🔴🔴 PAGE TWO WAS REPEATING PAGE ONE, AND ONLY THE FRAMES SHOWED IT

The first page two ever built offered **`Dragon's Den`** — a food stall inside the same theme
park whose photograph, `Legoland Florida 14`, had just been rejected — and at rank 0 an empty
**Sears car park at Lakeland Square Mall**, the same mall as the rejected Burlington Coat
Factory. Every diversity rule compared a candidate only against its own page-mates. Across
pages they were blind.

`selectDiverse` now takes an `avoid` list, seeded from the rejections into all three rules.
The relax ladder is untouched, so a county with one photographer or one town still gets five.

### 🔴 WHAT THE FIVE ACTUALLY LOOK LIKE — LOOKED AT, NOT INFERRED

Polk County's page two after the fix. **Two of five are usable.**

| # | file | what the frame shows |
| --- | --- | --- |
| 0 | Fantasy of Flight Golden Hill | an **aircraft boneyard** — gutted fuselages in a weedy field. The title gave no sign. |
| 1 | Publix Corporate Headquarters | a dark, backlit office block **shot through a chain-link fence** |
| 2 | RP Funding Center | the Lakeland arena. Plausible. |
| 3 | Lake Wales, FL | actually the **Holy Spirit Parish Center**, a plain church hall. Weak. |
| 4 | **Lily Lake, Frostproof** | **a lake at sunset, pink cloud mirrored in still water. A real banner.** |

🔴 **THE MEMORY WORKS AND THE SELECTION STILL CANNOT TELL A BANNER FROM A CAR PARK.** Nothing
in the pipeline reads the picture, so page two is no better than page one on that axis. The
specimen rule added here (`casent\d+`, `antweb`, `holotype`, `paratype` — 16 of 648,678 titles,
0 false positives) removed a photograph of **the pin label under a dead ant** from a page
offered for a county of 725,000 people. It is a term with a count behind it, and it is not the
real fix. ▶ **The real fix is still a rule that looks at the rendered frame.**
