import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { OURS_FULL } from './__fixtures__/ours.js';
import { PAGES, readAllFixtures } from './__fixtures__/sources.js';
import { decidePeople, personKey, planChanges, type PersonRecord } from './plan.js';
import { compare, HOUSE_URL, readHousePage, type Holder, type SourceReading } from './rules.js';

const NOV = new Date('2026-11-30T13:30:00Z');
const JAN_ODD = new Date('2027-01-11T13:30:00Z');
const LATE_JAN_ODD = new Date('2027-01-25T13:30:00Z');

const readAll = (): SourceReading[] => readAllFixtures();

/** Replace who a source names for one role (all of that role's entries become this one holder). */
function setHolder(rs: SourceReading[], source: string, title: string, holder: Holder, start?: string): SourceReading[] {
  return rs.map((s) => {
    if (s.source !== source) return s;
    const keep = s.roles.filter((r) => r.title !== title);
    const proto = s.roles.find((r) => r.title === title);
    const chamber = proto?.chamber ?? (title.includes('Senate') ? 'senate' : 'house');
    return { ...s, roles: [...keep, { chamber, title, holder, label: proto?.label ?? title, ...(start ? { start } : {}) }] };
  });
}
const setEverywhere = (rs: SourceReading[], sources: string[], title: string, h: (src: string) => Holder, start?: string) =>
  sources.reduce((acc, src) => setHolder(acc, src, title, h(src), src === 'congress-legislators' ? start : undefined), rs);
const dropRole = (rs: SourceReading[], title: string) => rs.map((s) => ({ ...s, roles: s.roles.filter((r) => r.title !== title) }));

const PAT_A: Holder = { bioguide: 'X000001', name: 'Pat Example', alt: ['Pat Example'], party: 'Republican' };
const PAT_SENATE: Holder = { bioguide: 'X000001', name: 'Pat Example', alt: [] };
const PAT_NAME: Holder = { bioguide: null, name: 'Pat Example', alt: [] };
const pat = (src: string) => (src === 'congress-legislators' ? PAT_A : src === 'senate.gov' ? PAT_SENATE : PAT_NAME);

/** Senate Majority Whip passes from Barrasso to Pat Example in BOTH congress-legislators and senate.gov. */
const whipAgreed = () => setEverywhere(readAll(), ['congress-legislators', 'senate.gov'], 'Senate Majority Whip', pat, '2026-11-20');

const people = (over: Partial<PersonRecord['matches'][number]> = {}, n = 1, key = 'bio:X000001'): Map<string, PersonRecord> =>
  new Map([
    [key, {
      by: key.startsWith('bio:') ? 'bioguide' : 'name',
      matches: Array.from({ length: n }, (_, i) => ({
        id: `pol-new-${i}`, fullName: 'Pat Example', bioguide: 'X000001', seatedHouse: true, seatedSenate: true, ...over,
      })),
    }],
  ]);

describe('the real data of 2026-11-29', () => {
  it('every one of the 15 sources gives a verdict', () => {
    expect(readAll().filter((s) => s.blind).map((s) => `${s.source}: ${s.blind}`)).toEqual([]);
  });
  it('plans nothing: ours already matches, and congress-legislators being stale on Hern is not a write', () => {
    const p = planChanges(OURS_FULL, readAll(), NOV);
    expect(p.stop).toBeUndefined();
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([]);
  });
});

describe('a change one official source and congress-legislators agree on', () => {
  it('ends the old row and inserts the new one, dated from the source', () => {
    const p = planChanges(OURS_FULL, whipAgreed(), NOV);
    expect(p.stop).toBeUndefined();
    expect(p.holds).toEqual([]);
    expect(p.changes).toHaveLength(1);
    const c = p.changes[0];
    expect(c.title).toBe('Senate Majority Whip');
    expect(c.staleNote).toBeUndefined();
    expect(c.ends.map((e) => [e.row.fullName, e.endDate])).toEqual([['John Barrasso', '2026-11-20']]);
    expect(c.inserts).toMatchObject([{ holder: { bioguide: 'X000001' }, roleKind: 'chamber_office', template: null, startDate: '2026-11-20' }]);
    expect(c.inserts[0].source).toBe('senate.gov + congress-legislators | leadership-drift 2026-11-30');
    const d = decidePeople(p, people());
    expect(d.holds).toEqual([]);
    expect(d.changes[0].inserts[0]).toMatchObject({ politicianId: 'pol-new-0', publicTitle: null });
  });
});

// Positive controls, one fault each. Each was watched failing with its guard removed (PR description).
describe('rule 1: settled answers only', () => {
  it('THE HERN CASE: three official sources say Obernolte, congress-legislators and our table say Hern → Obernolte is written, congress-legislators called stale', () => {
    const ours = OURS_FULL.map((r) =>
      r.title === 'House Republican Policy Committee Chair'
        ? { ...r, bioguide: 'H001082', fullName: 'Kevin Hern', source: 'congress-legislators | CA_0444', startDate: new Date('2025-01-03T00:00:00Z') }
        : r,
    );
    const sources = readAll();
    // The fixtures really do say this: three official sources on Obernolte, congress-legislators on Hern.
    expect(compare(ours, sources).rows.find((r) => r.title === 'House Republican Policy Committee Chair')!.settlement.basis)
      .toEqual(['house.gov', 'clerk.house.gov', 'republicanpolicy.house.gov']);
    const p = planChanges(ours, sources, NOV);
    expect(p.holds).toEqual([]);
    expect(p.changes).toHaveLength(1);
    const c = p.changes[0];
    expect(c.ends.map((e) => e.row.fullName)).toEqual(['Kevin Hern']);
    expect(c.inserts).toMatchObject([{
      // No official source prints his bioguide id; congress-legislators' roster links the name to exactly one member.
      holder: { bioguide: 'O000019', name: 'Jay Obernolte' }, idFromOfficial: false, roleKind: 'party_caucus', startDate: '2026-11-30',
      source: 'house.gov + clerk.house.gov + republicanpolicy.house.gov | leadership-drift 2026-11-30',
    }]);
    expect(c.inserts[0].officialNames.sort()).toEqual(['Jay Obernolte', 'Obernolte']);
    expect(c.staleNote).toMatch(/congress-legislators was stale: it lists Kevin Hern \(H001082\); house\.gov, clerk\.house\.gov, republicanpolicy\.house\.gov agree on Jay Obernolte/);

    // Rule 5, then the title worded from his party in congress-legislators.
    expect(personKey(c.inserts[0])).toBe('bio:O000019');
    const d = decidePeople(
      p,
      new Map([['bio:O000019', { by: 'bioguide', matches: [{ id: 'pol-O000019', fullName: 'Jay Obernolte', bioguide: 'O000019', seatedHouse: true, seatedSenate: false }] }]]),
      sources[0].partyByBioguide,
    );
    expect(d.holds).toEqual([]);
    expect(d.changes[0].inserts[0]).toMatchObject({ politicianId: 'pol-O000019', publicTitle: "Chair of their party's House policy committee" });
  });

  it('congress-legislators alone names a new holder → nothing written; mailed as a disagreement', () => {
    const rs = setHolder(readAll(), 'congress-legislators', 'Senate Majority Whip', PAT_A);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([]); // ours already matches the one official source
    expect(compare(OURS_FULL, rs).findings.filter((f) => f.kind === 'sources-disagree').map((f) => f.title)).toEqual(['Senate Majority Whip']);
  });

  it('one official source alone names a new holder → held', () => {
    const rs = setHolder(readAll(), 'senate.gov', 'Senate Majority Whip', PAT_SENATE);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([{ chamber: 'senate', title: 'Senate Majority Whip', reason: expect.stringMatching(/^only one official source names it, and congress-legislators disagrees/) }]);
  });

  it('official sources disagreeing with each other → held, even when congress-legislators sides with one', () => {
    // house.gov and congress-legislators move the House Majority Whip; clerk.house.gov and majoritywhip.gov still say Emmer.
    const rs = setEverywhere(readAll(), ['congress-legislators', 'house.gov'], 'House Majority Whip', pat);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([{ chamber: 'house', title: 'House Majority Whip', reason: expect.stringMatching(/^the official sources disagree/) }]);
  });

  it('two official sources agreeing outrank congress-legislators', () => {
    // house.gov, clerk.house.gov and majoritywhip.gov all move; congress-legislators still says Emmer.
    const rs = setEverywhere(readAll(), ['house.gov', 'clerk.house.gov', 'majoritywhip.gov'], 'House Majority Whip', pat);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.holds).toEqual([]);
    expect(p.changes.map((c) => [c.title, c.staleNote ? 'stale' : ''])).toEqual([['House Majority Whip', 'stale']]);
  });
});

describe('rule 2: known wording only', () => {
  it('a title no pattern words → held for a person', () => {
    const t = 'Senate Republican Steering and Outreach Czar';
    const rs = setEverywhere(readAll(), ['congress-legislators', 'senate.gov'], t, pat);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([{ chamber: 'senate', title: t, reason: expect.stringMatching(/matches no wording pattern/) }]);
  });

  it('a title the patterns word, which CA_0444 never saw, is written', () => {
    const t = 'Senate Republican Conference Secretary';
    const p = planChanges(OURS_FULL, setEverywhere(readAll(), ['congress-legislators', 'senate.gov'], t, pat), NOV);
    expect(p.holds).toEqual([]);
    const d = decidePeople(p, people());
    expect(d.changes[0].inserts[0].publicTitle).toBe("Secretary of their party's Senate caucus");
  });

  it('a caucus role is worded per holder: an independent gets "their caucus\'s"', () => {
    const rs = setEverywhere(
      readAll(), ['congress-legislators', 'senate.gov', 'democrats.senate.gov'], 'Senate Democratic Outreach Vice Chair',
      (src) => (src === 'congress-legislators' ? { ...PAT_A, party: 'Independent' } : pat(src)),
    );
    const d = decidePeople(planChanges(OURS_FULL, rs, NOV), people());
    expect(d.holds).toEqual([]);
    expect(d.changes[0].inserts[0].publicTitle).toBe("Vice Chair of their caucus's Senate outreach committee");
  });

  it('a caucus role whose holder\'s party the wording cannot place → held', () => {
    const rs = setEverywhere(
      readAll(), ['congress-legislators', 'senate.gov', 'republican.senate.gov'], 'Senate Republican Conference Chair',
      (src) => (src === 'congress-legislators' ? { ...PAT_A, party: 'Libertarian' } : pat(src)),
    );
    const d = decidePeople(planChanges(OURS_FULL, rs, NOV), people());
    expect(d.changes).toEqual([]);
    expect(d.holds[0].reason).toMatch(/cannot word the public title/);
  });
});

describe('rule 3: never delete; only rows the job owns', () => {
  it('a row another loader wrote is never ended → held', () => {
    const ours = OURS_FULL.map((r) => (r.title === 'Senate Majority Whip' ? { ...r, source: 'manual fix 2026-10-01' } : r));
    const p = planChanges(ours, whipAgreed(), NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds[0].reason).toMatch(/not written by CA_0443\/CA_0444 or this job/);
  });

  it('the executor holds no DELETE and touches only federal rows', () => {
    const src = readFileSync(new URL('./execute.ts', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(src).not.toMatch(/\bDELETE\b/i);
    expect(src).toMatch(/WHERE id = \$1 AND is_current = true AND chamber IN \('house', 'senate'\)/);
  });
});

describe('rule 4: a blank page is a broken page', () => {
  it('a main source with no verdict stops the run: nothing planned at all', () => {
    const rs = readAll();
    rs[2] = readHousePage('<html><title>Leadership</title><body>Temporarily unavailable</body></html>');
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.stop).toMatch(/no verdict from house\.gov/);
    expect(p.changes).toEqual([]);
  });

  it('a blind office site holds a change to the roles it covers, and only those', () => {
    const rs = readAllFixtures({ 'https://www.speaker.gov/': '<html><title>Access Denied</title></html>' });
    expect(rs.find((s) => s.source === 'speaker.gov')!.blind).toBeTruthy();
    const moved = setEverywhere(rs, ['congress-legislators', 'house.gov', 'clerk.house.gov'], 'Speaker of the House', pat);
    const p = planChanges(OURS_FULL, setEverywhere(moved, ['congress-legislators', 'senate.gov'], 'Senate Majority Whip', pat), NOV);
    expect(p.stop).toBeUndefined();
    expect(p.holds).toEqual([{ chamber: 'house', title: 'Speaker of the House', reason: expect.stringMatching(/^speaker\.gov gave no verdict this run/) }]);
    expect(p.changes.map((c) => c.title)).toEqual(['Senate Majority Whip']);
  });

  const FOUR = ['Senate Majority Whip', 'Senate Minority Whip', 'Senate Republican Conference Chair', 'Senate Republican Policy Committee Chair'];
  it('more than 3 ends outside a new Congress → stop', () => {
    const rs = FOUR.reduce(dropRole, readAll());
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toHaveLength(4); // all four settled...
    expect(p.stop).toMatch(/would end 4 roles outside a new Congress/); // ...and still not written
  });

  it('the same four ends between January 1 and 21 of an odd year are allowed', () => {
    const p = planChanges(OURS_FULL, FOUR.reduce(dropRole, readAll()), JAN_ODD);
    expect(p.stop).toBeUndefined();
    expect(p.changes.flatMap((c) => c.ends.map((e) => e.endDate))).toEqual(Array(4).fill('2027-01-11'));
  });

  it('but not after January 21', () => {
    expect(planChanges(OURS_FULL, FOUR.reduce(dropRole, readAll()), LATE_JAN_ODD).stop).toMatch(/would end 4 roles/);
  });

  it('3 ends outside a new Congress are allowed', () => {
    expect(planChanges(OURS_FULL, FOUR.slice(0, 3).reduce(dropRole, readAll()), NOV).stop).toBeUndefined();
  });
});

describe('rule 5: clean person match', () => {
  const plan = () => planChanges(OURS_FULL, whipAgreed(), NOV);
  it.each([
    ['no politician with that bioguide id', people({}, 0), /resolves to 0 politicians/],
    ['two politicians with that bioguide id', people({}, 2), /resolves to 2 politicians/],
    ['not seated in the Senate', people({ seatedSenate: false }), /holds no current Senate seat/],
    ['a different name on our record', people({ fullName: 'Robin Other' }), /our record is named "Robin Other"/],
  ])('%s → held, and the old holder is not ended', (_, ppl, re) => {
    const d = decidePeople(plan(), ppl);
    expect(d.changes).toEqual([]);
    expect(d.holds).toEqual([{ chamber: 'senate', title: 'Senate Majority Whip', reason: expect.stringMatching(re) }]);
  });

  it('by name (no bioguide id from any source): two seated namesakes → held', () => {
    const rs = setEverywhere(readAll(), ['house.gov', 'clerk.house.gov', 'majoritywhip.gov'], 'House Majority Whip', pat);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(personKey(p.changes[0].inserts[0])).toBe('name:house:Pat Example');
    const d = decidePeople(p, people({}, 2, 'name:house:Pat Example'));
    expect(d.holds[0].reason).toMatch(/name among seated House members resolves to 2 politicians/);
  });
});

describe('the fixtures', () => {
  it('house.gov fixture is the page index.ts fetches', () => expect(PAGES[HOUSE_URL]).toMatch(/Leadership/));
});
