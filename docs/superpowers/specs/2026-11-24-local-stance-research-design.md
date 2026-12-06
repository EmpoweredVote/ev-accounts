# Local stance research — design (a 20-city panel, inventory first)

**Date:** 2026-11-24 · **Owner:** Chris Andrews · **Status:** proposed, nothing built or written.
**Related:** `.planning/knight-foundation/stances.md` (Knight Cities stance programme, Chris Cantrell),
`backend/scripts/stance-news/README.md` (local-news tool set), `.claude/skills/season-topic-prep/` (topic
vetting), `.planning/todos/2026-11-24-indiana-cities-2027-scope.md` (offices and maps for 116 Indiana
cities — a separate track).

## Intent

Indiana holds municipal elections in 2027, and Los Angeles and other cities are wanted too. A voter opening
a city race should see every candidate with a compass and, per person and topic, the evidence and a short
summary. Where the person holds or held an office with a lever on the topic, that record is shown.

State and federal research has a process: vet a topic, research everyone, measure how many cannot be
seated, and say whether that is missing evidence or wrong wording. Nothing equivalent exists for cities.
This design builds it, starting by finding out what evidence cities actually produce.

## What was decided in conversation (2026-11-24)

1. Incumbents first; candidates with no office come after filing closes.
2. Season 3 wording, written into the Season 3 draft (`--season draft`).
3. Local topics go through the same vetting as voting-rights and gun-policy before anyone is researched.
4. Local officials get their own evidence rules. A unanimous vote is acceptable evidence locally.
5. **A panel of 15–20 varied cities**, leaning on the Knight cities, with Los Angeles and Bloomington in it.
6. **Inventory first.** Before any topic is vetted, find out which topics cities act on and where the
   record lives (minutes, vote data, local news, own words). This replaces "residential zoning first".
7. Every blank is classified: no evidence, or the wording does not fit.

## Measured starting point (2026-11-24)

- **Season 3 pins.** The eight local-lever topics (residential-zoning, housing, public-safety-approach,
  homelessness, transportation-priorities, local-immigration, civil-rights, economic-development) are pinned
  at revisions approved 2026-08-29 to 2026-08-31, before vetting existed. Homelessness has a Stage 3 winner
  (2026-10-20) not yet pinned.
- **Knight Cities programme** (Season 2 wording, all topics): Charlotte 5 chairs from 12 members;
  Bradenton, Miami and Tallahassee 2 from 17; Duluth and Saint Paul 30 from 18; Philadelphia 4 (mayor only).
  Its finding: divided council votes failed as chair evidence (omnibus, housekeeping, unanimous); local
  reporting and members' own words seated the chairs. It treated unanimous votes as non-evidence, so
  decision 4 above is untested.
- **Season 1 chairs** exist for 45+ cities (Los Angeles 401 for 18 people; Bloomington 82 for 10). Almost
  none carried into Season 2.
- **Tools on hand:** `stance-news/` (news corpus, Legistar matter and vote readers),
  `harvest-austin-voting-record.mjs` (Socrata), `miamidade-voting-record.mjs`, On the Record
  (`meetings.votes`: Bloomington only, 25 votes, June–September 2026), `templates/BRIEF-census-local.md`.

## Goals

- One table, city × topic: how many named records exist, of which type, from which source.
- A list of local issues that fit no current topic.
- A ruled set of local evidence rules.
- An order for vetting the local topics, chosen from the table.
- Per-city cost and hours, to price all 116 Indiana cities and the rest.

## Non-goals

- Seating anyone. The inventory counts and tags; it does not judge a stance.
- Loading offices, holders or maps (the scope note covers Indiana).
- Candidates who hold no office.
- Voter-facing changes. Opening Season 3.

## Anti-goals

- A ladder fitted to one city.
- Inventory files reaching a blind drafter. They name instruments and votes.
- Re-collecting what the Knight programme already holds.
- Researching a council that turns over within weeks. Check each city's next election first (the Knight
  tracker's rule).

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | One city, one topic (Bloomington, zoning), then scale | Fast start; picks the topic and the source by guess; risks a ladder fitted to one city |
| **B** | **Topic-blind inventory across a 20-city panel, then vet topics in the order it shows** | Slower start; shows which topics and sources carry evidence before any vetting is paid for |
| C | Extend the Knight method (news and own words, Season 2 wording) to more cities | Proven tooling; never tests unanimous votes; never separates no-evidence from wrong-wording |

**Chosen: B** (owner, 2026-11-24). It reuses C's tooling.

## The panel (proposed — owner to correct)

| Group | Cities |
|---|---|
| Large | Los Angeles CA, Philadelphia PA*, Charlotte NC*, Detroit MI*, Austin TX, Indianapolis IN, Seattle WA, Tucson AZ, Boston MA |
| Mid-size | Saint Paul MN*, Fort Wayne IN*, Wichita KS*, Salt Lake City UT, Akron OH*, Frisco TX, Columbia SC* |
| Small and college | Bloomington IN, Cambridge MA, Duluth MN*, Gary IN*, Tallahassee FL*, Racine WI, Boulder CO* |
| Very small | Aberdeen SD*, Milledgeville GA* |

**Plus Leesburg VA** (Loudoun County), added by the owner 2026-11-24. It is not in the database: no
government, offices or holders. Phase 1 can inventory it from the town's own records without them; its
mayor and council must be loaded (a structure and a people migration) before Phase 4 can research anyone.

**26 cities** (owner, 2026-11-24: Seattle, Tucson, Frisco, Columbia and Boston added for regional spread,
none removed; Indianapolis replaced Lexington). By region: Midwest 11, South 8, West 5, Northeast 3 —
Leesburg counted in the South.

`*` = Knight city (13 of 26). Three are 2027 Indiana cities. The mix covers the best Knight yield (Saint
Paul, Duluth), the worst (Tallahassee, Charlotte), cities with open vote data (Austin) and cities with
Season 1 chairs to re-read (Los Angeles, Cambridge, Salt Lake City, Racine, Bloomington).

⚠ Boulder voted on 2026-11-03; re-measure its roster before the inventory names members.

### Which panel cities vote in 2027 (checked 2026-11-24)

2027 sets the **order** of work in every phase, not the membership of the panel (owner, 2026-11-24).
"Confirmed" means the supporting words were found in a page downloaded from an official source. Dates
marked *computed* come from a statute's or charter's rule, not from a printed calendar. Per-city quotes and
URLs: the four `elections-*.json` files from this session, to be copied into the research folder in Phase 1.

| City | 2027? | What is up | General (primary) | Confirmed |
|---|---|---|---|---|
| Fort Wayne, Gary, Bloomington | Yes | Mayor, all council, clerk | Nov 2 (May 4) | Yes — IN Election Division calendar, IC 3-10-6 |
| Indianapolis | Yes | Mayor, all 25 council | Nov 2 (May 4) | Yes — IC 36-3-3-2, 36-3-4-2 |
| Philadelphia | Yes | Mayor, all council, row offices | Nov 2 (May 18), computed | Yes — vote.phila.gov |
| Wichita | Yes | Mayor, 3 of 6 districts | Nov 2 (Aug 3 if needed) | Yes — city page, K.S.A. 25-2107 |
| Cambridge | Yes | All 9 councillors; council picks the mayor | November | Yes |
| Seattle | Yes | 6 of 9 districts; mayor not up | Nov 2 (Aug 3) | Yes, except District 5 |
| Frisco | Yes | 2 of 6 council; mayor not up | May 1 | Yes |
| Racine | Yes | Odd districts, 8 of 15 | Apr 6 (Feb 16) | Date and council yes; mayor no |
| Salt Lake City | Yes | Mayor, Districts 2, 4, 6 | 2027, day not stated | Offices yes |
| Aberdeen | Yes | 3 of 8 council; mayor 2029 | June, unconfirmed | Seats yes |
| Akron | Yes | Ward 1 confirmed | November (May) | Mayor and other seats no — county site blocked |
| Boston | Yes | All council (two-year terms); mayor 2029 | November | Term length yes; years not |
| Charlotte | Yes | Mayor, all 11 council | Nov 2 (Sep 14), computed | **No** — charlottenc.gov blocked |
| Tucson | Yes | Mayor, Wards 1, 2, 4 | 2027 | **No** — tucsonaz.gov blocked |
| Columbia | Yes | 3 council; mayor not up | Nov 2, computed | **No** — term length unconfirmed |
| Duluth | Probably | Unknown | — | **No** |
| Saint Paul | No | All offices 2028 (moved to presidential years) | 2028 | Yes |
| Los Angeles | No | 2028: even districts | 2028 | Yes |
| Austin | No | 2028: mayor, 5 districts | 2028 | Yes |
| Boulder | No | 2028 | 2028 | Yes |
| Leesburg | No | 2028: mayor, 3 of 6 council | 2028 | Yes — Virginia charter page |
| Detroit | No | 2029: all offices | 2029 | Yes — 2012 charter text |
| Tallahassee | No | 2028: two commission seats | 2028 | Even-year cycle yes; seats no |
| Milledgeville | Unknown | Unknown | Probably 2029 | **No** — no official page reachable |

18 of 26 vote in 2027 (13 confirmed, 5 not), 7 do not, 1 is unknown. Owed before Phase 1 names anyone:
Charlotte, Tucson, Columbia, Duluth, Milledgeville; Akron's and Racine's mayors; Boston's years.

## Design

### Phase 1 — Inventory (topic-blind)

**How far back** (owner, 2026-11-24: one year may be too little; state and federal work reaches back up
to ten years). A record belongs to a person, so the useful window is each sitting member's time in office,
not a fixed count of years. Two passes:

- **Full pass:** every item from the last full council year. This shows the mix of what a council does.
- **Deep pass:** back to the start of the longest-serving sitting member's tenure, capped at six years,
  limited to items whose subject the full pass found on a compass topic or on the "none" list.

In the three first cities, run the deep pass for Bloomington only and report what it adds per extra year.
The owner then sets the depth for the other cities.

Per city:

- **Council action.** Every item taken up on its own: title, instrument, date, record type
  (`ACTION_ITEM_NAMED`, `ACTION_ITEM_TALLY`, `CONSENT`, `OTHER`, per `BRIEF-census-local.md`), whether the
  vote was split, sponsor, and the mayor's act (signed, vetoed, proposed).
- **Coverage.** What local outlets reported the council and mayor arguing about, and which members are
  quoted directly, using the `stance-news` tools.
- **Tagging.** Each item gets a subject in plain words first, then the nearest compass topic or "none".
  Subject first, so the topic list does not hide issues it lacks.
- **Source notes.** Which system holds the minutes, whether it can be read, what blocked.

Run **three cities first** — Bloomington, Saint Paul, Charlotte — to settle the file shape and measure
cost. Then the other seventeen.

Fetching manners per `season-topic-prep`: one item at a time, no scripted bulk requests against meeting
portals, a blocked portal is a gap. Open data APIs (Austin's Socrata) may be read in bulk.

### Phase 2 — Local evidence rules (owner's ruling)

Drafted from what Phase 1 shows. Starting list:

| # | Proposed rule |
|---|---|
| R1 | A unanimous vote counts for each member when the item was taken up on its own and the minutes name the members voting. |
| R2 | A consent-agenda or en-bloc vote does not count. |
| R3 | A tally with no names does not count for any one member. |
| R4 | A mayor's record is a signature, a veto, a proposed ordinance or budget, or an executive order. |
| R5 | Sponsoring an ordinance counts for the sponsor. |
| R6 | A record from a prior office counts and is labelled with that office and its dates. |
| R7 | Remarks in debate, from the official record or an On the Record transcript, are own words. |
| R8 | A vote that shows only which side a member is on does not pick between rungs on that side. |

Open: whether a No vote seats anything; whether plan-commission votes by a council member count.

### Phase 3 — Vet topics in the order the table shows

`/season-topic-prep <topic>` per topic, with the panel's records as census and test material. New local
issues from the "none" list go to `compass-topic-builder` for the owner's decision.

### Phase 4 — Research the panel and classify blanks

Stage 5 per topic into the Season 3 draft, every row to review. Each blank is classed as no evidence or
wording does not fit, and the rate is reported per topic and per city. Wording blanks go back to Phase 3.

### Later, not part of this design

Pricing and scaling to other cities, including the 116 Indiana cities, and covering 2027 challengers
(owner, 2026-11-24: focus on the pilot panel first). Phases 1 and 4 record cost and hours so that the
pricing can be done when it is wanted.

## Constraints

- No database write, revision row, migration or draft batch without the owner's explicit yes.
- Agree the panel and the division of work with Chris Cantrell before Phase 1; thirteen panel cities are
  in his programme.
- Take a jurisdiction claim per city (`place:<geoid>`) before working it.
- Repo changes through a worktree, a branch and a PR, with an explicit pathspec.
- Inventory files live in the research folder, not the session scratchpad, and are barred to drafters.
- No party names in research output.

## Left to the builder

- The inventory file format and where it is stored.
- How each city's minutes are read.
- How "last full council year" is set for a council that just turned over.
