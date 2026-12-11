import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { carryOverVerdict, localDay, missingSide, pgArray, planOpenStatesImport, regularSessionName, vaCommitteeFromSource, rollCallBySize, specialSessionName, termVerdict, STATE_ZONES, sessionsBeforeLegiscan, statusFromActions, TABLES, TALLY_CHECKED_STATES, type SessionPlan } from './billHistory.js';
import { STATE_NAMES } from '../legiscan/helpers.js';
import { legiscanSessionsHandedToOpenStates, legiscanSessionsMerged, legiscanSessionsMovedWhole, loadCrosswalk, parseCrosswalk } from './crosswalk.js';
import { unescapeCopy } from './copyTsv.js';
import { parseCopies } from './rollCallCopies.js';
import { loadChamberPersonFixes, parseChamberPersonFixes, type ChamberPersonFix } from './chamberPersonFixes.js';
import { loadBillCopies, parseBillCopies, sourceKey, type BillCopy } from './billCopies.js';

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), '__fixtures__', 'mini');

const HEADER = 'state\topenstates_identifier\tclassification\tstart_year\tend_year\tlegiscan_session_id\theld_by\tnote';
const CROSSWALK = [
  HEADER,
  'WA\t2017-2018\tprimary\t2017\t2018\tnone\topenstates\t',
  'WA\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t',
  'WA\t2023-2024\tprimary\t2023\t2024\t2037\tlegiscan\theld by LegiScan until the overlap check',
].join('\n');

/**
 * The id map as the fixture sees it: A is held by seat, B by id_crosswalk, C only by a name match.
 * X has no row at all (a former member). D is one id on two people.
 */
const MAP_ROWS = [
  { id_value: 'ocd-person/A', pid: 'pol-A', match_method: 'seat' },
  { id_value: 'ocd-person/B', pid: 'pol-B', match_method: 'id_crosswalk' },
  { id_value: 'ocd-person/C', pid: 'pol-C', match_method: 'name' },
];

function fakeQuery(dbSessions = [{ external_id: '2037', source: 'legiscan' }], mapRows = MAP_ROWS) {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  const query = async (sql: string, params: unknown[]) => {
    calls.push({ sql, params });
    if (sql.includes('legislative_sessions')) return { rows: dbSessions };
    if (sql.includes('legislative_politician_id_map')) {
      const wanted = new Set(params[1] as string[]);
      expect(params[0]).toBe('openstates');
      return { rows: mapRows.filter((r) => wanted.has(r.id_value)) };
    }
    throw new Error(`unexpected query: ${sql}`);
  };
  return { query, calls };
}

async function plan(sessions: string[] | 'before-legiscan', crosswalk = CROSSWALK, q = fakeQuery()) {
  return planOpenStatesImport({ state: 'WA', extractDir: FIXTURE, sessions, crosswalk: parseCrosswalk(crosswalk), query: q.query });
}

const only = (plans: SessionPlan[], id: string) => plans.find((p) => p.identifier === id)!;

describe('planOpenStatesImport (ADR 0010)', () => {
  it('plans a session LegiScan does not hold, and counts every skipped row by reason', async () => {
    const p = only(await plan(['2019-2020', '2023-2024']), '2019-2020');
    expect(p.status).toBe('load');
    expect(p.counts).toEqual({
      bills: 2,
      sponsors: 1,            // HB 1001 by A; SB 5002's primary sponsor X is not held, so sponsor_id stays null
      cosponsors: 1,          // B on SB 5002
      rollCalls: 1,
      rollCallsNoHeldVoter: 0,
      memberVotes: 2,         // A yea, B nay
      rollCallsNoBill: 1,     // the motion to adjourn
      rollCallsOtherSession: 0,
      votesSkipped: { not_held: 1, name_only: 1, two_people: 0, no_person_id: 1 },
      sponsorshipsSkipped: { not_held: 2, name_only: 0, two_people: 0, no_person_id: 0, organization: 1 },
      billsSeveralPrimaries: 0, leadsFromRecord: 0,
      billsWithSubjects: 1,   // HB 1001
      subjectRows: 3,         // NAMED ACTS, "RESOLUTIONS, HONORS", TAXES (" TAXES" is the same label once trimmed)
      matchedPeople: 2,
      unmatchedPeople: 2,     // X (no map row) and C (a name row only)
      overrideRoutes: { votes: 0, sponsorships: 0 },
      officialListVotes: 0,
      chamberPersonFixes: 0,
      rollCallsCommittee: 0,
      rollCallsChamberFromSize: 0,
      rollCallsCarryRepeat: 0,
      rollCallsBeforeTerm: 0, rollCallsAfterTerm: 0, rollCallsMissingSide: 0,
    });
    expect(p.unmatched).toEqual([
      { personId: 'ocd-person/X', name: 'Xavier', reason: 'not_held', votes: 1, sponsorships: 2 },
      { personId: 'ocd-person/C', name: 'Carter', reason: 'name_only', votes: 1, sponsorships: 0 },
    ]);
  });

  it('skips a session LegiScan holds, and reads none of its bills or votes', async () => {
    const plans = await plan(['2019-2020', '2023-2024']);
    const held = only(plans, '2023-2024');
    expect(held.status).toBe('skip_held');
    expect(held.reason).toMatch(/LegiScan/);
    expect(held.bills).toEqual([]);
    expect(held.votes).toEqual([]);
    const all = JSON.stringify(plans);
    expect(all).not.toContain('ocd-bill/b3');
    expect(all).not.toContain('ocd-vote/v2');
  });

  it("writes Open States' own ids and the openstates source, never made-up numbers", async () => {
    const p = only(await plan(['2019-2020']), '2019-2020');
    expect(p.session).toEqual({
      externalId: 'openstates:2019-2020', jurisdiction: 'washington', name: '2019-2020 Washington Regular Session',
      startDate: '2019-01-14', endDate: '2020-03-12', isCurrent: false, source: 'openstates',
    });
    expect(p.bills.map((b) => b.externalId)).toEqual(['ocd-bill/b1', 'ocd-bill/b2']);
    expect(p.votes.every((v) => v.externalVoteId === 'ocd-vote/v1')).toBe(true);
    expect(JSON.stringify(p)).not.toMatch(/\b9\d{5,7}\b/);
  });

  it('builds a bill row: title unescaped, status from actions, dates, url, sponsor', async () => {
    const b1 = only(await plan(['2019-2020']), '2019-2020').bills[0];
    expect(b1).toEqual({
      externalId: 'ocd-bill/b1', number: 'HB 1001', title: 'Concerning\ttabs and \\ slashes.', summary: null,
      rawStatus: 'Effective date 7/28/2019.', statusLabel: 'Signed',
      introducedAt: '2019-01-20', passedAt: '2019-03-01', signedAt: '2019-04-10',
      url: 'https://app.leg.wa.gov/billsummary?BillNumber=1001&Year=2019', sponsorId: 'pol-A', cosponsorIds: [],
      subjects: ['NAMED ACTS', 'RESOLUTIONS, HONORS', 'TAXES'],
    });
  });

  it('reads Postgres array literals, quoted commas and escapes included', () => {
    expect(pgArray('{reading-1,referral-committee}')).toEqual(['reading-1', 'referral-committee']);
    expect(pgArray('{"RESOLUTIONS, HONORS",TAXES}')).toEqual(['RESOLUTIONS, HONORS', 'TAXES']);
    expect(pgArray('{"SAY \\"HI\\"","A\\\\B",NULL,"NULL"}')).toEqual(['SAY "HI"', 'A\\B', 'NULL']);
    expect(pgArray('{}')).toEqual([]);
    expect(pgArray(null)).toEqual([]);
  });

  it('builds member vote rows with the roll call tally', async () => {
    const votes = only(await plan(['2019-2020']), '2019-2020').votes;
    expect(votes).toEqual([
      { politicianId: 'pol-A', billExternalId: 'ocd-bill/b1', billNumber: 'HB 1001', chamber: 'lower', externalVoteId: 'ocd-vote/v1', voteQuestion: '3rd Reading & Final Passage', position: 'yea', voteDate: '2019-03-01', result: 'passed', yeaCount: 3, nayCount: 1 },
      { politicianId: 'pol-B', billExternalId: 'ocd-bill/b1', billNumber: 'HB 1001', chamber: 'lower', externalVoteId: 'ocd-vote/v1', voteQuestion: '3rd Reading & Final Passage', position: 'nay', voteDate: '2019-03-01', result: 'passed', yeaCount: 3, nayCount: 1 },
    ]);
  });

  // task 9x FL follow-ups (2026-12-08): --only-people fills a session Open States holds with a LegiScan supplement
  // (openstates+legiscan, ADR 0010 § 3a); a session LegiScan alone holds stays skipped.
  it('mergedForPeople plans an openstates+legiscan session; a legiscan one stays skipped', async () => {
    const cw = parseCrosswalk(CROSSWALK.replace('WA\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t', 'WA\t2019-2020\tprimary\t2019\t2020\t1500\topenstates+legiscan\tsupplemented'));
    const skipped = await planOpenStatesImport({ state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: cw, query: fakeQuery().query });
    expect(only(skipped, '2019-2020').status).toBe('skip_held');
    const plans = await planOpenStatesImport({ state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020', '2023-2024'], crosswalk: cw, query: fakeQuery().query, mergedForPeople: true });
    expect(only(plans, '2019-2020').status).toBe('load');
    expect(only(plans, '2019-2020').votes.length).toBeGreaterThan(0);
    expect(only(plans, '2023-2024').status).toBe('skip_held');
  });

  it('includeHeld plans a LegiScan-held session for the overlap check instead of skipping it (Task 3.2)', async () => {
    const plans = await planOpenStatesImport({
      state: 'WA', extractDir: FIXTURE, sessions: ['2023-2024'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query, includeHeld: true,
    });
    const held = only(plans, '2023-2024');
    expect(held.status).toBe('load');
    expect(held.counts.rollCalls).toBe(1);
    expect(held.votes.every((v) => v.chamber === 'lower' && v.billNumber.length > 0)).toBe(true);
  });

  it('never matches by name: a vote printed "Alpha" with no person id is not given to Alpha', async () => {
    const p = only(await plan(['2019-2020']), '2019-2020');
    expect(p.votes.filter((v) => v.politicianId === 'pol-A')).toHaveLength(1);
    expect(p.counts.votesSkipped.no_person_id).toBe(1);
  });

  it('a name-only map row attaches nothing; promoting it to seat attaches it (control)', async () => {
    const before = only(await plan(['2019-2020']), '2019-2020');
    expect(before.votes.some((v) => v.politicianId === 'pol-C')).toBe(false);
    const promoted = MAP_ROWS.map((r) => (r.pid === 'pol-C' ? { ...r, match_method: 'seat' } : r));
    const after = only(await plan(['2019-2020'], CROSSWALK, fakeQuery(undefined, promoted)), '2019-2020');
    expect(after.votes.find((v) => v.politicianId === 'pol-C')?.position).toBe('absent');
    expect(after.counts.votesSkipped.name_only).toBe(0);
  });

  it('one id on two people attaches to neither', async () => {
    const two = [...MAP_ROWS, { id_value: 'ocd-person/B', pid: 'pol-B2', match_method: 'seat' }];
    const p = only(await plan(['2019-2020'], CROSSWALK, fakeQuery(undefined, two)), '2019-2020');
    expect(p.votes.some((v) => v.politicianId.startsWith('pol-B'))).toBe(false);
    expect(p.counts.votesSkipped.two_people).toBe(1);
    expect(p.counts.cosponsors).toBe(0);
  });

  it('refuses a session with no crosswalk row', async () => {
    const cw = CROSSWALK.split('\n').filter((l) => !l.startsWith('WA\t2019-2020')).join('\n');
    await expect(plan(['2019-2020'], cw)).rejects.toThrow(/no row in the session crosswalk/);
  });

  it('refuses a session the crosswalk gives to Open States while the database still holds its LegiScan rows', async () => {
    const cw = CROSSWALK.replace('2037\tlegiscan\theld by LegiScan until the overlap check', '2037\topenstates\t');
    expect(cw).toContain('2037\topenstates'); // the tamper applied
    await expect(plan(['2023-2024'], cw)).rejects.toThrow(/still holds LegiScan session 2037/);
    // and once the swap migration has removed them, it plans the session
    const ok = await plan(['2023-2024'], cw, fakeQuery([]));
    expect(only(ok, '2023-2024').status).toBe('load');
  });

  it('refuses a crosswalk row whose years disagree with the dump', async () => {
    const cw = CROSSWALK.replace('WA\t2019-2020\tprimary\t2019\t2020', 'WA\t2019-2020\tprimary\t2019\t2021');
    await expect(plan(['2019-2020'], cw)).rejects.toThrow(/Fix the crosswalk row/);
  });

  it('before-legiscan takes the Open States rows from 2017 that start before the first LegiScan session', () => {
    expect(sessionsBeforeLegiscan(parseCrosswalk(CROSSWALK), 'WA')).toEqual(['2017-2018', '2019-2020']);
    expect(sessionsBeforeLegiscan(parseCrosswalk(CROSSWALK), 'OR')).toEqual([]);
  });

  it('reads no people table, so party is never read', async () => {
    expect(Object.keys(TABLES)).not.toContain('person');
    expect(Object.keys(TABLES)).not.toContain('membership');
    expect(Object.values(TABLES).flat()).not.toContain('party');
    const plans = await plan(['2019-2020']);
    expect(JSON.stringify(plans)).not.toContain('Democratic'); // the fixture's person.tsv carries it
  });
});

describe('statusFromActions', () => {
  it('reads the strongest action', () => {
    expect(statusFromActions(new Set(['passage', 'executive-signature']), true)).toBe('Signed');
    expect(statusFromActions(new Set(['passage', 'executive-veto']), true)).toBe('Vetoed');
    expect(statusFromActions(new Set(['executive-veto', 'veto-override-passage']), true)).toBe('Passed');
    expect(statusFromActions(new Set(['referral-committee']), false)).toBe('In Committee');
    expect(statusFromActions(new Set(['committee-failure']), false)).toBe('Failed');
    expect(statusFromActions(new Set(), false)).toBe('Introduced');
  });
});

describe('session crosswalk', () => {
  it('the committed file parses, and gives WA 2023-2024 and 2025-2026 to LegiScan', () => {
    const rows = loadCrosswalk();
    const wa = rows.filter((r) => r.state === 'WA');
    expect(wa.map((r) => `${r.identifier}:${r.heldBy}`)).toEqual([
      '2017-2018:openstates', '2019-2020:openstates', '2021-2022:openstates', '2023-2024:legiscan', '2025-2026:legiscan',
    ]);
    expect(sessionsBeforeLegiscan(rows, 'WA')).toEqual(['2017-2018', '2019-2020', '2021-2022']);
  });

  it('lists the LegiScan sessions handed to Open States', () => {
    expect(legiscanSessionsHandedToOpenStates(parseCrosswalk(CROSSWALK))).toEqual(new Set());
    const swapped = parseCrosswalk(CROSSWALK.replace('2037\tlegiscan\theld by LegiScan until the overlap check', '2037\topenstates\tswapped'));
    expect(legiscanSessionsHandedToOpenStates(swapped)).toEqual(new Set([2037]));
    // ADR 0010 § 3a: a merged session (Open States base, LegiScan supplement) is off-limits to a plain reload (member
    // fill, disk and legislature loaders); the weekly refresh loads it add-only (item 5, task 49).
    const merged = parseCrosswalk(CROSSWALK.replace('2037\tlegiscan\theld by LegiScan until the overlap check', '2037\topenstates+legiscan\tmerged'));
    expect(legiscanSessionsHandedToOpenStates(merged)).toEqual(new Set([2037]));
    expect(legiscanSessionsMovedWhole(merged)).toEqual(new Set());
    expect(legiscanSessionsMerged(merged)).toEqual(new Set([2037]));
    expect(legiscanSessionsMovedWhole(swapped)).toEqual(new Set([2037]));
    expect(legiscanSessionsMerged(swapped)).toEqual(new Set());
    expect(sessionsBeforeLegiscan(merged, 'WA')).toEqual(['2017-2018', '2019-2020']);
    expect(() => parseCrosswalk(`${HEADER}\nWA\t2023-2024\tprimary\t2023\t2024\tnone\topenstates+legiscan\twhy`)).toThrow(/needs the LegiScan session id/);
  });

  it('refuses malformed rows', () => {
    expect(() => parseCrosswalk(`${HEADER}\nWA\t2023-2024\tprimary\t2023\t2024\t2037\tlegiscan\t`)).toThrow(/needs a note/);
    expect(() => parseCrosswalk(`${HEADER}\nWA\t2023-2024\tprimary\t2023\t2024\tnone\tlegiscan\twhy`)).toThrow(/needs the LegiScan session id/);
    expect(() => parseCrosswalk(`${HEADER}\nWA\tx\tregular\t2023\t2024\tnone\topenstates\t`)).toThrow(/primary\|special/);
    expect(() => parseCrosswalk(`${HEADER}\nWA\tx\tprimary\t2023\t2024\tnone\topenstates\t\nWA\tx\tprimary\t2023\t2024\tnone\topenstates\t`)).toThrow(/twice/);
    expect(() => parseCrosswalk(`${HEADER}\nWA\tx\tprimary\t2023\t2024\t7\topenstates\t\nWA\ty\tprimary\t2023\t2024\t7\topenstates\t`)).toThrow(/already matched/);
    expect(() => parseCrosswalk('state\tidentifier\nWA\tx')).toThrow(/header/);
  });
});

describe('unescapeCopy', () => {
  it('decodes COPY text escapes', () => {
    expect(unescapeCopy('\\N')).toBeNull();
    expect(unescapeCopy('a\\tb\\nc\\\\d')).toBe('a\tb\nc\\d');
    expect(unescapeCopy('plain')).toBe('plain');
  });
});

describe('localDay (Open States timestamps → the state\'s own date)', () => {
  // UT, ND and OH store a vote's time in UTC, so an evening vote read as its first 10 characters lands a day late
  // (measured 2026-12-07: UT 2026 313 roll calls, ND 68th 63, OH 135th 1, all Open States = LegiScan + 1 day).
  it('turns a UTC evening timestamp into the local date', () => {
    expect(localDay('2026-03-06T02:50:26+00:00', 'UT')).toBe('2026-03-05'); // 19:50 MST on the 5th
    expect(localDay('2023-04-28T04:10:00+00:00', 'ND')).toBe('2023-04-27'); // 23:10 CDT on the 27th (Bismarck)
    expect(localDay('2024-06-27T03:30:00Z', 'OH')).toBe('2024-06-26');       // 23:30 EDT on the 26th
  });
  it('leaves a daytime UTC timestamp on the same date', () => {
    expect(localDay('2026-03-05T18:00:00+00:00', 'UT')).toBe('2026-03-05');
  });
  it('leaves a date written as midnight in a US zone (in UTC) on its written date', () => {
    // Measured 2026-12-07 in the 2026-11 extracts: WA and ME bill dates at exactly 04:00/05:00 UTC (midnight Eastern),
    // NV at 07:00/08:00 (midnight Pacific), OH at 04:00/05:00. Converting them would move every WA bill a day back.
    expect(localDay('2019-01-20T05:00:00+00:00', 'WA')).toBe('2019-01-20');
    expect(localDay('2019-06-20T04:00:00+00:00', 'WA')).toBe('2019-06-20');
    expect(localDay('2025-03-10T07:00:00+00:00', 'NV')).toBe('2025-03-10');
    expect(localDay('2024-01-10T05:00:00+00:00', 'OH')).toBe('2024-01-10');
  });
  it('leaves a date with no time unchanged', () => {
    expect(localDay('2026-03-06', 'UT')).toBe('2026-03-06');
  });
  it('leaves a timestamp that already carries a local offset unchanged', () => {
    expect(localDay('2024-02-01T23:30:00-05:00', 'IN')).toBe('2024-02-01');
    expect(localDay('2023-04-27T23:10:00-05:00', 'ND')).toBe('2023-04-27');
  });
  it('rejects what is not a date, as before', () => {
    expect(localDay(null, 'UT')).toBeNull();
    expect(localDay('2026-02-30', 'UT')).toBeNull();
    expect(localDay('soon', 'UT')).toBeNull();
  });
  it('has a time zone for every state the importer knows, and each is a real IANA zone', () => {
    for (const st of Object.keys(STATE_NAMES)) {
      expect(STATE_ZONES[st], st).toBeTruthy();
      expect(() => new Intl.DateTimeFormat('en-CA', { timeZone: STATE_ZONES[st] })).not.toThrow();
    }
  });
  it('the planner gives a roll call its local date', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-localday-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ve = path.join(dir, 'voteevent.tsv');
    const before = fs.readFileSync(ve, 'utf8');
    const after = before.replace('\t2019-03-01\tpass\tocd-bill/b1', '\t2019-03-02T02:50:26+00:00\tpass\tocd-bill/b1');
    expect(after).not.toBe(before); // the tamper applied
    fs.writeFileSync(ve, after);
    const [p] = await planOpenStatesImport({ state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query });
    expect(p.votes.length).toBeGreaterThan(0);
    expect(new Set(p.votes.map((v) => v.voteDate))).toEqual(new Set(['2019-03-01'])); // 18:50 PST on the 1st
  });
});

describe('termVerdict (TN: roll calls of another General Assembly filed under a session, 2026-12-08)', () => {
  it('keeps a roll call inside the term; leaves out one dated before the start year or after the end date', () => {
    expect(termVerdict('2021-01-12', '2022-04-28', '2021-01-12')).toBe('keep');
    expect(termVerdict('2021-01-12', '2022-04-28', '2021-01-05')).toBe('keep'); // the start year: organisational days
    expect(termVerdict('2021-01-12', '2022-04-28', '2022-04-28')).toBe('keep');
    expect(termVerdict('2021-01-12', '2022-04-28', '2019-03-18')).toBe('before_term'); // 112 HB 143: the 111th's votes
    expect(termVerdict('2019-01-08', '2020-06-19', '2020-08-12')).toBe('after_term'); // 111 SB 5: the 2020 extraordinary session's
    expect(termVerdict('2019-01-08', '2020-06-19', null)).toBe('keep');
    expect(termVerdict(null, null, '2020-08-12')).toBe('keep');
  });
});

describe('specialSessionName', () => {
  it('names a special session by its identifier; one that already says "Special Session" (OR) gets the state after its year', () => {
    expect(specialSessionName('CO', '2020B')).toBe('2020B Colorado Special Session');
    expect(specialSessionName('OR', '2020S1')).toBe('2020S1 Oregon Special Session');
    expect(specialSessionName('OR', '2018 Special Session')).toBe('2018 Oregon Special Session');
    expect(specialSessionName('OR', '2020 Special Session 2')).toBe('2020 Oregon Special Session 2');
  });
});

describe('regularSessionName', () => {
  it('names a session by the crosswalk years (WA, MN, HI)', () => {
    expect(regularSessionName('WA', '2017-2018', 2017, 2018)).toBe('2017-2018 Washington Regular Session');
    expect(regularSessionName('HI', '2024', 2024, 2024)).toBe('2024 Hawaii Regular Session');
  });
  it('CA: the identifier names the two-year session, which convenes the December before (dump start 2016-12-05)', () => {
    expect(regularSessionName('CA', '20172018', 2016, 2018)).toBe('2017-2018 California Regular Session');
    expect(regularSessionName('CA', '20212022', 2020, 2022)).toBe('2021-2022 California Regular Session');
    expect(regularSessionName('CA', '20212022', 2021, 2022)).toBe('2021-2022 California Regular Session');
  });
  it('ME: the identifier is the Legislature\'s number; the 128th is 2017-2018 and convenes the December before', () => {
    expect(regularSessionName('ME', '128', 2016, 2018)).toBe('2017-2018 Maine Regular Session');
    expect(regularSessionName('ME', '129', 2018, 2020)).toBe('2019-2020 Maine Regular Session');
    expect(regularSessionName('ME', '130', 2020, 2022)).toBe('2021-2022 Maine Regular Session');
    // CONTROL: years that do not fit the number fall back to the crosswalk years
    expect(regularSessionName('ME', '130', 2016, 2018)).toBe('2016-2018 Maine Regular Session');
    expect(regularSessionName('WA', '128', 2016, 2018)).toBe('2016-2018 Washington Regular Session');
  });
  it('CONTROL: an identifier whose years disagree with the crosswalk years is named by the crosswalk years', () => {
    expect(regularSessionName('CA', '20212022', 2020, 2021)).toBe('2020-2021 California Regular Session');
    expect(regularSessionName('CA', '20212022', 2019, 2022)).toBe('2019-2022 California Regular Session');
    expect(regularSessionName('CA', '20212023', 2020, 2023)).toBe('2020-2023 California Regular Session');
  });
});

describe('rollCallBySize (South Dakota: committee votes look like floor votes, 2026-12-07)', () => {
  it('leaves every state without a rule as the dump has it', () => {
    expect(rollCallBySize('WA', 'lower', 5, 'Final Passage')).toEqual({ chamber: 'lower', question: 'Final Passage', committee: false, chamberFromSize: false });
    expect(rollCallBySize('WA', null, 70, 'Do Pass')).toEqual({ chamber: null, question: 'Do Pass', committee: false, chamberFromSize: false });
  });
  it('SD: 20 voters or fewer is a committee vote, named for its chamber when the dump gives one', () => {
    expect(rollCallBySize('SD', 'lower', 13, 'Do Pass')).toEqual({ chamber: 'lower', question: 'House Committee: Do Pass', committee: true, chamberFromSize: false });
    expect(rollCallBySize('SD', 'upper', 20, 'Do Pass')).toEqual({ chamber: 'upper', question: 'Senate Committee: Do Pass', committee: true, chamberFromSize: false });
    expect(rollCallBySize('SD', null, 18, 'Do Pass')).toEqual({ chamber: null, question: 'Committee: Do Pass', committee: true, chamberFromSize: false });
  });
  it('SD: a floor vote\'s question names its chamber (as LegiScan\'s do, so a reader of the stored row knows it); one filed under the whole legislature (2018) takes its chamber from its size', () => {
    expect(rollCallBySize('SD', 'lower', 70, 'Do Pass')).toEqual({ chamber: 'lower', question: 'House: Do Pass', committee: false, chamberFromSize: false });
    expect(rollCallBySize('SD', null, 70, 'Do Pass')).toEqual({ chamber: 'lower', question: 'House: Do Pass', committee: false, chamberFromSize: true });
    expect(rollCallBySize('SD', null, 66, 'Do Pass')).toEqual({ chamber: 'lower', question: 'House: Do Pass', committee: false, chamberFromSize: true });
    expect(rollCallBySize('SD', null, 35, 'Do Pass')).toEqual({ chamber: 'upper', question: 'Senate: Do Pass', committee: false, chamberFromSize: true });
    expect(rollCallBySize('SD', null, 21, 'Do Pass')).toEqual({ chamber: 'upper', question: 'Senate: Do Pass', committee: false, chamberFromSize: true });
  });
  it('SD: refuses a size between the Senate and the House, and a chamber its size contradicts', () => {
    expect(() => rollCallBySize('SD', null, 50, 'Do Pass')).toThrow(/between/);
    expect(() => rollCallBySize('SD', 'lower', 35, 'Do Pass')).toThrow(/size says upper/);
    expect(() => rollCallBySize('SD', 'upper', 70, 'Do Pass')).toThrow(/size says lower/);
  });
  it('CO: the size overrules the label (2018A/2019A/2025B file roll calls under the wrong chamber); a committee vote names no chamber', () => {
    expect(rollCallBySize('CO', 'lower', 35, 'Third Reading')).toEqual({ chamber: 'upper', question: 'Senate: Third Reading', committee: false, chamberFromSize: true });
    expect(rollCallBySize('CO', 'upper', 65, 'Third Reading')).toEqual({ chamber: 'lower', question: 'House: Third Reading', committee: false, chamberFromSize: true });
    expect(rollCallBySize('CO', 'upper', 34, 'Third Reading')).toEqual({ chamber: 'upper', question: 'Senate: Third Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('CO', 'lower', 63, 'Third Reading')).toEqual({ chamber: 'lower', question: 'House: Third Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('CO', null, 13, 'Refer to Appropriations')).toEqual({ chamber: null, question: 'Committee: Refer to Appropriations', committee: true, chamberFromSize: false });
    expect(rollCallBySize('CO', 'lower', 11, 'Refer to Appropriations')).toEqual({ chamber: null, question: 'Committee: Refer to Appropriations', committee: true, chamberFromSize: false });
    expect(() => rollCallBySize('CO', 'lower', 50, 'Third Reading')).toThrow(/between/);
  });
  it('HI: 20 voters or fewer is a committee vote named for its chamber (2017 files them under the whole legislature); Senate 25 seats, House 51', () => {
    expect(rollCallBySize('HI', 'lower', 13, 'The committees on FIN recommend that the measure be PASSED, UNAMENDED.'))
      .toEqual({ chamber: 'lower', question: 'House Committee: The committees on FIN recommend that the measure be PASSED, UNAMENDED.', committee: true, chamberFromSize: false });
    expect(rollCallBySize('HI', 'upper', 20, 'm')).toEqual({ chamber: 'upper', question: 'Senate Committee: m', committee: true, chamberFromSize: false });
    expect(rollCallBySize('HI', null, 5, 'm')).toEqual({ chamber: null, question: 'Committee: m', committee: true, chamberFromSize: false });
    expect(rollCallBySize('HI', 'upper', 25, 'Third Reading')).toEqual({ chamber: 'upper', question: 'Senate: Third Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('HI', 'lower', 26, 'Third Reading')).toEqual({ chamber: 'lower', question: 'House: Third Reading', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('HI', 'upper', 51, 'Third Reading')).toThrow(/size says lower/);
  });
  it('OR: a committee vote is told by its source page (olis /Committees/<code>/), its chamber by the code; the floor by label, else size', () => {
    const cmte = (code: string) => [`https://olis.leg.state.or.us/liz/2017R1/Committees/${code}/2017-04-14-13-00/HB2105/Details`];
    const floor = ['https://olis.leg.state.or.us/liz/2019R1/Measures/Overview/HB2250'];
    // 2017-2018: every roll call under the whole legislature
    expect(rollCallBySize('OR', null, 11, 'Heard and Reported Out', cmte('HJUD'))).toEqual({ chamber: 'lower', question: 'House Committee: Heard and Reported Out', committee: true, chamberFromSize: false });
    expect(rollCallBySize('OR', null, 5, 'Heard and Reported Out', cmte('SHC'))).toEqual({ chamber: 'upper', question: 'Senate Committee: Heard and Reported Out', committee: true, chamberFromSize: false });
    expect(rollCallBySize('OR', null, 46, 'Heard and Reported Out', cmte('JWM'))).toEqual({ chamber: null, question: 'Committee: Heard and Reported Out', committee: true, chamberFromSize: false });
    expect(rollCallBySize('OR', null, 30, 'Third reading. Passed.', floor)).toEqual({ chamber: 'upper', question: 'Senate: Third reading. Passed.', committee: false, chamberFromSize: true });
    expect(rollCallBySize('OR', null, 60, 'Third reading. Passed.', floor)).toEqual({ chamber: 'lower', question: 'House: Third reading. Passed.', committee: false, chamberFromSize: true });
    // 2019 on: the chamber is named; a House floor vote with voters missing (HB 2250, 21 listed) keeps its label
    expect(rollCallBySize('OR', 'lower', 21, 'Third reading. Passed.', floor)).toEqual({ chamber: 'lower', question: 'House: Third reading. Passed.', committee: false, chamberFromSize: false });
    expect(rollCallBySize('OR', 'upper', 7, 'Heard and Reported Out', cmte('SJUD'))).toEqual({ chamber: 'upper', question: 'Senate Committee: Heard and Reported Out', committee: true, chamberFromSize: false });
    // refusals: a code that contradicts the label; a code of no chamber; a size between the chambers with no label
    expect(() => rollCallBySize('OR', 'upper', 9, 'Heard', cmte('HJUD'))).toThrow(/committee code says lower/);
    expect(() => rollCallBySize('OR', 'lower', 9, 'Heard', cmte('JWM'))).toThrow(/committee code says joint/);
    expect(() => rollCallBySize('OR', null, 9, 'Heard', cmte('XYZ'))).toThrow(/committee code/);
    expect(() => rollCallBySize('OR', null, 40, 'Third reading. Passed.', floor)).toThrow(/between the Senate/);
    // other states ignore sources
    expect(rollCallBySize('KS', null, 40, 'Adopted', cmte('HJUD'))).toEqual({ chamber: 'upper', question: 'Senate: Adopted', committee: false, chamberFromSize: true });
  });

  it('MD: floor votes only; Senate 47 seats, House 141 (2017 files every roll call under the whole legislature)', () => {
    expect(rollCallBySize('MD', null, 47, 'Third Reading Passed')).toEqual({ chamber: 'upper', question: 'Senate: Third Reading Passed', committee: false, chamberFromSize: true });
    expect(rollCallBySize('MD', null, 135, 'Third Reading Passed')).toEqual({ chamber: 'lower', question: 'House: Third Reading Passed', committee: false, chamberFromSize: true });
    expect(rollCallBySize('MD', 'upper', 46, 'Adopted')).toEqual({ chamber: 'upper', question: 'Senate: Adopted', committee: false, chamberFromSize: false });
    expect(rollCallBySize('MD', 'lower', 141, 'Adopted')).toEqual({ chamber: 'lower', question: 'House: Adopted', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('MD', null, 80, 'Adopted')).toThrow(/between the Senate/);
    expect(() => rollCallBySize('MD', 'lower', 47, 'Adopted')).toThrow(/size says upper/);
    expect(() => rollCallBySize('MD', 'upper', 141, 'Adopted')).toThrow(/size says lower/);
  });
  it('MS: floor votes only; Senate 52 seats, House 122 (2017 1E and 2018 file every roll call under the whole legislature)', () => {
    expect(rollCallBySize('MS', null, 53, 'Passed')).toEqual({ chamber: 'upper', question: 'Senate: Passed', committee: false, chamberFromSize: true });
    expect(rollCallBySize('MS', null, 117, 'Passed')).toEqual({ chamber: 'lower', question: 'House: Passed', committee: false, chamberFromSize: true });
    expect(rollCallBySize('MS', 'upper', 44, 'Adopted')).toEqual({ chamber: 'upper', question: 'Senate: Adopted', committee: false, chamberFromSize: false });
    expect(rollCallBySize('MS', 'lower', 132, 'Adopted')).toEqual({ chamber: 'lower', question: 'House: Adopted', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('MS', null, 80, 'Adopted')).toThrow(/between the Senate/);
    expect(() => rollCallBySize('MS', 'lower', 52, 'Adopted')).toThrow(/size says upper/);
    expect(() => rollCallBySize('MS', 'upper', 120, 'Adopted')).toThrow(/size says lower/);
  });

  it('FL: committee roll calls filed with the floor; committees up to 31 voters, Senate floor 38-40, House 116-120', () => {
    expect(rollCallBySize('FL', 'upper', 21, 'Favorable')).toEqual({ chamber: 'upper', question: 'Senate Committee: Favorable', committee: true, chamberFromSize: false });
    expect(rollCallBySize('FL', 'lower', 31, 'Favorable (Appropriations Committee)')).toEqual({ chamber: 'lower', question: 'House Committee: Favorable (Appropriations Committee)', committee: true, chamberFromSize: false });
    expect(rollCallBySize('FL', null, 30, 'Favorable (Appropriations Committee)')).toEqual({ chamber: null, question: 'Committee: Favorable (Appropriations Committee)', committee: true, chamberFromSize: false });
    expect(rollCallBySize('FL', 'upper', 38, 'Third Reading')).toEqual({ chamber: 'upper', question: 'Senate: Third Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('FL', 'upper', 46, 'Amendment')).toEqual({ chamber: 'upper', question: 'Senate: Amendment', committee: false, chamberFromSize: false });
    expect(rollCallBySize('FL', null, 39, 'Third Reading')).toEqual({ chamber: 'upper', question: 'Senate: Third Reading', committee: false, chamberFromSize: true });
    expect(rollCallBySize('FL', null, 119, 'Passage')).toEqual({ chamber: 'lower', question: 'House: Passage', committee: false, chamberFromSize: true });
    expect(rollCallBySize('FL', 'lower', 148, 'Passage')).toEqual({ chamber: 'lower', question: 'House: Passage', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('FL', null, 80, 'Passage')).toThrow(/between the Senate/);
    expect(() => rollCallBySize('FL', 'lower', 40, 'Passage')).toThrow(/size says upper/);
  });

  it('PA: committee roll calls filed under their chamber; Senate committees up to 26 voters, floor 47-51; House committees 5-37, floor 198-203', () => {
    expect(rollCallBySize('PA', 'upper', 26, 'Committee vote (APPROPRIATIONS): Re-Reported as Committed')).toEqual({ chamber: 'upper', question: 'Senate Committee: Committee vote (APPROPRIATIONS): Re-Reported as Committed', committee: true, chamberFromSize: false });
    expect(rollCallBySize('PA', 'upper', 47, 'FINAL PASSAGE')).toEqual({ chamber: 'upper', question: 'Senate: FINAL PASSAGE', committee: false, chamberFromSize: false });
    expect(rollCallBySize('PA', 'upper', 51, 'FINAL PASSAGE')).toEqual({ chamber: 'upper', question: 'Senate: FINAL PASSAGE', committee: false, chamberFromSize: false });
    expect(rollCallBySize('PA', 'lower', 37, 'Committee vote (Appropriations): Re-report Bill As Committed')).toEqual({ chamber: 'lower', question: 'House Committee: Committee vote (Appropriations): Re-report Bill As Committed', committee: true, chamberFromSize: false });
    expect(rollCallBySize('PA', 'lower', 198, 'FINAL PASSAGE')).toEqual({ chamber: 'lower', question: 'House: FINAL PASSAGE', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('PA', 'lower', 120, 'FINAL PASSAGE')).toThrow(/between the Senate/);
    expect(() => rollCallBySize('PA', 'lower', 50, 'EXECUTIVE NOMINATIONS')).toThrow(/size says upper/);
  });

  it('KS: floor votes only; Senate 40 seats, House 125 (2017-2018 files every roll call under the whole legislature)', () => {
    expect(rollCallBySize('KS', null, 40, 'Final Action - Passed as amended;')).toEqual({ chamber: 'upper', question: 'Senate: Final Action - Passed as amended;', committee: false, chamberFromSize: true });
    expect(rollCallBySize('KS', null, 125, 'Emergency Final Action - Passed;')).toEqual({ chamber: 'lower', question: 'House: Emergency Final Action - Passed;', committee: false, chamberFromSize: true });
    expect(rollCallBySize('KS', 'upper', 39, 'Adopted')).toEqual({ chamber: 'upper', question: 'Senate: Adopted', committee: false, chamberFromSize: false });
    expect(rollCallBySize('KS', 'lower', 124, 'Adopted')).toEqual({ chamber: 'lower', question: 'House: Adopted', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('KS', null, 70, 'Adopted')).toThrow(/between the Senate/);
    expect(() => rollCallBySize('KS', 'lower', 40, 'Adopted')).toThrow(/size says upper/);
    expect(() => rollCallBySize('KS', 'upper', 125, 'Adopted')).toThrow(/size says lower/);
  });

  it('ID: floor votes only; Senate 35 seats, House 70; 2018-2022 file a roll call under its bill\'s chamber, so the size decides', () => {
    expect(rollCallBySize('ID', 'lower', 35, 'Read third time in full')).toEqual({ chamber: 'upper', question: 'Senate: Read third time in full', committee: false, chamberFromSize: true });
    expect(rollCallBySize('ID', 'upper', 70, 'Read third time in full')).toEqual({ chamber: 'lower', question: 'House: Read third time in full', committee: false, chamberFromSize: true });
    expect(rollCallBySize('ID', null, 35, 'Read third time in full')).toEqual({ chamber: 'upper', question: 'Senate: Read third time in full', committee: false, chamberFromSize: true });
    expect(rollCallBySize('ID', 'lower', 61, 'passage')).toEqual({ chamber: 'lower', question: 'House: passage', committee: false, chamberFromSize: false });
    expect(rollCallBySize('ID', 'upper', 34, 'passage')).toEqual({ chamber: 'upper', question: 'Senate: passage', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('ID', null, 45, 'passage')).toThrow(/between the Senate/);
  });
  it('VA: the LIS vote page names a committee (H15V…, S04V…, H2001V…, S10C…) or the floor (HV…, SV…); the size names the floor\'s chamber', () => {
    expect(vaCommitteeFromSource('http://lis.virginia.gov/cgi-bin/legp604.exe?191+vot+H15V0046+SB1179')).toEqual({ chamber: 'lower' });
    expect(vaCommitteeFromSource('http://lis.virginia.gov/cgi-bin/legp604.exe?191+vot+H2001V0061+SB1152')).toEqual({ chamber: 'lower' });
    expect(vaCommitteeFromSource('https://lis.virginia.gov/cgi-bin/legp604.exe?221+vot+S04V0247+HB1043')).toEqual({ chamber: 'upper' });
    expect(vaCommitteeFromSource('http://lis.virginia.gov/cgi-bin/legp604.exe?191+vot+S10C0148+HB0246')).toEqual({ chamber: 'upper' });
    expect(vaCommitteeFromSource('https://lis.virginia.gov/cgi-bin/legp604.exe?221+vot+SV0576+HB0889')).toBeNull();
    expect(vaCommitteeFromSource('http://lis.virginia.gov/cgi-bin/legp604.exe?171+sum+HJ656')).toBeNull();
    expect(rollCallBySize('VA', 'lower', 22, 'Reported from Transportation', ['https://lis.virginia.gov/cgi-bin/legp604.exe?221+vot+H19V0079+SB0216'])).toEqual({ chamber: 'lower', question: 'House Committee: Reported from Transportation', committee: true, chamberFromSize: false });
    expect(rollCallBySize('VA', null, 99, 'Passed House', ['http://lis.virginia.gov/cgi-bin/legp604.exe?171+sum+HB1974', 'http://lis.virginia.gov/cgi-bin/legp604.exe?171+vot+HV2077+HB1974'])).toEqual({ chamber: 'lower', question: 'House: Passed House', committee: false, chamberFromSize: true });
    expect(rollCallBySize('VA', 'upper', 40, 'Passed Senate', ['https://lis.virginia.gov/cgi-bin/legp604.exe?221+vot+SV0576+HB0889'])).toEqual({ chamber: 'upper', question: 'Senate: Passed Senate', committee: false, chamberFromSize: false });
    expect(rollCallBySize('VA', null, 46, 'Election by House', ['http://lis.virginia.gov/cgi-bin/legp604.exe?181+vot+HV1513+HR0209'])).toEqual({ chamber: 'lower', question: 'House: Election by House', committee: false, chamberFromSize: true });
    expect(() => rollCallBySize('VA', 'upper', 15, 'Reported', ['http://lis.virginia.gov/cgi-bin/legp604.exe?191+vot+H15V0046+SB1179'])).toThrow(/committee code/);
    // 2019 SR 97 "Election by Senate", 21 voters, on a floor page: the Senate floor, not a committee.
    expect(rollCallBySize('VA', 'upper', 21, 'Election by Senate', ['http://lis.virginia.gov/cgi-bin/legp604.exe?191+vot+SV0045SR0097+SR0097'])).toEqual({ chamber: 'upper', question: 'Senate: Election by Senate', committee: false, chamberFromSize: false });
    // 2025+ vote-details pages name no committee: 22 voters or fewer is a committee of the labelled chamber.
    expect(rollCallBySize('VA', 'lower', 8, 'Subcommittee recommends reporting', ['https://lis.virginia.gov/vote-details/HB246/20261/None'])).toEqual({ chamber: 'lower', question: 'House Committee: Subcommittee recommends reporting', committee: true, chamberFromSize: false });
    expect(rollCallBySize('VA', 'upper', 40, 'Passed Senate', ['https://lis.virginia.gov/vote-details/SB184/20261/None'])).toEqual({ chamber: 'upper', question: 'Senate: Passed Senate', committee: false, chamberFromSize: false });
    // A roll call that lists no voter (totals only) writes no member vote: its label stands, the size says nothing.
    expect(rollCallBySize('VA', 'lower', 0, 'Passed House', ['https://lis.virginia.gov/cgi-bin/legp604.exe?231+vot+HV0001+HB0001'])).toEqual({ chamber: 'lower', question: 'House: Passed House', committee: false, chamberFromSize: false });
    expect(rollCallBySize('MD', 'lower', 0, 'Passed', [])).toEqual({ chamber: 'lower', question: 'House: Passed', committee: false, chamberFromSize: false });
  });
  it('KY: floor votes only; Senate 38 seats (34-42 listed), House 100 (95-103); 2020-2026 file a roll call under its bill\'s chamber, so the size decides', () => {
    expect(rollCallBySize('KY', 'lower', 38, 'PASS HB 264 W/ scs1')).toEqual({ chamber: 'upper', question: 'Senate: PASS HB 264 W/ scs1', committee: false, chamberFromSize: true });
    expect(rollCallBySize('KY', 'upper', 100, 'PASS SB 1')).toEqual({ chamber: 'lower', question: 'House: PASS SB 1', committee: false, chamberFromSize: true });
    expect(rollCallBySize('KY', 'upper', 42, 'PASS SB 86')).toEqual({ chamber: 'upper', question: 'Senate: PASS SB 86', committee: false, chamberFromSize: false });
    expect(rollCallBySize('KY', 'lower', 95, 'PASS HB 1')).toEqual({ chamber: 'lower', question: 'House: PASS HB 1', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('KY', null, 70, 'passage')).toThrow(/between the Senate/);
  });

  it('MN: no committee votes; Senate 67 seats, House 134 (2017s1 files its House roll calls under the whole legislature)', () => {
    expect(rollCallBySize('MN', null, 123, 'H.F. NO. 1')).toEqual({ chamber: 'lower', question: 'House: H.F. NO. 1', committee: false, chamberFromSize: true });
    expect(rollCallBySize('MN', 'lower', 69, 'Amendment')).toEqual({ chamber: 'lower', question: 'House: Amendment', committee: false, chamberFromSize: false });
    expect(rollCallBySize('MN', 'upper', 59, 'Adopted')).toEqual({ chamber: 'upper', question: 'Senate: Adopted', committee: false, chamberFromSize: false });
    expect(rollCallBySize('MN', 'upper', 1, 'Adopted')).toEqual({ chamber: 'upper', question: 'Senate: Adopted', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('MN', 'lower', 60, 'Amendment')).toThrow(/size says upper/);
    expect(() => rollCallBySize('MN', 'upper', 68, 'Adopted')).toThrow(/size says lower/);
  });
  it('CA: committee votes are filed under their chamber; an Assembly committee seats up to 32 (Budget, 2019), a Senate one 20 or fewer; Senate 40 seats, Assembly 80', () => {
    expect(rollCallBySize('CA', 'lower', 32, 'Do pass as amended.')).toEqual({ chamber: 'lower', question: 'House Committee: Do pass as amended.', committee: true, chamberFromSize: false });
    expect(rollCallBySize('CA', 'lower', 40, 'Do pass.')).toEqual({ chamber: 'lower', question: 'House Committee: Do pass.', committee: true, chamberFromSize: false });
    expect(rollCallBySize('CA', 'upper', 20, 'Do pass.')).toEqual({ chamber: 'upper', question: 'Senate Committee: Do pass.', committee: true, chamberFromSize: false });
    expect(rollCallBySize('CA', 'upper', 21, 'Senate 3rd Reading')).toEqual({ chamber: 'upper', question: 'Senate: Senate 3rd Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('CA', 'upper', 40, 'Senate 3rd Reading')).toEqual({ chamber: 'upper', question: 'Senate: Senate 3rd Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('CA', 'lower', 61, 'Assembly 3rd Reading')).toEqual({ chamber: 'lower', question: 'House: Assembly 3rd Reading', committee: false, chamberFromSize: false });
    expect(rollCallBySize('CA', 'lower', 80, 'Assembly 3rd Reading')).toEqual({ chamber: 'lower', question: 'House: Assembly 3rd Reading', committee: false, chamberFromSize: false });
    expect(() => rollCallBySize('CA', 'lower', 50, 'Assembly 3rd Reading')).toThrow(/between/);
    expect(() => rollCallBySize('CA', 'upper', 61, 'Senate 3rd Reading')).toThrow(/size says lower/);
  });
  it('the planner applies it by every voter the dump lists, held or not (the fixture roll call has 5 voters)', async () => {
    const cw = parseCrosswalk([HEADER, 'SD\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t'].join('\n'));
    const [sd] = await planOpenStatesImport({ state: 'SD', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: cw, query: fakeQuery([]).query });
    expect(new Set(sd.votes.map((v) => v.voteQuestion))).toEqual(new Set(['House Committee: 3rd Reading & Final Passage']));
    expect(sd.counts.rollCallsCommittee).toBe(1);
    const [wa] = await planOpenStatesImport({ state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query });
    expect(new Set(wa.votes.map((v) => v.voteQuestion))).toEqual(new Set(['3rd Reading & Final Passage']));
    expect(wa.counts.rollCallsCommittee).toBe(0);
  });
});

describe('session name', () => {
  it('names a special session the dump gives no class (read as primary) from the dump\'s own name (SD 2025s)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-special-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ls = path.join(dir, 'legislativesession.tsv');
    const before = fs.readFileSync(ls, 'utf8');
    const after = before.replace('\t2019-2020\t2019-2020 Regular Session\t', '\t2019-2020\t2019 First Special Session\t');
    expect(after).not.toBe(before); // the tamper applied
    fs.writeFileSync(ls, after);
    const [p] = await planOpenStatesImport({ state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query });
    expect(p.session!.name).toBe('2019-2020 Washington Special Session');
    const [q] = await planOpenStatesImport({ state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query });
    expect(q.session!.name).toBe('2019-2020 Washington Regular Session');
  });

  it('names an "Extraordinary Session" the dump gives no class as a special session (CO 2020B)', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-extra-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ls = path.join(dir, 'legislativesession.tsv');
    const before = fs.readFileSync(ls, 'utf8');
    const after = before.replace('\t2019-2020\t2019-2020 Regular Session\t', '\t2019-2020\t2020 First Extraordinary Session\t');
    expect(after).not.toBe(before); // the tamper applied
    fs.writeFileSync(ls, after);
    const [p] = await planOpenStatesImport({ state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query });
    expect(p.session!.name).toBe('2019-2020 Washington Special Session');
  });
});

/** A reviewed correction of a session date the dump has wrong (CO 2021A: end 2022-06-08, every vote in 2021). */
describe('crosswalk date-fix', () => {
  const fixRow = (fix: string, years = '2019\t2019') => parseCrosswalk([HEADER, `WA\t2019-2020\tprimary\t${years}\tnone\topenstates\tdump typo ${fix}`].join('\n'));
  const plan = (cw: ReturnType<typeof parseCrosswalk>) =>
    planOpenStatesImport({ state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: cw, query: fakeQuery().query });

  it('parses the token and refuses a malformed one', () => {
    const [r] = fixRow('[date-fix end_date 2020-03-12 -> 2019-06-30 source https://example.org/a]');
    expect(r.dateFixes).toEqual([{ field: 'end_date', from: '2020-03-12', to: '2019-06-30', source: 'https://example.org/a' }]);
    expect(() => fixRow('[date-fix end_date 2020-03-12 -> 2019-06-30]')).toThrow(/date-fix/);
    expect(() => fixRow('[date-fix stop_date 2020-03-12 -> 2019-06-30 source https://x]')).toThrow(/date-fix/);
    expect(parseCrosswalk(CROSSWALK)[0].dateFixes).toEqual([]);
  });

  it('applies the corrected date: the years checked, the dates stored and the name follow it', async () => {
    const [p] = await plan(fixRow('[date-fix end_date 2020-03-12 -> 2019-06-30 source https://example.org/a]'));
    expect(p.session!.endDate).toBe('2019-06-30');
    expect(p.session!.startDate).toBe('2019-01-14');
    expect(p.session!.name).toBe('2019 Washington Regular Session');
    // Without the fix the same row is refused: the dump says 2020.
    await expect(plan(fixRow(''))).rejects.toThrow(/Fix the crosswalk row/);
  });

  it('refuses a fix whose old date is no longer the dump\'s (a later dump changed it)', async () => {
    await expect(plan(fixRow('[date-fix end_date 2020-03-13 -> 2019-06-30 source https://example.org/a]'))).rejects.toThrow(/date-fix.*2020-03-12/);
  });

  // Missouri 2018 (bill-history 4.x MO, 2026-12-08): the dump gives the session no end date at all.
  it('fixes a date the dump leaves empty (`none`), and refuses `none` once the dump has a date', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-nodate-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ls = path.join(dir, 'legislativesession.tsv');
    const before = fs.readFileSync(ls, 'utf8');
    const after = before.replace('\t2019-01-14\t2020-03-12\t', '\t2019-01-14\t\\N\t');
    expect(after).not.toBe(before); // the tamper applied
    fs.writeFileSync(ls, after);
    const planIn = (d: string, cw: ReturnType<typeof parseCrosswalk>) =>
      planOpenStatesImport({ state: 'WA', extractDir: d, sessions: ['2019-2020'], crosswalk: cw, query: fakeQuery().query });
    const [r] = fixRow('[date-fix end_date none -> 2019-06-30 source https://example.org/a]');
    expect(r.dateFixes).toEqual([{ field: 'end_date', from: 'none', to: '2019-06-30', source: 'https://example.org/a' }]);
    const [p] = await planIn(dir, [r]);
    expect(p.session!.endDate).toBe('2019-06-30');
    expect(p.session!.name).toBe('2019 Washington Regular Session');
    // Without the fix an empty end date is refused, and `none` is refused where the dump holds a date.
    await expect(planIn(dir, fixRow(''))).rejects.toThrow(/Fix the crosswalk row/);
    await expect(plan(fixRow('[date-fix end_date none -> 2019-06-30 source https://example.org/a]'))).rejects.toThrow(/date-fix.*none/);
  });

  it('refuses a corrected range that leaves out one of the session\'s roll calls (the fixture plans one, of 2019-03-01)', async () => {
    await expect(plan(fixRow('[date-fix end_date 2020-03-12 -> 2019-02-28 source https://example.org/a]'))).rejects.toThrow(/outside/);
  });
});

/**
 * A reviewed correction of a session class the dump has wrong (Arizona: "Fifty-fifth Legislature - Second Regular
 * Session", 2022, is classed `special` in the 2026-11 dump). Bill-history 4.x AZ, 2026-12-08.
 */
describe('crosswalk class-fix', () => {
  const specialDump = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-classfix-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ls = path.join(dir, 'legislativesession.tsv');
    const before = fs.readFileSync(ls, 'utf8');
    const after = before.replace('\t2019-2020\t2019-2020 Regular Session\t\t', '\t2019-2020\t2019-2020 Regular Session\tspecial\t');
    expect(after).not.toBe(before); // the tamper applied
    fs.writeFileSync(ls, after);
    return dir;
  };
  const row = (cls: string, fix: string) => parseCrosswalk([HEADER, `WA\t2019-2020\t${cls}\t2019\t2020\tnone\topenstates\tdump class wrong ${fix}`].join('\n'));
  const planIn = (dir: string, cw: ReturnType<typeof parseCrosswalk>) =>
    planOpenStatesImport({ state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: cw, query: fakeQuery().query });
  const FIX = '[class-fix special -> primary source https://example.org/s]';

  it('parses the token and refuses a malformed one, or one whose result is not the row\'s class', () => {
    expect(row('primary', FIX)[0].classFix).toEqual({ from: 'special', to: 'primary', source: 'https://example.org/s' });
    expect(() => row('primary', '[class-fix special -> primary]')).toThrow(/class-fix/);
    expect(() => row('primary', '[class-fix special -> special source https://x]')).toThrow(/class-fix/);
    expect(() => row('special', FIX)).toThrow(/class-fix/);
    expect(parseCrosswalk(CROSSWALK)[0].classFix).toBeNull();
  });

  it('applies the corrected class: the row is accepted and the session is named as a regular one', async () => {
    const dir = specialDump();
    const [p] = await planIn(dir, row('primary', FIX));
    expect(p.session!.name).toBe('2019-2020 Washington Regular Session');
    // Without the fix the same row is refused: the dump says special.
    await expect(planIn(dir, row('primary', ''))).rejects.toThrow(/Fix the crosswalk row/);
  });

  it('refuses a fix whose old class is no longer the dump\'s (a later dump corrected it)', async () => {
    await expect(planIn(FIXTURE, row('primary', FIX))).rejects.toThrow(/class-fix/);
  });
});

/**
 * One roll call listed three times by three scrapes (Ohio 135th: HB 100, 2023-06-14, 65-28 "Pass", ocd-vote ids created
 * 2024-03-04, 2024-11-01 and 2024-11-02; legislature.ohio.gov lists one). And two real roll calls that agree on every
 * field, from one scrape (Ohio 133rd: SB 163, 2020-01-29, two committee votes 10-0 created 16 s apart; the legislature
 * lists two). Task 35 item 2, double-count check.
 */
describe('planOpenStatesImport: one roll call listed several times (roll-call-copies.tsv)', () => {
  function copiesExtract() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-copies-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ve = fs.readFileSync(path.join(FIXTURE, 'voteevent.tsv'), 'utf8').trimEnd().split('\n');
    const ev = (created: string, id: string, motion: string) => `${created}\t${id}\t\t${motion}\t{passage}\t2019-03-01\tpass\tocd-bill/b1\t\\N\tsess-1\tocd-organization/house`;
    fs.writeFileSync(path.join(dir, 'voteevent.tsv'), [ve[0], ...ve.slice(1).filter((l) => !l.includes('ocd-vote/v1\t')),
      ev('2024-03-04 16:43:59.1+00', 'ocd-vote/c1', 'Pass'), ev('2024-11-01 12:58:23.2+00', 'ocd-vote/c2', 'Pass'), ev('2024-11-02 17:59:06.3+00', 'ocd-vote/c3', 'Pass'),
      ev('2020-12-30 08:39:29.1+00', 'ocd-vote/r1', 'Reported'), ev('2020-12-30 08:39:45.1+00', 'ocd-vote/r2', 'Reported'),
    ].join('\n') + '\n');
    const counts = ['id\toption\tvalue\tvote_event_id'];
    const people = ['id\toption\tvoter_name\tnote\tvote_event_id\tvoter_id'];
    for (const v of ['c1', 'c2', 'c3', 'r1', 'r2']) {
      counts.push(`${v}y\tyes\t2\tocd-vote/${v}`, `${v}n\tno\t0\tocd-vote/${v}`);
      people.push(`${v}a\tyes\tAlpha\t\tocd-vote/${v}\tocd-person/A`, `${v}b\tyes\tBeta\t\tocd-vote/${v}\tocd-person/B`);
    }
    // the third scrape prints Beta's name with a middle initial and no person id (Ohio 135th: "Veronica R. Sims")
    people[people.length - 5] = 'c3b\tyes\tBeta Q.\t\tocd-vote/c3\t\\N';
    fs.writeFileSync(path.join(dir, 'votecount.tsv'), counts.join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'personvote.tsv'), people.join('\n') + '\n');
    return dir;
  }
  const run = (dir: string, copies?: string) => planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query,
    copies: copies === undefined ? undefined : parseCopies(copies),
  });
  const FILE = (rows: string[]) => ['state\tsource\tsession\tcopy_id\tkept_id\tdecision\tevidence\tchecked\tnote', ...rows].join('\n');
  const row = (copy: string, kept: string, decision = 'copy') => `WA\topenstates\t2019-2020\t${copy}\t${kept}\t${decision}\thttps://example.org/votes\t2026-12-07\t`;

  it('lists the three scrapes of one roll call as a candidate, and the same-scrape pair separately', async () => {
    const [p] = await run(copiesExtract());
    expect(p.copies?.candidates).toEqual([
      { ids: ['ocd-vote/c1', 'ocd-vote/c2', 'ocd-vote/c3'], severalScrapes: true, undecided: ['ocd-vote/c1|ocd-vote/c2', 'ocd-vote/c1|ocd-vote/c3', 'ocd-vote/c2|ocd-vote/c3'] },
      { ids: ['ocd-vote/r1', 'ocd-vote/r2'], severalScrapes: false, undecided: ['ocd-vote/r1|ocd-vote/r2'] },
    ]);
    expect(p.copies?.dropped).toBe(0);
  });

  it('writes a listed copy nowhere, and keeps the roll call it copies', async () => {
    const [p] = await run(copiesExtract(), FILE([row('ocd-vote/c2', 'ocd-vote/c1'), row('ocd-vote/c3', 'ocd-vote/c1')]));
    const rcs = [...new Set(p.votes.map((v) => v.externalVoteId))].sort();
    expect(rcs).toEqual(['ocd-vote/c1', 'ocd-vote/r1', 'ocd-vote/r2']);
    expect(p.copies).toMatchObject({ dropped: 2, votesDropped: 3 }); // c2 A,B; c3 A (Beta Q. has no person id)
    expect(p.counts.rollCalls).toBe(3);
    expect(p.copies?.candidates.find((c) => c.ids.includes('ocd-vote/c1'))?.undecided).toEqual([]);
  });

  it('positive control: the same-scrape pair stays two roll calls, and a decision "real" settles it', async () => {
    const [p] = await run(copiesExtract(), FILE([row('ocd-vote/r2', 'ocd-vote/r1', 'real')]));
    expect(p.votes.filter((v) => v.externalVoteId.startsWith('ocd-vote/r'))).toHaveLength(4);
    expect(p.copies?.candidates.find((c) => c.ids.includes('ocd-vote/r1'))?.undecided).toEqual([]);
  });

  it('refuses a listed copy whose voters differ from the roll call it names', async () => {
    const dir = copiesExtract();
    const pv = path.join(dir, 'personvote.tsv');
    const before = fs.readFileSync(pv, 'utf8');
    const after = before.replace('c2a\tyes\tAlpha', 'c2a\tno\tAlpha');
    expect(after).not.toBe(before); // the tamper applied
    fs.writeFileSync(pv, after);
    await expect(run(dir, FILE([row('ocd-vote/c2', 'ocd-vote/c1')]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses a listed copy this extract does not hold', async () => {
    await expect(run(copiesExtract(), FILE([row('ocd-vote/zz', 'ocd-vote/c1')]))).rejects.toThrow(/does not hold/);
  });
});

describe('planOpenStatesImport: another bill\'s roll call filed under a second bill (roll-call-copies.tsv, MS 20251E HB 11)', () => {
  // MS 2025 1st Extraordinary: the House's vote sheet 0010012 is "S. B. No. 2050 failed to pass" (47-64). The dump files it twice: under
  // SB 2050 (failed) and under HB 11 (marked passed), same date, chamber, motion, totals and voters. The HB 11 listing is the copy.
  function wrongBillExtract(opts: { copyVote?: string; copyDate?: string } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-wrongbill-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ve = fs.readFileSync(path.join(FIXTURE, 'voteevent.tsv'), 'utf8').trimEnd().split('\n');
    const ev = (id: string, bill: string, result: string, date = '2019-03-01') => `2025-05-31 05:59:5${id.length % 10}.1+00\t${id}\t\tPassage\t{passage}\t${date}\t${result}\t${bill}\t\\N\tsess-1\tocd-organization/house`;
    fs.writeFileSync(path.join(dir, 'voteevent.tsv'), [ve[0], ...ve.slice(1).filter((l) => !l.includes('ocd-vote/v1\t')),
      ev('ocd-vote/own', 'ocd-bill/b2', 'fail'), ev('ocd-vote/filed', 'ocd-bill/b1', 'pass', opts.copyDate),
    ].join('\n') + '\n');
    const counts = ['id\toption\tvalue\tvote_event_id'];
    const people = ['id\toption\tvoter_name\tnote\tvote_event_id\tvoter_id'];
    for (const v of ['own', 'filed']) {
      counts.push(`${v}y\tyes\t1\tocd-vote/${v}`, `${v}n\tno\t1\tocd-vote/${v}`);
      people.push(`${v}a\t${v === 'filed' ? opts.copyVote ?? 'yes' : 'yes'}\tAlpha\t\tocd-vote/${v}\tocd-person/A`, `${v}b\tno\tBeta\t\tocd-vote/${v}\tocd-person/B`);
    }
    fs.writeFileSync(path.join(dir, 'votecount.tsv'), counts.join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'personvote.tsv'), people.join('\n') + '\n');
    return dir;
  }
  const run = (dir: string, copies?: string) => planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query,
    copies: copies === undefined ? undefined : parseCopies(copies),
  });
  const FILE = (rows: string[]) => ['state\tsource\tsession\tcopy_id\tkept_id\tdecision\tevidence\tchecked\tnote', ...rows].join('\n');
  const row = (copy: string, kept: string) => `WA\topenstates\t2019-2020\t${copy}\t${kept}\tcopy\thttps://example.org/votes/0010012.pdf\t2026-12-10\t`;

  it('without a decision both are written: each member holds one vote on two bills (the defect)', async () => {
    const [p] = await run(wrongBillExtract());
    expect([...new Set(p.votes.map((v) => v.externalVoteId))].sort()).toEqual(['ocd-vote/filed', 'ocd-vote/own']);
  });

  it('writes a listed copy on another bill nowhere, and keeps the vote on its own bill', async () => {
    const [p] = await run(wrongBillExtract(), FILE([row('ocd-vote/filed', 'ocd-vote/own')]));
    expect([...new Set(p.votes.map((v) => v.externalVoteId))]).toEqual(['ocd-vote/own']);
    expect(p.copies).toMatchObject({ dropped: 1 });
  });

  it('refuses it when a member voted differently on the two listings', async () => {
    await expect(run(wrongBillExtract({ copyVote: 'no' }), FILE([row('ocd-vote/filed', 'ocd-vote/own')]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses it when the two listings are on different days', async () => {
    await expect(run(wrongBillExtract({ copyDate: '2019-03-02' }), FILE([row('ocd-vote/filed', 'ocd-vote/own')]))).rejects.toThrow(/not the same roll call/);
  });
});

describe('planOpenStatesImport: a roll call of an earlier session listed again under a later one (roll-call-copies.tsv)', () => {
  // Oregon 2018 Regular Session: OLIS files the 2017 SB 689 again under 2018R1 (a veto motion), and the dump repeats its two
  // 2017 roll calls under new ids in 2018, still dated 2017. The kept roll call is in the earlier session; the row names
  // the session of the copy.
  const CW = [HEADER, 'WA\t2019-2020\tprimary\t2019\t2020\tnone\topenstates\t', 'WA\t2023-2024\tprimary\t2023\t2024\tnone\topenstates\t'].join('\n');
  function laterExtract(opts: { copyVote?: string; copyNumber?: string; copyYes?: string; copyDate?: string } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-later-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const bill = fs.readFileSync(path.join(FIXTURE, 'bill.tsv'), 'utf8').trimEnd();
    fs.writeFileSync(path.join(dir, 'bill.tsv'), bill + `\nx\tocd-bill/b9\t${opts.copyNumber ?? 'HB 1001'}\tConcerning tabs.\t{bill}\t{}\tsess-2\t2023-01-12T05:00:00+00:00\t2023-01-12\tVeto motion tabled.\t\\N\n`);
    const ve = fs.readFileSync(path.join(FIXTURE, 'voteevent.tsv'), 'utf8').trimEnd();
    fs.writeFileSync(path.join(dir, 'voteevent.tsv'), ve + `\n.\tocd-vote/again\t\t3rd Reading & Final Passage\t{}\t${opts.copyDate ?? '2019-03-01'}\tpass\tocd-bill/b9\t\\N\tsess-2\tocd-organization/house\n`);
    const vc = fs.readFileSync(path.join(FIXTURE, 'votecount.tsv'), 'utf8').trimEnd().split('\n');
    const v1 = vc.slice(1).filter((l) => l.endsWith('\tocd-vote/v1'));
    expect(v1.length).toBeGreaterThan(0);
    const again = v1.map((l, i) => {
      const f = l.split('\t');
      return [`again-c${i}`, f[1], f[1] === 'yes' && opts.copyYes ? opts.copyYes : f[2], 'ocd-vote/again'].join('\t');
    });
    fs.writeFileSync(path.join(dir, 'votecount.tsv'), [...vc, ...again].join('\n') + '\n');
    const pv = fs.readFileSync(path.join(FIXTURE, 'personvote.tsv'), 'utf8').trimEnd().split('\n');
    const pv1 = pv.slice(1).filter((l) => l.split('\t')[4] === 'ocd-vote/v1');
    expect(pv1[1].split('\t')[2]).toBe('Beta'); // the tamper below flips Beta's vote
    const pagain = pv1.map((l, i) => {
      const f = l.split('\t');
      return [`again-p${i}`, i === 1 && opts.copyVote ? opts.copyVote : f[1], f[2], f[3], 'ocd-vote/again', f[5]].join('\t');
    });
    fs.writeFileSync(path.join(dir, 'personvote.tsv'), [...pv, ...pagain].join('\n') + '\n');
    return dir;
  }
  const run = (dir: string, sessions: string[], copies?: string) => planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions, crosswalk: parseCrosswalk(CW), query: fakeQuery([]).query,
    copies: copies === undefined ? undefined : parseCopies(copies),
  });
  const FILE = (rows: string[]) => ['state\tsource\tsession\tcopy_id\tkept_id\tdecision\tevidence\tchecked\tnote', ...rows].join('\n');
  const row = (session: string, copy: string, kept: string) => `WA\topenstates\t${session}\t${copy}\t${kept}\tcopy\thttps://example.org/olis\t2026-12-08\t`;
  const LATER = row('2023-2024', 'ocd-vote/again', 'ocd-vote/v1');

  it('without a decision the repeat is planned in the later session: its members count twice (the defect)', async () => {
    const [p] = await run(laterExtract(), ['2023-2024']);
    expect(p.votes.some((v) => v.externalVoteId === 'ocd-vote/again')).toBe(true);
  });

  it('with the row, the repeat is not planned; the earlier session still plans the kept roll call', async () => {
    const [p] = await run(laterExtract(), ['2023-2024'], FILE([LATER]));
    expect(p.votes.some((v) => v.externalVoteId === 'ocd-vote/again')).toBe(false);
    expect(p.copies?.dropped).toBe(1);
    const [early] = await run(laterExtract(), ['2019-2020'], FILE([LATER]));
    expect(early.votes.some((v) => v.externalVoteId === 'ocd-vote/v1')).toBe(true);
  });

  it('the same when both sessions are planned in one run', async () => {
    const plans = await run(laterExtract(), ['2019-2020', '2023-2024'], FILE([LATER]));
    expect(only(plans, '2023-2024').votes.some((v) => v.externalVoteId === 'ocd-vote/again')).toBe(false);
    expect(only(plans, '2019-2020').votes.some((v) => v.externalVoteId === 'ocd-vote/v1')).toBe(true);
    await expect(run(laterExtract({ copyVote: 'yes' }), ['2019-2020', '2023-2024'], FILE([LATER]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses the row when a member voted differently on the repeat', async () => {
    await expect(run(laterExtract({ copyVote: 'yes' }), ['2023-2024'], FILE([LATER]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses the row when the totals differ', async () => {
    await expect(run(laterExtract({ copyYes: '99' }), ['2023-2024'], FILE([LATER]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses the row when the bill number differs (another bill of the later session)', async () => {
    await expect(run(laterExtract({ copyNumber: 'HB 1002' }), ['2023-2024'], FILE([LATER]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses the row when the date differs', async () => {
    await expect(run(laterExtract({ copyDate: '2023-03-01' }), ['2023-2024'], FILE([LATER]))).rejects.toThrow(/not the same roll call/);
  });

  it('refuses a kept roll call in a LATER session than the copy (the earlier listing is the original)', async () => {
    await expect(run(laterExtract(), ['2019-2020'], FILE([row('2019-2020', 'ocd-vote/v1', 'ocd-vote/again')]))).rejects.toThrow(/earlier session/);
  });

  it('still refuses a kept roll call the extract holds in no session', async () => {
    await expect(run(laterExtract(), ['2023-2024'], FILE([row('2023-2024', 'ocd-vote/again', 'ocd-vote/nowhere')]))).rejects.toThrow(/does not hold/);
  });
});

describe('planOpenStatesImport: an incomplete listing of one roll call (decision "partial")', () => {
  // Ohio 135th HB 269, Senate, 2024-02-28: the journal lists one passage vote, 32-0. Open States holds it twice: 32-0 with
  // every senator, and a later scrape of the website's vote page, 30-0, that leaves out two senators.
  function partialExtract(opts: { partialMotion?: string; partialVote?: string } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-partial-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const ve = fs.readFileSync(path.join(FIXTURE, 'voteevent.tsv'), 'utf8').trimEnd().split('\n');
    const ev = (created: string, id: string, motion: string) => `${created}\t${id}\t\t${motion}\t{passage}\t2019-03-01\tpass\tocd-bill/b1\t\\N\tsess-1\tocd-organization/house`;
    fs.writeFileSync(path.join(dir, 'voteevent.tsv'), [ve[0], ...ve.slice(1).filter((l) => !l.includes('ocd-vote/v1\t')),
      ev('2024-03-05 14:56:00.1+00', 'ocd-vote/full', 'Pass'), ev('2024-11-13 20:46:00.1+00', 'ocd-vote/part', opts.partialMotion ?? 'Pass'),
    ].join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'votecount.tsv'), ['id\toption\tvalue\tvote_event_id',
      'fy\tyes\t2\tocd-vote/full', 'fn\tno\t1\tocd-vote/full', 'py\tyes\t1\tocd-vote/part', 'pn\tno\t1\tocd-vote/part'].join('\n') + '\n');
    fs.writeFileSync(path.join(dir, 'personvote.tsv'), ['id\toption\tvoter_name\tnote\tvote_event_id\tvoter_id',
      'fa\tyes\tAlpha\t\tocd-vote/full\tocd-person/A', 'fb\tyes\tBeta\t\tocd-vote/full\tocd-person/B', 'fc\tno\tGamma\t\tocd-vote/full\tocd-person/C',
      `pa\t${opts.partialVote ?? 'yes'}\tAlpha\t\tocd-vote/part\tocd-person/A`, 'pc\tno\tGamma\t\tocd-vote/part\tocd-person/C'].join('\n') + '\n');
    return dir;
  }
  const run = (dir: string, copies?: string) => planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query,
    copies: copies === undefined ? undefined : parseCopies(copies),
  });
  const FILE = (rows: string[]) => ['state\tsource\tsession\tcopy_id\tkept_id\tdecision\tevidence\tchecked\tnote', ...rows].join('\n');
  const row = (copy: string, kept: string, decision = 'partial') => `WA\topenstates\t2019-2020\t${copy}\t${kept}\t${decision}\thttps://example.org/journal.pdf\t2026-12-07\t`;

  it('without a decision both are written: the members on both count twice (the defect)', async () => {
    const [p] = await run(partialExtract());
    expect([...new Set(p.votes.map((v) => v.externalVoteId))].sort()).toEqual(['ocd-vote/full', 'ocd-vote/part']);
    expect(p.copies?.candidates).toEqual([]); // different totals: the copy test cannot see it
  });

  it('writes a listed partial nowhere, and keeps the full roll call', async () => {
    const [p] = await run(partialExtract(), FILE([row('ocd-vote/part', 'ocd-vote/full')]));
    expect([...new Set(p.votes.map((v) => v.externalVoteId))]).toEqual(['ocd-vote/full']);
    expect(p.votes.map((v) => v.externalVoteId)).toEqual(['ocd-vote/full', 'ocd-vote/full']); // A, B (Gamma is not a person we hold)
    expect(p.copies).toMatchObject({ dropped: 1, votesDropped: 1 }); // A on the partial
  });

  it('refuses a partial that names the full roll call as the incomplete one (the full one names more members)', async () => {
    await expect(run(partialExtract(), FILE([row('ocd-vote/full', 'ocd-vote/part')]))).rejects.toThrow(/not an incomplete listing/);
  });

  it('refuses a partial on which a member voted differently', async () => {
    await expect(run(partialExtract({ partialVote: 'no' }), FILE([row('ocd-vote/part', 'ocd-vote/full')]))).rejects.toThrow(/not an incomplete listing/);
  });

  it('refuses a partial with another motion (Ohio HB 187: the 52-31 vote was on tabling an amendment, a real vote)', async () => {
    await expect(run(partialExtract({ partialMotion: 'Passed' }), FILE([row('ocd-vote/part', 'ocd-vote/full')]))).rejects.toThrow(/not an incomplete listing/);
  });

  it('refuses "copy" for the pair: they are not identical', async () => {
    await expect(run(partialExtract(), FILE([row('ocd-vote/part', 'ocd-vote/full', 'copy')]))).rejects.toThrow(/not the same roll call/);
  });
});

/**
 * Hawaii (task 40 HI, 2026-12-07): a bill lives for the two-year term, and Open States lists each bill carried into the
 * second year again in the even-year session, with its first-year roll calls under new ids (2018 repeats all 2,405
 * roll calls of 2017 it holds). A first-year roll call the odd-year session also holds (bill, date, motion) is left out of
 * the even year; one dated before the term (2021 HB 179, 2017-02-03) is left out as a bad date (Chris, 2026-12-07).
 */
describe('carry-over (HI: the second year repeats the first year\'s roll calls)', () => {
  it('carryOverVerdict: the year before is a repeat only when the earlier session holds it; earlier is before the term', () => {
    const prev = new Set(['SB 10|2017-02-03|The committee on WAM recommends']);
    expect(carryOverVerdict(2018, '2018-02-01', 'x', prev)).toBe('keep');
    expect(carryOverVerdict(2018, '2017-02-03', 'SB 10|2017-02-03|The committee on WAM recommends', prev)).toBe('repeat');
    expect(carryOverVerdict(2018, '2017-03-01', 'SB 10|2017-03-01|Other', prev)).toBe('keep');
    expect(carryOverVerdict(2021, '2017-02-03', 'HB 179|2017-02-03|m', prev)).toBe('before_term');
    expect(carryOverVerdict(2018, null, 'x', prev)).toBe('keep');
  });

  function hiExtract(repeatMotion: string) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-carry-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const w = (f: string, lines: string[]) => fs.writeFileSync(path.join(dir, `${f}.tsv`), lines.join('\n') + '\n');
    w('legislativesession', ['id\tidentifier\tname\tclassification\tstart_date\tend_date\tjurisdiction_id\tactive',
      's17\t2017 Regular Session\t2017 Regular Session\t\t2017-01-18\t2017-05-04\tocd-jurisdiction/country:us/state:hi/government\tf',
      's18\t2018 Regular Session\t2018 Regular Session\t\t2018-01-17\t2018-05-03\tocd-jurisdiction/country:us/state:hi/government\tf']);
    const bill = (id: string, num: string, sess: string) => `x\t${id}\t${num}\tA bill.\t{bill}\t{}\t${sess}\t2017-01-20\t2018-04-10\tx\t\\N`;
    w('bill', ['created_at\tid\tidentifier\ttitle\tclassification\tsubject\tlegislative_session_id\tfirst_action_date\tlatest_action_date\tlatest_action_description\tlatest_passage_date',
      bill('b17', 'SB 10', 's17'), bill('b18', 'SB 10', 's18'), bill('h18', 'HB 5', 's18')]);
    const ev = (id: string, motion: string, date: string, billId: string, sess: string) => `.\t${id}\t\t${motion}\t{}\t${date}\tpass\t${billId}\t\\N\t${sess}\tocd-organization/house`;
    const events = [
      ev('e17', 'The committee on WAM recommends', '2017-02-03', 'b17', 's17'),
      ev('rep', repeatMotion, '2017-02-03', 'b18', 's18'),       // the 2017 roll call again, under a new id
      ev('unm', 'The committee on JDC recommends', '2017-03-01', 'b18', 's18'), // first-year, but not in the 2017 session
      ev('old', 'The committee on EDN recommends', '2016-02-01', 'h18', 's18'), // before the term
      ev('own', 'The committee on FIN recommends', '2018-02-01', 'h18', 's18'),
    ];
    w('voteevent', ['created_at\tid\tidentifier\tmotion_text\tmotion_classification\tstart_date\tresult\tbill_id\tbill_action_id\tlegislative_session_id\torganization_id', ...events]);
    const ids = ['e17', 'rep', 'unm', 'old', 'own'];
    w('votecount', ['id\toption\tvalue\tvote_event_id', ...ids.map((v) => `${v}c\tyes\t1\t${v}`)]);
    w('personvote', ['id\toption\tvoter_name\tnote\tvote_event_id\tvoter_id', ...ids.map((v) => `${v}p\tyes\tAlpha\t\t${v}\tocd-person/A`)]);
    return dir;
  }
  const CW = parseCrosswalk([HEADER, 'HI\t2017 Regular Session\tprimary\t2017\t2017\tnone\topenstates\t', 'HI\t2018 Regular Session\tprimary\t2018\t2018\tnone\topenstates\t'].join('\n'));
  const run = (dir: string) => planOpenStatesImport({ state: 'HI', extractDir: dir, sessions: ['2018 Regular Session'], crosswalk: CW, query: fakeQuery([]).query, requiredRoutes: [] });

  it('leaves out of the even year the roll call the odd-year session holds (read from the dump, not planned), and the one before the term', async () => {
    const [p] = await run(hiExtract('The committee  on WAM recommends')); // spacing differs, as in the dump
    expect(p.votes.map((v) => v.externalVoteId).sort()).toEqual(['own', 'unm']);
    expect(p.counts.rollCallsCarryRepeat).toBe(1);
    expect(p.counts.rollCallsBeforeTerm).toBe(1);
    expect(p.counts.rollCalls).toBe(2);
    expect(p.counts.bills).toBe(2); // the carried bill is kept as the session's own bill row, as LegiScan does
  });

  it('positive control: with another motion the first-year roll call is not a repeat, and it is kept', async () => {
    const [p] = await run(hiExtract('The committee on WAM recommends, as amended'));
    expect(p.votes.map((v) => v.externalVoteId).sort()).toEqual(['own', 'rep', 'unm']);
    expect(p.counts.rollCallsCarryRepeat).toBe(0);
  });
});

describe('planOpenStatesImport: a member vote tied to the right name in the wrong chamber (chamber-person-fixes.tsv, task 71)', () => {
  // Fixture roll call ocd-vote/v1 is a House (lower) roll call of 2019-2020: A yes, B no.
  const fix = (o: Partial<ChamberPersonFix>): ChamberPersonFix => ({
    state: 'WA', session: '2019-2020', chamber: 'lower', fromPerson: 'ocd-person/A', toPerson: 'ocd-person/B', evidence: 'https://example.org', checked: '2026-12-08', note: '', ...o,
  });
  const run = (chamberFixes: ChamberPersonFix[]) => planOpenStatesImport({
    state: 'WA', extractDir: FIXTURE, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query, chamberFixes,
  });

  it('a fix for the roll call\'s chamber moves the vote; the same fix for the other chamber moves nothing and is refused as stale', async () => {
    const [moved] = await run([fix({ fromPerson: 'ocd-person/B', toPerson: 'ocd-person/C' })]);
    expect(moved.counts.chamberPersonFixes).toBe(1);
    expect(moved.votes.some((v) => v.politicianId === 'pol-B')).toBe(false); // B's House vote is no longer B's
    await expect(run([fix({ chamber: 'upper', fromPerson: 'ocd-person/B', toPerson: 'ocd-person/C' })])).rejects.toThrow(/chamber-person-fixes\.tsv moves ocd-person\/B .* no member vote/);
  });

  it('without a fix the plan is unchanged (control)', async () => {
    const [p] = await run([]);
    expect(p.counts.chamberPersonFixes).toBe(0);
    expect(p.votes.find((v) => v.politicianId === 'pol-B')?.position).toBe('nay');
  });

  it('a fix of another state or of a session not planned is ignored', async () => {
    const [p] = await run([fix({ state: 'HI', fromPerson: 'ocd-person/B', toPerson: 'ocd-person/C' }), fix({ session: '2017-2018', fromPerson: 'ocd-person/B', toPerson: 'ocd-person/C' })]);
    expect(p.counts.chamberPersonFixes).toBe(0);
    expect(p.votes.find((v) => v.politicianId === 'pol-B')?.position).toBe('nay');
  });

  it('parses the reviewed file and refuses malformed rows', () => {
    const rows = loadChamberPersonFixes();
    expect(rows.map((r) => `${r.state} ${r.session} ${r.chamber} ${r.fromPerson.slice(11, 19)}>${r.toPerson.slice(11, 19)}`)).toEqual([
      'HI 2025 upper 12d661c2>3484e323',
      'HI 2025 lower 3484e323>12d661c2',
      'IN 2024 lower 5e19b0fa>5fd5f8d8', // task 72: House "Johnson" is Rep. Blake Johnson, not Sen. Tyler Johnson
      'IN 2024 upper 5fd5f8d8>5e19b0fa',
      'FL 2025B lower df1d6ab6>e4bf077a', // task 74: House "Smith" is Rep. David Smith (HD-38), not Sen. Carlos Guillermo Smith
      'FL 2025C lower df1d6ab6>e4bf077a',
      'FL 2026D lower df1d6ab6>e4bf077a',
      'FL 2026E lower df1d6ab6>e4bf077a',
      'FL 2026F upper e4bf077a>df1d6ab6', // and the Senate "Smith" of 2026F is Carlos Guillermo Smith (SD-17)
      'KY 2021RS upper c56fc398>230c230d', // 4.x KY: Senate "Nemes" is Sen. Mike Nemes, not Rep. Jason Nemes
      'KY 2021SS upper c56fc398>230c230d',
      'KY 2024RS upper c56fc398>230c230d', // 2024RS: the Senate's Nemes, Meredith, Smith, Thomas, Williams, Wilson
      'KY 2024RS upper f013115a>8915acb8',
      'KY 2024RS upper 5764151d>209d5334',
      'KY 2024RS upper ec846db3>42b259db',
      'KY 2024RS upper 66619aa2>6aa07729',
      'KY 2024RS upper 716d7b2c>64af8584',
      'NC 2019 lower 10ce1e75>2e4190b3', // 4.x NC: House "Clark" is Rep. Christy Clark, not Sen. Ben Clark
      'NC 2019 lower 943ef692>4c3a1120', // and House "Hunt" is Rep. Rachel Hunt, not former Sen. Neal Hunt
      'MI 2021-2022 upper cbfd5eae>f5052714',
      'TX 892 upper 2d5f629c>06aed58e',
      'TX 892 upper ab3ddc65>682e8ef8',
      'TX 892 upper 45f3ddfb>dee454b1',
      'TX 892 upper d9f32e07>98bef50a',
      'WI 2023S1 lower eba6f26b>ce3fcf14', // disk-gaps W8: Assembly "Johnson" is Rep. Scott Johnson, not Sen. LaTonya Johnson
      'WI 2026S1 upper 17b43cb0>eba6f26b', // and the Senate "Johnson" of 2026S1 is LaTonya Johnson, not Rep. Tara Johnson
      'FL 2021 upper 846cffa2>afd55a58', // 9x FL: Senate "Rodriguez" is Sen. Ana Maria Rodriguez, not Rep. Anthony Rodriguez
      'FL 2021A upper 846cffa2>afd55a58',
      'FL 2021B upper 846cffa2>afd55a58',
      'FL 2022 upper 846cffa2>afd55a58',
      'FL 2022A upper 846cffa2>afd55a58',
      'FL 2022A lower 3b65ecb0>f0ceb5da', // House "Garcia" of 2022A is Rep. Alina García (HD-115), not Sen. Ileana Garcia
      'FL 2022C upper 846cffa2>afd55a58',
      'FL 2022D upper 846cffa2>afd55a58',
      'FL 2024 upper f0ceb5da>3b65ecb0', // and the Senate "Garcia" of 2024 is Ileana, not Alina
      'TN 114S1 upper 4dbbf89b>83e732c5', // Senate "Johnson" is Sen. Jack Johnson, not Rep. Gloria Johnson (Senate roll calls, capitol.tn.gov)
      'TN 114S1 upper 67643e56>46b6a1b2',
      'TN 114S1 upper f7006293>fa4bd8d0',
      'TN 114S1 upper c8be1020>cb6c477c',
      'TN 114S1 upper 8765a8d9>80bf42b1',
      'TN 114S2 upper 4dbbf89b>83e732c5',
      'TN 114S2 upper 67643e56>46b6a1b2',
      'TN 114S2 upper f7006293>fa4bd8d0',
      'TN 114S2 upper c8be1020>cb6c477c',
      'TN 114S2 upper 8765a8d9>80bf42b1',
      'NC 2025 lower 37e615d5>11c5404c', // 4x NC item 3: House "Johnson" is Rep. Jake Johnson, not Sen. Todd Johnson
      'NC 2025E1 upper 11c5404c>37e615d5', // and the Senate "Johnson" of 2025E1 is Todd Johnson, not Jake Johnson
      'WI 2025 upper 17b43cb0>eba6f26b', // 4x WI item 4: Senate "Johnson" of 2025 is LaTonya Johnson, not Rep. Tara Johnson (sv0202)
      'KY 2025RS upper f013115a>8915acb8', // 4x KY item 3: 2025RS ties the six Senate surnames to the representatives
      'KY 2025RS upper c56fc398>230c230d',
      'KY 2025RS upper 5764151d>209d5334',
      'KY 2025RS upper ec846db3>42b259db',
      'KY 2025RS upper 66619aa2>6aa07729',
      'KY 2025RS upper 716d7b2c>64af8584',
      'KY 2026RS lower 8915acb8>f013115a', // and 2026RS the House's Meredith, Smith, Thomas, Williams, Wilson to the senators
      'KY 2026RS lower 209d5334>5764151d',
      'KY 2026RS lower 42b259db>ec846db3',
      'KY 2026RS lower 6aa07729>66619aa2',
      'KY 2026RS lower 64af8584>716d7b2c',
      'TN 113 lower 46b6a1b2>67643e56', // 4x TN item 3: 113's House Powers, Stevens, White are the representatives
      'TN 113 lower cb6c477c>c8be1020',
      'TN 113 lower 80bf42b1>8765a8d9',
      'TN 113 upper 67643e56>46b6a1b2', // and its Senate Powers, Stevens, White the senators (SB 269 roll calls)
      'TN 113 upper c8be1020>cb6c477c',
      'TN 113 upper 8765a8d9>80bf42b1',
      'MS 2026 lower fcb35ef2>9b8df60b', // 4x MS item 2: the House's bare Barnett, Blackmon, Blackwell, Johnson, Ladner, Taylor,
      'MS 2026 lower 3b2b3cb2>c38da14f', // Thompson and Williams are the representatives, not the senators (HB 534 House sheet)
      'MS 2026 lower b58c7115>4a046f0b',
      'MS 2026 lower 20510bb3>0de22359',
      'MS 2026 lower 7aef9236>53869ff4',
      'MS 2026 lower b273517c>74ef0a3e',
      'MS 2026 lower eaa39996>f8b65fd8',
      'MS 2026 lower 5f65f3a3>c730cb69',
      'MS 2024 lower fcb35ef2>9b8df60b', // 9x MS house-surname (fu3 B5): the same House surnames in the older sessions (CA_0714)
      'MS 2024 lower 3b2b3cb2>c38da14f',
      'MS 2024 lower b58c7115>4a046f0b',
      'MS 2024 lower 20510bb3>0de22359',
      'MS 2024 lower 7aef9236>53869ff4',
      'MS 2024 lower eaa39996>f8b65fd8',
      'MS 20241E lower fcb35ef2>9b8df60b',
      'MS 20241E lower 3b2b3cb2>c38da14f',
      'MS 20241E lower b58c7115>4a046f0b',
      'MS 20241E lower 20510bb3>0de22359',
      'MS 20241E lower 7aef9236>53869ff4',
      'MS 20241E lower eaa39996>f8b65fd8',
      'MS 20242E lower fcb35ef2>9b8df60b',
      'MS 20242E lower 3b2b3cb2>c38da14f',
      'MS 20242E lower b58c7115>4a046f0b',
      'MS 20242E lower 20510bb3>0de22359',
      'MS 20242E lower 7aef9236>53869ff4',
      'MS 20242E lower eaa39996>f8b65fd8',
      'MS 20251E lower fcb35ef2>9b8df60b',
      'MS 20251E lower 3b2b3cb2>c38da14f',
      'MS 20251E lower b58c7115>4a046f0b',
      'MS 20251E lower 20510bb3>0de22359',
      'MS 20251E lower 7aef9236>53869ff4',
      'MS 20251E lower b273517c>74ef0a3e',
      'MS 20251E lower eaa39996>f8b65fd8',
      'MS 20261E lower fcb35ef2>9b8df60b',
      'MS 20261E lower 3b2b3cb2>c38da14f',
      'MS 20261E lower b58c7115>4a046f0b',
      'MS 20261E lower 20510bb3>0de22359',
      'MS 20261E lower 7aef9236>53869ff4',
      'MS 20261E lower b273517c>74ef0a3e',
      'MS 20261E lower eaa39996>f8b65fd8',
      'MS 20261E lower 5f65f3a3>c730cb69',
      'KS 2021S1 upper d0726d0a>43caafd7',
      'MS 20171E upper 9b8df60b>fcb35ef2', // fu5: the one Legislature "Barnett" label, routed to Shane; Senate rows are Juan's
    ]);
    const H = 'state\tsession\tchamber\tfrom_person\tto_person\tevidence\tchecked\tnote';
    const a = 'ocd-person/12d661c2-2391-4504-973d-e905022d3134', b = 'ocd-person/3484e323-b1a2-4c41-ad9f-8153445f8cd4';
    const row = (c: string, f = a, t2 = b, ev = 'https://x') => `HI\t2025\t${c}\t${f}\t${t2}\t${ev}\t2026-12-08\tn`;
    expect(parseChamberPersonFixes([H, row('upper')].join('\n'))).toHaveLength(1);
    expect(() => parseChamberPersonFixes([H, row('joint')].join('\n'))).toThrow(/upper or lower/);
    expect(() => parseChamberPersonFixes([H, row('upper', a, a)].join('\n'))).toThrow(/two ocd-person ids/);
    expect(() => parseChamberPersonFixes([H, row('upper', a, b, 'none')].join('\n'))).toThrow(/evidence/);
    expect(() => parseChamberPersonFixes([H, row('upper'), row('upper')].join('\n'))).toThrow(/listed twice/);
  });
});

describe('planOpenStatesImport: one bill under two bill objects (bill-copies.tsv, task 75)', () => {
  // The fixture's HB 1001 (ocd-bill/b1, roll call ocd-vote/v1) is listed again as "HB 1001C" (ocd-bill/b1c), as Indiana
  // 2024's re-scrape listed SJR 19 again as "SJ 19": same title, page and sponsors; v1c is v1 again (same source page),
  // and v9c is a roll call only the copy carries.
  function copyExtract(o: { title?: string; source?: string; sponsor?: string; v1cVoter?: string; sponsorRows?: string[] } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-billcopy-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const add = (f: string, lines: string[]) => fs.appendFileSync(path.join(dir, `${f}.tsv`), lines.join('\n') + '\n');
    add('bill', [`x\tocd-bill/b1c\tHB 1001C\t${o.title ?? 'Concerning\\ttabs and \\\\ slashes.'}\t{bill}\t{"OTHER LABELS"}\tsess-1\t2019-01-20T05:00:00+00:00\t2019-04-10\tEffective date 7/28/2019.\t2019-03-01T05:00:00+00:00`]);
    add('billsource', [`s1c\t\t${o.source ?? 'https://app.leg.wa.gov//billsummary?BillNumber=1001&Year=2019'}\tocd-bill/b1c`]);
    add('billsponsorship', o.sponsorRows ?? [`sp1c\tAlpha\tperson\tt\tprimary\tocd-bill/b1c\t\\N\t${o.sponsor ?? 'ocd-person/A'}`, 'sp2c\tXavier\tperson\tf\tcosponsor\tocd-bill/b1c\t\\N\tocd-person/X']);
    add('voteevent', [
      '.\tocd-vote/v1c\t\t3rd Reading & Final Passage\t{}\t2019-03-01\tpass\tocd-bill/b1c\t\\N\tsess-1\tocd-organization/house',
      '.\tocd-vote/v9c\t\tConcurrence\t{}\t2019-03-05\tpass\tocd-bill/b1c\t\\N\tsess-1\tocd-organization/house',
    ]);
    add('votecount', ['c1c\tyes\t3\tocd-vote/v1c', 'c2c\tno\t1\tocd-vote/v1c', 'c3c\tabsent\t1\tocd-vote/v1c', 'c9c\tyes\t1\tocd-vote/v9c']);
    add('personvote', [
      'p1c\tyes\tAlpha\t\tocd-vote/v1c\tocd-person/A', `p2c\t${o.v1cVoter ?? 'no'}\tBeta\t\tocd-vote/v1c\tocd-person/B`, 'p3c\tyes\tXavier\t\tocd-vote/v1c\tocd-person/X',
      'p4c\tyes\tAlpha\t\tocd-vote/v1c\t\\N', 'p5c\tabsent\tCarter\t\tocd-vote/v1c\tocd-person/C', 'p9c\tyes\tAlpha\t\tocd-vote/v9c\tocd-person/A',
    ]);
    fs.writeFileSync(path.join(dir, 'votesource.tsv'), ['id\tnote\turl\tvote_event_id', 'vs1\t\thttps://leg.wa.gov/rc/1\tocd-vote/v1', 'vs1c\t\thttps://leg.wa.gov//rc/1\tocd-vote/v1c', 'vs9c\t\thttps://leg.wa.gov/rc/9\tocd-vote/v9c'].join('\n') + '\n');
    return dir;
  }
  const ROW = { state: 'WA', session: '2019-2020', copyBill: 'HB 1001C', keptBill: 'HB 1001', evidence: 'https://app.leg.wa.gov/billsummary?BillNumber=1001&Year=2019', checked: '2026-12-08', note: '' };
  const run = (dir: string, billCopies: BillCopy[]) => planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query, billCopies,
  });

  it('plans the kept bill only, unchanged; leaves out the copy roll call the kept bill carries; moves the one only the copy carries', async () => {
    const dir = copyExtract();
    const [base] = await run(FIXTURE, []);
    const [p] = await run(dir, [ROW]);
    expect(p.bills.map((b) => b.number)).toEqual(['HB 1001', 'SB 5002']);
    expect(p.bills.find((b) => b.number === 'HB 1001')).toEqual(base.bills.find((b) => b.number === 'HB 1001'));
    expect(p.billCopies).toEqual({ bills: 1, rollCallsDropped: 1, rollCallsMoved: 1, pairs: [{
      copyBill: 'HB 1001C', keptBill: 'HB 1001', copyExternalId: 'ocd-bill/b1c', keptExternalId: 'ocd-bill/b1',
      droppedRollCalls: { 'ocd-vote/v1c': 'ocd-vote/v1' }, movedRollCalls: ['ocd-vote/v9c'] }] });
    expect(p.votes.filter((v) => v.externalVoteId === 'ocd-vote/v1c')).toEqual([]);
    expect(p.votes.filter((v) => v.externalVoteId === 'ocd-vote/v9c').map((v) => [v.politicianId, v.billExternalId])).toEqual([['pol-A', 'ocd-bill/b1']]);
    expect(p.votes.filter((v) => v.externalVoteId === 'ocd-vote/v1')).toEqual(base.votes.filter((v) => v.externalVoteId === 'ocd-vote/v1'));
    expect(p.counts.cosponsors).toBe(base.counts.cosponsors);
    expect(p.counts.rollCalls).toBe(base.counts.rollCalls + 1);
  });

  it('control: without the row the copy is planned as a second bill, and its roll calls with it', async () => {
    const [p] = await run(copyExtract(), []);
    expect(p.bills.map((b) => b.number)).toEqual(['HB 1001', 'HB 1001C', 'SB 5002']);
    expect(p.votes.some((v) => v.externalVoteId === 'ocd-vote/v1c')).toBe(true);
    expect(p.billCopies).toBeUndefined();
  });

  it('refuses a row whose objects are not shown to be one bill: title, page or sponsors differ', async () => {
    await expect(run(copyExtract({ title: 'Concerning parks.' }), [ROW])).rejects.toThrow(/titles differ/);
    await expect(run(copyExtract({ source: 'https://app.leg.wa.gov/billsummary?BillNumber=1002&Year=2019' }), [ROW])).rejects.toThrow(/same source page/);
    await expect(run(copyExtract({ sponsor: 'ocd-person/B' }), [ROW])).rejects.toThrow(/sponsors differ/);
  });

  it('accepts sponsors listed differently when the copy holds no sponsorship of a held member the kept bill lacks (SD 2022 HJR 1 = HJR 5001)', async () => {
    const sp = (id: string, name: string, primary: 't' | 'f', person: string) => `${id}\t${name}\tperson\t${primary}\t${primary === 't' ? 'primary' : 'cosponsor'}\tocd-bill/b1c\t\\N\t${person}`;
    const [base] = await run(FIXTURE, []);
    // Fewer sponsors (Xavier missing), and one the kept bill lacks who resolves to nobody we would store (C: a name match only).
    for (const rows of [[sp('sp1c', 'Alpha', 't', 'ocd-person/A')], [sp('sp1c', 'Alpha', 't', 'ocd-person/A'), sp('sp2c', 'Carter', 'f', 'ocd-person/C')]]) {
      const [p] = await run(copyExtract({ sponsorRows: rows }), [ROW]);
      expect(p.bills.map((b) => b.number)).toEqual(['HB 1001', 'SB 5002']);
      expect(p.bills.find((b) => b.number === 'HB 1001')).toEqual(base.bills.find((b) => b.number === 'HB 1001'));
    }
    // A held member the kept bill lacks (B), or the same member with another primary flag (A as a cosponsor): refused.
    await expect(run(copyExtract({ sponsorRows: [sp('sp1c', 'Alpha', 't', 'ocd-person/A'), sp('sp2c', 'Beta', 'f', 'ocd-person/B')] }), [ROW])).rejects.toThrow(/would lose 1 sponsorship\(s\) of a member we hold \(pol-B\|false\)/);
    await expect(run(copyExtract({ sponsorRows: [sp('sp1c', 'Alpha', 'f', 'ocd-person/A')] }), [ROW])).rejects.toThrow(/would lose 1 sponsorship\(s\) of a member we hold \(pol-A\|false\)/);
  });

  it('refuses a copy roll call that cites the kept roll call\'s page but differs from it (one voter)', async () => {
    await expect(run(copyExtract({ v1cVoter: 'yes' }), [ROW])).rejects.toThrow(/cites the same source page as ocd-vote\/v1 .* differ/);
  });

  it('refuses a copy roll call with the data of a kept roll call but another source page: undecided, never moved', async () => {
    const dir = copyExtract();
    fs.writeFileSync(path.join(dir, 'votesource.tsv'), ['id\tnote\turl\tvote_event_id', 'vs1\t\thttps://leg.wa.gov/rc/1\tocd-vote/v1', 'vs1c\t\thttps://leg.wa.gov/rc/2\tocd-vote/v1c'].join('\n') + '\n');
    await expect(run(dir, [ROW])).rejects.toThrow(/has the data of a roll call of HB 1001 but cites another source page/);
  });

  it('refuses a row naming a bill the extract does not hold in a planned session; ignores one of another state or session', async () => {
    await expect(run(copyExtract(), [{ ...ROW, copyBill: 'HB 9999' }])).rejects.toThrow(/holds 0 bill object\(s\) HB 9999/);
    const [p] = await run(copyExtract(), [{ ...ROW, state: 'IN' }, { ...ROW, session: '2017-2018' }]);
    expect(p.billCopies).toBeUndefined();
  });

  it('parses the reviewed file (IN 2024: 79 resolutions, short form left out; SD 2022: HJR 1 = HJR 5001) and refuses malformed rows', () => {
    const rows = loadBillCopies().filter((r) => !r.keptSession);
    expect(rows.length).toBe(80);
    const inRows = rows.filter((r) => r.state === 'IN');
    expect(inRows.length).toBe(79);
    expect(inRows.every((r) => r.session === '2024' && /^(SJ|SC|HJ|HC) \d+$/.test(r.copyBill) && r.keptBill === r.copyBill.replace(' ', 'R '))).toBe(true);
    expect(rows.filter((r) => r.state !== 'IN').map((r) => [r.state, r.session, r.copyBill, r.keptBill])).toEqual([['SD', '2022', 'HJR 1', 'HJR 5001']]);
    const H = 'state\tsession\tcopy_bill\tkept_bill\tevidence\tchecked\tnote';
    const row = (c = 'SJ 19', k = 'SJR 19', ev = 'https://iga.in.gov/x') => `IN\t2024\t${c}\t${k}\t${ev}\t2026-12-08\tn`;
    expect(parseBillCopies([H, row()].join('\n'))).toHaveLength(1);
    expect(() => parseBillCopies([H, row('SJ 19', 'SJ 19')].join('\n'))).toThrow(/two bill identifiers/);
    expect(() => parseBillCopies([H, row('SJ 19', 'SJR 19', 'none')].join('\n'))).toThrow(/evidence/);
    expect(() => parseBillCopies([H, row(), row()].join('\n'))).toThrow(/listed twice/);
    expect(() => parseBillCopies([H, row(), row('SJR 19', 'SJR 20')].join('\n'))).toThrow(/both as a copy and as kept/);
    expect(sourceKey('https://in-proxy.openstates.org//2024/rollcalls/X')).toBe(sourceKey('https://in-proxy.openstates.org/2024/rollcalls/X'));
  });
});

describe('planOpenStatesImport: a copy of a bill of another session (bill-copies.tsv kept_session, ND 2021 special)', () => {
  // The dump files ND's 2021 special-session bills under the regular session 67 too. Here the fixture session 2019-2020 holds
  // "HB 1001" of a special session (ocd-bill/bs1) beside its own bills; the kept bill is in a session not planned.
  function crossExtract(o: { withVote?: boolean } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-billcopy-x-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const add = (f: string, lines: string[]) => fs.appendFileSync(path.join(dir, `${f}.tsv`), lines.join('\n') + '\n');
    add('bill', ['x\tocd-bill/bs1\tHB 1504\tConcerning a special session.\t{bill}\t{}\tsess-1\t2019-11-08T05:00:00+00:00\t2019-11-12\tFiled.\t\\N']);
    add('billsource', ['ss1\t\thttps://www.ndlegis.gov/assembly/67-2021/special/bill-overview/bo1504.html\tocd-bill/bs1']);
    add('billsponsorship', ['sps1\tAlpha\tperson\tf\tcosponsor\tocd-bill/bs1\t\\N\tocd-person/A']);
    if (o.withVote) {
      add('voteevent', ['.\tocd-vote/vs1\t\tPassage\t{}\t2019-11-10\tpass\tocd-bill/bs1\t\\N\tsess-1\tocd-organization/house']);
      add('votecount', ['cs1\tyes\t1\tocd-vote/vs1']);
      add('personvote', ['ps1\tyes\tAlpha\t\tocd-vote/vs1\tocd-person/A']);
    }
    return dir;
  }
  const ROW: BillCopy = { state: 'WA', session: '2019-2020', copyBill: 'HB 1504', keptBill: 'HB 1504', keptSession: '2019S1', evidence: 'https://www.ndlegis.gov/assembly/67-2021/special/bill-overview/bo1504.html', checked: '2026-12-10', note: '' };
  const run = (dir: string, billCopies: BillCopy[]) => planOpenStatesImport({
    state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query, billCopies,
  });

  it('leaves the copy out of its session (bill, sponsors); the rest of the plan is unchanged', async () => {
    const [base] = await run(FIXTURE, []);
    const [p] = await run(crossExtract(), [ROW]);
    expect(p.bills).toEqual(base.bills);
    expect(p.votes).toEqual(base.votes);
    expect(p.counts.cosponsors).toBe(base.counts.cosponsors);
    expect(p.billCopies).toEqual({ bills: 1, rollCallsDropped: 0, rollCallsMoved: 0, pairs: [{
      copyBill: 'HB 1504', keptBill: 'HB 1504', keptSession: '2019S1', copyExternalId: 'ocd-bill/bs1', keptExternalId: '', droppedRollCalls: {}, movedRollCalls: [] }] });
  });

  it('control: without the row the copy is planned as a bill of the session', async () => {
    const [p] = await run(crossExtract(), []);
    expect(p.bills.map((b) => b.number)).toContain('HB 1504');
    expect(p.billCopies).toBeUndefined();
  });

  it('refuses a copy that carries a roll call (never moved across sessions), and a row naming a bill the session lacks', async () => {
    await expect(run(crossExtract({ withVote: true }), [ROW])).rejects.toThrow(/carries roll call ocd-vote\/vs1; a roll call is never moved across sessions/);
    await expect(run(crossExtract(), [{ ...ROW, copyBill: 'HB 9999', keptBill: 'HB 9999' }])).rejects.toThrow(/holds 0 bill object\(s\) HB 9999 in this session/);
  });

  it('the reviewed file: ND 67 lists the 21 bills of the 2021 special session (kept in 67S1), each the same number', () => {
    const nd = loadBillCopies().filter((r) => r.keptSession);
    expect(nd.length).toBe(21);
    expect(nd.every((r) => r.state === 'ND' && r.session === '67' && r.keptSession === '67S1' && r.copyBill === r.keptBill && r.evidence.includes('/67-2021/special/'))).toBe(true);
  });

  it('parses kept_session (optional 8th column) and refuses kept_session equal to session', () => {
    const H8 = 'state\tsession\tcopy_bill\tkept_bill\tevidence\tchecked\tnote\tkept_session';
    const r7 = 'IN\t2024\tSJ 19\tSJR 19\thttps://iga.in.gov/x\t2026-12-08\tn';
    const r8 = (k = '67S1') => `ND\t67\tHB 1504\tHB 1504\thttps://ndlegis.gov/x\t2026-12-10\tn\t${k}`;
    expect(parseBillCopies([H8, r7, r8()].join('\n')).map((r) => r.keptSession)).toEqual([undefined, '67S1']);
    expect(() => parseBillCopies([H8, r8('67')].join('\n'))).toThrow(/kept_session equals session/);
    expect(() => parseBillCopies(['state\tsession\tcopy_bill\tkept_bill\tevidence\tchecked\tnote', r8()].join('\n'))).toThrow(/8 fields, want 7/);
    expect(() => parseBillCopies([H8, r8(), r8()].join('\n'))).toThrow(/listed twice/);
  });
});

/**
 * A roll call whose listed voters leave out a whole side its own totals count (Idaho, bill-history 4.x ID, 2026-12-08): on
 * a tie, the dump lists the ayes as "no" and drops the nays (2024 S 1323, Senate veto override, 17-17-1: the 17 "no" voters
 * are the record's 17 AYES). Its member votes are wrong, so the roll call is left out in TALLY_CHECKED_STATES.
 */
describe('missing side (TALLY_CHECKED_STATES)', () => {
  it('missingSide: a side with a total and no listed voter, when some voter is listed', () => {
    expect(missingSide({ yes: 17, no: 17 }, { yes: 0, no: 17, listed: 18 })).toBe(true);
    expect(missingSide({ yes: 3, no: 1 }, { yes: 3, no: 0, listed: 4 })).toBe(true);
    expect(missingSide({ yes: 36, no: 23 }, { yes: 35, no: 23, listed: 60 })).toBe(false); // off by one: kept
    expect(missingSide({ yes: 0, no: 0 }, { yes: 0, no: 0, listed: 0 })).toBe(false);      // nothing listed: writes nothing anyway
    expect(missingSide({ yes: 30, no: 0 }, { yes: 30, no: 0, listed: 30 })).toBe(false);
  });

  it('leaves the roll call out of a tally-checked state, and only there', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-tally-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const pv = path.join(dir, 'personvote.tsv');
    const before = fs.readFileSync(pv, 'utf8');
    const after = before.split('\n').map((l) => (l.includes('\tocd-vote/v1\t') ? l.replace('\tyes\t', '\tno\t') : l)).join('\n');
    expect(after).not.toBe(before); // the tamper applied: v1 lists no "yes" voter, though its totals count 3
    fs.writeFileSync(pv, after);
    const run = async () => only(await planOpenStatesImport({ state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: fakeQuery().query }), '2019-2020');
    const plain = await run();
    expect(plain.counts.rollCalls).toBe(1);
    expect(plain.counts.rollCallsMissingSide).toBe(0);
    TALLY_CHECKED_STATES.add('WA');
    try {
      const p = await run();
      expect(p.counts.rollCalls).toBe(0);
      expect(p.counts.memberVotes).toBe(0);
      expect(p.votes).toEqual([]);
      expect(p.counts.rollCallsMissingSide).toBe(1);
    } finally {
      TALLY_CHECKED_STATES.delete('WA');
    }
  });
});

// Georgia (task 9x GA, 2026-12-09): the dump lists both House members of a shared family name on one roll call under ONE
// voter_id, the district only in personvote.note ("CAMPBELL 35TH" and "CAMPBELL 171ST"). Keep the listing whose note names
// the held person's seat on the roll call's date (our office terms); refuse the vote when neither or both match. Never by order.
describe('one person id listed twice on a roll call, the district in the note (GA namesakes)', () => {
  type Seat = { pid: string; district_type: string; label: string; term_start: string | null; term_end: string | null };
  function namesakeExtract(listings: Array<[option: string, note: string]>, voterId = 'ocd-person/A') {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'os-namesake-'));
    for (const f of fs.readdirSync(FIXTURE)) fs.copyFileSync(path.join(FIXTURE, f), path.join(dir, f));
    const pv = fs.readFileSync(path.join(FIXTURE, 'personvote.tsv'), 'utf8').trimEnd().split('\n')
      .filter((l) => !(l.includes('\tocd-vote/v1\t') && l.endsWith('\tocd-person/A')));
    fs.writeFileSync(path.join(dir, 'personvote.tsv'), [...pv, ...listings.map(([o, n], i) => `ns${i}\t${o}\tALPHA\t${n}\tocd-vote/v1\t${voterId}`)].join('\n') + '\n');
    return dir;
  }
  function seatQuery(seats: Seat[]) {
    const base = fakeQuery();
    const calls: string[] = [];
    const query = async (sql: string, params: unknown[]) => {
      if (sql.includes('office_terms')) {
        calls.push(sql);
        const wanted = new Set(params[0] as string[]);
        return { rows: seats.filter((s) => wanted.has(s.pid)) };
      }
      return base.query(sql, params);
    };
    return { query, calls };
  }
  const seat = (label: string, over: Partial<Seat> = {}): Seat => ({ pid: 'pol-A', district_type: 'STATE_LOWER', label: `State House District ${label}`, term_start: null, term_end: null, ...over });
  const runNs = async (dir: string, seats: Seat[]) => {
    const q = seatQuery(seats);
    const p = only(await planOpenStatesImport({ state: 'WA', extractDir: dir, sessions: ['2019-2020'], crosswalk: parseCrosswalk(CROSSWALK), query: q.query }), '2019-2020');
    return { p, calls: q.calls, a: p.votes.filter((v) => v.politicianId === 'pol-A' && v.externalVoteId === 'ocd-vote/v1') };
  };

  it("keeps the listing whose note names the held person's seat, whichever comes first", async () => {
    for (const listings of [[['no', '35TH'], ['yes', '171ST']], [['yes', '171ST'], ['no', '35TH']]] as Array<Array<[string, string]>>) {
      const { p, a } = await runNs(namesakeExtract(listings), [seat('171')]);
      expect(a.map((v) => v.position)).toEqual(['yea']);
      expect(p.namesakes).toMatchObject({ kept: 1, refused: [] });
    }
  });

  it('refuses the vote when no listing names the seat, when the person holds no seat, or when both match', async () => {
    const two: Array<[string, string]> = [['no', '35TH'], ['yes', '171ST']];
    for (const seats of [[seat('99')], [], [seat('35'), seat('171')]]) {
      const { p, a } = await runNs(namesakeExtract(two), seats);
      expect(a).toEqual([]);
      expect(p.namesakes?.kept).toBe(0);
      expect(p.namesakes?.refused).toEqual([expect.objectContaining({ voteEventId: 'ocd-vote/v1', personId: 'ocd-person/A', notes: ['35TH', '171ST'] })]);
    }
  });

  it("reads the seat of the roll call's chamber and date only", async () => {
    const two: Array<[string, string]> = [['no', '35TH'], ['yes', '171ST']];
    // a Senate seat 171, or a House seat 171 whose term does not cover 2019-03-01: neither counts
    for (const s of [seat('171', { district_type: 'STATE_UPPER', label: 'State Senate District 171' }), seat('171', { term_end: '2019-01-10' }), seat('171', { term_start: '2019-03-02' })]) {
      const { a } = await runNs(namesakeExtract(two), [s, seat('35', { term_end: '2018-12-31' })]);
      expect(a).toEqual([]);
    }
    const { a } = await runNs(namesakeExtract(two), [seat('171', { term_start: '2019-01-14' }), seat('35', { term_end: '2018-12-31' })]);
    expect(a.map((v) => v.position)).toEqual(['yea']);
  });

  it('leaves a person listed twice with no district note as before, and asks for no seat', async () => {
    const { p, a, calls } = await runNs(namesakeExtract([['no', ''], ['yes', '']]), [seat('171')]);
    expect(a.map((v) => v.position)).toEqual(['nay']); // unchanged: the first listing (this rule needs a note)
    expect(calls).toEqual([]);
    expect(p.namesakes).toBeUndefined();
  });
});
