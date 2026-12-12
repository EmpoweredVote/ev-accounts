/**
 * The level of a legislative item from legislative_bills.jurisdiction, for topic tagging (candidates.ts
 * jurisdictionLevel and codebook.ts renderBill read it the same way, through this one function).
 *
 * The values the writers store:
 *   - 'federal'                                   federalBillsRefresh.ts
 *   - a state's name in lower case ('indiana')    legiscan/helpers.ts jurisdictionFor, used by LegiScan and Open States
 *   - 'place:<GEOID>' / 'county:<FIPS>'           the local record (cities.json scope), Bloomington and Monroe County
 *   - an OCD division below the state             the local record for a body that is neither a city nor a county
 *     ('ocd-division/country:us/state:in/school_district:monroe_county_community_school_corporation')
 *   - a city slug ending in a state code ('bloomington-in'), older council rows
 *
 * 🔴 Anything else throws. Until 2026-12-12 an unknown key fell through to 'state', so a school board's items would
 * have been tagged as a state legislature's and nothing would have said so. The old pattern also tested for
 * 'ocd-division:' with a colon, which no OCD id has ('ocd-division/country:…'), so it matched nothing.
 * A new kind of key needs a line here and a test, in the PR that first writes it.
 */
import { STATE_NAMES } from '../legiscan/helpers.js';

export type Level = 'federal' | 'state' | 'local';

const STATES = new Set(Object.values(STATE_NAMES).map((n) => n.toLowerCase()));
const LOCAL_KEY = /^(?:place|county):\d+$/;
const OCD_BELOW_STATE = /^ocd-division\/country:us\/(?:state|district|territory):[a-z]{2}\/[a-z_]+:[^/\s]+(?:\/[a-z_]+:[^/\s]+)*$/;
const CITY_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*-[a-z]{2}$/;

/**
 * 'local' for a local key, 'state' for a known state name, 'federal' for 'federal'; throws for anything else.
 * A missing value (null, '') stays 'state', as before: it carries no prefix to judge.
 */
export function levelOfJurisdiction(j: string | null | undefined): Level {
  const s = (j ?? '').trim();
  if (s === '') return 'state';
  if (s === 'federal') return 'federal';
  if (STATES.has(s)) return 'state';
  if (LOCAL_KEY.test(s) || OCD_BELOW_STATE.test(s) || CITY_SLUG.test(s)) return 'local';
  throw new Error(`unknown jurisdiction "${s}": not federal, a state name, place:/county:, an OCD division below a state, or a city slug (recordTopics/jurisdiction.ts)`);
}
