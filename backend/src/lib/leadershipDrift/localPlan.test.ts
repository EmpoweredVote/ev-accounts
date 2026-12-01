import { describe, expect, it } from 'vitest';
import { LOCAL_BODIES, type LocalReading } from './localBodies.js';
import { decideLocalPeople, planLocal, type BodyHolder, type LocalRow, type PriorReading } from './localPlan.js';

const TODAY = new Date('2026-12-14T13:30:00Z');

/** Our five local rows as they stand in production on 2026-11-29 (CA_0442). */
const OURS: LocalRow[] = [
  { id: 'r-chair', politicianId: 'p-solis', title: 'Board of Supervisors Chair', source: 'legistar | CA_0442', fullName: 'Hilda L. Solis' },
  { id: 'r-protem', politicianId: 'p-mitchell', title: 'Board of Supervisors Chair Pro Tem', source: 'legistar | CA_0442', fullName: 'Holly J. Mitchell' },
  { id: 'r-pres', politicianId: 'p-asare', title: 'Common Council President', source: 'onboard-scrape | CA_0442', fullName: 'Isak Asare' },
  { id: 'r-vp', politicianId: 'p-zulich', title: 'Common Council Vice President', source: 'onboard-scrape | CA_0442', fullName: 'Sydney Zulich' },
  { id: 'r-parl', politicianId: 'p-daily', title: 'Common Council Parliamentarian', source: 'onboard-scrape | CA_0442', fullName: 'Courtney Daily' },
];
const NOW_LA = { Chair: 'Hilda L. Solis', 'Chair Pro Tem': 'Holly J. Mitchell' };
const ROTATED_LA = { Chair: 'Holly J. Mitchell', 'Chair Pro Tem': 'Kathryn Barger' };
const NOW_BL = { President: 'Isak Nti Asare', 'Vice President': 'Sydney Zulich', Parliamentarian: 'Courtney Daily' };
const NEW_BL = { President: 'Sydney Zulich', 'Vice President': 'Hopi Stosberg', Parliamentarian: 'Courtney Daily' };

const la = (newest: Record<string, string>, older: Record<string, string>): LocalReading => ({
  body: 'la-county-bos', unmapped: [],
  docs: [
    { what: 'agenda for 2026-12-15 (posted 2026-12-08)', url: 'u2', officers: newest, asOf: '2026-12-08' },
    { what: 'agenda for 2026-12-08 (posted 2026-12-01)', url: 'u1', officers: older, asOf: '2026-12-01' },
  ],
});
const bl = (officers: Record<string, string>): LocalReading => ({ body: 'bloomington-council', unmapped: [], docs: [{ what: 'OnBoard roster', url: 'o', officers }] });
const prior = (officers: Record<string, string>): PriorReading => ({ finishedAt: '2026-12-07T13:31:00Z', officers });

const HOLDERS = new Map<'la-county-bos' | 'bloomington-council', BodyHolder[]>([
  ['la-county-bos', [
    { politicianId: 'p-solis', fullName: 'Hilda L. Solis' }, { politicianId: 'p-mitchell', fullName: 'Holly J. Mitchell' },
    { politicianId: 'p-barger', fullName: 'Kathryn Barger' }, { politicianId: 'p-hahn', fullName: 'Janice Hahn' },
    { politicianId: 'p-horvath', fullName: 'Lindsey P. Horvath' },
  ]],
  ['bloomington-council', [
    { politicianId: 'p-asare', fullName: 'Isak Asare' }, { politicianId: 'p-zulich', fullName: 'Sydney Zulich' },
    { politicianId: 'p-daily', fullName: 'Courtney Daily' }, { politicianId: 'p-stosberg', fullName: 'Hopi H Stosberg' },
  ]],
]);

describe('planLocal', () => {
  it('a quiet week: both bodies agree with ours, nothing planned, nothing held', () => {
    const p = planLocal(LOCAL_BODIES, [la(NOW_LA, NOW_LA), bl(NOW_BL)], OURS, { 'bloomington-council': prior(NOW_BL) }, TODAY);
    expect([p.changes, p.holds, p.notes]).toEqual([[], [], []]);
  });

  it('a quiet week needs no prior Bloomington reading (first run after deploy)', () => {
    const p = planLocal(LOCAL_BODIES, [la(NOW_LA, NOW_LA), bl(NOW_BL)], OURS, {}, TODAY);
    expect([p.changes, p.holds]).toEqual([[], []]);
  });

  it('L1: the LA rotation on two agendas in a row ends both old rows and inserts the new officers', () => {
    const p = planLocal(LOCAL_BODIES, [la(ROTATED_LA, ROTATED_LA), bl(NOW_BL)], OURS, {}, TODAY);
    expect(p.holds).toEqual([]);
    expect(p.changes.map((c) => [c.title, c.ends.map((e) => [e.row.id, e.endDate]), c.insert.name, c.insert.startDate])).toEqual([
      ['Board of Supervisors Chair', [['r-chair', '2026-12-01']], 'Holly J. Mitchell', '2026-12-01'],
      ['Board of Supervisors Chair Pro Tem', [['r-protem', '2026-12-01']], 'Kathryn Barger', '2026-12-01'],
    ]);
    expect(p.changes[0].insert.source).toBe('bos.lacounty.gov agendas 2026-12-01, 2026-12-08 | leadership-drift-local 2026-12-14');
  });

  it('L1: the LA rotation on ONE agenda is held, not written', () => {
    const p = planLocal(LOCAL_BODIES, [la(ROTATED_LA, NOW_LA), bl(NOW_BL)], OURS, {}, TODAY);
    expect(p.changes).toEqual([]);
    expect(p.holds.map((h) => h.title)).toEqual(['Board of Supervisors Chair', 'Board of Supervisors Chair Pro Tem']);
    expect(p.holds[0].reason).toMatch(/waiting for a second agenda/);
  });

  it('L1: a Bloomington change seen on two weekly runs is written', () => {
    const p = planLocal(LOCAL_BODIES, [la(NOW_LA, NOW_LA), bl(NEW_BL)], OURS, { 'bloomington-council': prior(NEW_BL) }, TODAY);
    expect(p.holds).toEqual([]);
    expect(p.changes.map((c) => [c.title, c.insert.name, c.insert.startDate])).toEqual([
      ['Common Council President', 'Sydney Zulich', '2026-12-07'],
      ['Common Council Vice President', 'Hopi Stosberg', '2026-12-07'],
    ]);
  });

  it.each([
    ['no earlier run', {}],
    ['an earlier run that read the old officers', { 'bloomington-council': prior(NOW_BL) }],
  ])('L1: a Bloomington change with %s is held', (_w, priors) => {
    const p = planLocal(LOCAL_BODIES, [la(NOW_LA, NOW_LA), bl(NEW_BL)], OURS, priors, TODAY);
    expect(p.changes).toEqual([]);
    expect(p.holds.map((h) => h.title)).toEqual(['Common Council President', 'Common Council Vice President']);
  });

  it('L2: a row from another source is not ended', () => {
    const ours = OURS.map((r) => (r.id === 'r-chair' ? { ...r, source: 'hand edit 2026-12-02' } : r));
    const p = planLocal(LOCAL_BODIES, [la(ROTATED_LA, ROTATED_LA), bl(NOW_BL)], ours, {}, TODAY);
    expect(p.changes.map((c) => c.title)).toEqual(['Board of Supervisors Chair Pro Tem']);
    expect(p.holds[0]).toMatchObject({ title: 'Board of Supervisors Chair', reason: expect.stringMatching(/not this job's to end/) });
  });

  it('L3: a blind source holds every role of its body and nothing else', () => {
    const p = planLocal(LOCAL_BODIES, [{ ...la(NOW_LA, NOW_LA), docs: [], blind: 'HTTP 503' }, bl(NOW_BL)], OURS, {}, TODAY);
    expect(p.holds.map((h) => h.title)).toEqual(['Board of Supervisors Chair', 'Board of Supervisors Chair Pro Tem']);
    expect(p.changes).toEqual([]);
    expect(p.holds.every((h) => /no verdict from the source \(HTTP 503\)/.test(h.reason))).toBe(true);
  });

  it('L3: two current rows for one title are held', () => {
    const ours = [...OURS, { ...OURS[0], id: 'r-chair-2', fullName: 'Janice Hahn', politicianId: 'p-hahn' }];
    const p = planLocal(LOCAL_BODIES, [la(NOW_LA, NOW_LA), bl(NOW_BL)], ours, {}, TODAY);
    expect(p.holds).toEqual([{ body: 'la-county-bos', title: 'Board of Supervisors Chair', reason: expect.stringMatching(/2 current rows/) }]);
  });

  it('a missing row is inserted with nothing ended', () => {
    const p = planLocal(LOCAL_BODIES, [la(NOW_LA, NOW_LA), bl(NOW_BL)], OURS.filter((r) => r.id !== 'r-parl'), { 'bloomington-council': prior(NOW_BL) }, TODAY);
    expect(p.changes.map((c) => [c.title, c.ends.length, c.insert.name])).toEqual([['Common Council Parliamentarian', 0, 'Courtney Daily']]);
  });
});

describe('decideLocalPeople', () => {
  it('L4: resolves each new officer to exactly one seated member', () => {
    const p = planLocal(LOCAL_BODIES, [la(ROTATED_LA, ROTATED_LA), bl(NEW_BL)], OURS, { 'bloomington-council': prior(NEW_BL) }, TODAY);
    const d = decideLocalPeople(p, HOLDERS);
    expect(d.holds).toEqual([]);
    expect(d.changes.map((c) => [c.title, c.politicianId])).toEqual([
      ['Board of Supervisors Chair', 'p-mitchell'], ['Board of Supervisors Chair Pro Tem', 'p-barger'],
      ['Common Council President', 'p-zulich'], ['Common Council Vice President', 'p-stosberg'],
    ]);
  });

  it('L4: a new officer not seated in our data is held', () => {
    const p = planLocal(LOCAL_BODIES, [la({ ...ROTATED_LA, Chair: 'Ana Newcomer' }, { ...ROTATED_LA, Chair: 'Ana Newcomer' }), bl(NOW_BL)], OURS, {}, TODAY);
    const d = decideLocalPeople(p, HOLDERS);
    expect(d.changes.map((c) => c.title)).toEqual(['Board of Supervisors Chair Pro Tem']);
    expect(d.holds[0]).toMatchObject({ title: 'Board of Supervisors Chair', reason: expect.stringMatching(/matches 0 current members/) });
  });

  it('L4: a name matching two seated members is held', () => {
    const holders = new Map(HOLDERS);
    holders.set('la-county-bos', [...HOLDERS.get('la-county-bos')!, { politicianId: 'p-barger-2', fullName: 'Kathryn Barger' }]);
    const p = planLocal(LOCAL_BODIES, [la(ROTATED_LA, ROTATED_LA), bl(NOW_BL)], OURS, {}, TODAY);
    const d = decideLocalPeople(p, holders);
    expect(d.holds.map((h) => h.title)).toEqual(['Board of Supervisors Chair Pro Tem']);
  });

  it('L4: one person resolved for two offices is held on both', () => {
    const p = planLocal(LOCAL_BODIES, [la({ Chair: 'Kathryn Barger', 'Chair Pro Tem': 'Kathryn Barger' }, { Chair: 'Kathryn Barger', 'Chair Pro Tem': 'Kathryn Barger' }), bl(NOW_BL)], OURS, {}, TODAY);
    const d = decideLocalPeople(p, HOLDERS);
    expect(d.changes).toEqual([]);
    expect(d.holds).toHaveLength(2);
  });
});
