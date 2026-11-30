import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';


import {
  canonicalTitle,
  compare,
  namesMatch,
  readClerkPage,
  readCongressLegislators,
  readHousePage,
  readSenatePage,
  type OurRow,
  type SourceReading,
} from './rules.js';

const fx = (f: string) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8');
const SENATE = fx('senate-2026-11-29.html');
const HOUSE = fx('house-2026-11-29.html');
const CLERK = fx('clerk-2026-11-29.html');
const YAML = fx('legislators-current-2026-11-29.yaml');

/** Production's 27 current federal rows on 2026-11-29 (read with OUR_ROWS_SQL; CA_0444's roster). */
const OURS: OurRow[] = [
  ['house', 'Assistant House Minority Leader', 'N000191', 'Joe Neguse'],
  ['house', 'House Democratic Caucus Chair', 'A000371', 'Pete Aguilar'],
  ['house', 'House Democratic Caucus Vice Chair', 'L000582', 'Ted W. Lieu'],
  ['house', 'House Majority Leader', 'S001176', 'Steve Scalise'],
  ['house', 'House Majority Whip', 'E000294', 'Tom Emmer'],
  ['house', 'House Minority Leader', 'J000294', 'Hakeem S. Jeffries'],
  ['house', 'House Minority Whip', 'C001101', 'Katherine Clark'],
  ['house', 'House Republican Conference Chair', 'M001136', 'Lisa C. McClain'],
  ['house', 'House Republican Policy Committee Chair', 'O000019', 'Jay Obernolte'],
  ['house', 'Speaker of the House', 'J000299', 'Mike Johnson'],
  ['senate', 'President Pro Tempore of the Senate', 'G000386', 'Chuck Grassley'],
  ['senate', 'Senate Democratic Conference Deputy Secretary', 'S001194', 'Brian Schatz'],
  ['senate', 'Senate Democratic Conference Deputy Secretary', 'M001169', 'Christopher Murphy'],
  ['senate', 'Senate Democratic Conference Secretary', 'B001230', 'Tammy Baldwin'],
  ['senate', 'Senate Democratic Conference Vice Chair', 'W000817', 'Elizabeth Warren'],
  ['senate', 'Senate Democratic Conference Vice Chair', 'W000805', 'Mark Warner'],
  ['senate', 'Senate Democratic Outreach Chair', 'S000033', 'Bernie Sanders'],
  ['senate', 'Senate Democratic Outreach Vice Chair', 'C001113', 'Catherine Cortez Masto'],
  ['senate', 'Senate Democratic Steering Committee Chair', 'K000367', 'Amy Klobuchar'],
  ['senate', 'Senate Democratic Strategic Communications Committee Chair', 'B001288', 'Cory Booker'],
  ['senate', 'Senate Majority Leader', 'T000250', 'John Thune'],
  ['senate', 'Senate Majority Whip', 'B001261', 'John Barrasso'],
  ['senate', 'Senate Minority Leader', 'S000148', 'Chuck Schumer'],
  ['senate', 'Senate Minority Whip', 'D000563', 'Richard Durbin'],
  ['senate', 'Senate Republican Conference Chair', 'C001095', 'Tom Cotton'],
  ['senate', 'Senate Republican Conference Vice Chair', 'L000575', 'James Lankford'],
  ['senate', 'Senate Republican Policy Committee Chair', 'C001047', 'Shelley Moore Capito'],
].map(([chamber, title, bioguide, fullName]) => ({ chamber: chamber as 'house' | 'senate', title, bioguide, fullName }));

const readAll = (o: { senate?: string; house?: string; clerk?: string; yaml?: string } = {}): SourceReading[] => [
  readCongressLegislators(o.yaml ?? YAML),
  readSenatePage(o.senate ?? SENATE),
  readHousePage(o.house ?? HOUSE),
  readClerkPage(o.clerk ?? CLERK),
];

describe('readers on the real pages of 2026-11-29', () => {
  it('congress-legislators: 27 current roles, the NRSC chair excluded', () => {
    const r = readCongressLegislators(YAML);
    expect(r.blind).toBeUndefined();
    expect(r.roles).toHaveLength(27);
    expect(r.excluded.map((e) => e.label)).toEqual(['Senate Republican Committee Chair']);
  });

  it('senate.gov: 17 roles with bioguide ids, Vice President ignored, NRSC excluded, committee chairs not read', () => {
    const r = readSenatePage(SENATE);
    expect(r.blind).toBeUndefined();
    expect(r.unmapped).toEqual([]);
    expect(r.roles).toHaveLength(17);
    expect(r.roles.every((x) => /^[A-Z]\d{6}$/.test(x.holder.bioguide ?? ''))).toBe(true);
    expect(r.excluded.map((e) => e.holder.bioguide)).toEqual(['S001184']);
    const byTitle = Object.fromEntries(r.roles.map((x) => [x.title + '|' + x.holder.bioguide, x.label]));
    expect(byTitle['Senate Minority Leader|S000148']).toBe('Democratic Leader Chair of the Conference');
    expect(byTitle['Senate Democratic Outreach Chair|S000033']).toBe('Chair of Outreach');
  });

  it('house.gov: all 10 House roles by name', () => {
    const r = readHousePage(HOUSE);
    expect(r.blind).toBeUndefined();
    expect(r.unmapped).toEqual([]);
    expect(r.roles.map((x) => `${x.title}: ${x.holder.name}`).sort()).toEqual([
      'Assistant House Minority Leader: Joe Neguse',
      'House Democratic Caucus Chair: Pete Aguilar',
      'House Democratic Caucus Vice Chair: Ted Lieu',
      'House Majority Leader: Steve Scalise',
      'House Majority Whip: Tom Emmer',
      'House Minority Leader: Hakeem Jeffries',
      'House Minority Whip: Katherine Clark',
      'House Republican Conference Chair: Lisa McClain',
      'House Republican Policy Committee Chair: Jay Obernolte',
      'Speaker of the House: Mike Johnson',
    ]);
  });

  it('clerk.house.gov: the 9-role Leadership panel (no Assistant Leader), marked partial', () => {
    const r = readClerkPage(CLERK);
    expect(r.blind).toBeUndefined();
    expect(r.complete).toBe(false);
    expect(r.unmapped).toEqual([]);
    expect(r.roles).toHaveLength(9);
    expect(r.roles.some((x) => x.title === 'Assistant House Minority Leader')).toBe(false);
  });
});

describe('the real comparison of 2026-11-29', () => {
  it('reports nothing: every role is settled and ours matches; congress-legislators is stale on Hern only', () => {
    const c = compare(OURS, readAll());
    expect(c.findings).toEqual([]);
    // 27 rows of ours, 25 roles: the Senate Democrats' Vice Chair and Deputy Secretary each have two holders.
    expect(c.rows).toHaveLength(25);
    expect(c.rows.filter((r) => r.verdict === 'stale').map((r) => r.title)).toEqual(['House Republican Policy Committee Chair']);
    expect(c.rows.filter((r) => r.verdict === 'agree')).toHaveLength(24);
    expect(c.staleNotes).toEqual([
      expect.stringMatching(/^House Republican Policy Committee Chair: congress-legislators is stale — it lists Kevin Hern \(H001082\), while house\.gov, clerk\.house\.gov list Jay Obernolte/),
    ]);
  });
});

// Positive controls. Each plants ONE fault and asserts the finding it must produce, naming the role and the kind.
// Each was first watched passing with the fault absent (the test above) and failing with it present.
describe('positive controls', () => {
  it('our table missing a role → kind (2) from every source that lists it', () => {
    const c = compare(OURS.filter((r) => r.title !== 'Senate Majority Whip'), readAll());
    expect(c.findings.length).toBeGreaterThan(0);
    expect(c.findings.every((f) => f.kind === 'source-not-ours' && f.title === 'Senate Majority Whip')).toBe(true);
    expect(c.findings.map((f) => f.text)).toEqual(['Senate Majority Whip: senate.gov, congress-legislators list John Barrasso (B001261); we show nobody.']);
  });

  it('a wrong holder in our table → kinds (1) and (2), named', () => {
    const wrong = OURS.map((r) =>
      r.title === 'House Majority Whip' ? { ...r, bioguide: 'H001082', fullName: 'Kevin Hern' } : r,
    );
    const c = compare(wrong, readAll());
    const kinds = new Set(c.findings.map((f) => f.kind));
    expect(kinds).toEqual(new Set(['ours-not-in-source', 'source-not-ours']));
    expect(c.findings.every((f) => f.title === 'House Majority Whip')).toBe(true);
    // house.gov has names only: it must catch the wrong holder by name, not only by bioguide.
    expect(c.findings.some((f) => /we show Kevin Hern \(H001082\); house\.gov, clerk\.house\.gov, congress-legislators list Tom Emmer/.test(f.text))).toBe(true);
  });

  it('a source page that returns an error body with HTTP 200 → no verdict from it, reported', () => {
    const errorBody = '<html><head><title>Access Denied</title></head><body>Request blocked. Reference #18.a2</body></html>';
    const c = compare(OURS, readAll({ house: errorBody }));
    expect(c.findings[0].kind).toBe('source-unreadable');
    expect(c.findings[0].text).toMatch(/^house\.gov .* gave no verdict: parsed 0 roles/);
    // Without house.gov, the Hern role has one official witness (the clerk) against congress-legislators: not settled.
    expect(c.findings.slice(1).map((f) => [f.kind, f.title])).toEqual([['sources-disagree', 'House Republican Policy Committee Chair']]);
    // And it is not read as "house.gov says nobody holds anything".
    expect(c.findings.some((f) => f.kind === 'ours-not-in-source')).toBe(false);
  });

  it('a senate.gov error page with a leadership-ish title is still caught by its content assertion', () => {
    const r = readSenatePage('<html><head><title>U.S. Senate: Leadership</title></head><body>Service unavailable</body></html>');
    expect(r.blind).toMatch(/does not look like the leadership list/);
  });

  it('two official sources disagreeing → kind (3), not settled', () => {
    // house.gov names someone else as Majority Leader; the clerk still names Scalise.
    const tampered = HOUSE.replace('Rep. Steve Scalise', 'Rep. Jim Jordan');
    expect(tampered).not.toBe(HOUSE); // the tamper applied
    const c = compare(OURS, readAll({ house: tampered }));
    const disagree = c.findings.filter((f) => f.kind === 'sources-disagree');
    expect(disagree.map((f) => f.title)).toEqual(['House Majority Leader']);
    expect(disagree[0].text).toMatch(/the official sources disagree — clerk\.house\.gov: Steve Scalise; house\.gov: Jim Jordan|the official sources disagree — house\.gov: Jim Jordan; clerk\.house\.gov: Steve Scalise/);
  });

  it('one official source against congress-legislators → kind (3), not settled', () => {
    // senate.gov is the only official source for the Senate here; it names someone else as whip.
    const tampered = SENATE.replace('photo/B/B001261.jpg" alt="Barrasso, John"', 'photo/C/C001047.jpg" alt="Capito, Shelley Moore"');
    expect(tampered).not.toBe(SENATE);
    const c = compare(OURS, readAll({ senate: tampered }));
    expect(c.findings.map((f) => [f.kind, f.title])).toEqual([['sources-disagree', 'Senate Majority Whip']]);
    expect(c.findings[0].text).toMatch(/only one official source names it, and congress-legislators disagrees \(John Barrasso \(B001261\)\)/);
  });

  it('the Hern case: our table saying Hern while two official sources say Obernolte → kinds (1) and (2), from the officials', () => {
    const hern = OURS.map((r) =>
      r.title === 'House Republican Policy Committee Chair' ? { ...r, bioguide: 'H001082', fullName: 'Kevin Hern' } : r,
    );
    const c = compare(hern, readAll());
    expect(c.findings.map((f) => f.text)).toEqual([
      'House Republican Policy Committee Chair: we show Kevin Hern (H001082); house.gov, clerk.house.gov list Jay Obernolte.',
      'House Republican Policy Committee Chair: house.gov, clerk.house.gov list Jay Obernolte; we show Kevin Hern (H001082).',
    ]);
  });

  it('a title the check does not know is reported, not dropped', () => {
    const renamed = HOUSE.replace('Republican Policy Committee Chairman', 'Republican Policy Steering Czar');
    const c = compare(OURS, readAll({ house: renamed }));
    expect(c.findings.some((f) => f.kind === 'unmapped-label' && /Policy Steering Czar/.test(f.text))).toBe(true);
  });
});

describe('canonicalTitle', () => {
  it.each([
    ['senate', 'Democratic', 'Democratic Whip', 'Republican', 'Senate Minority Whip'],
    ['senate', 'Democratic', 'Democratic Whip', 'Democratic', 'Senate Majority Whip'],
    ['house', 'Democratic', 'Assistant Democratic Leader', 'Republican', 'Assistant House Minority Leader'],
    ['house', 'Republican', 'Republican Conference Chairman', 'Republican', 'House Republican Conference Chair'],
    ['senate', 'Democratic', 'Deputy Democratic Conference Secretary', null, 'Senate Democratic Conference Deputy Secretary'],
    ['senate', 'Democratic', 'Chair of Steering & Policy Committee', null, 'Senate Democratic Steering Committee Chair'],
    ['senate', 'Republican', 'Vice Chair of the Republican Conference', null, 'Senate Republican Conference Vice Chair'],
  ] as const)('%s %s "%s" (majority %s) → %s', (chamber, party, label, majority, want) => {
    expect(canonicalTitle(chamber, party, label, majority)).toEqual({ title: want });
  });

  it('"Democratic Leader" with no majority known on the page is not guessed', () => {
    expect(canonicalTitle('senate', 'Democratic', 'Democratic Leader', null)).toBeNull();
  });

  it.each(['Republican Senatorial Committee Chair', 'Democratic Congressional Campaign Committee Chair', 'Senate Republican Committee Chair'])(
    '%s is a campaign committee, excluded', (label) => {
      expect(canonicalTitle('senate', 'Republican', label, 'Republican')).toEqual({ excluded: true });
    },
  );
});

describe('namesMatch', () => {
  it.each([
    ['Hakeem S. Jeffries', 'Hakeem Jeffries', true],
    ['Katherine M. Clark', 'Rep. Katherine Clark', true],
    ['Catherine Cortez Masto', 'Catherine Cortez Masto', true],
    ['Steve Scalise', 'Jim Jordan', false],
    ['Mike Johnson', 'Ron Johnson', false],
    // A surname a site printed alone ("Chairman Obernolte") is compared on the surname.
    ['Obernolte', 'Jay Obernolte', true],
    ['Obernolte', 'Kevin Hern', false],
    ['LISA McCLAIN', 'Lisa C. McClain', true],
  ])('%s ~ %s = %s', (a, b, want) => expect(namesMatch(a, b)).toBe(want));
});

