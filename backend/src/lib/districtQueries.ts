/**
 * districtQueries — the shared SQL text for every "who holds office here" lookup.
 *
 * WHY THIS FILE IS SEPARATE FROM essentialsService.ts:
 * these are PURE STRING BUILDERS with no import that touches the environment, so
 * they are unit-testable. essentialsService.ts pulls in ./db.js, which validates
 * env vars at import time and process.exits when they are absent — importing it
 * from a unit test kills the whole run. Same reasoning as geoIdGuard.ts.
 *
 * The column list and join chain below previously existed in FOUR near-identical
 * copies inside essentialsService.ts (the point path's district query and its
 * statewide query, getRepresentativesByJurisdiction, getLocalOfficialsByUserId).
 * They are one copy now, because the MTFCC-to-district_type mapping is
 * load-bearing and must stay in step with MTFCC_DISTRICT_TYPE_GUARD in
 * geoIdGuard.ts — four hand-synced copies is three chances to drift.
 *
 * NONE of these strings may ever interpolate request input. Callers compose
 * predicates from code-authored SQL only; user values arrive as $n bind params.
 */

import { FALLBACK_EXCLUDED_MTFCC_SQL_LIST } from './geoIdGuard.js';
import { PHOTO_RESTRICTION_SELECT_SQL } from './photoRestriction.js';
import { IS_INCUMBENT_SELECT_SQL } from './incumbency.js';

/**
 * Next primary/general date per office, as a lateral so a politician with no
 * upcoming race still returns a row.
 */
export const UPCOMING_ELECTIONS_LATERAL = `
  LEFT JOIN LATERAL (
    SELECT
      MIN(CASE WHEN e.election_type = 'primary' THEN e.election_date END)::text AS next_primary_date,
      MIN(CASE WHEN e.election_type = 'general' THEN e.election_date END)::text AS next_general_date
    FROM essentials.elections e
    JOIN essentials.races r ON r.election_id = e.id
    LEFT JOIN essentials.race_candidates rc ON rc.race_id = r.id AND rc.politician_id = p.id
    WHERE e.election_date >= CURRENT_DATE
      -- The candidate_status = 'active' test is stricter than the shared predicate (it also
      -- excludes 'filed'); kept as-is. is_live_candidate adds the not_nominated rule (mig 1582).
      AND (r.office_id = o.id OR (rc.politician_id IS NOT NULL
                                  AND rc.candidate_status = 'active'
                                  AND essentials.is_live_candidate(rc.candidate_status, rc.result)))
  ) upcoming ON true
`;

/**
 * The de-duplication key for every "who holds office here" query: THE OFFICE.
 *
 * 🔴 IT IS NOT THE PERSON, AND IT USED TO BE. The key was `COALESCE(p.id, o.id)` — the
 * politician when a seat was held — which collapsed two seats held by ONE person into a single
 * row. A voter whose state representative also sits on their city council saw one of the two
 * and had no way to know the other existed. Measured 2026-10-26: 27 active people hold two or
 * more current seats; the Maine House members on Waterville's and Brewer's councils and South
 * Portland's mayor-councillor each lost a row to it.
 *
 * 🟢 A DISTINCT IS STILL REQUIRED — this is not a case of deleting the de-dup. The
 * geofence->districts join genuinely returns the same office more than once, because several
 * geofence rows can share a geo_id and map to the same district type. Measured at five points
 * the same day: Indianapolis 129 raw rows for 89 offices, Los Angeles 480 for 479. Remove the
 * DISTINCT entirely and those duplicates reach the response.
 *
 * ▶ So the rule is ONE ROW PER OFFICE, which is what this endpoint means: an address resolves
 *   to seats, and a person holding two of them is two answers, not one.
 *
 * ⚠ The INVERSE hazard is real and lives in essentialsService.ts, not here: a POLITICIAN-rooted
 *   read (`?q=` list, getPoliticianById) joins the other way and fans out one row per office
 *   that person holds — that one needs `DISTINCT ON (p.id)` and still does. See CLAUDE.md
 *   "Reading": the two join directions do NOT carry the same guarantee.
 *
 * ⚠ Keying on the office also stops masking duplicate OFFICE rows. `CC_0295` retired two
 *   (Indiana's Secretary of State and Treasurer each existed twice, held by the same person, so
 *   the old key hid one of each for four years). A seat duplicated under a single holder will
 *   now render twice — which is correct behaviour reporting a data defect, and is gated in
 *   `CC_0295`'s post-verify at zero repo-wide.
 */
export const OFFICE_DEDUP_KEY = 'o.id';

/** Politician/office/district column list. Callers add layer-specific columns
 *  (e.g. `gb.name AS geofence_name`) via buildDistrictQuery's extraSelect. */
export const DISTRICT_SELECT_FIELDS = `
    DISTINCT ON (${OFFICE_DEDUP_KEY})
    p.id, p.external_id, p.full_name, p.first_name, p.last_name, p.middle_initial,
    p.preferred_name, p.name_suffix, p.party,
    COALESCE(p.photo_custom_url, p.photo_origin_url, '') AS photo_origin_url,
    ${PHOTO_RESTRICTION_SELECT_SQL},
    p.web_form_url, p.urls, p.email_addresses, p.bio_text, p.slug, ${IS_INCUMBENT_SELECT_SQL},
    p.finance_summary,
    -- 🔴 THE TERM DATES COME FROM THE TENURE, NOT FROM THE PERSON. Until CC_0391 these three read
    -- p.valid_from / p.valid_to / p.term_date_precision — the DEPRECATED per-person snapshot that
    -- ADR 0002 replaced and that CLAUDE.md has said not to read in new code ever since. Measured
    -- on prod the day this changed: 4,169 office_terms rows carry a start date, 693 people carry
    -- a valid_from, so 4,033 current dated tenures rendered as NO DATE AT ALL to a voter, and 39
    -- showed a date that DISAGREED with the term row. The data was correct and the read path was
    -- not — the same shape as office_description and the CC_0341 transition fields above, found
    -- the same way: by asking the live endpoint instead of reasoning about it.
    -- ⚠ valid_from is TEXT and holds values like '2024', so it was never even a date column.
    -- 🔴 to_char, NOT the raw column. office_terms.term_start is a real 'date', and node-postgres
    -- parses OID 1082 into a JS Date at LOCAL midnight. Every consumer here stringifies, and
    -- String(new Date('2021-01-14')).slice(0, 10) is "Thu Jan 14" — a weekday and no year. That
    -- is not hypothetical: it is what incoming_on was serving live (see below). Formatting in SQL
    -- makes the column a string before it can become a Date, which is why governorTerms.ts has
    -- always done it this way.
    COALESCE(to_char(och.term_start, 'YYYY-MM-DD'), '') AS term_start,
    COALESCE(to_char(och.term_end, 'YYYY-MM-DD'), '') AS term_end,
    -- The precision describes term_start, so it is emitted only when there IS one. office_terms
    -- also uses 'unknown' (a real tenure whose start is not established, 6,959 rows); sending that
    -- where the API previously sent '' would put a new word in front of a renderer we do not own.
    -- 'day' | 'month' | 'year' are unchanged — the two vocabularies already agreed.
    COALESCE(CASE WHEN och.term_start IS NOT NULL THEN och.start_precision END, '') AS term_date_precision,
    -- ⚠ STILL THE PERSON, DELIBERATELY. office_terms has no appointment date — the nearest thing
    -- is how_started = 'appointed', which is a different fact. Moving this one needs a column
    -- that does not exist yet, so it is left alone rather than guessed at.
    COALESCE(p.appointment_date::text, '') AS appointment_date,
    -- 🔴 THE ONLY KEY A VACANT ROW HAS. office_current_holder LEFT JOINs from offices, so a seat
    -- with no current term returns a row whose p.* columns are all NULL — no p.id, no name. Until
    -- this column existed the whole politician surface carried NO office identity, so such a row
    -- could not be keyed on anything at all, and it reached voters as a blank card. Selected on
    -- every politician query, held or not, so one shape answers both.
    o.id AS office_id,
    -- 🔴 CC_0341 TRANSITION FIELDS, AND THE ADDRESS PATH IS THE SURFACE THEY EXIST FOR. They were
    -- added to getPoliticiansFlatList only, so for a while /politicians returned
    -- incoming_on = '2027-01-05' for the Los Angeles judge while an LA ADDRESS returned null for
    -- the same person — two endpoints, same seat, contradictory transition state, and the null
    -- was indistinguishable from "nobody is coming". Same lesson as office_description above:
    -- THE DATA WAS CORRECT AND THE READ PATH WAS NOT. This select is office-rooted
    -- (DISTINCT ON (o.id)) and office_next_term is one row per office, so the join cannot fan out.
    ont.politician_id AS incoming_holder_id,
    inc.full_name AS incoming_holder_name,
    -- 🔴🔴 THIS WAS SERVING "Fri Nov 13" TO VOTERS — a weekday with no year. Measured live on
    -- 2026-11-10 for a Reno address: City Attorney and Mayor both returned
    -- incoming_on: "Fri Nov 13". The column was selected raw, node-postgres turned the 'date'
    -- into a JS Date, and the mapper's String(row.incoming_on).slice(0, 10) cut up the Date's
    -- human-readable form instead of an ISO string. The slice is harmless now that SQL emits
    -- text, and it stays as a guard in case this ever selects a timestamp.
    -- ▶ A FIELD CAN BE POPULATED, NON-NULL AND STILL NONSENSE. Nothing was null, nothing errored,
    -- CI was green, and the value was unusable.
    to_char(ont.term_start, 'YYYY-MM-DD') AS incoming_on,
    -- 🔴 CC_0458: WHO WON, FOR THE SEATS THAT HAVE NO TERM ROW AT ALL. 1,334 offices carry a
    -- recorded election winner and no office_terms row for the new term, so the three fields
    -- above are NULL for every one of them and a voter sees only the person who is leaving.
    -- This is a DIFFERENT CLAIM and it stays in different fields: incoming_on says when somebody
    -- TAKES OFFICE, pending_* says only that they won a count. A certified result is not a fact
    -- about who holds the seat, and 1,943 of the 1,945 November winners are not even certified —
    -- they are 'called', which a canvass can reverse. pending_certainty is what the renderer
    -- hedges the sentence on; it is not decoration.
    -- The two views are disjoint by construction (office_pending_winner excludes anything in
    -- office_next_term), so no office ever populates both sets of fields.
    -- Same to_char rule as above, for the same reason.
    to_char(opw.election_date, 'YYYY-MM-DD') AS pending_election_date,
    opw.certainty AS pending_certainty,
    opw.seats AS pending_seats,
    opw.winners AS pending_winners,
    -- 🔴 THE GROUP PAYLOAD RIDES ON EVERY SIBLING OFFICE ROW, BECAUSE THIS RESPONSE IS FLAT AND
    -- ONE ROW PER OFFICE. A multi-seat race attaches ALL its winners to ONE office row — Maryland
    -- House District 13 elects three delegates from one race — so the sibling seats carry no
    -- result of their own and would read as "nobody is coming". AN OFFICE WITH NO RACE IS
    -- INVISIBLE, NOT INCOMPLETE. These three counts are district-level and no single office
    -- record holds them, so the renderer groups rows by group_id and draws the group-to-group
    -- arrow only when offices = winners = seated.
    dsg.group_id,
    dsg.offices AS group_offices,
    dsg.winners AS group_winners,
    dsg.seated AS group_seated,
    o.title AS office_title, o.representing_state, o.representing_city,
    -- 🔴 WITHOUT THIS THE ADDRESS PATH DROPPED EVERY OFFICE DESCRIPTION ON THE FLOOR. The mapper
    -- has always read row.office_description, and this select never produced it, so the field
    -- was a hard-coded '' for every address and coordinate lookup — 605 offices that carry real
    -- description text, and the ?q= list and detail paths show it (essentialsService.ts selects
    -- COALESCE(NULLIF(o.description,''), pd_specific.description, pd_generic.description, '')).
    -- Found by writing a sentence onto a seat in CC_0299, probing the live endpoint, and getting
    -- "" back: THE DATA WAS CORRECT AND THE READ PATH WAS NOT.
    -- ⚠ Deliberately NOT the full COALESCE the other paths use. Adding the position_descriptions
    -- fallback here would give a generic blurb to every one of ~10.6k held rows at once, which is
    -- a product change, not a bug fix. This surfaces only text somebody wrote about THIS office.
    o.description AS office_description,
    o.voting_powers, o.representation_note,
    o.is_appointed_position, o.is_vacant, o.vacant_since,
    p.is_appointed, o.faces_retention_vote,
    d.district_type, d.label AS district_label, d.district_id, d.geo_id, d.mtfcc,
    ch.name AS chamber_name, ch.name_formal AS chamber_name_formal, ch.election_frequency,
    ch.policy_engagement_level,
    g.name AS government_name,
    g.type AS government_type,
    COALESCE(gvb.display_name, '') AS government_body_name,
    COALESCE(gvb.website_url, '') AS government_body_url,
    COALESCE(ch.website_url, '') AS chamber_url,
    upcoming.next_primary_date, upcoming.next_general_date
`;

/** offices -> current holder -> chamber/government joins, shared by every
 *  district query. Expects essentials.districts aliased `d`. */
export const DISTRICT_JOINS = `
    JOIN essentials.offices o ON o.district_id = d.id
    -- ADR 0002: occupant resolved at QUERY TIME via essentials.office_current_holder, so a term
    -- with a future term_start takes effect on its own date with nothing scheduled. Exactly one
    -- row per office — office_terms' exclusion constraint makes two concurrent occupants
    -- impossible — so this cannot fan the result set out.
    -- Phase 5 dropped offices.politician_id, so office_terms is now the ONLY source of occupancy.
    -- That also closed the old dual-read gap where a term ending with no successor kept reporting
    -- the expired holder; such a seat now correctly reads as vacant.
    LEFT JOIN essentials.office_current_holder och ON och.office_id = o.id
    LEFT JOIN essentials.politicians p ON p.id = och.politician_id
    -- CC_0341: the successor who has not taken office yet. LEFT JOIN, and it must stay one —
    -- almost no office has a successor waiting, so an inner join would empty every address
    -- result. One row per office, so no fan-out, and no condition on it may constrain the match.
    LEFT JOIN essentials.office_next_term ont ON ont.office_id = o.id
    LEFT JOIN essentials.politicians inc ON inc.id = ont.politician_id
    -- CC_0458: the election result, for seats with no dated term. Both of these are LEFT JOINs
    -- and must stay LEFT JOINs — 1,334 offices of 11,155 have a pending winner, so an inner join
    -- would empty almost every address result, which is the same hazard the office_next_term
    -- join above carries.
    -- 🔴 NEITHER MAY FAN THE RESULT SET OUT. office_pending_winner is exactly one row per office
    -- (DISTINCT ON (o.id) inside the view) and district_seat_group is exactly one row per
    -- (district_id, chamber_id), both gated at zero in CC_0458's post-verify. The DISTINCT ON
    -- below must remain the thing that GUARANTEES one row per office, never a thing papering
    -- over a duplicate these joins introduced.
    -- 🔴 IS NOT DISTINCT FROM, never a plain equality. A seat whose chamber_id is NULL never
    -- matches an = comparison, so equality silently drops the group for those rows and the body
    -- reads to a voter as having nothing coming.
    LEFT JOIN essentials.office_pending_winner opw ON opw.office_id = o.id
    LEFT JOIN essentials.district_seat_group dsg
      ON dsg.district_id = o.district_id
      AND dsg.chamber_id IS NOT DISTINCT FROM o.chamber_id
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id
    LEFT JOIN essentials.government_bodies gvb
      ON gvb.state = d.state
      AND gvb.geo_id = d.geo_id
      AND gvb.body_key = COALESCE(NULLIF(ch.name_formal, ''), ch.name, '')
    ${UPCOMING_ELECTIONS_LATERAL}
`;

/**
 * geofence_boundaries -> districts join, with the MTFCC-to-district_type mapping
 * that prevents cross-layer matching (SLDU vs SLDL, county vs legislative).
 *
 * KEEP IN STEP WITH MTFCC_DISTRICT_TYPE_GUARD in src/lib/geoIdGuard.ts.
 */
// 🔴 The X-layer arms below are copied by connect.local_districts_at_point (CA_0530, CA_0532), the signed-in
// member page's location lookup. Change an X arm here and the member page stops showing what address search shows:
// change that function in the same PR (CA_0532's gate 2 is the parity check to copy).
export const GEOFENCE_DISTRICT_JOIN = `
    FROM essentials.geofence_boundaries gb
    JOIN essentials.districts d ON d.geo_id = gb.geo_id
      AND (
        -- MTFCC-to-district_type mapping prevents cross-matching (e.g., SLDU vs SLDL)
        (gb.mtfcc = 'G5210' AND d.district_type = 'STATE_UPPER')
        OR (gb.mtfcc = 'G5220' AND d.district_type = 'STATE_LOWER')
        -- DC ONLY: TIGER files DC's 8 wards as the SLDL layer (G5220, geo_id 11001..11008) because
        -- the DC Council IS DC's legislature. Its ward seats are typed CITY_COUNCIL and the SBOE's
        -- STATE_BOARD_EDUCATION (migration 1852 reclassified DC's board from SCHOOL_BOARD), so
        -- without this all 16 stay unreachable by address (migrations 1485, 1852).
        -- SCOPED TO DC deliberately — unscoped, another state's state-house geofence could match a
        -- same-geo_id council district and surface the wrong officials.
        -- Keep in step with MTFCC_DISTRICT_TYPE_GUARD in src/lib/geoIdGuard.ts.
        OR (gb.mtfcc = 'G5220' AND lower(d.state) = 'dc' AND d.district_type IN ('CITY_COUNCIL','STATE_BOARD_EDUCATION'))
        OR (gb.mtfcc = 'G5200' AND d.district_type = 'NATIONAL_LOWER')
        OR (gb.mtfcc = 'G4020' AND d.district_type IN ('COUNTY', 'JUDICIAL'))
        -- PR ONLY: a municipio IS both the county-equivalent and the municipality. TIGER files all
        -- 78 in the county layer (G4020), but their executive is an alcalde, so they are typed
        -- LOCAL_EXEC like every other mayor (migration 1728). SCOPED TO PR deliberately — G4020
        -- geo_ids are state-FIPS-prefixed, so 72xxx belongs to Puerto Rico alone.
        -- Keep in step with MTFCC_DISTRICT_TYPE_GUARD in src/lib/geoIdGuard.ts.
        OR (gb.mtfcc = 'G4020' AND lower(d.state) = 'pr' AND d.district_type = 'LOCAL_EXEC')
        OR (gb.mtfcc = 'G4040' AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
        -- MS ONLY: Mississippi's county subdivisions ARE the county's supervisor districts (Miss. Const.
        -- art. 6 s 170; all 82 counties have exactly five, CC_0322), so the supervisor, constable, election
        -- commissioner and justice court judge elected on one are COUNTY seats (CA_0548, Hinds County).
        -- SCOPED TO MS deliberately, as DC and PR are above: elsewhere a county subdivision is a town or
        -- township, and no other state's G4040 should match a COUNTY row by accident.
        -- Keep in step with MTFCC_DISTRICT_TYPE_GUARD in src/lib/geoIdGuard.ts and with
        -- connect.local_districts_at_point (CA_0547).
        OR (gb.mtfcc = 'G4040' AND lower(d.state) = 'ms' AND d.district_type = 'COUNTY')
        OR (gb.mtfcc IN ('G4110', 'G4120') AND d.district_type IN ('LOCAL', 'LOCAL_EXEC'))
        OR (gb.mtfcc IN ('G5400', 'G5410', 'G5420') AND d.district_type = 'SCHOOL')
        OR (gb.mtfcc = 'X0001' AND d.district_type IN ('LOCAL', 'COUNTY'))
        OR (gb.mtfcc = 'X0002' AND d.district_type = 'SCHOOL')
        OR (gb.mtfcc = 'X0003' AND d.district_type = 'STATE_BOARD_EDUCATION')
        -- X0004 (tribal) does NOT join to districts in v1; surfaced via tribal_land response field
        -- X0029: appellate districts whose geometry is a union of whole counties and so has no TIGER
        -- layer of its own — Indiana Court of Appeals Districts 1-3 (migration 1832) and California's
        -- Second Appellate District (migration CA_0189). EXPLICIT here
        -- and in MTFCC_DISTRICT_TYPE_GUARD; the two must stay in step, and the X catch-all in
        -- geoIdGuard.ts does NOT admit JUDICIAL, so relying on a catch-all would leave these
        -- reachable through this join but UNREACHABLE to check-address-reachability.mjs.
        OR (gb.mtfcc = 'X0029' AND d.district_type = 'JUDICIAL')
        -- X-CA-SBOE: California Board of Equalization districts (2021 CRC map, migration CA_0205).
        -- EXPLICIT, and kept in step with MTFCC_DISTRICT_TYPE_GUARD, whose X catch-all does not
        -- admit STATE_BOARD.
        OR (gb.mtfcc = 'X-CA-SBOE' AND d.district_type = 'STATE_BOARD')
        -- X-ST-BOARD: elected state-level boards that are NOT boards of education and whose
        -- districts have no TIGER layer of their own — the University of Colorado Board of
        -- Regents, whose eight districts ARE the congressional districts and are loaded as copies
        -- of the G5200 polygons (CC_0366). EXPLICIT for the same reason X-CA-SBOE is: the X
        -- catch-all below admits only LOCAL, COUNTY and JUDICIAL, so without this line the seats
        -- join nothing and are unreachable by address. Kept in step with
        -- MTFCC_DISTRICT_TYPE_GUARD in geoIdGuard.ts, which check-address-reachability.mjs reads.
        OR (gb.mtfcc = 'X-ST-BOARD' AND d.district_type = 'STATE_BOARD')
        OR (gb.mtfcc LIKE 'X%' AND gb.mtfcc NOT IN ('X0001','X0002','X0003','X0004') AND d.district_type IN ('LOCAL', 'COUNTY', 'JUDICIAL'))
        -- Fallback: if MTFCC not in known set, match any district type for this geo_id.
        -- G5200V26 (2026-vintage congressional boundaries) intentionally excluded: reps feed
        -- stays on G5200; only the elections opt-in join (electionService.ts) may reach V26.
        -- G6350 (ZCTA / ZIP polygons) excluded too: a ZIP has no districts of its own and its
        -- bare 5-digit geo_id can collide with a district geo_id. ZIPs resolve by AREA OVERLAP.
        OR (gb.mtfcc NOT IN (${FALLBACK_EXCLUDED_MTFCC_SQL_LIST})
            AND gb.mtfcc NOT LIKE 'X%')
      )
`;

/** Excludes challenger/placeholder rows unless a caller opts in. */
export const INCUMBENTS_ONLY_CLAUSE =
  "AND COALESCE(o.title, '') NOT ILIKE 'Candidate for%'";

/**
 * buildDistrictQuery — the ONE geofence->districts->officials query, parameterized
 * on its spatial predicate.
 *
 * The point path (ST_Covers against a coordinate) and the area path (overlap
 * against a ZCTA polygon) differ ONLY in that predicate and in a couple of extra
 * select columns. Everything structural — the column list, the MTFCC mapping, the
 * occupancy joins, the active/vacant rule — is shared, so the two cannot drift.
 *
 * `spatialPredicate`, `extraSelect`, `withPrefix` and `orderByTail` are composed
 * by callers from trusted, code-authored SQL ONLY — never from request input. All
 * user-supplied values arrive as $n bind parameters.
 */
export function buildDistrictQuery(opts: {
  withPrefix?: string;
  extraSelect?: string;
  spatialPredicate: string;
  orderByTail?: string;
  includeChallengers?: boolean;
}): string {
  const {
    withPrefix = '',
    extraSelect = '',
    spatialPredicate,
    orderByTail = '',
    includeChallengers = false,
  } = opts;
  return `
    ${withPrefix}
    SELECT ${DISTRICT_SELECT_FIELDS}
           ${extraSelect}
    ${GEOFENCE_DISTRICT_JOIN}
    ${DISTRICT_JOINS}
    WHERE ${spatialPredicate}
    AND (p.is_active = true OR o.is_vacant = true)
    ${includeChallengers ? '' : INCUMBENTS_ONLY_CLAUSE}
    ORDER BY ${OFFICE_DEDUP_KEY}${orderByTail}
  `;
}

/**
 * buildStatewideQuery — officials elected by a whole state (President/VP,
 * Senators, Governor and other state executives, state supreme/appellate courts).
 *
 * $1 = state abbreviation. Not geofenced: a statewide seat has no polygon of its
 * own, so it is admitted by district_type + state instead.
 */
export function buildStatewideQuery(): string {
  return `
    SELECT ${DISTRICT_SELECT_FIELDS}
    FROM essentials.districts d
    ${DISTRICT_JOINS}
    WHERE (
      d.district_type IN ('NATIONAL_UPPER', 'NATIONAL_EXEC', 'STATE_EXEC', 'NATIONAL_JUDICIAL', 'JUDICIAL')
      -- DC's CITYWIDE seats: Mayor, Attorney General, Council Chairman, the 4 at-large Council
      -- members (all on geo_id 'dc-council-at-large') and the at-large SBOE member. They are
      -- elected by the whole city, exactly like a Governor or state AG, but DC has no STATE_EXEC
      -- district so nothing here admitted them and they were unreachable by address.
      --
      -- KEYED ON THE AT-LARGE geo_ids, NOT on district_type, and that is load-bearing: DC's 8 WARD
      -- seats are also district_type CITY_COUNCIL, so admitting the type would return all eight
      -- ward councilmembers for EVERY DC address — the ward seats already resolve correctly and
      -- individually through the geofence join (migration 1485).
      -- Nor can this key on ocd_id: the at-large SBOE member shares
      -- state:dc/school_district:district_of_columbia with the 8 SBOE ward seats.
      OR (lower(d.state) = 'dc' AND d.geo_id IN ('dc-council-at-large', 'dc-sboe-at-large'))
    )
    AND (d.state = $1 OR d.district_type IN ('NATIONAL_EXEC', 'NATIONAL_JUDICIAL'))
    AND (p.is_active = true OR o.is_vacant = true)
    ${INCUMBENTS_ONLY_CLAUSE}
    -- JUDICIAL: a court belongs here only if it is elected by the WHOLE state. The test is whether
    -- the court has geography of its own, NOT how long its geo_id happens to be.
    --
    -- This was a geo_id-LENGTH test — "county courts carry a 5-digit FIPS, everything else is
    -- statewide". That misread every Indiana Court of Appeals district: judges of Districts 1, 2 and 3
    -- stand for retention before THEIR DISTRICT'S voters only, but their geo_ids are 7 characters, so
    -- the length rule returned all of them for every Indiana address — a District 1 judge shown to a
    -- District 3 voter. Only Districts 4 and 5 (at large, one judge from each of the first three) and
    -- the Supreme Court genuinely retain statewide.
    --
    -- The honest test: a JUDICIAL district is statewide iff it has no geofence below the state
    -- outline. G4000 is excluded from the EXISTS because a statewide seat legitimately resolves
    -- against its state outline; any OTHER layer means the court has its own polygon and must be
    -- matched spatially instead (migration 1832 gave Indiana's Districts 1-3 X0029 polygons).
    --
    -- ⚠ d.geo_id IS NOT NULL is load-bearing. ~504 California JUDICIAL rows carried a NULL geo_id;
    -- under the old rule LENGTH(NULL) != 5 is NULL, so they were excluded. Without this clause the
    -- NOT EXISTS would be vacuously TRUE and all 504 would surface on every California address.
    -- Measured against prod: with it, this rule admits exactly the same rows as the old one
    -- (CA 0, IN 16, WI 1); without it, CA jumps 0 -> 504.
    -- CA_0189 (2026-09-23) linked the held seats (Supreme Court '06', LA Superior Court '06037',
    -- 2nd Appellate District X0029); 81 stale per-judge slots still carry NULL and still rely on this.
    --
    -- Keep in step with STATEWIDE_RESOLVED in scripts/check-address-reachability.mjs.
    AND (
      d.district_type != 'JUDICIAL'
      OR (d.geo_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries gsw
                           WHERE gsw.geo_id = d.geo_id AND gsw.mtfcc <> 'G4000'))
    )
    ORDER BY ${OFFICE_DEDUP_KEY}
  `;
}
