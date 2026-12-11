/**
 * Task ID-8 step 6: the Open States importer keeps the rows name_overrides.json moves, by reading the list
 * `convert.py --override-routes` writes (convert.py's own rules; no second copy here).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { planOpenStatesImport, type PlanOptions } from './billHistory.js';
import { nameOverridesStateSha256 } from './legislatureHistory.js';
import { parseCrosswalk } from './crosswalk.js';
import { peopleSeatedInSession, readOverrideRoutes, routesToUnseated, type OverrideRoutes } from './overrideRoutes.js';

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'mini');
const CROSSWALK = [
  'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
  'WA\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t',
].join('\n');
// A by seat, C a name row only, D and E by seat (the members the overrides name). X has no row.
const MAP_ROWS = [
  { id_value: 'ocd-person/A', pid: 'pol-A', match_method: 'seat' },
  { id_value: 'ocd-person/B', pid: 'pol-B', match_method: 'id_crosswalk' },
  { id_value: 'ocd-person/C', pid: 'pol-C', match_method: 'name' },
  { id_value: 'ocd-person/D', pid: 'pol-D', match_method: 'seat' },
  { id_value: 'ocd-person/E', pid: 'pol-E', match_method: 'seat' },
];
const query: PlanOptions['query'] = async (sql, params) => {
  if (sql.includes('legislative_sessions')) return { rows: [] };
  if (sql.includes('legislative_politician_id_map')) {
    const wanted = new Set(params[1] as string[]);
    return { rows: MAP_ROWS.filter((r) => wanted.has(r.id_value)) };
  }
  throw new Error(`unexpected query: ${sql}`);
};
const plan = async (routes?: OverrideRoutes) => (await planOpenStatesImport({
  state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query, routes,
}))[0];

// p4: "Alpha" with no person id -> D (a label entry). p5: Carter, a name row only -> E (a person entry).
// sp4 / sp2: Xavier, not held, on SB 5002 (primary) and HB 1001 (cosponsor) -> D (a person entry).
const ROUTES: OverrideRoutes = {
  votes: {
    p4: { session: '2019-2020', from: null, to: 'ocd-person/D', by: 'label' },
    p5: { session: '2019-2020', from: 'ocd-person/C', to: 'ocd-person/E', by: 'person' },
  },
  sponsorships: {
    sp4: { session: '2019-2020', from: 'ocd-person/X', to: 'ocd-person/D', by: 'person' },
    sp2: { session: '2019-2020', from: 'ocd-person/X', to: 'ocd-person/D', by: 'person' },
  },
};

describe('the importer applies convert.py --override-routes', () => {
  it('keeps each routed row under the member, and the skip counts fall by exactly those rows', async () => {
    const before = await plan();
    const after = await plan(ROUTES);
    expect(before.counts.votesSkipped).toEqual({ not_held: 1, name_only: 1, two_people: 0, no_person_id: 1 });
    expect(after.counts.votesSkipped).toEqual({ not_held: 1, name_only: 0, two_people: 0, no_person_id: 0 });
    expect(before.counts.sponsorshipsSkipped).toEqual({ not_held: 2, name_only: 0, two_people: 0, no_person_id: 0, organization: 1 });
    expect(after.counts.sponsorshipsSkipped).toEqual({ not_held: 0, name_only: 0, two_people: 0, no_person_id: 0, organization: 1 });
    expect(after.counts.memberVotes).toBe(before.counts.memberVotes + 2);
    expect(after.counts.overrideRoutes).toEqual({ votes: 2, sponsorships: 2 });
    expect(before.counts.overrideRoutes).toEqual({ votes: 0, sponsorships: 0 });
    const v1 = after.votes.filter((v) => v.externalVoteId === 'ocd-vote/v1').map((v) => `${v.politicianId} ${v.position}`).sort();
    expect(v1).toContain('pol-D yea');
    expect(v1).toContain('pol-E absent');
    const sb = after.bills.find((b) => b.externalId === 'ocd-bill/b2')!;
    expect(sb.sponsorId).toBe('pol-D');
    expect(after.bills.find((b) => b.externalId === 'ocd-bill/b1')!.cosponsorIds).toContain('pol-D');
  });

  it('refuses a route whose row the extract ties to another person (a file for another extract)', async () => {
    const bad = { ...ROUTES, votes: { ...ROUTES.votes, p5: { ...ROUTES.votes.p5, from: 'ocd-person/Z' } } };
    await expect(plan(bad)).rejects.toThrow(/p5.*ocd-person\/Z.*ocd-person\/C/);
  });

  it('counts a vote the legislature\'s member list links apart from name_overrides.json (ADR 0010 § 5, 2026-12-07)', async () => {
    const withList: OverrideRoutes = {
      ...ROUTES,
      votes: { ...ROUTES.votes, p4: { session: '2019-2020', from: null, to: 'ocd-person/D', by: 'official_list', rule: 'label' } },
    };
    const after = await plan(withList);
    expect(after.counts.overrideRoutes).toEqual({ votes: 1, sponsorships: 2 });
    expect(after.counts.officialListVotes).toBe(1);
    expect(after.counts.votesSkipped.no_person_id).toBe(0);
    expect(after.votes.filter((v) => v.externalVoteId === 'ocd-vote/v1').map((v) => v.politicianId)).toContain('pol-D');
  });

  it('refuses a route for a planned session whose row the extract does not hold', async () => {
    const bad = { ...ROUTES, votes: { ...ROUTES.votes, gone: { session: '2019-2020', from: null, to: 'ocd-person/D', by: 'label' as const } } };
    await expect(plan(bad)).rejects.toThrow(/gone/);
  });
});

// South Dakota (task 39): the dump marks every sponsor primary; the routes file names the lead the record gives.
// A copy of the fixture where SB 5002 has two primary sponsors: Xavier (routed to D) and Beta.
describe('the importer names the lead sponsor the routes file gives (leads)', () => {
  const twoPrimaries = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leads-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const sp = path.join(dir, 'billsponsorship.tsv');
    fs.writeFileSync(sp, fs.readFileSync(sp, 'utf8').replace('sp5\tBeta\tperson\tf\tcosponsor', 'sp5\tBeta\tperson\tt\tprimary'));
    return dir;
  };
  const planIn = async (dir: string, routes: OverrideRoutes) => (await planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query, routes,
  }))[0];

  it('with several primaries and no lead, no sponsor; with the lead, that member is the sponsor and the rest cosponsors', async () => {
    const dir = twoPrimaries();
    const none = await planIn(dir, ROUTES);
    const sbNone = none.bills.find((b) => b.externalId === 'ocd-bill/b2')!;
    expect(sbNone.sponsorId).toBeNull();
    expect([...sbNone.cosponsorIds].sort()).toEqual(['pol-B', 'pol-D']);
    const led = await planIn(dir, { ...ROUTES, leads: { sp5: { session: '2019-2020', bill: 'SB 5002' } } });
    const sb = led.bills.find((b) => b.externalId === 'ocd-bill/b2')!;
    expect(sb.sponsorId).toBe('pol-B');
    expect(sb.cosponsorIds).toEqual(['pol-D']);
    expect(led.counts.leadsFromRecord).toBe(1);
    expect(led.counts.sponsors).toBe(none.counts.sponsors + 1);
    expect(led.counts.cosponsors).toBe(none.counts.cosponsors - 1);
    // a lead routed to another member by name_overrides.json is that member
    const routedLead = await planIn(dir, { ...ROUTES, leads: { sp4: { session: '2019-2020', bill: 'SB 5002' } } });
    expect(routedLead.bills.find((b) => b.externalId === 'ocd-bill/b2')!.sponsorId).toBe('pol-D');
  });

  it('refuses a lead that is not a primary person row, two leads on one bill, or a lead row the extract does not hold', async () => {
    const dir = twoPrimaries();
    await expect(planIn(dir, { ...ROUTES, leads: { sp2: { session: '2019-2020', bill: 'HB 1001' } } })).rejects.toThrow(/sp2.*primary/);
    await expect(planIn(dir, { ...ROUTES, leads: { sp4: { session: '2019-2020', bill: 'SB 5002' }, sp5: { session: '2019-2020', bill: 'SB 5002' } } }))
      .rejects.toThrow(/two leads|2 leads/);
    await expect(planIn(dir, { ...ROUTES, leads: { gone: { session: '2019-2020', bill: 'SB 5002' } } })).rejects.toThrow(/gone/);
  });

  // North Dakota's 67th (4x ND item 5): the dump marks NO sponsor primary; the routes file names the lead from the API file.
  it('takes a non-primary lead only on a bill whose dump marks no primary person', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leads-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const sp = path.join(dir, 'billsponsorship.tsv');
    fs.writeFileSync(sp, fs.readFileSync(sp, 'utf8').replace('sp4\tXavier\tperson\tt\tprimary', 'sp4\tXavier\tperson\tf\tcosponsor'));
    const none = await planIn(dir, ROUTES);
    expect(none.bills.find((b) => b.externalId === 'ocd-bill/b2')!.sponsorId).toBeNull();
    const led = await planIn(dir, { ...ROUTES, leads: { sp5: { session: '2019-2020', bill: 'SB 5002' } } });
    const sb = led.bills.find((b) => b.externalId === 'ocd-bill/b2')!;
    expect(sb.sponsorId).toBe('pol-B');
    expect(sb.cosponsorIds).toEqual(['pol-D']);
    expect(led.counts.leadsFromRecord).toBe(1);
    // HB 1001 still has its primary (Alpha): a non-primary lead there is refused
    await expect(planIn(dir, { ...ROUTES, leads: { sp2: { session: '2019-2020', bill: 'HB 1001' } } })).rejects.toThrow(/sp2.*primary/);
  });
});

describe('readOverrideRoutes', () => {
  const setup = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'routes-'));
    const extract = path.join(dir, 'extracts', '2026-11', 'wa');
    fs.mkdirSync(extract, { recursive: true });
    fs.writeFileSync(path.join(extract, 'extract.json'), JSON.stringify({ dump: 'd', extracted_at: '2026-11-15T00:00:00+00:00' }));
    const overrides = path.join(dir, 'name_overrides.json');
    fs.writeFileSync(overrides, '{"WA:2019-2020:H:Alpha": "ocd-person/D"}');
    const sha = crypto.createHash('sha256').update(fs.readFileSync(overrides)).digest('hex');
    const file = path.join(dir, 'routes.json');
    const write = (o: object) => fs.writeFileSync(file, JSON.stringify({
      state: 'WA', extract_meta: { dump: 'd', extracted_at: '2026-11-15T00:00:00+00:00' }, name_overrides_sha256: sha, ...ROUTES, ...o,
    }));
    return { extract, overrides, file, write };
  };

  it('reads a file written for this extract and these overrides', () => {
    const s = setup();
    s.write({});
    expect(readOverrideRoutes(s.file, 'WA', s.extract, s.overrides).votes.p4.to).toBe('ocd-person/D');
  });

  it('refuses a file written for other name_overrides.json bytes', () => {
    const s = setup();
    s.write({});
    fs.appendFileSync(s.overrides, ' ');
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/name_overrides\.json/);
  });

  // A file that also names its state's fingerprint (name_overrides_state_sha256) goes stale only when THAT state's
  // entries change: an entry added for another state (MS Barnett, fu5) staled every routes file before fu6.
  const withState = (s: ReturnType<typeof setup>) =>
    s.write({ name_overrides_state_sha256: nameOverridesStateSha256(s.overrides, 'WA') });

  it('reads a file with a state fingerprint after another state\'s entry and a note are added', () => {
    const s = setup();
    withState(s);
    fs.writeFileSync(s.overrides, '{"WA:2019-2020:H:Alpha": "ocd-person/D", "MS:20171E:L:Barnett": "ocd-person/B", "_MS_note": "x"}');
    expect(readOverrideRoutes(s.file, 'WA', s.extract, s.overrides).votes.p4.to).toBe('ocd-person/D');
  });

  it('refuses a file with a state fingerprint after an entry of its own state changes', () => {
    const s = setup();
    withState(s);
    fs.writeFileSync(s.overrides, '{"WA:2019-2020:H:Alpha": "ocd-person/D", "WA:2019-2020:H:Beta": "ocd-person/E"}');
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/WA entries of name_overrides\.json/);
  });

  it('refuses a file without a state fingerprint after another state\'s entry is added (older files: whole-file bytes)', () => {
    const s = setup();
    s.write({});
    fs.writeFileSync(s.overrides, '{"WA:2019-2020:H:Alpha": "ocd-person/D", "MS:20171E:L:Barnett": "ocd-person/B"}');
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/name_overrides\.json/);
  });

  // A vote linked by the legislature's member list: the file names the list by its bytes, and the reader re-reads it.
  const listed = (s: ReturnType<typeof setup>, o: Record<string, unknown> = {}) => {
    const list = path.join(path.dirname(s.file), 'list-36.json');
    fs.writeFileSync(list, '[{"SessionId":36}]');
    const sha = crypto.createHash('sha256').update(fs.readFileSync(list)).digest('hex');
    s.write({
      votes: { ...ROUTES.votes, p9: { session: '2019-2020', from: null, to: 'ocd-person/D', by: 'official_list', rule: 'first_name' } },
      official_lists: { '2019-2020': { url: 'https://sdlegislature.gov/api/SessionMembers/Session/36', path: list, sha256: sha } },
      ...o,
    });
    return list;
  };

  it('reads a vote the member list links when the list is the one the file names', () => {
    const s = setup();
    listed(s);
    expect(readOverrideRoutes(s.file, 'WA', s.extract, s.overrides).votes.p9).toMatchObject({ by: 'official_list', rule: 'first_name' });
  });

  it('refuses member-list links when the list\'s bytes changed or it is gone', () => {
    const s = setup();
    const list = listed(s);
    fs.appendFileSync(list, ' ');
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/member list.*2019-2020.*changed/);
    fs.rmSync(list);
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/member list.*2019-2020.*missing/);
  });

  it('refuses a member-list link with no list named for its session', () => {
    const s = setup();
    listed(s, { official_lists: {} });
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/p9.*no member list/);
  });

  it('refuses a member-list link on a sponsorship or on a row Open States tied to a person', () => {
    const s = setup();
    listed(s, { sponsorships: { ...ROUTES.sponsorships, sp9: { session: '2019-2020', from: null, to: 'ocd-person/D', by: 'official_list', rule: 'label' } } });
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/sp9.*votes only/);
    const t = setup();
    listed(t, { votes: { p9: { session: '2019-2020', from: 'ocd-person/A', to: 'ocd-person/D', by: 'official_list', rule: 'label' } } });
    expect(() => readOverrideRoutes(t.file, 'WA', t.extract, t.overrides)).toThrow(/p9.*no person id/);
  });

  // Hawaii and Minnesota keep one member list per chamber, Colorado one for both: the file names them in an array
  // (task 43, 2026-12-08). Every list named is re-read.
  const perChamber = (s: ReturnType<typeof setup>, o: Record<string, unknown> = {}) => {
    const lists = ['H', 'S'].map((c) => {
      const p = path.join(path.dirname(s.file), `list-${c}.html`);
      fs.writeFileSync(p, `<html>${c}</html>`);
      return { url: `https://data.capitol.hawaii.gov/legislature/legislators.aspx?chamber=${c}&year=2019`, path: p,
        sha256: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') };
    });
    s.write({
      votes: { ...ROUTES.votes, p9: { session: '2019-2020', from: null, to: 'ocd-person/D', by: 'official_list', rule: 'surname_initials' } },
      official_lists: { '2019-2020': lists },
      ...o,
    });
    return lists;
  };

  it('reads a vote linked through one member list per chamber', () => {
    const s = setup();
    perChamber(s);
    expect(readOverrideRoutes(s.file, 'WA', s.extract, s.overrides).votes.p9).toMatchObject({ by: 'official_list', rule: 'surname_initials' });
  });

  it('refuses the file when any one of a session\'s lists changed or is gone', () => {
    const s = setup();
    const [, senate] = perChamber(s);
    fs.appendFileSync(senate.path, ' ');
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/member list.*2019-2020.*list-S\.html.*changed/);
    fs.rmSync(senate.path);
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/member list.*2019-2020.*missing/);
  });

  it('refuses an empty array of lists, and a list in it with no path', () => {
    const s = setup();
    perChamber(s, { official_lists: { '2019-2020': [] } });
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/empty member list/);
    const t = setup();
    const lists = perChamber(t);
    perChamber(t, { official_lists: { '2019-2020': [lists[0], { url: lists[1].url, sha256: lists[1].sha256 }] } });
    expect(() => readOverrideRoutes(t.file, 'WA', t.extract, t.overrides)).toThrow(/p9.*no member list/);
  });

  it('reads leads only with the record they came from, unchanged', () => {
    const s = setup();
    const rec = path.join(path.dirname(s.file), '2019-2020.json');
    fs.writeFileSync(rec, '{"sponsors":{}}');
    const sha = crypto.createHash('sha256').update(fs.readFileSync(rec)).digest('hex');
    const leads = { sp5: { session: '2019-2020', bill: 'SB 5002' } };
    s.write({ leads, record_files: { '2019-2020': { path: rec, sha256: sha } } });
    expect(readOverrideRoutes(s.file, 'WA', s.extract, s.overrides).leads).toEqual(leads);
    fs.appendFileSync(rec, ' ');
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/record for 2019-2020.*changed/);
    fs.rmSync(rec);
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/record for 2019-2020.*missing/);
    s.write({ leads });
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/sp5.*no record/);
  });

  it('refuses a file written for another extract or state', () => {
    const s = setup();
    s.write({ extract_meta: { dump: 'd', extracted_at: '2026-10-01T00:00:00+00:00' } });
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/extract/);
    s.write({ state: 'SD' });
    expect(() => readOverrideRoutes(s.file, 'WA', s.extract, s.overrides)).toThrow(/SD/);
  });
});

// openstates-merge.ts --override-routes (task 64, Nevada 82nd/83rd): the merge plans a HELD session (includeHeld) with the
// routes, and refuses a route whose member the extract does not seat in the route's session.
describe('the merge applies convert.py --override-routes to a held session', () => {
  const HELD = [
    'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote',
    'WA\t2019-2020\tprimary\t2019\t2020\t1234\topenstates+legiscan\tOpen States base + LegiScan supplement (test)',
  ].join('\n');
  const heldPlan = async (routes?: OverrideRoutes) => (await planOpenStatesImport({
    state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: parseCrosswalk(HELD), query, routes, includeHeld: true,
  }))[0];

  it('keeps the routed rows in the plan of a session LegiScan holds, as the importer does for one it loads', async () => {
    const before = await heldPlan();
    const after = await heldPlan(ROUTES);
    expect(before.status).toBe('load');
    expect(after.counts.memberVotes).toBe(before.counts.memberVotes + 2);
    expect(after.counts.overrideRoutes).toEqual({ votes: 2, sponsorships: 2 });
    expect(after.votes.filter((v) => v.externalVoteId === 'ocd-vote/v1').map((v) => v.politicianId)).toContain('pol-D');
  });

  // A copy of the extract's session table, with chambers and memberships: D and E seated in the House for the session,
  // C only on a committee, F in the House until 2018, G with open dates in the Senate, H in the legislature from 2020.
  const seatSetup = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seats-'));
    fs.copyFileSync(path.join(FIXTURE, 'legislativesession.tsv'), path.join(dir, 'legislativesession.tsv'));
    fs.writeFileSync(path.join(dir, 'organization.tsv'), [
      'id\tname\tclassification', 'org-h\tHouse\tlower', 'org-s\tSenate\tupper', 'org-l\tLegislature\tlegislature', 'org-c\tRules\tcommittee',
    ].join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'membership.tsv'), [
      'id\tperson_name\trole\tstart_date\tend_date\torganization_id\tperson_id\tpost_id',
      'm1\t\t\t2019-01-14\t2021-01-01\torg-h\tocd-person/D\tpost-1',
      'm2\t\tmember\t2019-01-14\t\\N\torg-c\tocd-person/C\t\\N',
      'm6\t\t\t2019-01-14\t2021-01-01\torg-h\tocd-person/E\tpost-4',
      'm3\t\t\t2015-01-12\t2018-12-31\torg-h\tocd-person/F\tpost-2',
      'm4\t\t\t\\N\t\\N\torg-s\tocd-person/G\tpost-3',
      'm5\t\t\t2020\t\torg-l\tocd-person/H\t\\N',
    ].join('\n') + '\n');
    return dir;
  };

  it('reads who the extract seats in a session: chamber memberships overlapping it, never a committee one', async () => {
    const seated = await peopleSeatedInSession(seatSetup(), '2019-2020');
    expect([...seated].sort()).toEqual(['ocd-person/D', 'ocd-person/E', 'ocd-person/G', 'ocd-person/H']);
    await expect(peopleSeatedInSession(seatSetup(), '1999-2000')).rejects.toThrow(/no session 1999-2000/);
  });

  it('refuses a route for a person not in the session (control: a member of an earlier session, a committee-only one)', async () => {
    const seated = await peopleSeatedInSession(seatSetup(), '2019-2020');
    // ROUTES names D and E: every route sits.
    expect(routesToUnseated(ROUTES, '2019-2020', seated)).toEqual([]);
    const bad: OverrideRoutes = {
      votes: { ...ROUTES.votes, p5: { ...ROUTES.votes.p5, to: 'ocd-person/F' } },
      sponsorships: { ...ROUTES.sponsorships, sp2: { ...ROUTES.sponsorships.sp2, to: 'ocd-person/C' } },
    };
    expect(routesToUnseated(bad, '2019-2020', seated)).toEqual([
      { kind: 'votes', rowId: 'p5', to: 'ocd-person/F' },
      { kind: 'sponsorships', rowId: 'sp2', to: 'ocd-person/C' },
    ]);
    // A route of another session is that session's business, not this one's.
    const other: OverrideRoutes = { votes: { q: { session: '2023-2024', from: null, to: 'ocd-person/F', by: 'label' } }, sponsorships: {} };
    expect(routesToUnseated(other, '2019-2020', seated)).toEqual([]);
  });
});
