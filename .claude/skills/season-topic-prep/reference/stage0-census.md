# season-topic-prep — Stage 0 census

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 0 starts.
> Moved here from the old single-file SKILL.md (2026-12-03). Steps 3–5 changed to "data first" on 2026-12-04 (RULINGS.md
> "Census — votes come from data first"). Links are relative to the skill folder, so they start with `../`.

## Stage 0 — census, with a gate pre-screen

1. **Read the store first:** `jurisdictions/` (portals, rosters, session lists, higher-law duties), `instruments/`
   (bills and votes already found), `people/` (sources and term dates) and `dead-ends.jsonl`. Collect only what is
   missing.
2. Roster from `essentials.office_terms` (read-only), for every level that holds a lever on the topic.
   `essentials.districts.state` is mixed case (upper for Congress and statewide offices, lower for legislative
   districts), so filter on `upper(d.state)`.
   - **For a state or federal lever the unit is the law, not the roster** (thousands of legislators). List
     candidate laws first, from the annex, the shadow coder labels and one search pass; keep the states whose
     legislature is in the roster. `scripts/stage5/scan_bills.py --topic <key>` lists a topic's bills from the
     datasets on disk once the topic has a keyword list there.
3. 🔴 **Votes and voter ids come from data first** (RULINGS.md "Census — votes come from data first"). For each
   law, work down the [data sources](#data-sources-for-votes-and-names) table before any collector fetches a vote.
   1. `python3 -I scripts/census-votes.py sessions --ds <ds root> --state XX` (from `backend/`). A GAP session's
      votes are not on disk: that is a gap, never "no vote". For an Open States extract run
      `scripts/stage5/openstates/coverage.py` too.
   2. `census-votes.py find --ds <ds root> --state XX --year YYYY --bill <number>` for each law. 🔴 **Bill numbers
      differ by source** (`SB1`, `SB0001`, `S0001`; Virginia's `HJ 1` is `HJR1`): `find` matches letters and
      number, and a miss means try another form or the title. ⚠ A bill can be on disk with **no roll call** while
      its session holds thousands; `find` prints a warning line, and that law takes the name route (step 5).
   3. 🔴 **Pick each chamber's final vote by hand** from `find`'s list, by RULINGS.md "Census — what one record is",
      and write it in `stage0/picks.tsv` (`instrument_id`, `session`, `roll_call_id`, `note`). The data holds
      committee, amendment, procedural and earlier readings too; never match by tally alone.
   4. `census-votes.py link --ds <ds root> --picks <abs picks.tsv> --idmap <tsv> [--idmap …] --out <abs
      stage0/raw/ds-rollcalls.json>`. ID maps: the Stage 5 `idmap.tsv` files of every topic that has one (a person
      two maps disagree on stops the run); for an Open States dataset, `scripts/stage5/link_check.py --from-db`
      pairs people by the Open States id held in the database. A voter with no link is not a person we can count.
      Congress is in the datasets too (`US-*`); its official record for step 5 is the House Clerk or Senate XML.
4. **Collectors read what the data lacks.** Brief them with
   [templates/BRIEF-census-state.md](../templates/BRIEF-census-state.md) (state laws and Congress) or
   [templates/BRIEF-census-local.md](../templates/BRIEF-census-local.md) (boards and councils); fill every `{{…}}`.
   Run each as a general-purpose subagent given that brief (use the `source-collector` agent type if it is
   installed), each writing one JSON file into `stage0/raw/`. The state brief asks for the operative text, the
   sponsors, and for each picked roll call the official tally and printed names from its `state_link` (one fetch
   each); full roll calls only for laws with no roll call on disk.
5. 🔴 **Identity check before any gate result**: confirm each person on the official record for that vote, never by
   surname alone.
   - **A dataset roll call (ID route):** `census-votes.py xcheck --linked <ds-rollcalls.json> --official <abs
     json> … --roster <abs tsv> --out <abs json>`. First run it with `--tamper` and watch it exit 1 (a planted
     Yea→Nay flip caught); a control that does not fail proved nothing. Then the real run: a surname in neither
     column is a name form (drop that link and list it); a surname in the other column is a wrong vote (exit 1:
     stop). Where the official tally and the data differ, **the official record wins**: report both, keep the
     dataset roll call for the links, and keep the cross-check.
   - **No roll call on disk (name route):** fetch the official member list for each chamber and session you will
     count (or read it from a data source below) and save it in the store's `jurisdictions/` rosters. Run
     `npm run census:identity` (rules in `backend/scripts/lib/identityMatch.ts`): printed name → one session
     member → one roster person with the same surname **and** first name. A name that fits two people stays
     unlinked. Run prime sponsors and authors through it too.
   - The database cannot say who sat in a chamber years ago (`term_start` is often unknown). ⚠ Open States
     membership dates do not give a session's members either (tested 2026-12-04: most roles have no start date;
     Maryland's 47-seat Senate came out as 52 and 69).
6. **Gate pre-screen per record**, before it counts: tally and body size, consent or action item, higher-law duty,
   single-subject under the season's served topic list (record its `topic_list_hash` from
   `source-store topic-list-hash`), and sponsor version. Write `stage0/gates.tsv`. Gated records are listed, not
   counted. Companion bills count as two records. 🔴 **A record counts only once its operative text (or amendment
   text) has been read** (RULINGS.md "Census — a record needs its operative text"); a title is a lead.
   **One record per instrument per chamber** (its final vote; a veto override is the enacting vote), plus each floor
   amendment voted on its own (RULINGS.md "Census — what one record is").
7. **Save every source to the store** (instruments with every vote and their sponsors, jurisdictions, dead ends;
   person files only for own words, sponsorships and term dates, since a roll-call vote lives on the instrument).
   Each vote records where it came from: the dataset roll call id and the official page it was checked against.
   Run `npm run source-store --prefix backend -- validate`.
8. Gate: at least **10 seatable, gate-free, lever-level records** attributable to roster people (a school record
   needs 3 or more named voters seated on the vote date). A FAIL with a clear reason ("every school act is Yes") is
   a valid result: the topic is parked or reshaped, not forced. Write the result in `stage0/census.md`, with this
   required lines: **"Season rows reached: N of M; affirmative: K"** and **"Routes: X roll calls by ID, Y by
   name; cross-check: C links checked, D dropped"** (the topic's own rows the records reach). For a
   state or federal topic the gate is easy (one congressional vote covers hundreds of people); this line is
   what Stage 1 needs.
9. 🛑 A census ruling not in the store: a proposal (SKILL.md). 📋 Monday step.

## Data sources for votes and names

Paths are under the research root (`~/Documents/GitHub/.planning/research`) unless they start with `backend/`.
"Tested" means one real call returned real rows on that date. 🔴 Before you add a source here, make one real call
and assert on its content: a clean HTTP 200 can still be an error page.

| Source | Gives | How | Tested |
|---|---|---|---|
| LegiScan datasets we hold | bills, sponsors, text and amendment links, every roll call with each voter's LegiScan id | `npm run session --silent --prefix backend -- sessions <ST>` lists them, and Python tools read them packed, at the paths of the folders (SOURCE-STORE.md); `s3-prep-gun-policy/stage5/legiscan/ds/<ST>-<id>/` (30 states and US); `census-votes.py`. 🔴 Never call the LegiScan API for a census: it shares one monthly allowance with production | 2026-12-04: IN SB 1 2022ss (House 62–38, Senate 28–19), GA HB 481 2019, VA HJR 1 and SJR 247 2025, CA SCA 10 2022 |
| Open States data converted to that layout | the same, ids `9000xx` (CO, HI, KS, MD, ME, MN, MS, ND, NV, OH, OR, SD, TN, UT, WA) | same folder; `legiscan-cache/datasets-openstates/`; extracts in `legiscan-cache/openstates/extracts/<YYYY-MM>/<st>` (kept in private storage; from `backend/`: `python3 scripts/legiscan/cache_copies.py restore extracts-<YYYY-MM>-<st>`), gaps by `scripts/stage5/openstates/coverage.py` | 2026-12-04: UT SB 174 2020 (Senate concurrence 22–5, 29 voters), UT HB 136 2019. Gaps found: MD 2023, MN all sessions, UT 2025; no roll call for MS HB 1510 2018, HI SB 1 2023, OR HB 2002 2023, MN HF 1 2023 |
| Stage 5 ID maps | LegiScan person id → roster politician | `s3-prep-gun-policy/stage5/legiscan/idmap.tsv`, `s3-prep-voting-rights/stage5/legiscan/idmap.tsv` (union: 5,739 people, no conflicts). Idaho, Puerto Rico and most of Virginia are not linked | 2026-12-04: abortion replay, 1,940 links checked, 11 name forms, 0 wrong votes |
| Member ids in the database | Open States, LegiScan, bioguide and some state member ids per politician, with how each was matched | `backend/scripts/member-ids/export-member-ids.ts --roster <tsv with politician_id>`, or `link_check.py --from-db`. Trusted: `seat`, `id_crosswalk`, `manual`. `legiscan` and `bioguide` rows are mostly `name`: check them like a name match | 2026-12-04: 9,730 ids for 5,276 roster people (4,372 `openstates`/`seat`; 3,978 `legiscan`/`name`; 138 `bioguide`/`name`) |
| Indiana MyIGA API | roll-call lists, official roll-call PDFs, session member lists | `backend/src/lib/adapters/igaAdapter.ts` (`IGA_API_KEY`). Bill numbers are 2 letters + 4 digits (`SB0001`; `SB1` is a 404). Members: `/<session>/legislators` (`firstname`, `lastname`, `position_title`). PDF: a direct `fetch(<API><rollcall link>?format=pdf, {redirect:'manual'})` gives the 302 to the public PDF | 2026-12-04: `2022ss1` SB0001, 53 roll calls; 150 members |
| api.congress.gov | each bill's recorded votes, with the Clerk and Senate XML addresses | `CONGRESS_API_KEY`; `/v3/bill/<congress>/<type>/<n>/actions`. congress.gov pages return 403 to the fetch tool | 2026-12-04: H.R. 3755 (117th), House roll 295, Senate vote 65 |
| House Clerk roll-call XML | every Representative's vote with a bioguide id and the printed name | `https://clerk.house.gov/evs/<year>/roll<NNN>.xml` | 2026-12-04: 2021 roll 295, H.R. 3755 passage 218–211, 432 voters |
| Senate roll-call XML | every Senator's vote with the Senate's own member id (not bioguide) and the printed name | `https://www.senate.gov/legislative/LIS/roll_call_votes/vote<congress><session>/vote_<congress>_<session>_<NNNNN>.xml` with a full browser header set | 2026-12-04: 117th, 2nd session, vote 65, 100 members |
| California PUBINFO on disk | every floor vote with each member's printed name, and the session member list | `legiscan-cache/pubinfo/<year>/bills/<bill_id>.json` and `legislators.json`; `scripts/stage5/openstates/ca_pubinfo.py votes <cache> <bill_id> --floor`. Name route (`census:identity`), with no fetch. Bill text is not in the copy | 2026-12-04: SCA 10 2022, Senate 29–8, Assembly 58–17; 128 members 2021–22 |
| Massachusetts Legislature API | bills with sponsors; members of any General Court | `https://malegislature.gov/api/GeneralCourts/<n>/Documents/<bill>`, `/LegislativeMembers` (codes) and `/LegislativeMembers/<code>` (name, branch: one call per member) | 2026-12-04: 191st H5179; 205 members. Roll calls: `/RollCalls` was a 404, **untested** |
| A legislature's own roll-call page | the official tally and printed names, for the cross-check | the `state_link` that `census-votes.py link` prints: one fetch per picked roll call | 2026-12-04: le.utah.gov SB 174 Senate concurrence 22–5 (also its enrolled text PDF) |
| Utah Legislature API | a bill's sponsor codes, summary, code sections, subjects and last action. **No roll calls and no bill text** | `https://glen.le.utah.gov/bills/<session, e.g. 2020GS>/<bill, e.g. SB0174>/<key>` (`UTAH_LEGISLATURE_API_KEY` in `backend/.env`). 🔴 The key sits in the address: never print the URL. Another project shares the key: ask the runner before any call, and keep calls few. Votes are on disk; text is the le.utah.gov PDF the dataset links | 2026-12-04: 2020GS SB0174, one call (sponsor `MCCAYD`, "Governor Signed" 2020-03-28). Member list: **untested** |
| Georgia, Arizona and the new Virginia LIS data services | **untested** | — | — |
