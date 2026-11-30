import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { OURS_FULL } from './__fixtures__/ours.js';
import { decidePeople, planChanges, type PersonRecord } from './plan.js';
import { compare, readClerkPage, readCongressLegislators, readHousePage, readSenatePage, type Holder, type SourceReading } from './rules.js';

const fx = (f: string) => readFileSync(new URL(`./__fixtures__/${f}`, import.meta.url), 'utf8');
const SENATE = fx('senate-2026-11-29.html');
const HOUSE = fx('house-2026-11-29.html');
const CLERK = fx('clerk-2026-11-29.html');
const YAML = fx('legislators-current-2026-11-29.yaml');

const NOV = new Date('2026-11-30T13:30:00Z');
const JAN_ODD = new Date('2027-01-11T13:30:00Z');

const readAll = (): SourceReading[] => [
  readCongressLegislators(YAML),
  readSenatePage(SENATE),
  readHousePage(HOUSE),
  readClerkPage(CLERK),
];

/** Replace who a source names for one role (all of that role's entries become this one holder). */
function setHolder(rs: SourceReading[], source: string, title: string, holder: Holder, start?: string): SourceReading[] {
  return rs.map((s) => {
    if (s.source !== source) return s;
    const keep = s.roles.filter((r) => r.title !== title);
    const proto = s.roles.find((r) => r.title === title);
    const chamber = proto?.chamber ?? (title.startsWith('Senate') || title.includes('Senate') ? 'senate' : 'house');
    return { ...s, roles: [...keep, { chamber, title, holder, label: proto?.label ?? title, ...(start ? { start } : {}) }] };
  });
}
const dropRole = (rs: SourceReading[], source: string, title: string) =>
  rs.map((s) => (s.source === source ? { ...s, roles: s.roles.filter((r) => r.title !== title) } : s));

const PAT_A: Holder = { bioguide: 'X000001', name: 'Pat Example', alt: ['Pat Example'], party: 'Republican' };
const PAT_SENATE: Holder = { bioguide: 'X000001', name: 'Pat Example', alt: [] };
const PAT_HOUSE: Holder = { bioguide: null, name: 'Pat Example', alt: [] };

/** Senate Majority Whip passes from Barrasso to Pat Example in BOTH congress-legislators and senate.gov. */
const whipAgreed = () =>
  setHolder(setHolder(readAll(), 'congress-legislators', 'Senate Majority Whip', PAT_A, '2026-11-20'), 'senate.gov', 'Senate Majority Whip', PAT_SENATE);

const people = (over: Partial<PersonRecord['matches'][number]> = {}, n = 1): Map<string, PersonRecord> =>
  new Map([
    ['X000001', {
      bioguide: 'X000001',
      matches: Array.from({ length: n }, (_, i) => ({ id: `pol-new-${i}`, fullName: 'Pat Example', seatedHouse: true, seatedSenate: true, ...over })),
    }],
  ]);

describe('the real data of 2026-11-29', () => {
  it('plans nothing: ours already matches, and the Hern disagreement is not a write', () => {
    const p = planChanges(OURS_FULL, readAll(), NOV);
    expect(p.stop).toBeUndefined();
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([]); // ours matches the official pages on the Hern role, so nothing is held either
  });
});

describe('a change both sources agree on', () => {
  it('ends the old row and inserts the new one, dated from the source', () => {
    const p = planChanges(OURS_FULL, whipAgreed(), NOV);
    expect(p.stop).toBeUndefined();
    expect(p.holds).toEqual([]);
    expect(p.changes).toHaveLength(1);
    const c = p.changes[0];
    expect(c.title).toBe('Senate Majority Whip');
    expect(c.ends.map((e) => [e.row.fullName, e.endDate])).toEqual([['John Barrasso', '2026-11-20']]);
    expect(c.inserts).toMatchObject([{ holder: { bioguide: 'X000001' }, roleKind: 'chamber_office', publicTitle: null, startDate: '2026-11-20' }]);
    expect(c.inserts[0].source).toBe('congress-legislators + senate.gov | leadership-drift 2026-11-30');
    const d = decidePeople(p, people());
    expect(d.holds).toEqual([]);
    expect(d.changes[0].inserts[0].politicianId).toBe('pol-new-0');
  });
});

// Positive controls, one fault each. Each was watched failing with its guard removed (PR description).
describe('rule 1: two sources must agree', () => {
  it('congress-legislators alone names a new holder → nothing written; mailed as a disagreement (the Hern case)', () => {
    const rs = setHolder(readAll(), 'congress-legislators', 'Senate Majority Whip', PAT_A);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    // Ours already matches the official page, so there is nothing to hold; the comparison mails the disagreement.
    expect(p.holds).toEqual([]);
    const c = compare(OURS_FULL, rs);
    expect(c.findings.filter((f) => f.kind === 'sources-disagree').map((f) => f.title)).toEqual(['Senate Majority Whip']);
  });

  it('the sources disagree AND ours matches neither → held', () => {
    let rs = setHolder(readAll(), 'congress-legislators', 'Senate Majority Whip', PAT_A);
    rs = setHolder(rs, 'senate.gov', 'Senate Majority Whip', { bioguide: 'X000002', name: 'Sam Other', alt: [] });
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([{ chamber: 'senate', title: 'Senate Majority Whip', reason: expect.stringMatching(/^the sources disagree/) }]);
  });

  it('the official page alone names a new holder → held, nothing written', () => {
    const rs = setHolder(readAll(), 'senate.gov', 'Senate Majority Whip', PAT_SENATE);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds.map((h) => h.title)).toEqual(['Senate Majority Whip']);
  });

  it('clerk.house.gov disagreeing with the other two → held', () => {
    let rs = setHolder(readAll(), 'congress-legislators', 'House Majority Whip', { ...PAT_A });
    rs = setHolder(rs, 'house.gov', 'House Majority Whip', PAT_HOUSE); // clerk still says Emmer
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds.map((h) => h.title)).toEqual(['House Majority Whip']);
  });
});

describe('rule 2: known titles only', () => {
  it('a title CA_0443/CA_0444 never worded → held for a person', () => {
    let rs = setHolder(readAll(), 'congress-legislators', 'Senate Republican Conference Secretary', PAT_A);
    rs = setHolder(rs, 'senate.gov', 'Senate Republican Conference Secretary', PAT_SENATE);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds).toEqual([
      { chamber: 'senate', title: 'Senate Republican Conference Secretary', reason: expect.stringMatching(/not a title CA_0443\/CA_0444 worded/) },
    ]);
  });

  it('a caucus role is worded per holder: an independent gets "their caucus\'s"', () => {
    let rs = setHolder(readAll(), 'congress-legislators', 'Senate Democratic Outreach Vice Chair', { ...PAT_A, party: 'Independent' });
    rs = setHolder(rs, 'senate.gov', 'Senate Democratic Outreach Vice Chair', PAT_SENATE);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes[0].inserts[0].publicTitle).toBe("Vice Chair of their caucus's Senate outreach committee");
  });

  it('a caucus role whose holder\'s party the wording cannot place → held', () => {
    let rs = setHolder(readAll(), 'congress-legislators', 'Senate Republican Conference Chair', { ...PAT_A, party: 'Libertarian' });
    rs = setHolder(rs, 'senate.gov', 'Senate Republican Conference Chair', PAT_SENATE);
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toEqual([]);
    expect(p.holds[0].reason).toMatch(/cannot word the public title/);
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
  it('a source with no verdict stops the run: nothing planned at all', () => {
    const rs = readAll();
    rs[2] = readHousePage('<html><title>Leadership</title><body>Temporarily unavailable</body></html>');
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.stop).toMatch(/no verdict from house\.gov/);
    expect(p.changes).toEqual([]);
  });

  it('more than 3 ends outside a new Congress → stop', () => {
    let rs = readAll();
    for (const t of ['Senate Majority Whip', 'Senate Minority Whip', 'Senate Republican Conference Chair', 'Senate Republican Policy Committee Chair']) {
      rs = dropRole(dropRole(rs, 'congress-legislators', t), 'senate.gov', t);
    }
    const p = planChanges(OURS_FULL, rs, NOV);
    expect(p.changes).toHaveLength(4); // all four agreed by both sources...
    expect(p.stop).toMatch(/would end 4 roles outside a new Congress/); // ...and still not written
  });

  it('the same four ends in January of an odd year are allowed', () => {
    let rs = readAll();
    for (const t of ['Senate Majority Whip', 'Senate Minority Whip', 'Senate Republican Conference Chair', 'Senate Republican Policy Committee Chair']) {
      rs = dropRole(dropRole(rs, 'congress-legislators', t), 'senate.gov', t);
    }
    const p = planChanges(OURS_FULL, rs, JAN_ODD);
    expect(p.stop).toBeUndefined();
    expect(p.changes.flatMap((c) => c.ends.map((e) => e.endDate))).toEqual(Array(4).fill('2027-01-11'));
  });

  it('3 ends outside a new Congress are allowed', () => {
    let rs = readAll();
    for (const t of ['Senate Majority Whip', 'Senate Minority Whip', 'Senate Republican Conference Chair']) {
      rs = dropRole(dropRole(rs, 'congress-legislators', t), 'senate.gov', t);
    }
    expect(planChanges(OURS_FULL, rs, NOV).stop).toBeUndefined();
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
});
