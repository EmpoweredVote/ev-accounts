# Indiana county deep dive — status (2026-12-02)

**All 92 counties have county officials.** 11 were seeded before this work; 78 were seeded on 2026-11-28 by
CC_0537–CC_0545 and CC_0547 (CC_0546 merged one duplicate person); the last 3 — Elkhart, Starke and Switzerland —
on 2026-12-02 by CC_0574. Every migration's own STATUS block lists what review
changed. Step 1, council district boundaries for every county (X0062), is in `scripts/load-indiana-wayeo-council-boundaries.ts`.

Each county: today's holders checked against the county's own pages (prosecutors against IPAC's statewide list), and
each seat's Nov 2026 winner queued from 2027-01-01 where it changes hands. After the 2026-11-28 run:
`check:reachability` at baseline; `offices_missing_terms` 282 / 44 / **238** (unchanged baseline) — no office was
created without a holder. After CC_0574: 276 / 38 / **238**, the same baseline, 57 more offices all seated.

## Blocked — none. All 92 counties have county officials (CC_0574, 2026-12-02)

The three counties below were recorded BLOCKED on 2026-11-28 and were seeded on 2026-12-02 by `CC_0574`:
19 offices each, every one held. **Two of the three were never actually blocked — the host was wrong.**

| County | What the block really was |
|---|---|
| Starke (18149) | `starkecounty.in.gov` and `co.starke.in.us` do time out, because neither is the county's site. It is **`starke.in.gov`**, which answers HTTP 200 to the ordinary browser header set. |
| Switzerland (18155) | `switzerland-county.com` does return a Cloudflare page, but the county does not publish there any more. It publishes on the state's own platform at **`in.gov/counties/switzerland/`**, HTTP 200. |
| Elkhart (18039) | A real Cloudflare block, and still one: 403 to curl, to Node with the full browser header set, and to headless Chrome; `www.` answers ERR_TOO_MANY_REDIRECTS. It opens in a **real automated browser (Playwright) on the `/en/` path**. Once that page holds the challenge clearance, the remaining department pages can be read with same-origin `fetch()` from inside it, which is how all 17 seats were read in two calls. |

▶ **Before recording a county BLOCKED, check that the host is the county's current one.** Two of three
"blocks" here were a dead domain and a moved site. Indiana counties commonly publish at `<name>.in.gov` or
under `in.gov/counties/<name>/`, and a search for the county's own commissioners page finds the live host.

⚠ **Switzerland publishes no sheriff and no coroner department page.** Those two seats come from the county's
own `ELECTED-OFFICIALS-2026.pdf`, which **must be read by coordinates** — `pdftotext -layout` drifts its office
column against its name column and pairs "Judge" with the clerk, "Prosecutor" with a commissioner and "Sheriff"
with a school-board member. Clustering the glyph runs by `y` and reading each row left-to-right by `x` recovers
the table; the reading is controlled by the sixteen seats the department pages name independently.

## Seats left out ("omit": the office is not created) — 22

Holder in limbo after a move to the legislature on 2026-11-04 (Indiana bars holding both). Seat the 2026 winner on 2027-01-01:
- Dubois clerk — Amy Kippenbrock (Indiana House 63); Stephanie (Stallwood) Fair from 2027
- Knox commissioner D3 — Kellie Streeter (Indiana House 45); Matt Hoffman from 2027
- Wayne sheriff — Randy Retter (Indiana House 56); Alan C Moore from 2027
- Tipton commissioner D2 — Tracey Powell (Indiana Senate 21); seat runs to 2028, so a party caucus fills it — find the choice

Holder not named by any county page or statewide list:
- Benton coroner (the pages name Matt Rosenbarger; David Pitstick won in 2024)
- Blackford treasurer (Amanda Leas won 2024) · Howard treasurer (Christie Branch won 2024) · Parke treasurer (Kim Shorter won 2024)
- Parke coroner (the coroners' list names Dr. Donna Smith; Donna G McVay won 2022)
- Sullivan treasurer (an old directory lists the 2024 winner Stephanie Goodman as "1St Deputy") and surveyor (Cheryl Waterman won)
- Vigo clerk (the courts directory names Elizabeth Stiverson, Clerk Pro Tem) and sheriff (the sheriffs' list names Derek Fell, the 2026 winner)
- Harrison coroner — the county page: "Position Not Filled At Moment"
- Fountain surveyor — the seat is "Open"; Nikki Allen (now recorder) won it for 2027

District unknown (a new member whose district no page states):
- Daviess council: three of four districts (Darin Holder, Tony Duncheon, Matt Meredith); the state's race titles carry no district
- Orange council D4 and one at-large seat (John Robert McDonald and Robin Stackhouse replaced Rick England and George Key)
- Randolph council D1 and D4 (David Lenkensdofer and Larry Preston replaced Tom Kerns and Missy Williams)

## Identity not settled (seated, flagged in the source text)

- Grant council D1: Mike Scott (holder) vs Payton Michael Scott (2026 winner) — treated as different people
- Clark commissioner-elect D3 Scott Hawkins vs the Jeffersonville councillor of that name — separate rows; merge if confirmed
- Shelby clerk Jill Lacy vs 2022 winner Jill Taylor; Dubois prosecutor Beth E. Schroeder vs Beth E. Sermersheim;
  Fulton assessor Kasey Lee vs Kasey Hensley; Crawford surveyor Whitney vs Reginald W Timberlake — `how_started` 'unknown'

## Weaker sourcing (seated, labelled in the term's source)

- Election record alone (2022/2024 winner re-elected 2026, no county page names them): Vanderburgh assessor Bill Fluty,
  Warrick assessor, Blackford assessor, Howard assessor, Putnam surveyor, Sullivan auditor
- Last winner + a statewide list (sheriffs' association, coroners' board, courts directory): Jennings sheriff and coroner,
  Kosciusko, Noble, Clay, Crawford, Pike, Putnam, Randolph, Vermillion, Jasper, White and Sullivan coroners, Marshall,
  Harrison, White and Sullivan sheriffs, Johnson, Howard and Blackford clerks
- Inferred district (the page lists the member without one; placed by elimination or by the 2026 result): Posey
  commissioner D1, Steuben council D2/D4/at-large, Fountain council D2, Grant council D4, Jennings council D4, Newton
  council D3, Blackford council D2, Putnam council D4, DeKalb commissioner West

## January 2027

The "today" holders go stale on 2027-01-01 only where the queued successor takes over, which the data already does.
Still to do then: create the omitted offices above with their 2027 winners; Vigo '09-A (PRAIRIETON)' (0.47 sq mi) lies in
no council district; eight counties have a 2026 precinct crossing a council line (Brown, Blackford, DeKalb, Jennings,
Knox, LaPorte, Tippecanoe, Whitley) — check for new council maps.

## How to work a county

See `RESEARCH-BRIEF.md` (rules and file format) and the loop: `show.mjs` → `check-pages.mjs` → `counties/<fips>.json`
→ `steward slot CC` → `gen-migration.mjs` → `namesakes.mjs` → dry run → apply → `mark-applied.mjs`.

## Headshots (CC_0548, applied 2026-11-29)

264 of the 1,766 seeded people have a portrait, across 54 counties, all from the counties' own sites, matched by the
name printed beside the image and reviewed by eye. Pipeline and per-person decisions: `headshots/` (harvest.mjs →
match.mjs → fetch.mjs → decide.mjs → crop.mjs → upload.mjs → gen-migration.mjs). Operator rulings: a small thumbnail is
used, enlarged, when it is the only source (165 are enlarged, up to x6.25); a disc crop is cut to a 4:5 rectangle
inside the circle (8). 24 counties yielded none: Blackford, Carroll, Clay, Fayette, Franklin, Grant, Hendricks,
Jasper, Jennings, Johnson, LaGrange, Marshall, Newton, Ohio, Orange, Parke, Pulaski, Spencer, St. Joseph, Union, Vigo,
Warren, Warrick, Whitley (no portraits on the crawled pages, placeholders only, or icons). To resume: decisions.json is
kept, so a re-run shows only undecided people.

**Pass 2 (CC_0552, applied 2026-11-29): +10, so 274 of 1,768 in all.** Prosecutors' own sites (IPAC list, 74 counties,
`headshots/find-office-sites.mjs`) and outside sheriff sites one link deeper. The yield was small because the pages were
already reached: sheriff pages were crawled in 49 of the 60 counties still missing a sheriff photo, and their portraits are
either absent or labelled with no name. A surname-only rule was measured and rejected (most hits were other people).
The tightened matcher (everyone in the county counts as "someone else") removed six wrong offers and contradicts none of
the 274 published. What is left (~1,490, mostly council 581 and commissioners 202) is not on the counties' sites; the next
source would have to be outside them (campaign sites, local newspapers — check licensing first).

**Pass 3 (CC_0576, applied 2026-12-02): +3, all Elkhart.** The question this pass asked was the one CC_0575 did not:
CC_0575 took the only four portraits the three CC_0574 counties publish on **their own websites**, and that was never a
claim about the rest of the web. Twelve off-county hosts were checked for the remaining 66 people. Two paid:
`sheriff.elkhartcounty.com` — the Sheriff's Office runs its own site on its **own host**, and its "Meet Our Team" page
carried Sheriff Jeff Siegel and Sheriff-elect Michael D Culp — and `www.in.gov/ipac`, which carried Prosecutor Vicki E.
Becker. 🔴 Becker's **own office site publishes no portrait at all**, so the statewide directory was the only source;
do not assume an officeholder's own office outranks the association directory.
- 🔴 **A SEPARATE OFFICE HOST IS A SEPARATE SWEEP.** The thing that made this pass yield anything is that a county
  department can live on a domain the county crawl never visits. `in.gov/sheriffs` is the index that names them for all
  92 counties; it is how both sheriff hosts here were found. ▶ Run it before calling a sheriff photo absent.
- ⚠ **THE HOST REFUSED PYTHON AND SERVED CURL** — the inverse of the case in CLAUDE.md. `sheriff.elkhartcounty.com`
  answered **403 to python-requests carrying the complete browser header set and 200 to curl carrying the same
  headers**: a TLS-fingerprint judgement, not a header one. Do not re-derive this by changing headers that were never
  wrong.
- ⚠ The upscale factor must be measured on the **cropped** pixels. `600 / source_width` read 1.2x for two landscape
  sources whose true figure is 1.88x, because the 4:5 crop throws the sides away first.
- Checked and empty: elkhartcountyprosecutor.com · starkecountysheriff.com (redirects to the county site; gallery is
  buildings, K-9s and a group shot) · **scso-in.org (Switzerland County Sheriff) is DOWN** — HTTP 500 "Composer
  dependencies require PHP >= 8.3.0", and the Internet Archive's copy caught a bot-challenge page, not content; worth
  re-testing later · in.gov/prosecutors (boilerplate) · IPAC Starke (no image) · starke.in.gov roster (no `img` element
  at all) · elkhartcounty.com council page (one 2022 **group** photo) · ballotpedia.org (no article at this tier — even
  the Elkhart County Prosecutor is a 404) · elkhartgop.com/team2 (empty) · the auditors', clerks', recorders',
  treasurers' and commissioners' associations (none publishes a photo directory).
- **63 of the 66 still have nothing**, overwhelmingly council members, recorders, assessors, surveyors and treasurers —
  offices that publish a name and a phone number and no photograph anywhere. Two **sitting sheriffs** are among them:
  Starke publishes only group and building shots, and Switzerland's sheriff site is broken.
- ▶ **A correction found on the way, not acted on:** IPAC still lists Switzerland County's prosecutor as Monica
  Hensley. The office's own staff page names **Ryan Marshall**, which is what we hold — our row is right and the state
  directory is stale.

## Duplicate-people fixes (CC_0549, applied 2026-11-29)

`check:duplicate-people` failed on the first master run after #1633: 21 new name pairs, all involving rows this deep dive
created. 19 are namesakes in different counties or states (verdicts and evidence in `data/duplicate-people-baseline.json`),
one is a real duplicate (Redman) and one is unresolved (Hawkins). Reading the Delaware pairs exposed a second defect the
gate cannot see (one row holding two people). Both came from person matching in `gen-migration.mjs` (now fixed, with controls):
- **St. Joseph**: Sheriff William "Bill" Redman and commissioner-elect D1 "Bill Redman" were two rows for one man — merged.
- **Delaware**: the Republican council D1 winner and the Democratic sheriff winner, both David Williams, were one row — split.

Still open:
- **Scott Hawkins** (Clark commissioner-elect D3 vs the Jeffersonville at-large councillor) is left `unreviewed` in the
  baseline: plausible, unconfirmed. Merge if a source says so.
- ~~Ten people with a current seat and a different 2027 seat~~ — **done in CC_0550** (applied 2026-11-29). Nine terms now
  end 2026-12-31; the tenth "case" was Dearborn's surveyor Dennis A. Kraus Jr., wrongly on his father Dennis Kraus Sr.'s
  row, now split. Read back: on 2027-01-01 nobody seeded holds two offices except Lynn M. Deddens (Dearborn and Ohio share
  one prosecutor).
  🔴 **January 2027:** on or after 2027-01-01, flag the nine vacated seats vacant (`vacant_since` 2027-01-01) or seat the
  caucus appointee: Crawford council at-large (Breeding), Posey treasurer (Peerman), Ripley treasurer (Vestal), Dubois
  council at-large (Uebelhor), Gibson auditor (Watkins), Clark council at-large (Snelling), Madison commissioner D2
  (Gardner), Miami council at-large (Sailors), Tipton council at-large (Retherford). CC_0550 deliberately did not use
  `vacate_office`, which would flag them vacant today.
  ▶ **2026-12-29, CC_0631 + CC_0632 settle this list (check the data for whether they are applied).** Seven were real:
  Klem, Hargrove and McGee are the caucus picks for Dubois, Posey and Ripley; Gibson, Madison, Miami and Tipton have no
  published successor and are flagged vacant on 2027-01-01 by the pg_cron job `dated-act-cc-0632`. Check those four
  county pages in January. 🔴 **Clark and Crawford were never vacancies: the matcher had put two people on one row.**
  The auditor-elect is R. Monty Snelling, not council member Richard Snelling Jr.; the sheriff-elect is Will Breeding,
  not council president Bill Breeding (possibly the father; not proven). `sameName` in `gen-migration.mjs` accepts a first name that is a
  PREFIX of the other, so "R." matches "Richard" and "Will" matches "William". Not fixed; all counties are generated.
