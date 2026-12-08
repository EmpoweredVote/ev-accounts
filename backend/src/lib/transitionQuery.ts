/**
 * transitionQuery — the ONE place the transition columns are SELECTed and JOINed.
 *
 * 🔴 WHY THIS MODULE EXISTS: transitionDisplay.ts already made the MAPPING single-source, and the
 * drift moved one layer down into the SQL. Measured on the live API 2026-12-07, for the SAME
 * politician rows: an address search of 500 W Temple St returned 14 populated
 * `incoming_holder_name`s (Karen Ruth Bass -> Nithya Raman, Gavin Newsom -> Xavier Becerra, Hydee
 * Feldstein Soto -> Marissa Roy and 11 more), and every one of them came back NULL when the
 * identical seats arrived through `browse/by-area`, `browse/by-government-list` or
 * `browse/states/:st/officials`. The browse queries called mapTransitionFields faithfully; they
 * just never joined `office_next_term`, so the mapper had nothing to map. A reader was told who
 * is taking the seat or not depending on which way they had navigated to the same person.
 *
 * ⚠ THE NULL IS NOT DISTINGUISHABLE FROM "NOBODY IS COMING", which is why a path that cannot
 * source these fields must use BLANK_TRANSITION_FIELDS deliberately rather than omit the join and
 * hope. Every read path that has an `o` (essentials.offices) in scope now interpolates both
 * fragments below, and the person-rooted reads are no exception.
 *
 * 🔴 NEITHER JOIN MAY FAN A RESULT SET OUT, and that is a measured claim, not an assumption:
 * `office_next_term` had 2,006 rows over 2,006 distinct office_ids on 2026-12-08 (0 offices with
 * two), and `office_pending_winner` is DISTINCT ON (o.id) inside the view. Both are therefore one
 * row per office, so they are safe on an office-rooted read (DISTINCT ON (o.id)) and equally safe
 * on a person-rooted one (DISTINCT ON (p.id)) — they multiply nothing in either direction.
 *
 * ⚠ `seat_group` is NOT here. A seat group is a fact about a BODY, and a person-rooted read fans
 * out one row per office a person holds, so a group belonging to one of them would be reported for
 * all of them. The district_seat_group join stays inline in districtQueries.ts, which is the only
 * office-rooted read, and every other path leaves seat_group null. See PoliticianFlatRecord.
 *
 * The fragments expect `essentials.offices` aliased `o`. They introduce the aliases `ont`, `inc`
 * and `opw`; a query that already uses those names must rename its own.
 */

/**
 * The seven transition columns, exactly as transitionDisplay.mapTransitionFields reads them.
 *
 * Interpolate at column 0 and follow it with a comma:
 *   `${SEAT_TRANSITION_SELECT_SQL},`
 */
export const SEAT_TRANSITION_SELECT_SQL = `    -- 🔴 CC_0341 TRANSITION FIELDS. They were added to getPoliticiansFlatList only, so for a while
    -- /politicians returned incoming_on = '2027-01-05' for a Los Angeles judge while an LA ADDRESS
    -- returned null for the same person — two endpoints, same seat, contradictory transition
    -- state. the 2026-12-07 measurement found the second half of the same bug: the browse paths had the mapper and
    -- not the join. THE DATA WAS CORRECT AND THE READ PATHS WERE NOT, twice.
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
    opw.winners AS pending_winners`;

/**
 * The three joins those columns need. Interpolate at column 0:
 *   `${SEAT_TRANSITION_JOINS_SQL}`
 */
export const SEAT_TRANSITION_JOINS_SQL = `    -- CC_0341: the successor who has not taken office yet. LEFT JOIN, and it must stay one —
    -- almost no office has a successor waiting (2,006 of 11,155 on 2026-12-08), so an inner join
    -- would empty almost every result. One row per office, so no fan-out, and no condition on it
    -- may constrain the match.
    LEFT JOIN essentials.office_next_term ont ON ont.office_id = o.id
    LEFT JOIN essentials.politicians inc ON inc.id = ont.politician_id
    -- CC_0458: the election result, for seats with no dated term. LEFT for the same reason —
    -- 1,334 offices of 11,155 have a pending winner. One row per office (DISTINCT ON (o.id)
    -- inside the view), so it cannot fan out a read that is already DISTINCT ON anything.
    LEFT JOIN essentials.office_pending_winner opw ON opw.office_id = o.id`;
