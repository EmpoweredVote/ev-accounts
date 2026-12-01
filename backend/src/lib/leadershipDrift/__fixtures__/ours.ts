/**
 * Production's 27 current federal rows on 2026-11-29 (CA_0443 + CA_0444), as OUR_FULL_ROWS_SQL reads them.
 * Ids and politician ids are stand-ins; titles, holders, bioguide ids, role kinds, public titles and sources are real.
 */
import type { OurFullRow } from '../plan.js';
import { fillTitle, wordTitle } from '../titling.js';

const RAW: Array<[string, string, string, string, string]> = [
  ['house', 'Assistant House Minority Leader', 'N000191', 'Joe Neguse', 'congress-legislators | CA_0444'],
  ['house', 'House Democratic Caucus Chair', 'A000371', 'Pete Aguilar', 'congress-legislators'],
  ['house', 'House Democratic Caucus Vice Chair', 'L000582', 'Ted W. Lieu', 'congress-legislators'],
  ['house', 'House Majority Leader', 'S001176', 'Steve Scalise', 'congress-legislators | CA_0444'],
  ['house', 'House Majority Whip', 'E000294', 'Tom Emmer', 'congress-legislators | CA_0444'],
  ['house', 'House Minority Leader', 'J000294', 'Hakeem S. Jeffries', 'congress-legislators | CA_0444'],
  ['house', 'House Minority Whip', 'C001101', 'Katherine Clark', 'congress-legislators | CA_0444'],
  ['house', 'House Republican Conference Chair', 'M001136', 'Lisa C. McClain', 'congress-legislators | CA_0444'],
  ['house', 'House Republican Policy Committee Chair', 'O000019', 'Jay Obernolte', 'house.gov/leadership + clerk.house.gov | CA_0444'],
  ['house', 'Speaker of the House', 'J000299', 'Mike Johnson', 'congress-legislators | CA_0444'],
  ['senate', 'President Pro Tempore of the Senate', 'G000386', 'Chuck Grassley', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Conference Deputy Secretary', 'S001194', 'Brian Schatz', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Conference Deputy Secretary', 'M001169', 'Christopher Murphy', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Conference Secretary', 'B001230', 'Tammy Baldwin', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Conference Vice Chair', 'W000817', 'Elizabeth Warren', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Conference Vice Chair', 'W000805', 'Mark Warner', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Outreach Chair', 'S000033', 'Bernie Sanders', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Outreach Vice Chair', 'C001113', 'Catherine Cortez Masto', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Steering Committee Chair', 'K000367', 'Amy Klobuchar', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Democratic Strategic Communications Committee Chair', 'B001288', 'Cory Booker', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Majority Leader', 'T000250', 'John Thune', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Majority Whip', 'B001261', 'John Barrasso', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Minority Leader', 'S000148', 'Chuck Schumer', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Minority Whip', 'D000563', 'Richard Durbin', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Republican Conference Chair', 'C001095', 'Tom Cotton', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Republican Conference Vice Chair', 'L000575', 'James Lankford', 'congress-legislators | CA_0444'],
  ['senate', 'Senate Republican Policy Committee Chair', 'C001047', 'Shelley Moore Capito', 'congress-legislators | CA_0444'],
];

export const OURS_FULL: OurFullRow[] = RAW.map(([chamber, title, bioguide, fullName, source], i) => {
  const w = wordTitle(title);
  if ('held' in w) throw new Error(`fixture title not worded: ${title}`);
  return {
    id: `row-${i}`,
    politicianId: `pol-${bioguide}`,
    chamber: chamber as 'house' | 'senate',
    title,
    roleKind: w.roleKind,
    publicTitle: w.template ? fillTitle(w.template, bioguide === 'S000033' ? 'Independent' : 'Democrat') : null,
    source,
    startDate: new Date(title.includes('Policy Committee Chair') && chamber === 'house' ? '2026-04-15T00:00:00Z' : '2025-01-03T00:00:00Z'),
    bioguide,
    fullName,
  };
});
