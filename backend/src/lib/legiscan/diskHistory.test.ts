import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { diskDatasetReader, diskSessionName, openDiskDataset, parseCorrections, planDiskSession, type Correction } from './diskHistory.js';

const HASH = '0123456789abcdef0123456789abcdef';
let root: string;

/** A LegiScan dataset folder as research saved it: .legiscan.json, IN/<session>/{bill,vote,people}, hash.md5. */
function makeDataset(opts: { sessionId?: number; hash?: string; noteHash?: string; voteless?: boolean; twins?: boolean; undated?: boolean } = {}): string {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-disk-'));
  const sid = opts.sessionId ?? 1408;
  const dir = path.join(root, `IN-${sid}`);
  const ses = path.join(dir, 'IN', '2017-2017_Regular_Session');
  for (const d of ['bill', 'vote', 'people']) fs.mkdirSync(path.join(ses, d), { recursive: true });
  fs.writeFileSync(path.join(dir, '.legiscan.json'), JSON.stringify({ session_id: sid, state: 'IN', dataset_hash: opts.noteHash ?? HASH }));
  fs.writeFileSync(path.join(ses, 'hash.md5'), opts.hash ?? HASH);
  const person = (id: number, name: string, extra: object = {}) =>
    fs.writeFileSync(path.join(ses, 'people', `${id}.json`), JSON.stringify({ person: { people_id: id, name, role: 'Rep', district: 'HD-001', committee_id: 0, ...extra } }));
  person(1, 'Held One'); person(2, 'Held Two'); person(3, 'Not Held'); person(4, 'Twice Linked');
  person(90, 'Ways and Means', { committee_sponsor: 1, committee_id: 77 });
  const bill = (id: number, num: string, body: object) =>
    fs.writeFileSync(path.join(ses, 'bill', `${num}.json`), JSON.stringify({ bill: { bill_id: id, bill_number: num, title: `t${id}`, ...body } }));
  bill(100, 'HB1001', {
    description: ' Taxes. ', status: 4, status_desc: 'Passed', url: 'https://x/HB1001',
    history: [{ date: '2017-01-05' }], subjects: [{ subject_name: 'Taxation' }, { subject_name: 'Taxation' }],
    sponsors: [
      { people_id: 2, sponsor_order: 1 }, { people_id: 1, sponsor_order: 2 }, { people_id: 3, sponsor_order: 3 },
      { people_id: 90, sponsor_order: 4, committee_sponsor: 1, committee_id: 77 }, { people_id: 4, sponsor_order: 5 },
    ],
    votes: [{ roll_call_id: 500 }, { roll_call_id: 500 }, { roll_call_id: 501 }, { roll_call_id: 999 },
      ...(opts.twins ? [{ roll_call_id: 504 }, { roll_call_id: 505 }, { roll_call_id: 506 }] : [])],
  });
  bill(101, 'HB1002', { sponsors: [{ people_id: 3, sponsor_order: 1 }], votes: [{ roll_call_id: 502 }] });
  if (opts.voteless) bill(102, 'HB1003', { sponsors: [{ people_id: 1, sponsor_order: 1 }], votes: [] });
  const rc = (id: number, billId: number, body: object) =>
    fs.writeFileSync(path.join(ses, 'vote', `${id}.json`), JSON.stringify({ roll_call: { roll_call_id: id, bill_id: billId, ...body } }));
  rc(500, 100, {
    date: opts.undated ? '0000-00-00' : '2017-02-27', desc: 'House - Third reading', yea: 68, nay: 29, passed: 1, chamber: 'H',
    votes: [{ people_id: 1, vote_text: 'Yea' }, { people_id: 2, vote_text: 'Nay' }, { people_id: 3, vote_text: 'Yea' }, { people_id: 4, vote_text: 'Yea' }],
  });
  rc(501, 100, { date: '', desc: 'Senate - Third reading', yea: 40, nay: 9, passed: 0, chamber: 'S', votes: [{ people_id: 3, vote_text: 'Yea' }] });
  rc(502, 999, { date: '2017-03-01', votes: [{ people_id: 1, vote_text: 'Yea' }] }); // names another bill
  rc(503, 100, { date: '2017-03-02', votes: [{ people_id: 1, vote_text: 'Yea' }] }); // no bill points at it
  if (opts.twins) {
    // 504: a look-alike of 500 (same bill, date, chamber, totals and question but its "RC #"); 506: the same key, no voter;
    // 505: a Senate roll call.
    rc(504, 100, {
      date: '2017-02-27', desc: 'House - Third reading RC # 12', yea: 68, nay: 29, passed: 1, chamber: 'H',
      votes: [{ people_id: 1, vote_text: 'Yea' }, { people_id: 2, vote_text: 'Nay' }],
    });
    rc(506, 100, { date: '2017-02-27', desc: 'House - Third reading', yea: 68, nay: 29, passed: 1, chamber: 'H', votes: [] });
    rc(505, 100, { date: '2017-03-05', desc: 'Read 3rd time', yea: 20, nay: 11, passed: 1, chamber: 'S', votes: [{ people_id: 1, vote_text: 'Nay' }] });
  }
  return root;
}

afterEach(() => { if (root) fs.rmSync(root, { recursive: true, force: true }); });

const entry = { session_id: 1408, year_start: 2017, year_end: 2017, special: 0, dataset_hash: HASH, access_key: 'k' };
const bridge = new Map([[1, 'pol-1'], [2, 'pol-2'], [4, 'pol-4']]);

describe('openDiskDataset', () => {
  it('opens a real dataset folder', () => {
    const ds = openDiskDataset(makeDataset(), 'IN', 1408);
    expect([ds.billFiles.length, ds.voteFiles.length, ds.peopleFiles.length, ds.hash]).toEqual([2, 4, 5, HASH]);
  });
  it("refuses a folder whose hash.md5 is not our note's hash", () => {
    expect(() => openDiskDataset(makeDataset({ hash: 'ffff' }), 'IN', 1408)).toThrow(/hash\.md5 ffff differs/);
  });
  it('refuses a made-up session id (convert.py range, ADR 0009 § 5)', () => {
    expect(() => openDiskDataset(makeDataset({ sessionId: 900104 }), 'IN', 900104)).toThrow(/made-up range/);
  });
  it('refuses a folder that is another session', () => {
    makeDataset();
    fs.renameSync(path.join(root, 'IN-1408'), path.join(root, 'IN-1526'));
    expect(() => openDiskDataset(root, 'IN', 1526)).toThrow(/names IN-1408/);
  });
});

describe('planDiskSession', () => {
  const plan = () => planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, ambiguous: new Set([4]) });

  it("writes the weekly importer's ids and fields, with a legiscan session row", () => {
    const p = plan();
    expect(p.session).toEqual({ externalId: '1408', jurisdiction: 'indiana', name: '2017 Indiana Regular Session', startDate: null, endDate: null, isCurrent: false, source: 'legiscan' });
    const b = p.bills.find((x) => x.externalId === 'legiscan-100')!;
    expect(b).toMatchObject({ number: 'HB1001', summary: 'Taxes.', rawStatus: '4', introducedAt: '2017-01-05', url: 'https://x/HB1001', subjects: ['Taxation'] });
  });

  it('attaches people only through the bridge: sponsor_order 1 is the sponsor, other held people cosponsors', () => {
    const b = plan().bills.find((x) => x.externalId === 'legiscan-100')!;
    expect(b.sponsorId).toBe('pol-2');
    expect(b.cosponsorIds).toEqual(['pol-1']);
    expect(plan().bills.find((x) => x.externalId === 'legiscan-101')!.sponsorId).toBeNull();
  });

  it('counts what it skips, by reason; a committee sponsor is an organization, an id on two people is two_people', () => {
    const c = plan().counts;
    expect(c.sponsorshipsSkipped).toEqual({ not_held: 2, name_only: 0, two_people: 1, no_person_id: 0, organization: 1 });
    expect(c.votesSkipped.not_held).toBe(2);
    expect(c.votesSkipped.two_people).toBe(1);
    const u = plan().unmatched.map((x) => [x.personId, x.reason, x.votes, x.sponsorships]);
    expect(u).toEqual(expect.arrayContaining([['3', 'not_held', 2, 2], ['4', 'two_people', 1, 1]]));
  });

  it('plans one row per held member per roll call: a repeated stub is not doubled, a missing date stays null', () => {
    const p = plan();
    expect(p.votes.map((v) => [v.politicianId, v.externalVoteId, v.position, v.voteDate, v.chamber])).toEqual([
      ['pol-1', 'legiscan-500', 'yea', '2017-02-27', 'lower'],
      ['pol-2', 'legiscan-500', 'nay', '2017-02-27', 'lower'],
    ]);
    expect(p.counts).toMatchObject({ memberVotes: 2, rollCalls: 1, rollCallsNoHeldVoter: 1, rollCallsOtherSession: 1, rollCallsNoBill: 1 });
  });

  it("refuses a list entry whose hash is not the folder's", () => {
    expect(() => planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry: { ...entry, dataset_hash: 'x' }, bridge }))
      .toThrow(/not the listed hash/);
  });

  it('loads only a bill-number series into a session of its own, dated by its roll calls (TN 112S1, [series FROM-TO])', () => {
    const p = planDiskSession({
      state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, ambiguous: new Set([4]),
      series: { from: 1001, to: 1001, name: '2017 Indiana First Extraordinary Session' },
    });
    expect(p.session).toEqual({
      externalId: '1408:1001-1001', jurisdiction: 'indiana', name: '2017 Indiana First Extraordinary Session',
      startDate: '2017-02-27', endDate: '2017-02-27', isCurrent: false, source: 'legiscan',
    });
    expect(p.bills.map((b) => b.externalId)).toEqual(['legiscan-100']);
    expect([...new Set(p.votes.map((v) => v.externalVoteId))]).toEqual(['legiscan-500']);
    // HB1002 (and its roll call 502) is the regular session's: left out and counted, not "another session's roll call"
    expect(p.seriesLeftOut).toEqual({ bills: 1, rollCalls: 1 });
    expect(p.counts).toMatchObject({ bills: 1, rollCallsOtherSession: 0, rollCallsNoBill: 1 });
    // without a series nothing is left out and the session is the dataset's own
    const whole = planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge });
    expect([whole.session?.externalId, whole.seriesLeftOut]).toEqual(['1408', { bills: 0, rollCalls: 0 }]);
  });

  it('refuses a series that holds no bill of the dataset', () => {
    expect(() => planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, series: { from: 7000, to: 7999, name: 'x' } }))
      .toThrow(/series 7000-7999 holds no bill/);
  });

  it('names a special session by its LegiScan tag', () => {
    expect(diskSessionName('IN', { year_start: 2018, year_end: 2018, special: 1, session_tag: '1st Special Session' })).toBe('2018 Indiana 1st Special Session');
  });
});

describe('look-alike roll calls (roll-call-copies.tsv) and --chamber', () => {
  const plan = (extra: Partial<Parameters<typeof planDiskSession>[0]> = {}) =>
    planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset({ twins: true }), 'IN', 1408), entry, bridge, ...extra });
  const rcs = (p: ReturnType<typeof plan>) => [...new Set(p.votes.map((v) => v.externalVoteId))].sort();

  const none = { copies: new Map<string, string>(), partial: new Set<string>(), real: new Set<string>() };
  it('plans every roll call when no decisions are passed (legiscan-supplement.ts applies its own ls_twin rule)', () => {
    const p = plan();
    expect(rcs(p)).toEqual(['legiscan-500', 'legiscan-504', 'legiscan-505']);
    expect(p.lookalike).toMatchObject({ listedCopies: 0, undecidedRollCalls: 0 });
  });

  it('refuses an undecided group whole: two roll calls with one key and no decision in the file (TX 85R)', () => {
    const p = plan({ copies: none });
    expect(rcs(p)).toEqual(['legiscan-505']);
    expect(p.lookalike).toEqual({ listedCopies: 0, undecidedRollCalls: 2, undecided: ['legiscan-500', 'legiscan-504'], chamberLeftOut: 0 });
    expect(p.counts.rollCalls).toBe(1);
  });

  it('drops a listed copy and writes the roll call it copies', () => {
    const copies = { copies: new Map([['legiscan-504', 'legiscan-500']]), partial: new Set<string>(), real: new Set<string>() };
    const p = plan({ copies });
    expect(rcs(p)).toEqual(['legiscan-500', 'legiscan-505']);
    expect(p.lookalike).toMatchObject({ listedCopies: 1, undecidedRollCalls: 0 });
  });

  it('writes both roll calls of a pair decided real; a roll call with no voter is never part of a group', () => {
    const copies = { copies: new Map<string, string>(), partial: new Set<string>(), real: new Set(['legiscan-500|legiscan-504', 'legiscan-504|legiscan-500']) };
    const p = plan({ copies });
    expect(rcs(p)).toEqual(['legiscan-500', 'legiscan-504', 'legiscan-505']);
    expect(p.lookalike).toMatchObject({ listedCopies: 0, undecidedRollCalls: 0 });
  });

  it('plans only the chambers asked for (--chamber lower: LegiScan files TX Senate votes under the wrong bill)', () => {
    const real = { copies: new Map<string, string>(), partial: new Set<string>(), real: new Set(['legiscan-500|legiscan-504', 'legiscan-504|legiscan-500']) };
    const p = plan({ copies: real, chambers: new Set(['lower']) });
    expect(rcs(p)).toEqual(['legiscan-500', 'legiscan-504']);
    expect(p.lookalike.chamberLeftOut).toBe(2); // 501 and 505
  });
});

describe('corrections from the official roll call', () => {
  const fix = (o: Partial<Correction>): Correction => ({
    kind: 'member', sessionId: 1408, rollCallId: 500, billNumber: 'HB1001', peopleId: 2, legiscanVote: 'Nay', officialVote: 'Yea',
    officialYea: null, officialNay: null, url: 'https://iga.in.gov/x.pdf', ...o,
  });
  const run = (corrections: Correction[]) =>
    planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, ambiguous: new Set([4]), corrections });

  it("sets a held member's position and the roll call's tally to the official values", () => {
    const p = run([fix({}), fix({ kind: 'tally', peopleId: null, legiscanVote: '', officialVote: '', officialYea: 69, officialNay: 28 })]);
    expect(p.votes.map((v) => [v.politicianId, v.position, v.yeaCount, v.nayCount])).toEqual([['pol-1', 'yea', 69, 28], ['pol-2', 'yea', 69, 28]]);
    expect(p.corrected).toEqual({ membersApplied: 1, membersNotHeld: 0, talliesApplied: 1, rowsRetallied: 2, wrongPersonDropped: 0, wrongPersonMoved: 0, notABillDropped: 0, wrongBillDropped: 0, datesApplied: 0, resultsApplied: 0 });
  });

  it('writes the official result of a roll call LegiScan marks the other way (TX Senate 88R SB 610: "Amendment fails", passed 1)', () => {
    const rs = (o: Partial<Correction> = {}) => fix({ kind: 'result', peopleId: null, legiscanVote: 'passed', officialVote: 'failed', ...o });
    expect(run([]).votes.filter((v) => v.externalVoteId === 'legiscan-500').map((v) => v.result)).toEqual(['passed', 'passed']);
    const p = run([rs()]);
    expect(p.votes.filter((v) => v.externalVoteId === 'legiscan-500').map((v) => [v.politicianId, v.position, v.result])).toEqual([['pol-1', 'yea', 'failed'], ['pol-2', 'nay', 'failed']]);
    expect(p.corrected).toMatchObject({ resultsApplied: 1 });
  });

  it('refuses a result row the dataset no longer matches (LegiScan now gives the official result, or another bill), or that matches nothing', () => {
    const rs = (o: Partial<Correction> = {}) => fix({ kind: 'result', peopleId: null, legiscanVote: 'passed', officialVote: 'failed', ...o });
    expect(() => run([rs({ rollCallId: 501 })])).toThrow(/result 501.*dataset says failed.*stale/);
    expect(() => run([rs({ billNumber: 'HB1002' })])).toThrow(/result 500.*HB1001.*stale/);
    expect(() => run([rs({ rollCallId: 777 })])).toThrow(/match nothing.*result 777/);
  });

  it('parses a result row: roll call, bill, LegiScan\'s result and the official one (passed|failed, different), no people or tally', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
    const ok = `${head}\nresult\t2003\t1279276\tSB610\t2023-03-20\t\t\tpassed\tfailed\tfailed of adoption, Yeas 8, Nays 23\t\t\thttps://journals.senate.texas.gov/SJRNL/88R/HTML/88RSJ03-20-F.HTM\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.rollCallId, c.billNumber, c.peopleId, c.legiscanVote, c.officialVote])).toEqual([['result', 1279276, 'SB610', null, 'passed', 'failed']]);
    expect(() => parseCorrections(ok.replace('\tSB610\t', '\t\t'))).toThrow(/result row/);
    expect(() => parseCorrections(ok.replace('2023-03-20\t\t', '2023-03-20\t5\t'))).toThrow(/result row/);
    expect(() => parseCorrections(ok.replace('\tpassed\tfailed\t', '\tfailed\tfailed\t'))).toThrow(/result row/);
    expect(() => parseCorrections(ok.replace('\tpassed\tfailed\t', '\tpassed\tFails\t'))).toThrow(/result row/);
    expect(() => parseCorrections(ok.replace('\tpassed\tfailed\t', '\t\tfailed\t'))).toThrow(/result row/);
    expect(() => parseCorrections(ok.replace('\t\t\thttps', '\t8\t23\thttps'))).toThrow(/result row/);
    expect(() => parseCorrections(ok + ok.split('\n')[1] + '\n')).toThrow(/twice/);
  });

  it('with a series, leaves a correction on a bill outside it to the whole row, and still uses one inside it', () => {
    const series = { from: 1002, to: 1002, name: 's' };
    const outsideOnly = planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, corrections: [fix({})], series });
    expect(outsideOnly.corrected.membersApplied).toBe(0);
    // a correction that matches nothing anywhere still refuses
    expect(() => planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, corrections: [fix({ rollCallId: 777 })], series }))
      .toThrow(/match nothing/);
    const inside = planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset(), 'IN', 1408), entry, bridge, corrections: [fix({})], series: { from: 1001, to: 1001, name: 's' } });
    expect(inside.corrected.membersApplied).toBe(1);
  });

  it('checks a correction for a member we do not hold against the dataset, and writes no row', () => {
    const p = run([fix({ peopleId: 3, legiscanVote: 'Yea', officialVote: 'Nay' })]);
    expect(p.corrected).toMatchObject({ membersApplied: 0, membersNotHeld: 1 });
    expect(p.votes.some((v) => v.position === 'nay' && v.politicianId === 'pol-1')).toBe(false);
  });

  it('refuses a correction the dataset no longer matches (stale file), one that matches nothing, and one for another session', () => {
    expect(() => run([fix({ legiscanVote: 'Yea' })])).toThrow(/dataset says Nay.*stale/);
    expect(() => run([fix({ rollCallId: 777 })])).toThrow(/match nothing/);
    expect(() => run([fix({ sessionId: 1526 })])).toThrow(/another session/);
  });

  it('drops a wrong_person row: the dataset names a member the official roll call shows is someone else (MI 2021 Outman)', () => {
    const p = run([fix({ kind: 'wrong_person', peopleId: 1, legiscanVote: 'Yea', officialVote: '' })]);
    expect(p.votes.map((v) => [v.politicianId, v.externalVoteId])).toEqual([['pol-2', 'legiscan-500']]);
    expect(p.corrected).toMatchObject({ wrongPersonDropped: 1, membersApplied: 0 });
    expect(() => run([fix({ kind: 'wrong_person', peopleId: 1, legiscanVote: 'Nay', officialVote: '' })])).toThrow(/dataset says Yea.*stale/);
    expect(() => run([fix({ kind: 'wrong_person', peopleId: 1, rollCallId: 777, legiscanVote: 'Yea', officialVote: '' })])).toThrow(/match nothing/);
  });

  it('moves a wrong_person row to the member the record names (official_people_id: MI 2021 Outman, Ricky -> Pat)', () => {
    // 501 (Senate) lists only people 3, Yea; the record says the vote is people 1's.
    const move = (o: Partial<Correction> = {}) =>
      fix({ kind: 'wrong_person', rollCallId: 501, peopleId: 3, legiscanVote: 'Yea', officialVote: '', officialPeopleId: 1, ...o });
    const p = run([move()]);
    expect(p.votes.filter((v) => v.externalVoteId === 'legiscan-501').map((v) => [v.politicianId, v.position])).toEqual([['pol-1', 'yea']]);
    expect(p.corrected).toMatchObject({ wrongPersonDropped: 0, wrongPersonMoved: 1 });
    // the person the record names already has a row on the roll call: refused (a second row would count the member twice)
    expect(() => run([move({ rollCallId: 500, officialPeopleId: 2 })])).toThrow(/already lists 2/);
    // the dataset changed: stale
    expect(() => run([move({ legiscanVote: 'Nay' })])).toThrow(/dataset says Yea.*stale/);
    // a person we do not hold: no row, counted as skipped
    const q = run([move({ officialPeopleId: 3333 })]);
    expect(q.votes.some((v) => v.externalVoteId === 'legiscan-501')).toBe(false);
    expect(q.corrected).toMatchObject({ wrongPersonMoved: 0, wrongPersonDropped: 1 });
  });

  it('drops a not_a_bill row: a bill number the legislature does not hold (TN 110 HB2730), only when it has no roll call', () => {
    const nab = (billNumber: string) => fix({ kind: 'not_a_bill', billNumber, rollCallId: 0, peopleId: null, legiscanVote: '', officialVote: '' });
    const runV = (corrections: Correction[]) =>
      planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset({ voteless: true }), 'IN', 1408), entry, bridge, ambiguous: new Set([4]), corrections });
    expect(runV([]).bills.map((b) => b.number).sort()).toEqual(['HB1001', 'HB1002', 'HB1003']);
    const p = runV([nab('HB1003')]);
    expect(p.bills.map((b) => b.number).sort()).toEqual(['HB1001', 'HB1002']);
    expect(p.corrected).toMatchObject({ notABillDropped: 1 });
    expect(() => runV([nab('HB1002')])).toThrow(/HB1002.*roll call/);
    expect(() => runV([nab('HB9999')])).toThrow(/match nothing.*HB9999/);
  });

  it('drops a wrong_bill roll call whole: the official journal shows it is another bill\'s vote (TX Senate 2019 HB 548)', () => {
    const wb = (o: Partial<Correction> = {}) => fix({ kind: 'wrong_bill', peopleId: null, legiscanVote: '', officialVote: '', date: '2017-02-27', ...o });
    expect(run([]).votes.filter((v) => v.externalVoteId === 'legiscan-500')).toHaveLength(2);
    const p = run([wb()]);
    expect(p.votes.filter((v) => v.externalVoteId === 'legiscan-500')).toEqual([]);
    expect(p.corrected).toMatchObject({ wrongBillDropped: 1 });
    expect(p.wrongBill).toEqual(['legiscan-500']);
    expect(run([]).wrongBill).toEqual([]);
  });

  it('refuses a wrong_bill row the dataset no longer holds: another bill, another date, or no such roll call', () => {
    const wb = (o: Partial<Correction> = {}) => fix({ kind: 'wrong_bill', peopleId: null, legiscanVote: '', officialVote: '', date: '2017-02-27', ...o });
    expect(() => run([wb({ billNumber: 'HB1002' })])).toThrow(/wrong_bill 500.*HB1001.*stale/);
    expect(() => run([wb({ date: '2017-02-28' })])).toThrow(/wrong_bill 500.*2017-02-27.*stale/);
    expect(() => run([wb({ rollCallId: 777 })])).toThrow(/match nothing.*wrong_bill 777/);
  });

  it('dates an undated roll call from the official journal (MO 2024: every House roll call 0000-00-00)', () => {
    const runU = (corrections: Correction[]) =>
      planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset({ undated: true }), 'IN', 1408), entry, bridge, ambiguous: new Set([4]), corrections });
    const dt = (o: Partial<Correction> = {}) => fix({ kind: 'date', peopleId: null, legiscanVote: '', officialVote: '', date: '2017-02-28', ...o });
    expect(runU([]).votes.filter((v) => v.externalVoteId === 'legiscan-500').map((v) => v.voteDate)).toEqual([null, null]);
    const p = runU([dt()]);
    expect(p.votes.filter((v) => v.externalVoteId === 'legiscan-500').map((v) => [v.politicianId, v.position, v.voteDate])).toEqual([['pol-1', 'yea', '2017-02-28'], ['pol-2', 'nay', '2017-02-28']]);
    expect(p.corrected).toMatchObject({ datesApplied: 1 });
  });

  it('refuses a date row on a roll call the dataset already dates, under another bill, or that does not exist', () => {
    const dt = (o: Partial<Correction> = {}) => fix({ kind: 'date', peopleId: null, legiscanVote: '', officialVote: '', date: '2017-02-28', ...o });
    expect(() => run([dt()])).toThrow(/date 500.*already dated 2017-02-27.*stale/);
    const runU = (corrections: Correction[]) =>
      planDiskSession({ state: 'IN', dataset: openDiskDataset(makeDataset({ undated: true }), 'IN', 1408), entry, bridge, ambiguous: new Set([4]), corrections });
    expect(() => runU([dt({ billNumber: 'HB1002' })])).toThrow(/date 500.*HB1001.*stale/);
    expect(() => runU([dt({ rollCallId: 777 })])).toThrow(/match nothing.*date 777/);
  });

  it('parses a date row: roll call, bill and the official date, no people or votes', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
    const ok = `${head}\ndate\t2122\t1383986\tHB2062\t2024-02-07\t\t\t\t\tHouse Journal day 21, 97-44, every member equal\t\t\thttps://documents.house.mo.gov/billtracking/bills241/jrnpdf/jrn021.pdf\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.rollCallId, c.billNumber, c.date, c.peopleId])).toEqual([['date', 1383986, 'HB2062', '2024-02-07', null]]);
    expect(() => parseCorrections(ok.replace('\t2024-02-07\t', '\t\t'))).toThrow(/date row/);
    expect(() => parseCorrections(ok.replace('\t2024-02-07\t', '\t0000-00-00\t'))).toThrow(/date row/);
    expect(() => parseCorrections(ok.replace('\tHB2062\t', '\t\t'))).toThrow(/date row/);
    expect(() => parseCorrections(ok.replace('2024-02-07\t\t', '2024-02-07\t5\t'))).toThrow(/date row/);
    expect(() => parseCorrections(ok.replace('\t\t\thttps', '\t97\t44\thttps'))).toThrow(/date row/);
    expect(() => parseCorrections(ok + ok.split('\n')[1] + '\n')).toThrow(/twice/);
  });

  it('parses a wrong_bill row: roll call, bill and date, no people or votes', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
    const ok = `${head}\nwrong_bill\t1611\t871863\tHB548\t2019-05-20\t\t\t\t\tjournal: 31-0 (three day), 31-0 (third reading); LegiScan 29-2 is another bill's\t\t\thttps://journals.senate.texas.gov/SJRNL/86R/HTML/86RSJ05-20-F1.HTM\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.rollCallId, c.billNumber, c.date, c.peopleId])).toEqual([['wrong_bill', 871863, 'HB548', '2019-05-20', null]]);
    expect(() => parseCorrections(ok.replace('\t2019-05-20\t', '\t\t'))).toThrow(/wrong_bill/);
    expect(() => parseCorrections(ok.replace('\tHB548\t', '\t\t'))).toThrow(/wrong_bill/);
    expect(() => parseCorrections(ok.replace('2019-05-20\t\t', '2019-05-20\t5\t'))).toThrow(/wrong_bill/);
    expect(() => parseCorrections(ok.replace('\t\t\thttps', '\t29\t2\thttps'))).toThrow(/wrong_bill/);
    expect(() => parseCorrections(ok + ok.split('\n')[1] + '\n')).toThrow(/twice/);
  });

  it('parses a not_a_bill row: the bill column, no roll call, people or votes', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
    const ok = `${head}\nnot_a_bill\t1428\t\tHB2730\t2018-02-01\t\t\t\t\tBill not found\t\t\thttps://wapp.capitol.tn.gov/apps/Billinfo/default.aspx?BillNumber=HB2730&ga=110\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.billNumber, c.rollCallId, c.peopleId])).toEqual([['not_a_bill', 'HB2730', 0, null]]);
    expect(() => parseCorrections(ok.replace('\t\tHB2730', '\t5\tHB2730'))).toThrow(/not_a_bill/);
    expect(() => parseCorrections(ok.replace('\tHB2730\t', '\t\t'))).toThrow(/not_a_bill/);
    expect(() => parseCorrections(ok + ok.split('\n')[1] + '\n')).toThrow(/twice/);
  });

  it('parses a wrong_person row: people_id and legiscan_vote required, no official_vote', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
    const ok = `${head}\nwrong_person\t1808\t987357\tHB4001\t2021-01-13\t10852\tRicky Outman\tYea\t\tOutman\t\t\thttps://www.legislature.mi.gov/a.htm\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.peopleId, c.legiscanVote, c.officialVote])).toEqual([['wrong_person', 10852, 'Yea', '']]);
    expect(() => parseCorrections(ok.replace('\tYea\t\tOutman', '\tYea\tNay\tOutman'))).toThrow(/wrong_person/);
    expect(() => parseCorrections(ok.replace('\t10852\t', '\t\t'))).toThrow(/wrong_person/);
  });

  it('parses official_people_id, a 14th column given only on a wrong_person row', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url\tofficial_people_id';
    const wp = 'wrong_person\t1808\t987357\tHR0002\t2021-01-13\t10852\tRicky Outman\tYea\t\tOutman\t\t\thttps://www.legislature.mi.gov/a.htm';
    const mb = 'member\t1408\t500\tHB1001\t2017-02-27\t2\tHeld Two\tNay\tYea\tYea\t\t\thttps://iga.in.gov/a.pdf';
    const ok = `${head}\n${wp}\t22747\n${mb}\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.peopleId, c.officialPeopleId])).toEqual([['wrong_person', 10852, 22747], ['member', 2, null]]);
    expect(parseCorrections(`${head}\n${wp}\t\n`)[0].officialPeopleId).toBeNull();
    expect(() => parseCorrections(`${head}\n${mb}\t22747\n`)).toThrow(/official_people_id/);
    expect(() => parseCorrections(`${head}\n${wp}\tPat\n`)).toThrow(/official_people_id/);
    expect(() => parseCorrections(`${head}\n${wp}\t10852\n`)).toThrow(/official_people_id/);
    // the 13-column header still reads; a 14th field then is refused
    expect(() => parseCorrections(`${head.replace('\tofficial_people_id', '')}\n${wp}\t22747\n`)).toThrow(/14 fields/);
  });

  it('parses the corrections file strictly', () => {
    const head = 'kind\tlegiscan_session_id\troll_call_id\tbill\tdate\tpeople_id\tmember\tlegiscan_vote\tofficial_vote\tofficial_label\tofficial_yea\tofficial_nay\tofficial_url';
    const ok = `# note\n${head}\nmember\t1408\t500\tHB1001\t2017-02-27\t2\tHeld Two\tNay\tYea\tYea\t\t\thttps://iga.in.gov/a.pdf\ntally\t1408\t500\tHB1001\t2017-02-27\t\t\t\t\t\t69\t28\thttps://iga.in.gov/a.pdf\n`;
    expect(parseCorrections(ok).map((c) => [c.kind, c.peopleId, c.officialVote, c.officialYea])).toEqual([['member', 2, 'Yea', null], ['tally', null, '', 69]]);
    expect(() => parseCorrections(ok.replace('\tYea\tYea\t', '\tMaybe\tYea\t'))).toThrow(/official_vote/);
    expect(() => parseCorrections(ok.replace('https://iga.in.gov/a.pdf\ntally', 'none\ntally'))).toThrow(/https url/);
  });
});

describe('diskDatasetReader (legiscan-member-fill.ts --from-disk)', () => {
  it("reads bills and roll calls by id, the importer's DatasetReader shape", () => {
    const r = diskDatasetReader(openDiskDataset(makeDataset(), 'IN', 1408));
    expect(r.billIds.sort()).toEqual([100, 101]);
    expect(r.rollCallCount).toBe(4);
    expect([...r.readBills([101, 555]).keys()]).toEqual([101]);
    expect(r.readRollCall(500)?.desc).toBe('House - Third reading');
    expect(r.readRollCall(999)).toBeUndefined();
  });
});
