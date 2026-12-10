/**
 * officeDescriptionQuery — the ONE place `office_description` is SELECTed for the paths that
 * serve an office's own words about itself.
 *
 * 🔴 WHY THIS MODULE EXISTS. This field has now been dropped on the floor three separate times,
 * in three different lanes, each time silently:
 *
 *   1. CC_0299 wrote a sentence onto a seat and probed the live endpoint, and got "" back. The
 *      mapper had always read `row.office_description`; the ADDRESS select never produced it, so
 *      605 offices carrying real description text showed none of it to anybody searching by
 *      address. Fixed inline in districtQueries.ts.
 *   2. `getRepresentativesByJurisdiction` and `getLocalOfficialsByUserId` select the very same
 *      DISTRICT_SELECT_FIELDS — so the column was IN the row — and both mappers then assigned the
 *      literal `''` over it. The SQL was right and the mapper threw the answer away.
 *   3. Every browse path (by-area, by-government-list, statewide, federal) had neither: no select
 *      and a hard-coded `''` in all three mappers.
 *
 * Measured on the live API 2026-12-10, minutes after CC_0605 applied: LA City Council District 4
 * returned its full 151-character description through a coordinate lookup and `''` for the SAME
 * office through `/essentials/browse/by-area`. A resident who reached the vacant seat by address
 * was told why it was empty; one who browsed to it was not. Same family as CC_0341's successor
 * fields — THE DATA WAS CORRECT AND THE READ PATH WAS NOT, for the third time.
 *
 * ⚠ THE RULE IS `o.description` ALONE, AND THAT IS A DECISION, NOT AN OVERSIGHT. The ?q= list and
 * detail reads in essentialsService.ts use
 *   COALESCE(NULLIF(o.description,''), pd_specific.description, pd_generic.description, '')
 * so a seat with nothing written about it still gets a generic blurb from position_descriptions.
 * districtQueries.ts deliberately refused that fallback: it would hand a generic blurb to every
 * one of ~10.6k held rows at once, which is a product change and not a bug fix. The browse lane
 * is supposed to agree with the ADDRESS lane — a reader must not get a different answer for
 * navigating differently — so it takes the same narrow rule. Only text somebody wrote about THIS
 * office surfaces here.
 *
 * 🔑 NO JOIN FRAGMENT IS EXPORTED, and that is the point: this needs nothing but the
 * `essentials.offices` row the query already has. Any read path with `o` in scope can interpolate
 * it, and a path that cannot must leave the field `''` deliberately rather than hope.
 *
 * The fragment expects `essentials.offices` aliased `o`. It introduces no aliases of its own.
 */

/**
 * The office's own description, exactly as every mapper reads it (`row.office_description`).
 *
 * Interpolate at column 0 and follow it with a comma:
 *   `${OFFICE_DESCRIPTION_SELECT_SQL},`
 */
export const OFFICE_DESCRIPTION_SELECT_SQL = `    -- 🔴 The office's OWN description. NOT the position_descriptions fallback the ?q= list and
    -- detail paths use — see officeDescriptionQuery.ts for why that difference is deliberate.
    o.description AS office_description`;
