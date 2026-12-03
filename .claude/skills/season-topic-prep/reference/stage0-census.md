# season-topic-prep — Stage 0 census

> Reference file for `/season-topic-prep` (the card is `../SKILL.md`). Read it when Stage 0 starts.
> Moved here word for word from the old single-file SKILL.md (2026-12-03); rules unchanged. Links are relative to the skill folder, so they start with `../`.

## Stage 0 — census, with a gate pre-screen

1. **Read the store first:** `jurisdictions/` (portals, rosters, session lists, higher-law duties), `instruments/`
   (bills and votes already found), `people/` (sources and term dates) and `dead-ends.jsonl`. Collect only what is
   missing.
2. Roster from `essentials.office_terms` (read-only), for every level that holds a lever on the topic.
   `essentials.districts.state` is mixed case (upper for Congress and statewide offices, lower for legislative
   districts), so filter on `upper(d.state)`.
   - **For a state or federal lever the unit is the law, not the roster** (thousands of legislators). List
     candidate laws first, from the annex, the shadow coder labels and one search pass; keep the states whose
     legislature is in the roster; give each collector a list of named bills.
3. Brief collectors with [templates/BRIEF-census-local.md](../templates/BRIEF-census-local.md) (boards and councils)
   or [templates/BRIEF-census-state.md](../templates/BRIEF-census-state.md) (state laws and Congress); fill every
   `{{…}}`. Run each as a general-purpose subagent given that brief (use the `source-collector` agent type if it is
   installed), each writing one JSON file into `stage0/raw/`.
4. Match records to roster people. 🔴 **Identity check before any gate result**: confirm each person on the
   official session list or minutes for that vote date, never by surname alone.
   - The database cannot say who sat in a chamber years ago (`term_start` is often unknown). **Fetch the official
     member list for each chamber and session you will count** (one collector, one list at a time) and save it in
     the store's `jurisdictions/` rosters.
   - Run `npm run census:identity` (rules in `backend/scripts/lib/identityMatch.ts`): printed name → one session
     member → one roster person with the same surname **and** first name. A name that fits two people stays
     unlinked. Run prime sponsors and authors through it too.
5. **Gate pre-screen per record**, before it counts: tally and body size, consent or action item, higher-law duty,
   single-subject under the season's served topic list (record its `topic_list_hash` from
   `source-store topic-list-hash`), and sponsor version. Write `stage0/gates.tsv`. Gated records are listed, not
   counted. Companion bills count as two records. 🔴 **A record counts only once its operative text (or amendment
   text) has been read** (RULINGS.md "Census — a record needs its operative text"); a title is a lead.
   **One record per instrument per chamber** (its final vote; a veto override is the enacting vote), plus each floor
   amendment voted on its own (RULINGS.md "Census — what one record is").
6. **Save every source to the store** (instruments with every vote and their sponsors, jurisdictions, dead ends;
   person files only for own words, sponsorships and term dates, since a roll-call vote lives on the instrument).
   Run `npm run source-store --prefix backend -- validate`.
7. Gate: at least **10 seatable, gate-free, lever-level records** attributable to roster people (a school record
   needs 3 or more named voters seated on the vote date). A FAIL with a clear reason ("every school act is Yes") is
   a valid result: the topic is parked or reshaped, not forced. Write the result in `stage0/census.md`, with this
   required line: **"Season rows reached: N of M; affirmative: K"** (the topic's own rows the records reach). For a
   state or federal topic the gate is easy to pass (one congressional vote covers hundreds of people); this line is
   what Stage 1 needs.
8. 🛑 Each ruling the census raises (one question each). 📋 Monday step.
