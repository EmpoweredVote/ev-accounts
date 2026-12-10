/**
 * Stage 3b — WHAT THE TITLE SAYS THE PICTURE IS OF.
 *
 * 🔴🔴 READ THIS BEFORE ADDING A TERM. geosearch.ts and rank.ts both say, correctly, that
 * guessing at subject matter throws away the civic photographs this lane exists to find:
 * "rejecting aircraft would be exactly that guess, and it would be wrong for the county
 * whose airfield IS the landmark." That argument still stands and nothing here contradicts
 * it. The distinction this file turns on:
 *
 *   ▶ Those rules would GUESS what a picture shows, from a category or an object name.
 *   ▶ These rules read what the PHOTOGRAPHER WROTE DOWN. "Car Show" in a title is not an
 *     inference about pixels; it is the uploader saying the subject is an event. "Floor
 *     Plan" is the uploader saying it is a drawing.
 *
 * ⚠ AND ONLY ONE OF THE TWO TIERS DELETES ANYTHING. See below.
 *
 * ── Why this file exists ────────────────────────────────────────────────────────────────
 *
 * The operator opened the top-100-by-population batch on 2026-12-09 and asked whether the
 * filters were working, because the options were storefronts and vehicles. They were right,
 * and nothing was broken: the gates are size, licence and author, and the ranking is pure
 * geometry. NOTHING IN THE PIPELINE ASKED WHAT A PHOTOGRAPH WAS OF.
 *
 * That cost nothing for 253 rural and suburban counties and a great deal for metropolitan
 * ones, because the corpus is different. Measured over the shortlists then in the database:
 *
 *   shops, vehicles or building sites, as a share of shortlisted candidates
 *     Indiana, Nebraska, California, Delaware     1.4%   (17 of 1,203)
 *     the first 9 counties of the metro batch    37.8%   (17 of 45)
 *
 * Jefferson County, Colorado had TEN OF ITS TOP TWENTY as classic cars at car shows, all
 * from one photographer documenting the Golden Super Cruise. Not one of that twenty was a
 * landscape or a civic view, in a county holding Red Rocks and the Front Range foothills.
 *
 * ── The two tiers ───────────────────────────────────────────────────────────────────────
 *
 * 🔴 TIER A — `isPlaceSubject` — DELETES. Reserved for things that are not photographs of a
 * place at all: architectural drawings and studio graphics. A county cannot want one of
 * these, so removing them cannot cost it an option it would have taken.
 *
 * 🟢 TIER B — `demotionReason` — DEMOTES, AND NEVER DELETES. An event, a chain store or a
 * building site is a real photograph of a real place; it is just a poor banner. Deleting
 * those would break selectSpread's promise that a county never gets a short page, and it
 * would be wrong for the county whose shopping street IS the civic centre. So they sort
 * last and the operator still sees them when there is nothing else.
 *
 * ── Every term below was tested against the whole corpus ────────────────────────────────
 *
 * 213,188 distinct titles across every stored pool. Two terms were written, measured and
 * then REMOVED for catching real places:
 *
 *   `quadrangle`  caught Scripps College's Jaqua Quadrangle, Marston Quadrangle, Riverside
 *                 City College Quadrangle, Maple Quadrangle at St. Elizabeths. Six college
 *                 quadrangles, zero topographic maps.
 *   `logo`        caught the Holiday Inn Fresno Downtown (a building), Shaw Butte School
 *                 (a school), bus liveries, and Loop 202's road signs. Of 50 matches, two
 *                 were the studio graphics the term was written for.
 *
 * 🔴 A BARE SURNAME IS NOT A TERM. `sanborn` was narrowed to `sanborn fire insurance`
 * because Sanborn Park, Sanborn Road and Gray M. Sanborn Elementary School are all places.
 *
 * ⚠ THESE LISTS ARE NARROW ON PURPOSE AND THEY ARE NOT THE REAL FIX. They catch what has
 * been MET. The general answer is to look at the five rendered frames and ask whether each
 * is a photograph of a place — the same hole the headshot programme has, where nothing we
 * run asks whether the picture contains a face. Until that exists, a term goes in here only
 * with a count behind it.
 */

import { isPlacePhotograph } from './geosearch.js';

/** Why a candidate was pushed to the back of the queue. Null means it was not. */
export type DemotionReason = 'event' | 'retail' | 'site_works';

/**
 * Architectural and engineering drawings, scanned and uploaded as photographs.
 *
 * `Right-of-Way and Track Map, South Manchester Railroad, November, 1932` reached rank 3 of
 * Connecticut's Capitol Planning Region. It is a .jpg, so the existing NOT_A_PHOTOGRAPH
 * rule — which reads the FILE EXTENSION — could not see it.
 *
 * 🔴 `right-of-way and` carries the trailing `and` deliberately. A right-of-way on its own
 * is a real place and is photographed as one.
 */
const DRAWING = /\b(track map|right-of-way and|blueprint|floor ?plans?|site plan|plat map|topographic map|sanborn fire insurance)\b/i;

/**
 * Studio graphics: icon sheets and product renders, geotagged to wherever they were made.
 *
 * `Social Media Mixed Icons - Banner` was rank 4 for Maricopa County, which has 4.7 million
 * residents, and `Google Android Figure - Banner` rank 18.
 *
 * ⚠ Narrow to the point of naming what we have met. That is the honest state of it.
 */
const STUDIO_GRAPHIC = /\b(mixed icons|icon set|android figure|wordmark|infographic|screenshot)\b/i;

/**
 * Museum type specimens and their catalogue plates, geotagged to where the animal was collected.
 *
 * 🔴 FOUND BY LOOKING AT THE SECOND PAGE, WHICH NOTHING HAD EVER DONE. `Pheidole navigans
 * casent0104526 label 1.jpg` — a photograph of the pin label under a dead ant — was option 4
 * of the next page for Polk County, Florida, a county of 725,000 people. It is a real
 * photograph, it carries coordinates, it is large and well licensed, and no rule here could
 * see it: it is not a drawing, not a chain store, not an event.
 *
 * ⚠ MEASURED BEFORE IT WAS WRITTEN, over all 648,678 distinct titles in every stored pool:
 * 16 matches, ALL SIXTEEN museum type specimens (AntWeb CASENT plates, three holotypes), ZERO
 * false positives. Four of the sixteen had already reached a page-2 slot.
 *
 * 🔴 `specimen` ON ITS OWN IS NOT IN HERE AND MUST NOT BE. The corpus holds "Joshua Tree
 * specimen", "the large historic and specimen trees provide shade in the Picnic Grove", and a
 * stock certificate marked Specimen. A specimen tree is a place. A CASENT number is a museum
 * catalogue id and cannot be anything else.
 */
const SPECIMEN_PLATE = /(casent\d{4,}|\bantweb\b|\bholo-?type\b|\bparatype\b)/i;

/**
 * An event, not a place. The photographer named the event in the title.
 *
 * Ten of Jefferson County Colorado's top twenty. Every one of the ten carried an event term,
 * which is why this rule needs no guess about makes, models or years — and must not make
 * one, because `1920 Lincoln Highway` is a road and `Ford County Courthouse` is a building.
 */
const EVENT = /\b(car show|super cruise|cars ?(?:&|and) ?coffee|coffee ?(?:&|and) ?cars|concours|autorama|cruise[- ]in|car meet|auto show)\b/i;

/**
 * Named retail chains, as the subject of the photograph.
 *
 * 🔴 THREE NAMES ARE DELIBERATELY ABSENT, EACH FOR A MEASURED REASON:
 *   `Sears`   — the Sears Tower is Chicago's landmark, and Cook County is the largest
 *               county in this batch. Blocking it would have been the worst single error
 *               available here.
 *   `Target`  — Target Field is a ballpark.
 *   `Subway`  — a subway is public transport.
 * A control test holds all three.
 */
const RETAIL = /\b(wal-?mart|k-?mart|best buy|lord ?(?:&|and) ?taylor|whole foods|costco|walgreens|cvs pharmacy|village inn|dollar general|dollar tree|home depot|trader joe|safeway|kroger|jcpenney|toys ?r ?us|burger king|mcdonald'?s|taco bell|wendy'?s|starbucks|dunkin|chuy'?s|applebee'?s|olive garden|chick-?fil-?a|office depot|petsmart|autozone|hobby lobby)\b/i;

/**
 * A building site or a car park, which is a place mid-change rather than a place.
 *
 * ⚠ THIS ONE DEMOTES RATHER THAN DELETES FOR A VISIBLE REASON: it catches a long run of
 * BART station photographs ("Parking garage at Hayward station"). Those are honest pictures
 * of transit infrastructure. They make poor banners and they are not rubbish, and the
 * difference between those two statements is why Tier B exists.
 */
const SITE_WORKS = /\b(under construction|demolition|being demolished|retaining wall|scaffold(?:ing)?|parking garage|parking structure)\b/i;

/**
 * TIER A. False means the title says this is not a photograph of a place, and it is dropped
 * before the operator ever sees it.
 */
export function isPlaceSubject(title: string): boolean {
  return !DRAWING.test(title) && !STUDIO_GRAPHIC.test(title) && !SPECIMEN_PLATE.test(title);
}

/**
 * TIER B. A reason to sort this candidate behind everything else, or null to leave it alone.
 *
 * 🔴 THE CALLER MUST NOT DROP THESE. rank.ts sorts on the result; nothing filters on it.
 */
export function demotionReason(title: string): DemotionReason | null {
  if (EVENT.test(title)) return 'event';
  if (RETAIL.test(title)) return 'retail';
  if (SITE_WORKS.test(title)) return 'site_works';
  return null;
}

/** Exported for the corpus probe and the tests, so a rule can be counted, not asserted. */
export const SUBJECT_RULES = { DRAWING, STUDIO_GRAPHIC, SPECIMEN_PLATE, EVENT, RETAIL, SITE_WORKS };

/**
 * Tier A, plus the screen the CATEGORY LANE never had.
 *
 * 🔴 MEASURED 2026-12-09, BY A RE-CHOICE THAT SURFACED IT. `isPlacePhotograph` — the rule that
 * drops USDA aerial survey tiles, photographs taken from orbit, and `.svg/.pdf/.tif` — runs
 * INSIDE `geosearchCounty` for the coordinate lane and explicitly for the caption lane. The
 * category walk was never screened by it at all, so a file found by walking Commons categories
 * reached the operator unscreened.
 *
 * It showed up as `4219 South Alton Street in Greenwood Village, Colorado (3 June 2024).tif`
 * arriving in Arapahoe County's new shortlist — a TIFF, which is not a banner and which the
 * extension rule has excluded on the other two lanes since it was written.
 *
 * ⚠ Both halves are needed and neither contains the other: `isPlacePhotograph` reads the file
 * and the publisher, `isPlaceSubject` reads what the uploader said the picture is of.
 */
export function isUsableSubject(title: string): boolean {
  return isPlacePhotograph(title) && isPlaceSubject(title);
}
