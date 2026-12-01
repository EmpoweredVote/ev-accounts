# Indiana county deep dive — status (2026-11-28)

**89 of 92 counties have county officials.** 11 were seeded before this work; 78 were seeded on 2026-11-28 by
CC_0537–CC_0545 and CC_0547 (CC_0546 merged one duplicate person). Every migration's own STATUS block lists what review
changed. Step 1, council district boundaries for every county (X0062), is in `scripts/load-indiana-wayeo-council-boundaries.ts`.

Each county: today's holders checked against the county's own pages (prosecutors against IPAC's statewide list), and
each seat's Nov 2026 winner queued from 2027-01-01 where it changes hands. After the run: `check:reachability` at
baseline; `offices_missing_terms` 282 / 44 / **238** (unchanged baseline) — no office was created without a holder.

## Blocked — not seeded (3)

| County | Why |
|---|---|
| Elkhart (18039) | elkhartcounty.com returns a Cloudflare block page to curl, Node and headless Chrome; the Internet Archive cannot capture it (HTTP 520) and holds 2026 copies only of the commissioners, treasurer and prosecutor pages |
| Starke (18149) | starkecounty.in.gov and co.starke.in.us time out for every client |
| Switzerland (18155) | switzerland-county.com returns a Cloudflare block page; the archive holds one 2026 image |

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
