import { describe, it, expect } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { californiaBillIdOf, pubinfoBody, nvBillUrlFromList, nvFollow, nvListUrl, nvReadVotes, alsoVotes, buildRollCall, CO_FLOOR_ACTION, CO_MOTION_ACTION, INDEX, ndAssembly, mnLegislature, mnResolverUrl, mnVoteFromResolver, KS_MOTION_ACTION, mdVoteFromProceedings, sdIntroducedText, sdNamedOnText, sdRecordSponsors, sdSameMember, sdSessionMembers, sdSponsorsOnText, type IndexedVote, meFollow, meHouseListUrl, meListDay, meRecordFiles, meHousePdfs, meHouseRows, meListMotionIsOnTheBill, meReadVotes, meSenateBlockedRows, meSenateRows, hiReadBillPage, hiYear, maCourt, maFollow, maHistoryUrl, maReadHistory } from './fetch-legislature-rollcalls.js';
import { maItemsBody } from '../../../src/lib/maRollCallEvidence.js';
import { stateRollCallMoreDocs } from '../../../src/lib/stateRollCallEvidence.js';
import { ME_SENATE_LISTS } from '../../../src/lib/maineLegislatureMembers.js';

// The saved Utah House page: roll call 100 of the 2025 General Session, HB 237, 71 yeas, 0 nays, 4 absent.
const HOUSE = readFileSync(fileURLToPath(new URL('../../../src/lib/__fixtures__/stateRollCall/ut-2025GS-100-H.html', import.meta.url)), 'latin1');
const URL_H = 'https://le.utah.gov/DynaBill/svotes.jsp?sessionid=2025GS&voteid=100&house=H';
const vote = (over: Partial<IndexedVote> = {}): IndexedVote => ({ url: URL_H, motion: 'House/ passed 3rd reading', tally: [71, 0, 4], ...over });
/** A bill's vote list as le.utah.gov publishes it, cut down to the fields the tool reads. */
const action = (over: Record<string, string>): Record<string, string> =>
  ({ description: 'House/ passed 3rd reading', actionClass: 'H', voteID: '100', voiceVote: '0', voteHouse: 'H', voteStr: '71-0-4', ...over });
const file = (actions: Record<string, string>[], over: Record<string, string> = {}): string =>
  JSON.stringify({ sessionID: '2025GS', billNumber: 'HB0237', actionHistoryList: actions, ...over });

describe('the legislature\'s own vote list — Utah', () => {
  it('names the data file by the site\'s session and bill numbers', () => {
    expect(INDEX.UT.billUrl('2025', 'HB 237')).toBe('https://le.utah.gov/data/2025GS/HB0237.json');
    expect(INDEX.UT.billUrl('2025S1', 'S.J.R. 2')).toBe('https://le.utah.gov/data/2025S1/SJR002.json');
  });

  it('pads the bill number so letters and digits make six characters, as every site address does', () => {
    // from the bill addresses in the 2026-11 dump; HCR0001 and HJR0101 answer 404
    expect(INDEX.UT.billUrl('2025', 'HCR 1')).toBe('https://le.utah.gov/data/2025GS/HCR001.json');
    expect(INDEX.UT.billUrl('2025', 'HJR 12')).toBe('https://le.utah.gov/data/2025GS/HJR012.json');
    expect(INDEX.UT.billUrl('2025', 'HR 1')).toBe('https://le.utah.gov/data/2025GS/HR0001.json');
    expect(INDEX.UT.billUrl('2025', 'SR 1')).toBe('https://le.utah.gov/data/2025GS/SR0001.json');
    expect(INDEX.UT.billUrl('2025S1', 'HJR 101')).toBe('https://le.utah.gov/data/2025S1/HJR101.json');
    expect(INDEX.UT.billUrl('2025S1', 'SB 1012')).toBe('https://le.utah.gov/data/2025S1/SB1012.json');
    expect(INDEX.UT.billUrl('2025-2026', 'HB 237')).toBeNull();
    expect(INDEX.UT.billUrl('2025', 'Bill 237')).toBeNull();
  });

  it('keeps floor roll calls and counts, but does not read, committee and voice votes', () => {
    const bi = INDEX.UT.read(file([
      action({}),
      action({ actionClass: 'A', voteID: '34263', voteHouse: '', voteStr: '9-0-2', voiceVote: '' }),
      action({ voteID: '302', voiceVote: '1', voteStr: '0-0-75' }),
      action({ voteID: '' }),
      action({ actionClass: 'S', voteID: '734', voteHouse: 'S', voteStr: ' 19-0-10 ', description: 'Senate/ passed 2nd reading' }),
    ]), '2025', 'HB 237');
    expect(bi.committee).toBe(1);
    expect(bi.voice).toBe(1);
    expect(bi.floor).toEqual([
      { url: URL_H, motion: 'House/ passed 3rd reading', tally: [71, 0, 4] },
      { url: 'https://le.utah.gov/DynaBill/svotes.jsp?sessionid=2025GS&voteid=734&house=S', motion: 'Senate/ passed 2nd reading', tally: [19, 0, 10] },
    ]);
  });

  it('refuses a data file that is for another bill or another session', () => {
    expect(() => INDEX.UT.read(file([action({})]), '2025', 'HB 238')).toThrow(/not 2025 HB 238/);
    expect(() => INDEX.UT.read(file([action({})], { sessionID: '2024GS' }), '2025', 'HB 237')).toThrow(/2024GS/);
  });

  it('refuses a floor vote it cannot read, rather than dropping it', () => {
    expect(() => INDEX.UT.read(file([action({ voteStr: 'passed' })]), '2025', 'HB 237')).toThrow(/cannot read/);
    expect(() => INDEX.UT.read(file([action({ voteHouse: '' })]), '2025', 'HB 237')).toThrow(/cannot read/);
  });
});

describe('one roll call for the supplement', () => {
  it('takes the members from the page when the page and the bill file agree', () => {
    const rc = buildRollCall('HB 237', vote(), HOUSE);
    expect(rc).toMatchObject({ url: URL_H, date: '2025-01-30', chamber: 'H', yea: 71, nay: 0, absent: 4, passed: 1,
      motion: 'House/ passed 3rd reading', question: '3rd Reading Final Passage' });
    if ('refused' in rc) throw new Error(rc.refused);
    expect(rc.groups['Absent or not voting']).toEqual(['Bolinder, B.', 'Matthews, A.', 'Schultz, M.', 'Teuscher, J.']);
    expect(rc.groups.Yea).toContain('Maloy, A. Cory');
  });

  it('refuses a page that is for another bill', () => {
    expect(buildRollCall('HB 238', vote(), HOUSE)).toEqual({ refused: 'the page is for HB 237, not HB 238' });
  });

  it('refuses a page whose tally is not the bill file\'s', () => {
    expect(buildRollCall('HB 237', vote({ tally: [70, 1, 4] }), HOUSE)).toEqual({ refused: 'the page\'s tally 71-0-4 is not the bill file\'s 70-1-4' });
  });

  it('refuses a page the reader refuses, and an address no reader knows', () => {
    expect(HOUSE.includes('Yeas - 71')).toBe(true);
    expect(buildRollCall('HB 237', vote(), HOUSE.replace('Yeas - 71', 'Yeas - 70'))).toEqual({ refused: 'the page did not read as a roll call' });
    expect(buildRollCall('HB 237', vote({ url: 'https://le.utah.gov/mtgvotes.jsp?voteid=9' }), HOUSE)).toEqual({ refused: 'no reader knows this address' });
  });

  it('takes pass or fail from the motion\'s own word, and from the count only when it has none', () => {
    const p = (motion: string): unknown => { const rc = buildRollCall('HB 237', vote({ motion }), HOUSE); return 'refused' in rc ? rc : rc.passed; };
    expect(p('House/ failed')).toBe(0);
    expect(p('House/ concurs with Senate amendment')).toBe(1);
    expect(p('House/ substituted')).toBe(1); // 71 yeas to 0
  });
});

// Ohio: saved 2026-11-16. 132 HB 228: two committee reports, a House passage, a Senate passage (amended), the House
// concurrence, and both chambers' veto overrides.
const oh = (name: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${name}`, import.meta.url)), 'utf8');
const OH_DOCS = [oh('oh-132-hb228-votes.html'), oh('oh-132-hb228-actions.json'), oh('oh-132-legislators.json')];
const OH_PAGE = 'https://www.legislature.ohio.gov/legislation/132/hb228/votes#';

describe('the legislature\'s own vote list — Ohio', () => {
  it('names the bill\'s action list, and no list for a special session', () => {
    expect(INDEX.OH.billUrl('132', 'HB 228')).toBe('https://search-prod.lis.state.oh.us/api/v2/general_assembly_132/legislation/hb228/actions/');
    expect(INDEX.OH.billUrl('135', 'S.J.R. 2')).toBe('https://search-prod.lis.state.oh.us/api/v2/general_assembly_135/legislation/sjr2/actions/');
    expect(INDEX.OH.billUrl('135S1', 'HB 2')).toBeNull();
    expect(INDEX.OH.billUrl('2025', 'HB 2')).toBeNull();
  });

  it('reads no vote on a motion (action_code motion_), and counts it (runner, 2026-11-16)', () => {
    const data = OH_DOCS[1].replace(/"action_code": ?"msg_507"/, '"action_code": "motion_920"');
    expect(data).not.toBe(OH_DOCS[1]);
    const bi = INDEX.OH.read(data, '132', 'HB 228');
    expect(bi.floor.map((v) => v.url)).not.toContain(`${OH_PAGE}2018-12-06-House-59-22`);
    expect(bi.floor).toHaveLength(4);
    expect(bi.motion).toBe(1);
  });

  it('keeps the floor votes, each named on the bill\'s Votes page, and counts the committee reports', () => {
    const bi = INDEX.OH.read(OH_DOCS[1], '132', 'HB 228');
    expect(bi.committee).toBe(2);
    expect(bi.floor.map((v) => v.url)).toEqual([
      `${OH_PAGE}2018-12-27-Senate-21-11`, `${OH_PAGE}2018-12-27-House-67-22`, `${OH_PAGE}2018-12-06-House-59-22`,
      `${OH_PAGE}2018-12-06-Senate-19-10`, `${OH_PAGE}2018-11-14-House-65-32`,
    ]);
    expect(bi.floor[1]).toMatchObject({ motion: 'Passed notwithstanding objections of the Governor', tally: [67, 22, 0] });
  });

  it('reads each floor vote from the page, the data and the member list together', () => {
    const v = INDEX.OH.read(OH_DOCS[1], '132', 'HB 228').floor[1];
    const rc = buildRollCall('HB 228', v, OH_DOCS);
    expect(rc).toMatchObject({ url: v.url, date: '2018-12-27', chamber: 'H', yea: 67, nay: 22, absent: 0, passed: 1, question: 'Passed notwithstanding objections of the Governor' });
    if ('groups' in rc) expect(rc.groups.Yea).toHaveLength(67);
  });

  it('refuses a vote the page does not hold as the data does, and a vote of another bill', () => {
    const v = INDEX.OH.read(OH_DOCS[1], '132', 'HB 228').floor[1];
    expect(buildRollCall('HB 228', v, [OH_DOCS[0].replace('Yeas: 67', 'Yeas: 66'), OH_DOCS[1], OH_DOCS[2]])).toHaveProperty('refused');
    expect(buildRollCall('HB 229', v, OH_DOCS)).toHaveProperty('refused');
  });
});

// South Dakota (saved 2026-11-17 from sdlegislature.gov): 2018 HB 1209's action log (two committee votes, the House
// and Senate floor votes and the House concurrence), 2018 SB 115's (a floor vote, then a vote to reconsider), and the
// concurrence's own record, /api/Votes/26828.
const SD_HB1209 = oh('sd-2018-hb1209-actionlog.json');
const SD_SB115 = oh('sd-2018-sb115-actionlog.json');
const SD_26828 = oh('sd-vote-26828.json');
const sdList = (rows: { BillId: number; BillType: string; BillNumberOnly: number }[]): string => JSON.stringify(rows);

describe('the legislature\'s own vote list — South Dakota', () => {
  it('finds the bill in the session\'s bill list, by the site\'s own id, and knows no session it was not told', () => {
    expect(INDEX.SD.billUrl('2018', 'HB 1209')).toBeNull();
    expect(INDEX.SD.listUrl!('2018')).toBe('https://sdlegislature.gov/api/Bills/Session/Light/32');
    expect(INDEX.SD.listUrl!('2021r')).toBe('https://sdlegislature.gov/api/Bills/Session/Light/65');
    expect(INDEX.SD.listUrl!('2027')).toBeNull();
    const list = sdList([{ BillId: 9112, BillType: 'HB', BillNumberOnly: 1209 }, { BillId: 9113, BillType: 'SB', BillNumberOnly: 1209 }]);
    expect(INDEX.SD.billUrlFromList!(list, '2018', 'HB 1209')).toBe('https://sdlegislature.gov/api/Bills/ActionLog/9112');
    expect(INDEX.SD.billUrlFromList!(list, '2018', 'H.B. 1209')).toBe('https://sdlegislature.gov/api/Bills/ActionLog/9112');
  });

  it('refuses a bill the list holds no times, or twice', () => {
    const one = { BillId: 9112, BillType: 'HB', BillNumberOnly: 1209 };
    expect(() => INDEX.SD.billUrlFromList!(sdList([]), '2018', 'HB 1209')).toThrow(/0 times/);
    expect(() => INDEX.SD.billUrlFromList!(sdList([one, { ...one, BillId: 9999 }]), '2018', 'HB 1209')).toThrow(/2 times/);
    expect(() => INDEX.SD.billUrlFromList!(sdList([one]), '2018', 'Bill 1209')).toThrow(/not a South Dakota bill/);
  });

  it('keeps the floor votes, and counts and lists the committee votes, each cited on its own page', () => {
    const bi = INDEX.SD.read(SD_HB1209, '2018', 'HB 1209');
    expect(bi.floor).toEqual([
      { url: 'https://sdlegislature.gov/Session/Vote/25955', motion: 'Do Pass', tally: [55, 0, 15] },
      { url: 'https://sdlegislature.gov/Session/Vote/26737', motion: 'Do Pass Amended', tally: [31, 1, 3] },
      { url: 'https://sdlegislature.gov/Session/Vote/26828', motion: 'Concurred in amendments', tally: [62, 4, 0] },
    ]);
    expect(bi.committee).toBe(2);
    expect(bi.committeeUrls).toEqual(['https://sdlegislature.gov/Session/Vote/25823', 'https://sdlegislature.gov/Session/Vote/26522']);
    expect(bi.motion).toBe(0);
  });

  it('reads no vote on a motion: SB 115\'s vote to reconsider is counted and listed, not kept (runner, 2026-11-16)', () => {
    const bi = INDEX.SD.read(SD_SB115, '2018', 'SB 115');
    expect(bi.floor.map((v) => v.url)).toEqual(['https://sdlegislature.gov/Session/Vote/26041']);
    expect(bi.motion).toBe(1);
    expect(bi.motions).toEqual(['https://sdlegislature.gov/Session/Vote/26132 Reconsidered']);
  });

  it('keeps a vote the action log lists twice once (the 2020 consent calendars)', () => {
    const j = JSON.parse(SD_HB1209) as unknown[];
    const twice = JSON.stringify([...j, ...j]);
    expect(INDEX.SD.read(twice, '2018', 'HB 1209').floor).toHaveLength(3);
    expect(INDEX.SD.read(twice, '2018', 'HB 1209').committee).toBe(2);
  });

  it('builds the roll call from the record, comparing yeas and nays only: the action log counts 0 excused where the record lists 4', () => {
    const v = INDEX.SD.read(SD_HB1209, '2018', 'HB 1209').floor[2];
    expect(v.tally).toEqual([62, 4, 0]);
    const rc = buildRollCall('HB 1209', v, SD_26828, '2018');
    expect(rc).toMatchObject({ url: v.url, date: '2018-03-07', chamber: 'H', yea: 62, nay: 4, absent: 4, passed: 1, question: 'Concurred in amendments' });
    expect(buildRollCall('HB 1209', { ...v, tally: [61, 5, 0] }, SD_26828, '2018')).toHaveProperty('refused');
  });

  it('refuses the record of another session, or of another bill', () => {
    const v = INDEX.SD.read(SD_HB1209, '2018', 'HB 1209').floor[2];
    expect(buildRollCall('HB 1209', v, SD_26828, '2019')).toEqual({ refused: 'the vote is of session 2018, not 2019' });
    expect(buildRollCall('HB 1210', v, SD_26828, '2018')).toHaveProperty('refused');
  });
});

// South Dakota sponsorships (runner, 2026-11-17: cite the introduced text). 2018 HB 1209's record (/api/Bills/9112,
// saved without the party field) and versions (/api/Bills/Versions/9112); the "Introduced by" passages are the text
// extractPdfText gives for the 2018 HB 1209, 2020 HB 1093 and 2026 SB 179 introduced PDFs.
const SD_BILL = oh('sd-2018-hb1209-bill.json');
const SD_VERSIONS = oh('sd-2018-hb1209-versions.json');
const TEXT_2018 = 'HOUSE BILL NO. 1209 Introduced by: Representatives Peterson (Sue), Bordeaux, Haugaard, Howard, Marty, May, Qualm, and Rasmussen and Senators Langer, Curd, Greenfield (Brock), Klumb, Maher, Monroe, and Netherton FOR AN ACT ENTITLED, An Act to require';
const TEXT_2020 = 'House Bill 1093 Introduced by: Representative Bordeaux at the request of the Committee on State-Tribal Relations Catchlines are not law.';
const TEXT_2026 = 'Senate Bill 179 Introduced by: Senator Hohn Underscores indicate new language. Overstrikes indicate deleted language. An Act to permit';

describe('South Dakota sponsorships, cited on the introduced text', () => {
  it('finds the one introduced text, and refuses a version list with none or two', () => {
    expect(sdIntroducedText(SD_VERSIONS, 'HB 1209')).toBe('https://mylrc.sdlegislature.gov/api/Documents/47915.pdf');
    const v = JSON.parse(SD_VERSIONS) as { BillVersion: string }[];
    expect(() => sdIntroducedText(JSON.stringify(v.slice(1)), 'HB 1209')).toThrow(/0 introduced/);
    expect(() => sdIntroducedText(JSON.stringify([v[0], v[0]]), 'HB 1209')).toThrow(/2 introduced/);
  });

  it('reads the record\'s sponsors, prime or co-sponsor, and nothing else about them', () => {
    const r = sdRecordSponsors(SD_BILL, 9112, 'HB 1209');
    expect(r).toHaveLength(15);
    expect(r.slice(0, 3)).toEqual([
      { name: 'Kris Langer', label: 'Langer', chamber: 'S', type: 'P' },
      { name: 'Sue Peterson', label: 'Peterson (Sue)', chamber: 'H', type: 'P' },
      { name: 'Shawn Bordeaux', label: 'Bordeaux', chamber: 'H', type: 'C' },
    ]);
    expect(() => sdRecordSponsors(SD_BILL, 9113, 'HB 1209')).toThrow(/not bill 9113/);
  });

  it('reads every member the 2018 text names, by chamber; the later texts name the lead sponsor only, and a committee is no member', () => {
    const n18 = sdNamedOnText(TEXT_2018)!;
    expect(n18.names).toHaveLength(15);
    expect(n18.names.slice(0, 2)).toEqual([{ chamber: 'H', label: 'Peterson (Sue)' }, { chamber: 'H', label: 'Bordeaux' }]);
    expect(n18.names.slice(7, 9)).toEqual([{ chamber: 'H', label: 'Rasmussen' }, { chamber: 'S', label: 'Langer' }]);
    expect(n18.names.at(-1)).toEqual({ chamber: 'S', label: 'Netherton' });
    expect(sdNamedOnText(TEXT_2020)!.names).toEqual([{ chamber: 'H', label: 'Bordeaux' }]);
    expect(sdNamedOnText(TEXT_2026)!.names).toEqual([{ chamber: 'S', label: 'Hohn' }]);
    expect(sdNamedOnText('An Act to revise')).toBeNull();
  });

  // the 2018 member list's people the tests need: two Petersons in the House, one Kolbeck and one Otten in the Senate
  const MEMBERS = (rec: { name: string; label: string; chamber: 'H' | 'S' }[]) => [
    ...rec, { name: 'Kent Peterson', label: 'Peterson (Kent)', chamber: 'H' as const },
    { name: 'Jack Kolbeck', label: 'Kolbeck (Jack)', chamber: 'S' as const }, { name: 'Ernie Otten', label: 'Otten', chamber: 'S' as const },
    { name: 'Herman Otten', label: 'Otten (Herman)', chamber: 'H' as const }, { name: 'Kevin Jensen', label: 'Jensen (Kevin)', chamber: 'H' as const },
  ];

  it('reads a session member list, name, label and chamber only', () => {
    const body = JSON.stringify([{ SessionId: 32, MemberType: 'S', FirstName: 'Jack', LastName: 'Kolbeck', UniqueName: 'Kolbeck (Jack)', PersonId: 1 }]);
    expect(sdSessionMembers(body, 32)).toEqual([{ name: 'Jack Kolbeck', label: 'Kolbeck (Jack)', chamber: 'S' }]);
    expect(() => sdSessionMembers(body, 36)).toThrow(/cannot read/);
    expect(() => sdSessionMembers('[]', 32)).toThrow(/empty/);
  });

  it('knows a member however the text prints the name', () => {
    expect(sdSameMember('Kolbeck', { name: 'Jack Kolbeck', label: 'Kolbeck (Jack)' })).toBe(true);
    expect(sdSameMember('Otten (Ernie)', { name: 'Ernie Otten', label: 'Otten' })).toBe(true);
    expect(sdSameMember('Kevin Jensen', { name: 'Kevin Jensen', label: 'Jensen (Kevin)' })).toBe(true);
    expect(sdSameMember('Otten (Herman)', { name: 'Ernie Otten', label: 'Otten' })).toBe(false);
    expect(sdSameMember('Jensen', { name: 'Kevin Jensen', label: 'Jensen (Kevin)' })).toBe(true);
    expect(sdSameMember('Jenson', { name: 'Kevin Jensen', label: 'Jensen (Kevin)' })).toBe(false);
  });

  it('marks each sponsor the text names, and only those', () => {
    const rec = sdRecordSponsors(SD_BILL, 9112, 'HB 1209');
    expect(sdSponsorsOnText(rec, sdNamedOnText(TEXT_2018)!.names, MEMBERS(rec), 'HB 1209').every((m) => m.on_text)).toBe(true);
    const lead = sdSponsorsOnText(rec, [{ chamber: 'H', label: 'Peterson (Sue)' }], MEMBERS(rec), 'HB 1209');
    expect(lead.filter((m) => m.on_text).map((m) => m.name)).toEqual(['Sue Peterson']);
    // the text prints a member another way than the record: still that one sponsor
    const kol = [...rec, { name: 'Jack Kolbeck', label: 'Kolbeck (Jack)', chamber: 'S' as const, type: 'C' as const }];
    expect(sdSponsorsOnText(kol, [{ chamber: 'S', label: 'Kolbeck' }], MEMBERS(rec), 'HB 1209').filter((m) => m.on_text).map((m) => m.name)).toEqual(['Jack Kolbeck']);
  });

  it('refuses a text that names someone who is not one member of the chamber and one sponsor of the record', () => {
    const rec = sdRecordSponsors(SD_BILL, 9112, 'HB 1209');
    expect(() => sdSponsorsOnText(rec, [{ chamber: 'H', label: 'Hohn' }], MEMBERS(rec), 'HB 1209')).toThrow(/0 members of the session/);
    expect(() => sdSponsorsOnText(rec, [{ chamber: 'S', label: 'Bordeaux' }], MEMBERS(rec), 'HB 1209')).toThrow(/0 members of the session/);
    // two Petersons sit in the House: a bare surname is refused, though only Sue sponsors the bill
    expect(() => sdSponsorsOnText(rec, [{ chamber: 'H', label: 'Peterson' }], MEMBERS(rec), 'HB 1209')).toThrow(/2 members of the session/);
    // a bare surname that is one member's own label is that member: "Sutton" is Maggie, "Sutton (Billie)" Billie
    const sut = [...rec, { name: 'Maggie Sutton', label: 'Sutton', chamber: 'S' as const, type: 'C' as const }];
    const both = [...MEMBERS(rec), { name: 'Maggie Sutton', label: 'Sutton', chamber: 'S' as const }, { name: 'Billie Sutton', label: 'Sutton (Billie)', chamber: 'S' as const }];
    expect(sdSponsorsOnText(sut, [{ chamber: 'S', label: 'Sutton' }], both, 'HB 1209').filter((m) => m.on_text).map((m) => m.name)).toEqual(['Maggie Sutton']);
    // a member of the session who is no sponsor of the bill
    expect(() => sdSponsorsOnText(rec, [{ chamber: 'S', label: 'Kolbeck' }], MEMBERS(rec), 'HB 1209')).toThrow(/0 sponsors of the record/);
  });

  it('ends the line of a commemoration and a resolution at its own heading', () => {
    expect(sdNamedOnText('HOUSE COMMEMORATION NO. 1015 Introduced by: Representatives Duvall and Peterson (Kent) and Senators Kolbeck and Smith (VJ) A LEGISLATIVE COMMEMORATION, Honoring')!.names)
      .toEqual([{ chamber: 'H', label: 'Duvall' }, { chamber: 'H', label: 'Peterson (Kent)' }, { chamber: 'S', label: 'Kolbeck' }, { chamber: 'S', label: 'Smith (VJ)' }]);
    expect(sdNamedOnText('SENATE RESOLUTION NO. 6 Introduced by: Senator Nelson A RESOLUTION, Supporting')!.names).toEqual([{ chamber: 'S', label: 'Nelson' }]);
  });
});

// Mississippi (saved 2026-11-17 from billstatus.ls.state.ms.us): 2026 HB 1793's history (four recorded votes, each
// linking its PDF), and the documents of its House conference-report vote, 0830060 (the PDF as its lines).
const MS_FIX = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${f}`, import.meta.url)), 'latin1');
const MS_HB1793 = MS_FIX('ms-2026-HB1793.xml');
const MS_0830060 = ['ms-2026-house-0830060.txt', 'ms-2026-HB1793.xml', 'ms-2026-h_auth.xml', 'ms-members-hr_membs.xml'].map(MS_FIX);
const MS_V = 'https://billstatus.ls.state.ms.us/2026/pdf/votes/';

describe('the legislature\'s own vote list — Mississippi', () => {
  it('names the bill\'s history, its number padded to four, for a regular or an extraordinary session', () => {
    expect(INDEX.MS.billUrl('2026', 'HB 1793')).toBe('https://billstatus.ls.state.ms.us/2026/pdf/history/HB/HB1793.xml');
    expect(INDEX.MS.billUrl('2023', 'HB 912')).toBe('https://billstatus.ls.state.ms.us/2023/pdf/history/HB/HB0912.xml');
    expect(INDEX.MS.billUrl('20241E', 'SB 2001')).toBe('https://billstatus.ls.state.ms.us/20241E/pdf/history/SB/SB2001.xml');
    expect(INDEX.MS.billUrl('2026 Regular', 'HB 1793')).toBeNull();
  });

  it('keeps every vote the history links, each cited on its PDF with the bill; the history prints no tally', () => {
    const bi = INDEX.MS.read(MS_HB1793, '2026', 'HB 1793');
    expect(bi.floor.map((v) => v.url)).toEqual([`${MS_V}house/0510008.pdf#HB1793`, `${MS_V}senate/0710008.pdf#HB1793`,
      `${MS_V}house/0830060.pdf#HB1793`, `${MS_V}senate/0830093.pdf#HB1793`]);
    expect(bi.floor[2]).toEqual({ url: `${MS_V}house/0830060.pdf#HB1793`, motion: 'Conference Report Adopted', tally: null });
    expect(bi.motion).toBe(0);
  });

  it('reads no vote on a motion, and counts it (runner, 2026-11-16)', () => {
    const body = MS_HB1793.replace('03/17 (S) Passed As Amended', '03/17 (S) Motion to Reconsider Tabled');
    expect(body).not.toBe(MS_HB1793);
    const bi = INDEX.MS.read(body, '2026', 'HB 1793');
    expect(bi.floor).toHaveLength(3);
    expect(bi.motion).toBe(1);
  });

  it('refuses the history of another bill or year, and a vote link to another session', () => {
    expect(() => INDEX.MS.read(MS_HB1793, '2026', 'HB 1794')).toThrow();
    expect(() => INDEX.MS.read(MS_HB1793, '2025', 'HB 1793')).toThrow();
    const other = MS_HB1793.replace('../../../../2026/pdf/votes/house/0830060.pdf', '../../../../2025/pdf/votes/house/0830060.pdf');
    expect(other).not.toBe(MS_HB1793);
    expect(() => INDEX.MS.read(other, '2026', 'HB 1793')).toThrow();
  });

  it('builds the roll call from the PDF\'s own totals, and says why it refused one', () => {
    const v = INDEX.MS.read(MS_HB1793, '2026', 'HB 1793').floor[2];
    const rc = buildRollCall('HB 1793', v, MS_0830060);
    // Present is not a Yea or a Nay: it joins the not-voting group the supplement keeps
    expect(rc).toMatchObject({ url: v.url, date: '2026-03-29', chamber: 'H', yea: 106, nay: 6, absent: 10, passed: 1, question: 'Conference Report Adopted' });
    const bad = buildRollCall('HB 1793', v, [MS_0830060[0].replace('Total--106.', 'Total--105.'), ...MS_0830060.slice(1)]);
    expect(bad).toHaveProperty('refused');
    expect((bad as { refused: string }).refused).toMatch(/^the page did not read as a roll call: /);
  });
});

// Saved 2026-11-18 from mgaleg.maryland.gov, trimmed to what the tool reads (the title, the session, the action blocks):
// 2023 SB 1 (8 Senate and 4 House floor amendments, a previous-question vote, three votes on the bill) and 2017 HB 760
// (two votes on pages). The 2026 House vote and its committee pages are the reader's fixtures.
const MD_FIX = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${f}`, import.meta.url)), 'utf8');
/** The vote's documents, then the page of each member it names (stateRollCallMoreDocs), from the saved member pages. */
const mdWithMembers = (docs: string[], url: string): string[] => [...docs, ...stateRollCallMoreDocs(docs, url)
  .map((u) => /Details\/([^?]+)\?ys=(\d{4}RS)$/.exec(u)!).map((m) => MD_FIX(`md-members/${m[2]}/${m[1].replace(/%/g, '%25')}.html`))];
const MD_SB1 = MD_FIX('md-2023-sb0001-bill.html');
const MD_HB760 = MD_FIX('md-2017-hb0760-bill.html');
const MD_HB1302 = MD_FIX('md-2018-hb1302-bill.html');
const MD = 'https://mgaleg.maryland.gov/';

describe('the legislature\'s own vote list — Maryland', () => {
  it('names the bill\'s page, its number padded to four, for a regular session only', () => {
    expect(INDEX.MD.billUrl('2023', 'SB 1')).toBe(`${MD}mgawebsite/Legislation/Details/sb0001?ys=2023RS`);
    expect(INDEX.MD.billUrl('2017', 'HB 760')).toBe(`${MD}mgawebsite/Legislation/Details/hb0760?ys=2017RS`);
    expect(INDEX.MD.billUrl('2021s1', 'HB 6')).toBeNull();
    expect(INDEX.MD.billUrl('2023', 'HR 1')).toBeNull();
  });

  it('keeps the votes on the bill, each cited on its PDF with the bill, and counts the motions; yeas and nays only', () => {
    const bi = INDEX.MD.read(MD_SB1, '2023', 'SB 1');
    expect(bi.floor).toEqual([
      { url: `${MD}2023RS/votes/senate/0370.pdf#SB1`, motion: 'Third Reading Passed', tally: [31, 16, -1] },
      { url: `${MD}2023RS/votes/house/1259.pdf#SB1`, motion: 'Third Reading Passed with Amendments', tally: [93, 42, -1] },
      { url: `${MD}2023RS/votes/senate/1277.pdf#SB1`, motion: 'Third Reading Passed', tally: [31, 16, -1] },
    ]);
    expect(bi.motion).toBe(13);
    expect(bi.motions!.some((m) => m.includes('house/1258.pdf#SB1 Motion Vote Previous Question'))).toBe(true);
    // the page prints its history twice (two layouts): each vote is kept once
    const twice = MD_SB1.replace('</body>', `${MD_SB1.slice(MD_SB1.indexOf('<dl class="row">'), MD_SB1.lastIndexOf('</dl>') + 5)}</body>`);
    expect(twice.length).toBeGreaterThan(MD_SB1.length);
    expect(INDEX.MD.read(twice, '2023', 'SB 1')).toEqual(bi);
  });

  it('--also adds a vote the page does not link, keyed by the bill without spaces, and never one the page holds', () => {
    const bi = INDEX.MD.read(MD_SB1, '2023', 'SB 1');
    const linked = `${MD}2023RS/votes/senate/0370.pdf#SB1`;
    const motion = `${MD}2023RS/votes/house/1258.pdf#SB1`;
    const missing = `${MD}2023RS/votes/senate/1377.pdf#SB1`;
    expect(alsoVotes('SB 1', bi, { SB1: [linked, motion, missing, missing] }))
      .toEqual([{ url: missing, motion: 'a vote the bill page does not link', tally: null }]);
    expect(alsoVotes('SB 1', bi, { SB12: [missing] })).toEqual([]);
    expect(alsoVotes('SB 1', bi, {})).toEqual([]);
  });

  it('cites a 2017 vote on its page (.htm), and refuses a PDF link in 2017', () => {
    expect(INDEX.MD.read(MD_HB760, '2017', 'HB 760').floor.map((v) => v.url)).toEqual([`${MD}2017RS/votes/house/0501.htm#HB760`, `${MD}2017RS/votes/senate/1123.htm#HB760`]);
    const pdf = MD_HB760.replace('/2017RS/votes/House/0501.htm', '/2017RS/votes/House/0501.pdf');
    expect(pdf).not.toBe(MD_HB760);
    expect(() => INDEX.MD.read(pdf, '2017', 'HB 760')).toThrow(/unexpected form/);
  });

  it('reads 2018\'s links, written with a space inside the quote, and the Senate\'s "Third Readings Passed"', () => {
    const bi = INDEX.MD.read(MD_HB1302, '2018', 'HB 1302');
    expect(bi.floor.map((v) => [v.url, v.tally])).toEqual([
      [`${MD}2018RS/votes/house/0458.pdf#HB1302`, [116, 17, -1]],
      [`${MD}2018RS/votes/senate/1208.pdf#HB1302`, [31, 13, -1]],
      [`${MD}2018RS/votes/house/1485.pdf#HB1302`, [93, 46, -1]],
    ]);
    expect(bi.motion).toBe(3);
  });

  it('stops on a vote link of a shape it cannot read, and on an action it does not know, rather than skipping them', () => {
    const bare = MD_HB1302.replaceAll('href=" /2018RS/votes/house/0458.pdf"', 'href=/2018RS/votes/house/0458.pdf');
    expect(bare).not.toBe(MD_HB1302);
    expect(() => INDEX.MD.read(bare, '2018', 'HB 1302')).toThrow(/vote link the tool cannot read/);
    const odd = MD_HB1302.replaceAll('Motion Vote Previous Question', 'Reconsideration Vote');
    expect(odd).not.toBe(MD_HB1302);
    expect(() => INDEX.MD.read(odd, '2018', 'HB 1302')).toThrow(/action the tool does not know: Reconsideration Vote/);
    // 2022's veto override is printed "Overridden"; 2020's appeal of a ruling "Decision of the Chair upheld", a motion
    const pq = 'Motion Vote Previous Question  (Delegate Bromwell)  Adopted';
    expect(MD_HB1302).toContain(pq);
    const over = INDEX.MD.read(MD_HB1302.replaceAll(pq, 'Overridden'), '2018', 'HB 1302');
    expect(over.floor.map((v) => v.motion)).toContain('Overridden');
    // an override in the NEXT session is filed under it (2020 HB 4: /2021RS/votes/House/0042.pdf), cited with the bill's year
    const nextYear = MD_HB1302.replaceAll(pq, 'Overridden').replace('/2018RS/votes/house/1484.pdf', '/2019RS/votes/House/1484.pdf');
    expect(nextYear).not.toBe(MD_HB1302.replaceAll(pq, 'Overridden'));
    expect(INDEX.MD.read(nextYear, '2018', 'HB 1302').floor.map((v) => v.url)).toContain(`${MD}2019RS/votes/house/1484.pdf#2018-HB1302`);
    // ... but only for an override, and only the next session
    expect(() => INDEX.MD.read(MD_HB1302.replace('/2018RS/votes/house/1485.pdf', '/2019RS/votes/house/1485.pdf'), '2018', 'HB 1302')).toThrow(/cannot read/);
    expect(() => INDEX.MD.read(nextYear.replace('/2019RS/votes/House/1484.pdf', '/2020RS/votes/House/1484.pdf'), '2018', 'HB 1302')).toThrow(/cannot read/);
    const chair = INDEX.MD.read(MD_HB1302.replaceAll(pq, 'Decision of the Chair upheld'), '2018', 'HB 1302');
    expect(chair.motion).toBe(3);
    expect(chair.motions!.some((m) => m.includes('Decision of the Chair upheld'))).toBe(true);
  });

  it('refuses the page of another bill or session, and a vote filed under the other chamber', () => {
    expect(() => INDEX.MD.read(MD_SB1, '2023', 'SB 2')).toThrow();
    expect(() => INDEX.MD.read(MD_SB1, '2024', 'SB 1')).toThrow();
    // the page's own session, alone: its vote links still say 2023
    const other = MD_SB1.replace('>2023 Regular Session<', '>2024 Regular Session<');
    expect(other).not.toBe(MD_SB1);
    expect(() => INDEX.MD.read(other, '2023', 'SB 1')).toThrow(/of 2024 Regular Session, not SB 1 of 2023/);
    const i = MD_SB1.indexOf('votes/senate/0370.pdf');
    const crossed = MD_SB1.slice(0, i) + 'votes/house/0370.pdf' + MD_SB1.slice(i + 'votes/senate/0370.pdf'.length);
    expect(() => INDEX.MD.read(crossed, '2023', 'SB 1')).toThrow(/cannot read/);
  });

  it('builds the roll call of the previous session\'s vetoed bill, named with its year', () => {
    const docs = ['md-2026-house-1104.txt', ...['app', 'ecm', 'ent', 'jud', 'wm', 'hru', 'hlt', 'gvc'].map((c) => `md-cm-H-2026-${c}.html`)].map(MD_FIX);
    const t0 = docs[0].replace('Third Reading (SB) Calendar No.17', 'SPECIAL ORDER CALENDAR - 2025 VETOED SENATE BILL')
      .replace('On Third Reading\t(Emerg)', 'Shall the Bill pass notwithstanding the objections\nof the Chief Executive?');
    expect(t0).toContain('2025 VETOED');
    const v = { url: `${MD}2026RS/votes/house/1104.pdf#2025-SB128`, motion: 'Overridden', tally: [132, 0, -1] as [number, number, number] };
    expect(buildRollCall('SB 128', v, mdWithMembers([t0, ...docs.slice(1)], v.url))).toMatchObject({ yea: 132, nay: 0 });
    expect(buildRollCall('SB 129', v, mdWithMembers([t0, ...docs.slice(1)], v.url))).toEqual({ refused: 'the page is for SB 128 of 2025, not SB 129' });
  });

  it('builds the roll call when the vote and the bill page agree on yeas and nays; the third figure is not compared', () => {
    const docs = ['md-2026-house-1104.txt', ...['app', 'ecm', 'ent', 'jud', 'wm', 'hru', 'hlt', 'gvc'].map((c) => `md-cm-H-2026-${c}.html`)].map(MD_FIX);
    const v = { url: `${MD}2026RS/votes/house/1104.pdf#SB128`, motion: 'Third Reading Passed', tally: [132, 0, -1] as [number, number, number] };
    docs.push(...mdWithMembers(docs, v.url).slice(docs.length));
    expect(buildRollCall('SB 128', v, docs)).toMatchObject({ date: '2026-04-08', chamber: 'H', yea: 132, nay: 0, absent: 9, question: 'On Third Reading', passed: 1 });
    expect(buildRollCall('SB 128', { ...v, tally: [131, 0, -1] }, docs)).toEqual({ refused: 'the page\'s tally 132-0-9 is not the bill file\'s 131-0--1' });
    expect(buildRollCall('SB 128', v, [docs[0].replace('SEQ NO. 1104', 'SEQ NO. 1105'), ...docs.slice(1)]))
      .toEqual({ refused: 'the page did not read as a roll call: the vote does not print this number' });
  });
});

// 2013: the bill page links no vote file, only the day's Proceedings page, where the vote is a link on its tally beside
// the motion. Shapes copied from SB 281 of 2013 (bill page and House Proceedings No. 61, read 2026-11-18), cut to one block.
const md13Block = (chamber: string, date: string, action: string, proc: string): string => `<dl class="row">
  <dt class="col-sm-2">Chamber</dt><dd class="col-sm-10">${chamber}</dd>
  <dt class="col-sm-2">Calendar Date</dt><dd class="col-sm-10">${date}</dd>
  <dt class="col-sm-2">Action</dt><dd class="col-sm-10">${action}</dd>
  <dt class="col-sm-2">Proceedings</dt><dd class="col-sm-10"><a href="/mgawebsite/Search/FloorActions?file=%2Fpubs%2Flegislegal%2F2013RS-${proc}.htm&amp;ys=2013rs" target="_blank">61</a></dd>
</dl>`;
const md13Page = (...blocks: string[]): string => `<title>Legislation - SB0281</title>
<select class="col-sm-3 form-control" disabled="disabled" id="valueSessions" name="Session"><option value="">2013 Regular Session</option></select>
${blocks.join('\n')}`;
const HP61 = `${MD}mgawebsite/Search/FloorActions?file=%2Fpubs%2Flegislegal%2F2013RS-hse-proceed-61.htm&ys=2013rs`;
const proc61 = (extra = ''): string => `<dt><a href=/mgawebsite/Legislation/Details/SB0281?ys=2013rs>
SB 281    </a>
 <dd>                 Motion vote previous question (<a href=/mgawebsite/Members/Details/cane?ys=2013rs&activeTab=divLegislation>Delegate Cane</a>) Adopted <a href=/mgawebsite/Search/Legislation?target=/2013rs/votes/house/0894.htm> (53-83)</a>
 <dd>                 Third Reading Passed with Amendments <a href=/mgawebsite/Search/Legislation?target=/2013rs/votes/house/0895.htm> (78-61)</a>
${extra}<dt><a href=/mgawebsite/Legislation/Details/SB0282?ys=2013rs>
SB 282    </a>
 <dd>                 Third Reading Passed with Amendments <a href=/mgawebsite/Search/Legislation?target=/2013rs/votes/house/0896.htm> (78-61)</a>`;
const VIA = { index: HP61, chamber: 'house' as const, motion: 'Third Reading Passed with Amendments', tally: [78, 61, -1] as [number, number, number] };

describe('the legislature\'s own vote list — Maryland 2013, through the Proceedings page', () => {
  it('sends a floor vote to its Proceedings page, counts a motion, and refuses a vote link 2013 never prints', () => {
    const bi = INDEX.MD.read(md13Page(
      md13Block('House', '4/03/2013', 'Third Reading Passed with Amendments (78-61)', 'hse-proceed-61'),
      md13Block('House', '4/03/2013', 'Third Reading Passed with Amendments (78-61)', 'hse-proceed-61'), // printed twice: read once
      md13Block('House', '4/03/2013', 'Motion Special Order until later today Rejected (52-85)', 'hse-proceed-61'),
      md13Block('Senate', '2/28/2013', 'Third Reading Passed (28-19)', 'sen-proceed-30')), '2013', 'SB 281');
    expect(bi.floor).toEqual([]);
    expect(bi.viaIndex).toEqual([
      { index: HP61, chamber: 'house', motion: 'Third Reading Passed with Amendments', tally: [78, 61, -1] },
      { index: HP61.replace('hse-proceed-61', 'sen-proceed-30'), chamber: 'senate', motion: 'Third Reading Passed', tally: [28, 19, -1] }]);
    expect(bi.motion).toBe(1);
    expect(() => INDEX.MD.read(md13Page(md13Block('House', '4/03/2013',
      'Third Reading Passed <a href="/2013RS/votes/house/0895.htm">(78-61)</a>', 'hse-proceed-61')), '2013', 'SB 281')).toThrow(/a vote link on a 2013 bill page/);
    // a tallied action with no Proceedings link of its own chamber is not read as "no vote"
    expect(() => INDEX.MD.read(md13Page(md13Block('House', '4/03/2013', 'Third Reading Passed with Amendments (78-61)', 'sen-proceed-61')), '2013', 'SB 281'))
      .toThrow(/0 proceedings links of its chamber/);
  });

  it('finds the one vote on the Proceedings page by bill, motion and tally, and refuses anything else', () => {
    expect(mdVoteFromProceedings(proc61(), '2013', 'SB 281', VIA)).toBe(`${MD}2013RS/votes/house/0895.htm#SB281`);
    // the same motion and tally under the NEXT bill (SB 282, vote 896) is not this bill's
    expect(() => mdVoteFromProceedings(proc61(), '2013', 'SB 281', { ...VIA, tally: [78, 60, -1] })).toThrow(/0 votes on the proceedings page/);
    expect(() => mdVoteFromProceedings(proc61(), '2013', 'SB 281', { ...VIA, motion: 'Third Reading Passed' })).toThrow(/0 votes/);
    expect(() => mdVoteFromProceedings(proc61(), '2013', 'SB 281', { ...VIA, chamber: 'senate' })).toThrow(/0 votes/);
    expect(() => mdVoteFromProceedings(proc61(), '2014', 'SB 281', VIA)).toThrow(/0 votes/);
    // two votes that fit: never pick one
    const twice = proc61(' <dd>                 Third Reading Passed with Amendments <a href=/mgawebsite/Search/Legislation?target=/2013rs/votes/house/0897.htm> (78-61)</a>\n');
    expect(() => mdVoteFromProceedings(twice, '2013', 'SB 281', VIA)).toThrow(/2 votes on the proceedings page/);
  });
});

// Saved 2026-11-18 from www.kslegislature.gov: the archive's bill page (2017-2022) and the current site's vote history (2023 on).
const KS = 'https://www.kslegislature.gov/';
const ksFixture = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${name}.html`, import.meta.url)), 'utf8');
/** Change one thing in a page, and fail the test when the change did not apply. */
const tamper = (html: string, from: string, to: string): string => {
  expect(html.includes(from)).toBe(true);
  return html.replace(from, to);
};
const KS_HB2476 = ksFixture('ks-2018-hb2476-bill');
const KS_SB113 = ksFixture('ks-2023-sb113-history');

describe('the legislature\'s own vote list — Kansas', () => {
  it('names the archive\'s bill page in lower case, and the current site\'s vote history', () => {
    expect(INDEX.KS.billUrl('2019-2020', 'HB 2036')).toBe(`${KS}li_2020/b2019_20/measures/hb2036/`);
    expect(INDEX.KS.billUrl('2020S1', 'HB 2016')).toBe(`${KS}li_2020s/b2020s/measures/hb2016/`);
    expect(INDEX.KS.billUrl('2023-2024', 'SB 113')).toBe(`${KS}b2023_24/bills/SB113/history/?filter=votes&per_page=50`);
    expect(INDEX.KS.billUrl('2023-2024', 'HCR 5020')).toBe(`${KS}b2023_24/resolutions/HCR5020/history/?filter=votes&per_page=50`);
    expect(INDEX.KS.billUrl('2015-2016', 'SB 1')).toBeNull();
  });

  it('reads the archive\'s bill page: every recorded vote on the bill with its yeas and nays', () => {
    const bi = INDEX.KS.read(KS_HB2476, '2017-2018', 'HB 2476');
    expect(bi.floor.map((v) => [v.url.replace(`${KS}li_2018/b2017_18/measures/vote_view/`, ''), v.motion, v.tally])).toEqual([
      ['je_20180426115004_738994/', 'Conference Committee Report was adopted', [91, 29, -1]],
      ['je_20180407115026_982066/', 'Conference Committee Report was adopted', [39, 1, -1]],
      ['je_20180314163449_400906/', 'Final Action - Passed as amended', [38, 2, -1]],
      ['je_20180215112754_700284/', 'Final Action - Passed as amended', [107, 15, -1]],
    ]);
    // another bill's page, and a substitute of this one
    expect(() => INDEX.KS.read(KS_HB2476, '2017-2018', 'HB 2477')).toThrow(/the bill page is not HB 2477/);
    expect(INDEX.KS.read(tamper(KS_HB2476, '<h1>HB 2476</h1>', '<h1>S Sub for HB 2476</h1>'), '2017-2018', 'HB 2476')).toEqual(bi);
    expect(INDEX.KS.read(tamper(KS_HB2476, '<h1>HB 2476</h1>', '<h1>Sub HB 2476</h1>'), '2017-2018', 'HB 2476')).toEqual(bi);
    // an action the tool does not know stops it
    expect(() => INDEX.KS.read(tamper(KS_HB2476, 'Final Action - Passed as amended;', 'Final Disposition;'), '2017-2018', 'HB 2476')).toThrow(/whose action the tool does not know/);
  });

  it('reads the current site\'s history: votes on the bill, and Committee of the Whole votes counted as motions', () => {
    const bi = INDEX.KS.read(KS_SB113, '2023-2024', 'SB 113');
    expect(bi.floor.map((v) => [v.motion, v.tally])).toEqual([
      ['Conference Committee Report was adopted', [23, 16, -1]], ['Conference Committee Report was adopted', [83, 37, -1]],
      ['Final Action - Substitute passed', [75, 48, -1]], ['Final Action - Passed', [38, 1, -1]]]);
    expect(bi.floor[1].url).toBe(`${KS}b2023_24/vote/?apn=b2023_24/year1/house/legislative_days/day063_20230428/vote_records/0353_SB113.odt`);
    expect(bi.motion).toBe(2);
    expect(KS_MOTION_ACTION.test('Committee of the Whole - Amendment by Rep. Jason Probst was rejected')).toBe(true);
    // a history split over pages is refused, never read in part
    expect(() => INDEX.KS.read(tamper(KS_SB113, 'Showing 1&ndash;6 of 6 entries', 'Showing 1&ndash;6 of 7 entries'), '2023-2024', 'SB 113'))
      .toThrow(/does not show all its votes on one page/);
    // the page says it shows fewer than it holds, though the rows it prints happen to match the total
    expect(() => INDEX.KS.read(tamper(KS_SB113, 'Showing 1&ndash;6 of 6 entries', 'Showing 1&ndash;5 of 6 entries'), '2023-2024', 'SB 113'))
      .toThrow(/does not show all its votes on one page/);
  });

  it('reads a bill never voted on as no votes, and only when the page says so', () => {
    const none = ksFixture('ks-2026-hb2104-history');
    expect(INDEX.KS.read(none, '2025-2026', 'HB 2104')).toMatchObject({ floor: [], motion: 0 });
    expect(() => INDEX.KS.read(tamper(none, 'No votes recorded yet.', 'Loading.'), '2025-2026', 'HB 2104')).toThrow(/does not show all its votes/);
  });
});

// Saved 2026-11-18 from leg.colorado.gov: a bill's page lists every floor vote in two accordions, one per chamber.
const CO_HB1177 = ksFixture('co-2019-hb19-1177-bill');

describe('the legislature\'s own vote list — Colorado', () => {
  it('finds the bill page of a session\'s bill, in the dump\'s two numberings', () => {
    expect(INDEX.CO.billUrl('2019A', 'HB 19-1177')).toBe('https://leg.colorado.gov/bills/hb19-1177');
    expect(INDEX.CO.billUrl('2026A', 'SB4')).toBe('https://leg.colorado.gov/bills/sb26-004');
    expect(INDEX.CO.billUrl('2019A', 'HB 18-1177')).toBeNull();
  });

  it('reads the floor votes of both chambers, counts the motions and committee votes, and cites each vote with its bill', () => {
    const bi = INDEX.CO.read(CO_HB1177, '2019A', 'HB 19-1177');
    expect(bi.floor).toEqual([
      { url: 'https://leg.colorado.gov/bill_votes/16460#HB19-1177', motion: 'Senate Amendments - REPASS', tally: [38, 25, 2] },
      { url: 'https://leg.colorado.gov/bill_votes/16459#HB19-1177', motion: 'Senate Amendments - CONCUR', tally: [43, 20, 2] },
      { url: 'https://leg.colorado.gov/bill_votes/16466#HB19-1177', motion: 'Third Reading - BILL', tally: [38, 25, 1] },
      { url: 'https://leg.colorado.gov/bill_votes/16461#HB19-1177', motion: 'Third Reading - BILL', tally: [18, 17, 0] },
    ]);
    expect([bi.committee, bi.motion]).toEqual([11, 23]);
    // a bill no chamber voted on has no votes section
    expect(INDEX.CO.read(ksFixture('co-2019-hb19-1049-bill'), '2019A', 'HB 19-1049')).toMatchObject({ floor: [], motion: 0, committee: 2 });
  });

  it('reads the vote rows as the site prints them since December 2026, with no role on the row', () => {
    // 2026-12-23: SB25-063 "prints 3 votes and lists 0"
    const now = CO_HB1177.replaceAll(`<tr class='mb-0' role="row">`, `<tr class='mb-0'>`);
    expect(now).not.toBe(CO_HB1177);
    expect(INDEX.CO.read(now, '2019A', 'HB 19-1177')).toEqual(INDEX.CO.read(CO_HB1177, '2019A', 'HB 19-1177'));
  });

  it('knows a vote on the bill from a vote on a motion, and stops on an action it does not know', () => {
    for (const a of ['Third Reading|BILL', 'Senate Amendments|REPASS', 'House Amendments|CONCUR', 'Conference Committee Report|ADOPT CCR']) {
      expect(CO_FLOOR_ACTION.test(a)).toBe(true);
    }
    for (const a of ['Third Reading|AMD (L.023)', 'Committee of the Whole|ADOPT', 'Senate Amendments|NOT CONCUR APPT CC', 'Third Reading|PERM', 'Third Reading|PREV ?']) {
      expect(CO_FLOOR_ACTION.test(a)).toBe(false);
      expect(CO_MOTION_ACTION.test(a)).toBe(true);
    }
    expect(() => INDEX.CO.read(tamper(CO_HB1177, '<span>REPASS</span>', '<span>RECONSIDER</span>'), '2019A', 'HB 19-1177'))
      .toThrow(/a vote whose action the tool does not know/);
  });

  it('refuses another bill\'s page, and a chamber whose printed count is not the rows it lists', () => {
    expect(() => INDEX.CO.read(CO_HB1177, '2019A', 'HB 19-1178')).toThrow(/the bill page is not HB19-1178/);
    expect(() => INDEX.CO.read(tamper(CO_HB1177, 'aria-label="Senate Votes (5)"', 'aria-label="Senate Votes (6)"'), '2019A', 'HB 19-1177'))
      .toThrow(/Senate prints 6 votes and lists 5/);
  });
});

// Saved 2026-11-19 from ndlegis.gov: a bill's action page lists every action, a floor vote with its tally and a link into
// that day's journal. 2017's page shows no vote panel; 2025's does.
const ND_HB1279 = ksFixture('nd-65-ba1279');
const ND_HB1326 = ksFixture('nd-69-ba1326');

describe('the legislature\'s own vote list — North Dakota', () => {
  it('finds the action page of a regular session\'s bill, and none for a special session', () => {
    expect(INDEX.ND.billUrl('65', 'HB 1279')).toBe('https://ndlegis.gov/assembly/65-2017/regular/bill-actions/ba1279.html');
    expect(INDEX.ND.billUrl('69', 'SCR4010')).toBe('https://ndlegis.gov/assembly/69-2025/regular/bill-actions/ba4010.html');
    expect(INDEX.ND.billUrl('67S1', 'HB 1516')).toBeNull();
    expect(ndAssembly('68')).toEqual({ assembly: 68, year: 2023 });
    expect(ndAssembly('2023')).toBeNull();
  });

  it('reads the floor votes of both chambers, counts the committee reports, and cites each vote as its journal page and bill', () => {
    expect(INDEX.ND.read(ND_HB1279, '65', 'HB 1279')).toEqual({
      floor: [
        { url: 'https://ndlegis.gov/assembly/65-2017/regular/journals/hr-dailyjnl-35.pdf#Page787-HB1279', motion: 'Second reading, passed, yeas 89 nays 0, Emergency clause carried', tally: [89, 0, -1] },
        { url: 'https://ndlegis.gov/assembly/65-2017/regular/journals/sr-dailyjnl-54.pdf#Page884-HB1279', motion: 'Second reading, passed as amended, yeas 47 nays 0', tally: [47, 0, -1] },
        { url: 'https://ndlegis.gov/assembly/65-2017/regular/journals/hr-dailyjnl-61.pdf#Page1394-HB1279', motion: 'Second reading, passed, yeas 92 nays 0, Emergency clause carried', tally: [92, 0, -1] },
      ],
      committee: 2, voice: 0, motion: 0, motions: [] });
    // 2025: the bill failed, was reconsidered and passed on one day: two votes, two journal pages
    expect(INDEX.ND.read(ND_HB1326, '69', 'HB 1326').floor.map((v) => v.url.split('/').pop())).toEqual(
      ['hr-dailyjnl-34.pdf#Page811-HB1326', 'hr-dailyjnl-34.pdf#Page820-HB1326', 'sr-dailyjnl-53.pdf#Page953-HB1326']);
  });

  it('counts a vote with no tally as a voice vote, and a division of the bill as a motion', () => {
    expect(INDEX.ND.read(tamper(ND_HB1279, '<td>Second reading, passed as amended, yeas 47 nays 0</td>', '<td>Second reading, passed as amended</td>'), '65', 'HB 1279'))
      .toMatchObject({ voice: 1, motion: 0 });
    const d = INDEX.ND.read(tamper(ND_HB1279, '<td>Second reading, passed as amended, yeas 47 nays 0</td>', '<td>Division A passed, yeas 47 nays 0</td>'), '65', 'HB 1279');
    expect([d.floor.length, d.motion]).toEqual([2, 1]);
  });

  it('reads a vote over the Governor\'s veto as a vote on the bill, passed or sustained', () => {
    // the words of 2023 SB 2360 and 2025 SB 2307 (ndlegis.gov, read 2026-12-23)
    for (const words of ['Passed over veto, yeas 33 nays 14', 'Veto sustained, yeas 25 nays 20']) {
      const d = INDEX.ND.read(tamper(ND_HB1279, '<td>Second reading, passed as amended, yeas 47 nays 0</td>', `<td>${words}</td>`), '65', 'HB 1279');
      expect(d.floor[1]).toMatchObject({ motion: words, tally: [...words.match(/\d+/g)!.map(Number), -1] });
    }
  });

  it('stops on another bill\'s page, an action it does not know, or a vote linked to the other chamber\'s journal', () => {
    expect(() => INDEX.ND.read(ND_HB1279, '65', 'HB 1278')).toThrow(/the bill page is not HB 1278/);
    // the title and the page's own address are checked apart: either one naming another bill stops the tool
    expect(() => INDEX.ND.read(tamper(ND_HB1279, '<title>HB 1279 - Actions', '<title>HB 1278 - Actions'), '65', 'HB 1279')).toThrow(/the bill page is not HB 1279: HB 1278$/);
    expect(() => INDEX.ND.read(tamper(ND_HB1279, 'regular/bill-actions/ba1279.html"', 'regular/bill-actions/ba1278.html"'), '65', 'HB 1279')).toThrow(/the bill page is not HB 1279: ba1278$/);
    expect(() => INDEX.ND.read(ND_HB1279, '66', 'HB 1279')).toThrow(/is not of the 66th Assembly/);
    expect(() => INDEX.ND.read(tamper(ND_HB1279, '<td>Second reading, passed as amended, yeas 47 nays 0</td>', '<td>Motion to reconsider carried, yeas 47 nays 0</td>'), '65', 'HB 1279'))
      .toThrow(/a vote whose action the tool does not know/);
    expect(() => INDEX.ND.read(tamper(ND_HB1279, 'href="../journals/hr-dailyjnl-35.pdf#Page787"', 'href="../journals/sr-dailyjnl-35.pdf#Page787"'), '65', 'HB 1279'))
      .toThrow(/linked to another chamber's journal/);
  });
});

// Saved 2026-11-19 from www.revisor.mn.gov: 2023 SF 2909's status page. Each chamber's actions, each recorded vote with
// its tally and a link to the journal page; the Senate's conference-report adoption and the repassage that follows it.
const MN_SF2909 = ksFixture('mn-93-SF2909-bill');
const mnVia = (index: string, chamber: 'house' | 'senate') => ({ index, chamber, motion: 'Third reading Passed', tally: [34, 33, -1] as [number, number, number] });

describe('the legislature\'s own vote list — Minnesota', () => {
  it('names the Revisor\'s bill page of a regular or special session from the 90th Legislature on', () => {
    expect(INDEX.MN.billUrl('2023-2024', 'SF 2909')).toBe('https://www.revisor.mn.gov/bills/93/2023/0/SF/2909/');
    expect(INDEX.MN.billUrl('2021s1', 'HF 29')).toBe('https://www.revisor.mn.gov/bills/92/2021/1/HF/29/');
    expect(INDEX.MN.billUrl('2020s4', 'HF19')).toBe('https://www.revisor.mn.gov/bills/91/2020/4/HF/19/');
    expect(INDEX.MN.billUrl('2015-2016', 'HF 1')).toBeNull();
    expect(INDEX.MN.billUrl('2023-2024', 'SR 5')).toBeNull();
    expect(mnLegislature('2025-2026')).toEqual({ ls: 94, year: 2025, ssn: 0 });
    expect(mnLegislature('2024-2025')).toBeNull();
  });

  it('reads each chamber\'s floor votes as page-resolver addresses, and counts motions and the other chamber\'s votes', () => {
    const bi = INDEX.MN.read(MN_SF2909, '2023-2024', 'SF 2909');
    expect(bi.floor).toEqual([]);
    expect(bi.viaIndex).toEqual([
      { index: 'https://www.mnsenate.gov/api/journal/gotopage?page=5105&ls=93', chamber: 'senate', motion: 'Third reading Passed', tally: [34, 33, -1] },
      { index: 'https://www.mnsenate.gov/api/journal/gotopage?page=7872&ls=93', chamber: 'senate', motion: 'Third reading', tally: [34, 33, -1] },
      { index: 'https://www.house.mn.gov/scripts/gotopage.pl?session=ls93&number=7097', chamber: 'house', motion: 'Bill was passed as amended', tally: [69, 60, -1] },
      { index: 'https://www.house.mn.gov/scripts/gotopage.pl?session=ls93&number=8025', chamber: 'house', motion: 'Bill was repassed as amended by Conference', tally: [69, 63, -1] },
    ]);
    // the Senate's motion to reject the report, its adoption of the report (the repassage follows), the House list's copy
    // of the Senate's repassage, and the House's two motions on the report
    expect(bi.motion).toBe(5);
    expect(bi.motions).toContain("Senate Senate adopted CC report and repassed bill (the report's adoption; the repassage follows) 34-33");
  });

  it('takes the Senate\'s "adopted CC report and repassed bill" as the repassage when no third reading follows it', () => {
    // the third reading of May 12 without its tally: the report's adoption row is the repassage
    const alone = MN_SF2909.replace(/(number=7872">7872<\/a><\/span>\s*)<span> vote: 34-33<\/span>/, '$1');
    expect(alone).not.toBe(MN_SF2909);
    const bi = INDEX.MN.read(alone, '2023-2024', 'SF 2909');
    expect(bi.viaIndex!.filter((v) => v.chamber === 'senate').map((v) => [v.index.replace(/^.*page=(\d+).*$/, '$1'), v.motion]))
      .toEqual([['5105', 'Third reading Passed'], ['7871', 'Senate adopted CC report and repassed bill']]);
  });

  it('stops on another bill\'s or session\'s page, an action it does not know, or a vote linked to the other chamber\'s journal', () => {
    expect(() => INDEX.MN.read(MN_SF2909, '2023-2024', 'SF 2908')).toThrow(/the bill page is not SF 2908: SF 2909/);
    expect(() => INDEX.MN.read(MN_SF2909, '2021-2022', 'SF 2909')).toThrow(/is not of the 92nd Legislature \(2021 - 2022\)/);
    expect(() => INDEX.MN.read(tamper(MN_SF2909, 'Third reading Passed', 'Third reading Tabled'), '2023-2024', 'SF 2909'))
      .toThrow(/a vote whose action the tool does not know: Senate Third reading Tabled/);
    expect(() => INDEX.MN.read(tamper(MN_SF2909, 'https://www.mnsenate.gov/journals/gotopage?session=ls93&number=5105', 'https://www.house.mn.gov/scripts/gotopage.pl?session=ls93&number=5105'), '2023-2024', 'SF 2909'))
      .toThrow(/a Senate vote linked to another chamber's journal/);
    expect(() => INDEX.MN.read(tamper(MN_SF2909, 'gotopage?session=ls93&number=5105', 'gotopage?session=ls93&number=5105a'), '2023-2024', 'SF 2909'))
      .toThrow(/not a page number \(5105a\)/);
  });

  it('reads the page resolvers\' answers as the day\'s journal, with the page and the bill after a #', () => {
    const l = { ls: 93, year: 2023, ssn: 0 };
    expect(mnResolverUrl('Senate', { ls: 92, year: 2021, ssn: 1 }, 28)).toBe('https://www.mnsenate.gov/api/journal/gotopage?page=28&ls=92&session_year=2021&session_num=1');
    expect(mnVoteFromResolver('{"filename":"20230414049","internal_page":139,"fileBiennium":"2023-2024"}', '2023-2024', 'SF 2909', mnVia(mnResolverUrl('Senate', l, 5105), 'senate')))
      .toBe('https://www.mnsenate.gov/journals/2023-2024/20230414049.pdf#Page5105-SF2909');
    expect(mnVoteFromResolver('{"filename":"2021061704_ss1","internal_page":8,"fileBiennium":"2021-2022"}', '2021s1', 'SF 50',
      mnVia(mnResolverUrl('Senate', { ls: 92, year: 2021, ssn: 1 }, 28), 'senate'))).toBe('https://www.mnsenate.gov/journals/2021-2022/2021061704_ss1.pdf#Page28-SF50');
    expect(mnVoteFromResolver('LOCATION http://www.house.leg.state.mn.us/cco/journals/2023-24/J0425056.htm#7097', '2023-2024', 'SF 2909',
      mnVia(mnResolverUrl('House', l, 7097), 'house'))).toBe('https://www.house.mn.gov/cco/journals/2023-24/J0425056.htm#Page7097-SF2909');
    // another biennium's file, a regular day for a special session, another page, no answer
    expect(() => mnVoteFromResolver('{"filename":"20210414049","fileBiennium":"2021-2022"}', '2023-2024', 'SF 2909', mnVia(mnResolverUrl('Senate', l, 5105), 'senate'))).toThrow(/named 20210414049 of 2021-2022/);
    expect(() => mnVoteFromResolver('{"filename":"2021061704","fileBiennium":"2021-2022"}', '2021s1', 'SF 50', mnVia(mnResolverUrl('Senate', { ls: 92, year: 2021, ssn: 1 }, 28), 'senate'))).toThrow(/not a journal of session 2021s1/);
    expect(() => mnVoteFromResolver('LOCATION http://www.house.leg.state.mn.us/cco/journals/2023-24/J0425056.htm#7096', '2023-2024', 'SF 2909', mnVia(mnResolverUrl('House', l, 7097), 'house'))).toThrow(/did not name a journal of 2023-2024 for page 7097/);
    expect(() => mnVoteFromResolver('<html>', '2023-2024', 'SF 2909', mnVia(mnResolverUrl('Senate', l, 5105), 'senate'))).toThrow(/did not answer JSON/);
  });

  it('compares the yeas and nays with the bill page\'s tally, and refuses a journal that does not hold the vote', () => {
    const v = { url: 'https://www.mnsenate.gov/journals/2023-2024/20230414049.pdf#Page5105-SF2909', motion: 'Third reading Passed', tally: [34, 33, -1] as [number, number, number] };
    const docs = [readFileSync(fileURLToPath(new URL('../../../src/lib/__fixtures__/stateRollCall/mn-93-senate-20230414049.cells.txt', import.meta.url)), 'utf8'), ksFixture('mn-93-senate-members')];
    expect(buildRollCall('SF 2909', v, docs, '2023-2024')).toMatchObject({ yea: 34, nay: 33, absent: 0, passed: 1, chamber: 'S', date: '2023-04-14' });
    expect(buildRollCall('SF 2909', { ...v, tally: [35, 33, -1] }, docs, '2023-2024')).toEqual({ refused: "the page's tally 34-33-0 is not the bill file's 35-33--1" });
    expect(buildRollCall('SF 2909', { ...v, url: v.url.replace('Page5105', 'Page5107') }, docs, '2023-2024')).toMatchObject({ refused: expect.stringMatching(/take in page 5107$/) });
  });
});

describe('the legislature\'s own vote list — Nevada', () => {
  const fx = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${f}.html`, import.meta.url)), 'utf8');
  const REL = 'https://www.leg.state.nv.us/App/NELIS/REL/';
  // three rows of the 79th session's bill list as NELIS prints them (saved 2026-11-19)
  const LIST = ['SB11', 'SB110', 'SB115'].map((b, i) => `<a id="${b}" href="/App/NELIS/REL/79th2017/Bill/${[4604, 4856, 4875][i]}/Overview">${b}</a>`).join('\n');

  it('finds a bill\'s key in the session\'s bill list, and refuses a bill the list does not hold once', () => {
    expect(nvListUrl('79')).toBe(`${REL}79th2017/HomeBill/BillsTab?selectedTab=List&Filters.PageSize=5000`);
    expect(nvListUrl('2020Special31')).toBe(`${REL}31st2020Special/HomeBill/BillsTab?selectedTab=List&Filters.PageSize=5000`);
    expect(nvListUrl('2019')).toBeNull();
    expect(nvBillUrlFromList(LIST, '79', 'SB 115')).toBe(`${REL}79th2017/Bill/FillSelectedBillTab?selectedTab=Votes&billKey=4875`);
    expect(nvBillUrlFromList(LIST, '79', 'SB11')).toBe(`${REL}79th2017/Bill/FillSelectedBillTab?selectedTab=Votes&billKey=4604`);
    expect(() => nvBillUrlFromList(LIST, '79', 'SB 116')).toThrow(/holds SB116 0 times/);
    expect(() => nvBillUrlFromList(`${LIST}\n${LIST}`, '79', 'SB 115')).toThrow(/holds SB115 2 times/);
    expect(() => nvBillUrlFromList(LIST, '80', 'SB 115')).toThrow(/holds SB115 0 times/);
  });

  it('follows the Votes tab to the Final Passage list only, and refuses any other kind of vote', () => {
    const tab = fx('nv-82-tab-10448');
    expect(nvFollow(tab, '82', 'AB 448')).toEqual([`${REL}82nd2023/Bill/GetBillVotes?billKey=10448&voteTypeId=3`]);
    expect(nvFollow(fx('nv-tab-no-votes'), '79', 'AB 87')).toEqual([]);
    expect(() => nvFollow(tab.replace('voteTypeId=3">Final Passage', 'voteTypeId=4">Concurrence'), '82', 'AB 448')).toThrow(/a kind of vote the fetch does not know: 4 Concurrence/);
    expect(() => nvFollow(tab, '83', 'AB 448')).toThrow(/links session 82nd2023, not 83rd2025/);
  });

  it('lists every roll call of the vote list as its member list, with the bill after a #, and its tally', () => {
    const bi = nvReadVotes(fx('nv-82-tab-10448'), '82', 'AB 448', [fx('nv-82-votes-10448')]);
    expect(bi.floor).toEqual([
      { url: `${REL}82nd2023/Bill/GetBillVoteMembers?voteKey=10220&voteResultPanel=All&billKey=10448#AB448`, motion: 'Assembly final passage (As Introduced) passed', tally: [42, 0, 0] },
      { url: `${REL}82nd2023/Bill/GetBillVoteMembers?voteKey=10886&voteResultPanel=All&billKey=10448#AB448`, motion: 'Senate final passage (As Introduced) failed', tally: [13, 8, 0] },
      { url: `${REL}82nd2023/Bill/GetBillVoteMembers?voteKey=10889&voteResultPanel=All&billKey=10448#AB448`, motion: 'Senate final passage (As Introduced) passed', tally: [21, 0, 0] },
    ]);
    // a bill never voted on
    expect(nvReadVotes(fx('nv-tab-no-votes'), '79', 'AB 87', [])).toEqual({ floor: [], committee: 0, voice: 0 });
    // a page that is neither
    expect(() => nvReadVotes('<html></html>', '82', 'AB 448', [])).toThrow(/not a Votes tab/);
  });

  it('reads a listed roll call through the verifier\'s reader, its tally compared, and refuses another bill or another tally', () => {
    const v = nvReadVotes(fx('nv-82-tab-10448'), '82', 'AB 448', [fx('nv-82-votes-10448')]).floor[1];
    const docs = [fx('nv-82-members-10886'), fx('nv-82-votes-10448'), fx('nv-82-bill-10448')];
    expect(buildRollCall('AB 448', v, docs, '82')).toMatchObject({ chamber: 'S', yea: 13, nay: 8, absent: 0, passed: 0, date: '2023-06-05' });
    expect(buildRollCall('AB 449', v, docs, '82')).toEqual({ refused: 'the page is for AB 448, not AB 449' });
    expect(buildRollCall('AB 448', { ...v, tally: [14, 7, 0] }, docs, '82')).toMatchObject({ refused: expect.stringMatching(/tally 13-8-0 is not the bill file's 14-7-0/) });
  });
});

describe('the legislature\'s own vote list — California, from the PUBINFO copy on this machine', () => {
  const fx = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${f}.json`, import.meta.url)), 'utf8');
  const B = fx('ca-2025-202520260AB1127');
  const L = fx('ca-2025-legislators');
  const CA = 'https://leginfo.legislature.ca.gov/faces/billVotesClient.xhtml?bill_id=202520260AB1127';

  it('turns Open States\' session and bill into PUBINFO\'s bill id, and refuses what is not one', () => {
    expect(californiaBillIdOf('20252026', 'AB 1127')).toBe('202520260AB1127');
    expect(californiaBillIdOf('20232024 Special Session 1', 'SBX1 2'.replace('X1', ''))).toBe('202320241SB2');
    expect(californiaBillIdOf('20172018', 'ACR 81')).toBe('201720180ACR81');
    for (const [s, b] of [['20242025', 'AB 1'], ['20252027', 'AB 1'], ['2025', 'AB 1'], ['20252026', 'HB 1'], ['20252026', 'AB 0']]) {
      expect([s, b, californiaBillIdOf(s, b)]).toEqual([s, b, null]);
    }
    expect(INDEX.CA.billUrl('20252026', 'AB 1127')).toBe('pubinfo:2025/bills/202520260AB1127.json');
  });

  it('lists the floor votes on the bill with their tally, counts committee votes and motions, and reads each through the verifier\'s reader', () => {
    const bi = INDEX.CA.read(B, '20252026', 'AB 1127');
    expect(bi.floor).toEqual([
      { url: `${CA}#2025-06-03-AFLOOR-185195-1051`, motion: 'AB 1127 Gabriel Assembly Third Reading, passed', tally: [58, 17, 4] },
      { url: `${CA}#2025-09-12-SFLOOR-187281-1034`, motion: 'Assembly 3rd Reading AB1127 Gabriel et al. By Blakespear, passed', tally: [29, 9, 2] },
      { url: `${CA}#2025-09-13-AFLOOR-187240-1186`, motion: 'AB 1127 GABRIEL Concurrence in Senate Amendments, passed', tally: [54, 16, 10] },
    ]);
    expect(bi.committee).toBeGreaterThan(0);
    for (const v of bi.floor) expect(buildRollCall('AB 1127', v, [B, L], '20252026')).toMatchObject({ yea: v.tally![0], nay: v.tally![1] });
    expect(buildRollCall('AB 1127', bi.floor[2], [B, L], '20252026')).toMatchObject({ chamber: 'H', date: '2025-09-13', passed: 1 });
    expect(buildRollCall('AB 1127', { ...bi.floor[2], tally: [55, 15, 10] }, [B, L], '20252026')).toMatchObject({ refused: expect.stringMatching(/tally/) });
    // a motion on the floor is counted, never listed as a vote on the bill
    const j = JSON.parse(B);
    j.motions['187240'] = 'AB 1127 GABRIEL Concurrence in Senate Amendments Motion to Reconsider';
    const m = INDEX.CA.read(JSON.stringify(j), '20252026', 'AB 1127');
    expect([m.floor.length, m.motion]).toEqual([2, 1]);
    expect(() => INDEX.CA.read(B, '20252026', 'AB 1128')).toThrow(/is of 202520260AB1127/);
    // the summary's abstain figure is not the page's: No vote recorded is counted from the member rows (AB 3064 of 2024)
    const k = JSON.parse(B);
    k.summary.find((x: Record<string, string>) => x.vote_date_seq === '1186').abstain = '4';
    const f = INDEX.CA.read(JSON.stringify(k), '20252026', 'AB 1127').floor[2];
    expect(f.tally).toEqual([54, 16, 10]);
    expect(buildRollCall('AB 1127', f, [JSON.stringify(k), L], '20252026')).toMatchObject({ yea: 54, nay: 16 });
  });

  it('reads the files from CA_PUBINFO_DIR only: a bill with no file in a synced year has no votes, and a missing copy stops the run', () => {
    expect(() => pubinfoBody('pubinfo:2025/bills/202520260AB1127.json', undefined)).toThrow(/CA_PUBINFO_DIR is not set/);
    const dir = mkdtempSync(path.join(tmpdir(), 'pubinfo-'));
    mkdirSync(path.join(dir, '2025', 'bills'), { recursive: true });
    writeFileSync(path.join(dir, '2025', 'bills', '202520260AB1127.json'), B);
    expect(pubinfoBody('pubinfo:2025/bills/202520260AB1127.json', dir)).toBe(B);
    expect(() => pubinfoBody('pubinfo:2025/bills/202520260AB9.json', dir)).toThrow(/not in/);
    writeFileSync(path.join(dir, '2025', 'MANIFEST.json'), '{}');
    expect(INDEX.CA.read(pubinfoBody('pubinfo:2025/bills/202520260AB9.json', dir), '20252026', 'AB 9')).toMatchObject({ floor: [], committee: 0 });
    expect(() => pubinfoBody('pubinfo:2023/legislators.json', dir)).toThrow(/not in/);
  });
});

describe('the legislature\'s own vote list — Maine', () => {
  // Saved 2026-11-19 from legislature.maine.gov and cut to what the tool reads: the House's list and PDF list (rows of
  // LD 1971, roll calls 1 and 67), and the Senate's list (LD 1971, and rows typed by hand in ways the tool must survey).
  // Senators are named from the saved lists (maineLegislatureMembers.ts): no members page is fetched.
  const fx = (f: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${f}`, import.meta.url)), 'utf8');
  const LIST = fx('me-132-house-list.html');
  const PDFS = fx('me-132-house-pdfs.html');
  const SEN = fx('me-132-senate-list.html');
  const swap = (t: string, from: string, to: string): string => {
    expect(t.includes(from)).toBe(true);
    return t.replace(from, to);
  };
  const H = 'https://legislature.maine.gov/house/Repository/Documents/132/RollCalls/';
  const S = 'https://legislature.maine.gov/uploads/visual_edit/';

  it('starts from the House\'s list of the Legislature, then its PDF list and the Senate\'s list', () => {
    expect(meHouseListUrl('132')).toBe('https://legislature.maine.gov/house/Documents/RollCalls?Legislature=132');
    expect(meHouseListUrl('128')).toBe('https://legislature.maine.gov/house/Documents/RollCalls?Legislature=128');
    for (const s of ['2025', '127', '12']) expect([s, meHouseListUrl(s)]).toEqual([s, null]);
    // then the Legislative Record's two listings, for the votes neither list gives a file for
    const rec = (n: string) => [`https://lldc.mainelegislature.org/Open/LegRec/${n}/House/`, `https://lldc.mainelegislature.org/Open/LegRec/${n}/Senate/`];
    expect(meFollow(LIST, '132')).toEqual(['https://legislature.maine.gov/house/Documents/RollCallPDF?Legislature=132',
      'https://legislature.maine.gov/132nd-roll-calls', ...rec('132')]);
    expect(meFollow(LIST, '130')).toEqual(['https://legislature.maine.gov/house/Documents/RollCallPDF?Legislature=130',
      'https://legislature.maine.gov/130th-roll-calls', ...rec('130')]);
    // the 129th's list has its own address; the 128th's rows link only /LawMakerWeb pages, read from the Record
    expect(meFollow(LIST, '129')).toEqual(['https://legislature.maine.gov/house/Documents/RollCallPDF?Legislature=129',
      'https://legislature.maine.gov/129th-senate-roll-calls', ...rec('129')]);
    expect(meFollow(LIST, '128')).toEqual(['https://legislature.maine.gov/house/Documents/RollCallPDF?Legislature=128',
      'https://legislature.maine.gov/128th-roll-calls', ...rec('128')]);
    for (const s of ['128', '129', '130', '131', '132']) for (const u of meFollow(LIST, s)) expect([u, /LawMakerWeb|\/senators\//i.test(u)]).toEqual([u, false]);
    expect(INDEX.ME.minGapMs).toBe(1_000);
  });

  it('finds the bill\'s floor votes on the bill and on its Majority report in both chambers, and counts its motions', () => {
    const bi = meReadVotes(LIST, '132', 'LD 1971', [PDFS, SEN]);
    expect(bi.floor.map((v) => [v.url, v.motion])).toEqual([[`${H}033.541.132S1.pdf#LD1971`, 'ACC MAJ OTP AS AMENDED REP'], [`${H}034.574.132S1.pdf#LD1971`, 'Enactment'],
      [`${S}roll-call-605-ld-1971.pdf#LD1971`, 'ACCEPT MAJ OTP-A REPORT'], [`${S}roll-call-606-ld-1971.pdf#LD1971`, 'PASSAGE TO BE ENGROSSED'], [`${S}roll-call-634-ld-1971.pdf#LD1971`, 'ENACTMENT']]);
    expect(bi.motions).toEqual([]);
    expect(bi.unread).toEqual([]);
    const min = meReadVotes(swap(LIST, 'ACC MAJ OTP AS AMENDED REP', 'ACC MIN OUGHT NOT TO PASS REP'), '132', 'LD 1971', [PDFS, swap(SEN, '(Motion: ACCEPT&nbsp;MAJ&nbsp;OTP-A REPORT)', '(Motion: ACCEPT REPORT "B" OTP-A)')]);
    expect(min.motions).toEqual(['House 541 ACC MIN OUGHT NOT TO PASS REP', 'Senate 605 ACCEPT REPORT "B" OTP-A']);
    expect(min.floor).toHaveLength(3);
  });

  it('passes on every Majority report motion the lists type, and no Minority, lettered or unanimous one', () => {
    // the spellings the 128th-132nd lists type (counted 2026-11-20); the PDF's printed question decides (meMajorityReport)
    for (const m of ['ACC MAJ OTP AS AMENDED REP', 'ACC MAJ OUGHT NOT TO PASS REP', 'ACC MAJ OUGHT TO PASS REP', 'Acc Maj Ought Not to Pass Rep', 'acc maj otp-am by ca "a"',
      'ACCEPT MAJ OTP-A RPT', 'ACCEPT MAJ ONTP RPT', 'ACCEPT MAJ OTP-A REPORT', 'ACCEPT MAJ ONTP REPORT', 'ACCEPT MAJ OTP RPT', 'ACCEPT MAJ OTNP RPT',
      'ACCEPT ACCEPT MAJORITY OTP-A RPT', 'ACCEPT MAJ OTP REPORT']) {
      expect([m, meListMotionIsOnTheBill(m)]).toEqual([m, true]);
    }
    for (const m of ['ACC MIN OUGHT NOT TO PASS REP', 'ACCEPT MIN OTP-A RPT', 'ACCEPT REPORT "A" OTP-A', 'ACCEPT REPORT', 'ACC OTP-AM BY CA "A"', 'ADOPTION', 'INDEF PP']) {
      expect([m, meListMotionIsOnTheBill(m)]).toEqual([m, false]);
    }
  });

  it('reads the Senate list as typed: a number and file in two links, a row with no motion, a number the file contradicts', () => {
    const rows = meSenateRows(SEN, '132');
    expect(rows.find((r) => r.rc === 31)).toMatchObject({ files: [`${S}roll-call-31-hp-131-1.pdf`, `${S}roll-call-31-hp-131.pdf`], papers: ['LD 209', 'HP 131'], motion: 'ADOPTION' });
    expect(rows.find((r) => r.rc === 39)).toMatchObject({ files: [`${S}roll-call-39-ld-209.pdf`], papers: ['LD 209'], motion: '' });
    // "# 107" links roll-call-108-ld-436.pdf: the file's number is kept, and the PDF must print it
    expect(rows.filter((r) => r.rc === 108).map((r) => r.files[0])).toEqual([`${S}roll-call-108-ld-436.pdf`, `${S}roll-call-108-ld-827.pdf`]);
    // a row with no motion typed is read (the PDF's question decides); a row linking two files is not
    const bi = meReadVotes(LIST.replace(/LD 1971/g, 'LD 209'), '132', 'LD 209', [PDFS, SEN]);
    expect(bi.floor.map((v) => v.url)).toContain(`${S}roll-call-39-ld-209.pdf#LD209`);
    expect(bi.motions).toContain('Senate 31 ADOPTION');
    const two = meReadVotes(LIST, '132', 'LD 209', [PDFS, swap(SEN, '(Motion: ADOPTION)', '(Motion: ENACTMENT)')]);
    expect(two.unread).toEqual([`Senate 31 ENACTMENT: the list links 2 files for it (${S}roll-call-31-hp-131-1.pdf, ${S}roll-call-31-hp-131.pdf)`]);
  });

  it('reads two rows typed in one paragraph as two, and a file listed twice once', () => {
    const p605 = /<p><a href="\/uploads\/visual_edit\/roll-call-605-[^]*?<\/p>\n/.exec(SEN)![0];
    const joined = swap(SEN, `${p605}<p>`, p605.replace(/<\/p>\n$/, ' ')); // the 131st's list has #304 and #305 so
    expect(meSenateRows(joined, '132').filter((r) => r.rc === 605 || r.rc === 606).map((r) => [r.rc, r.files.length, r.motion]))
      .toEqual([[605, 1, 'ACCEPT MAJ OTP-A REPORT'], [606, 1, 'PASSAGE TO BE ENGROSSED']]);
    expect(meReadVotes(LIST, '132', 'LD 1971', [PDFS, joined]).floor).toHaveLength(5);
    const p634 = /<p><a href="\/uploads\/visual_edit\/roll-call-634-[^]*?<\/p>\n/.exec(SEN)![0];
    expect(meReadVotes(LIST, '132', 'LD 1971', [PDFS, swap(SEN, p634, p634 + p634)]).floor).toHaveLength(5);
  });

  it('counts a Senate row that links only a /LawMakerWeb page as not read, relative or absolute, two to a paragraph', () => {
    // most of the 130th's rows: robots.txt closes /LawMakerWeb, so the row is reported, never opened
    const lmw = (n: number, abs = false) => `<a href="${abs ? 'http://legislature.maine.gov' : ''}/LawMakerWeb/rollcall.asp?ID=1&amp;chamber=S&amp;serialnumber=${n}"># ${n}</a>`;
    const blocked = swap(SEN, '<a href="/uploads/visual_edit/roll-call-634-ld-1971.pdf"># 634 </a>', lmw(634, true))
      .replace('<p><a href="/uploads/visual_edit/roll-call-39-', `<p>${lmw(900)}&nbsp;(6-18-25) LD 1971 - "An Act" (Motion: ENACTMENT) ${lmw(901)} (6-18-25) LD 1971 - "An Act" (Motion: ADOPTION)</p>\n<p><a href="/uploads/visual_edit/roll-call-39-`);
    expect(meSenateBlockedRows(blocked).map((r) => [r.rc, r.papers, r.motion])).toEqual([[900, ['LD 1971'], 'ENACTMENT'], [901, ['LD 1971'], 'ADOPTION'], [634, ['LD 1971'], 'ENACTMENT']]);
    const bi = meReadVotes(LIST, '132', 'LD 1971', [PDFS, blocked]);
    expect(bi.floor).toHaveLength(4);
    expect(bi.unread).toEqual(['Senate 900 ENACTMENT: the list links no PDF, only a /LawMakerWeb page, which robots.txt closes',
      'Senate 634 ENACTMENT: the list links no PDF, only a /LawMakerWeb page, which robots.txt closes']);
    expect(bi.motions).toContain('Senate 901 ADOPTION');
    expect(meSenateBlockedRows(SEN)).toEqual([]);
    // a row it cannot read is an error, not a row left out
    expect(() => meSenateBlockedRows(`<p>${lmw(5)} no date here</p>`)).toThrow(/a \/LawMakerWeb row the reader cannot read/);
  });

  it('reads no Senate vote of a Legislature with no saved member list, and says so', () => {
    const was = ME_SENATE_LISTS[132];
    delete ME_SENATE_LISTS[132];
    try {
      const bi = meReadVotes(LIST, '132', 'LD 1971', [PDFS, SEN]);
      expect(bi.floor.map((v) => v.url)).toEqual([`${H}033.541.132S1.pdf#LD1971`, `${H}034.574.132S1.pdf#LD1971`]);
      expect(bi.unread).toHaveLength(3);
      expect(bi.unread![0]).toBe('Senate 605 ACCEPT MAJ OTP-A REPORT: no Senate member list of the 132nd Legislature is saved, so its surnames name no one');
    } finally { ME_SENATE_LISTS[132] = was; }
    expect(meReadVotes(LIST, '132', 'LD 1971', [PDFS, SEN]).floor).toHaveLength(5);
  });

  it('reads the 128th\'s and 129th\'s PDF lists by their own file names, and their Senate lists', () => {
    const as = (leg: string, files: [string, string][]): string => files.reduce((t, [a, b]) => swap(t, `Documents/132/RollCalls/${a}`, `Documents/${leg}/RollCalls/${b}`),
      swap(PDFS, '132nd Legislature', leg === '128' ? '128th Legislature' : '129th Legislature'));
    const p128 = as('128', [['002.001.132R1.pdf', '00001.pdf'], ['004.067.132S1.pdf', '00067.pdf'], ['033.541.132S1.pdf', '00541.pdf'], ['034.574.132S1.pdf', '00574.pdf']]);
    expect([...meHousePdfs(p128, '128')]).toEqual([[1, `https://legislature.maine.gov/house/Repository/Documents/128/RollCalls/00001.pdf`],
      [67, `https://legislature.maine.gov/house/Repository/Documents/128/RollCalls/00067.pdf`], [541, `https://legislature.maine.gov/house/Repository/Documents/128/RollCalls/00541.pdf`],
      [574, `https://legislature.maine.gov/house/Repository/Documents/128/RollCalls/00574.pdf`]]);
    // the 129th's: no session in the name, and one roll call listed twice (038.089.pdf and 038.089V.pdf) is not read
    const p129 = as('129', [['002.001.132R1.pdf', '002.001.pdf'], ['004.067.132S1.pdf', '004.067.pdf'], ['033.541.132S1.pdf', '033.541.pdf'], ['034.574.132S1.pdf', '033.541V.pdf']]);
    expect(meHousePdfs(p129, '129').get(1)).toBe('https://legislature.maine.gov/house/Repository/Documents/129/RollCalls/002.001.pdf');
    expect(meHousePdfs(p129, '129').get(541)).toBeNull();
    // another Legislature's file form is a file the list cannot read
    expect(() => meHousePdfs(p128, '129')).toThrow(/not the House's PDF list of the 129th/);
    expect(() => meHousePdfs(swap(p128, '00067.pdf', '004.067.pdf'), '128')).toThrow(/the PDF list prints 4 files, links 4 and 3 read/);
    expect(() => meHousePdfs(swap(p129, '004.067.pdf', '004.067.129R1.pdf'), '129')).toThrow(/the PDF list prints 4 files, links 4 and 3 read/);
    const L128 = swap(LIST.replace(/Legislature=132/g, 'Legislature=128'), '<option value="132" selected', '<option value="128" selected');
    // the 128th's Senate list, typed by hand: "Roll Call Number 299", a vote linked twice, a broken link, "number #300"
    const S128 = '<h1>128th Senate Roll Calls</h1>\n<p><a href="/LawMakerWeb/rollcall.asp?ID=1&amp;chamber=Senate&amp;serialnumber=299">Roll Call Number 299</a> (06/13/17) '
      + '<a href="/LawMakerWeb/summary.asp?ID=1">LD 1971</a> - An Act (Motion: ENACTMENT)</p>\n<p><a href="rhttp://legislature.maine.gov/LawMakerWeb/rollcall.asp?ID=2&amp;chamber=S&amp;serialnumber=300">'
      + 'Roll Call number #300</a>&nbsp;(06/14/17) <a href="/LawMakerWeb/rollcall.asp?ID=2&amp;chamber=S&amp;serialnumber=300">LD 1971</a> - An Act (Motion: ACCEPT MIN ONTP RPT)</p>\n';
    expect(meSenateRows(S128, '128')).toEqual([]);
    const b128 = meReadVotes(L128, '128', 'LD 1971', [p128, S128]);
    expect(b128.floor.map((v) => v.url)).toEqual([`https://legislature.maine.gov/house/Repository/Documents/128/RollCalls/00541.pdf#LD1971`,
      `https://legislature.maine.gov/house/Repository/Documents/128/RollCalls/00574.pdf#LD1971`]);
    expect(b128.unread).toEqual(['Senate 299 ENACTMENT: the list links no PDF, only a /LawMakerWeb page, which robots.txt closes']);
    expect(b128.motions).toContain('Senate 300 ACCEPT MIN ONTP RPT');
    expect(() => meSenateRows(S128, '129')).toThrow(/not the Senate's roll-call list of the 129th/);
    expect(() => meReadVotes(L128, '128', 'LD 1971', [p128])).toThrow(/needed/);
    // the 129th's: "129th Senate Roll Calls", and its first files "rc-N.pdf"
    const S129 = '<h1>129th Senate Roll Calls</h1>\n<p><a href="/uploads/visual_edit/rc-5.pdf">#5</a>&nbsp;(1-31-2019) LD 12 -&nbsp;"An Act" (Motion: ENACTMENT)&nbsp;</p>\n';
    expect(meSenateRows(S129, '129')).toEqual([{ rc: 5, files: ['https://legislature.maine.gov/uploads/visual_edit/rc-5.pdf'], papers: ['LD 12'], motion: 'ENACTMENT' }]);
  });

  it('refuses a list whose printed count is not the rows it read, a row it cannot read, and another Legislature\'s list', () => {
    expect(() => meHouseRows(swap(LIST, '<strong>4</strong> roll call', '<strong>5</strong> roll call'), '132')).toThrow(/the list prints 5 roll calls and 4 read/);
    expect(() => meHouseRows(LIST, '131')).toThrow(/not the House's roll-call list of the 131st/);
    expect(() => meHousePdfs(swap(PDFS, '<strong>4</strong> PDF', '<strong>3</strong> PDF'), '132')).toThrow(/the PDF list prints 3 files, links 4 and 4 read/);
    // 2026-12-29: the House filed the 133rd's first roll call in the 132nd's folder. A file that names another Legislature is
    // not a vote of this one: it is left out, and the list is still read. An odd name of THIS Legislature still refuses it.
    const next = meHousePdfs(swap(PDFS, '034.574.132S1.pdf', '009.999.133R1.pdf'), '132');
    expect(next.get(999)).toBeUndefined();
    expect(next.size).toBe(meHousePdfs(PDFS, '132').size - 1);
    expect(() => meHousePdfs(swap(PDFS, '034.574.132S1.pdf', '034.574.132X1.pdf'), '132')).toThrow(/the PDF list prints 4 files, links 4 and 3 read/);
    // two PDFs for one roll call: neither is read, and the vote is reported
    const twice = swap(PDFS, '033.541.132S1.pdf', '033.574.132S1.pdf');
    expect(meHousePdfs(twice, '132').get(574)).toBeNull();
    expect(meReadVotes(LIST, '132', 'LD 1971', [twice, SEN]).unread).toContain('House 574 Enactment: the House\'s list holds two PDFs for it');
    expect(() => meSenateRows(swap(SEN, '<p><a href="/uploads/visual_edit/roll-call-39', '<span><a href="/uploads/visual_edit/roll-call-39'), '132')).toThrow(/the list links \d+ roll-call files and \d+ are in a row/);
    expect(() => meSenateRows(SEN, '131')).toThrow(/not the Senate's roll-call list of the 131st/);
    expect(() => meReadVotes(LIST, '132', 'SP 97', [PDFS, SEN])).toThrow(/not an LD/);
    // a House vote on the bill with no PDF is not read, and is reported
    const noPdf = swap(swap(PDFS, '<strong>4</strong> PDF', '<strong>3</strong> PDF'), /<tr>(?:(?!<tr>).)*?034\.574\.132S1\.pdf.*?<\/tr>/s.exec(PDFS)![0], '');
    expect(meReadVotes(LIST, '132', 'LD 1971', [noPdf, SEN]).unread).toEqual(['House 574 Enactment: no PDF on the House\'s list']);
  });

  // The Legislative Record's listings, in the form lldc.mainelegislature.org serves them (read 2026-11-22), cut to a few files.
  const LR = 'https://lldc.mainelegislature.org/Open/LegRec/132/';
  const recList = (chamber: 'House' | 'Senate', ...names: string[]): string => `<html><head><title>lldc.mainelegislature.org - /Open/LegRec/132/${chamber}/</title></head><body>`
    + `<pre><A HREF="/Open/LegRec/132/">[To Parent Directory]</A><br><br>`
    + [`LegRec132v${chamber === 'House' ? 'HD' : 'SD'}_p2041-2052_RollCallNumberIndex.pdf`, ...names]
      .map((n) => `    Friday, November 19, 2021  8:45 AM       166525 <A HREF="/Open/LegRec/132/${chamber}/${n}">${n}</A><br>`).join('') + '</pre><hr></body></html>';
  const RH = recList('House', 'LegRec_2025-06-17_HD_pH0901-0950.pdf', 'LegRec_2025-06-18_HD_pH0951-0999.pdf');
  const RS = recList('Senate', 'LegRec_2025-06-18_SD_pS724-0764.pdf', 'LegRec_2025-06-19_SD_p0765-0800.pdf');

  it('reads the Legislative Record\'s listing: each sitting day\'s file, the volume\'s indexes passed over', () => {
    expect([...meRecordFiles(RH, '132', 'House')]).toEqual([['2025-06-17', `${LR}House/LegRec_2025-06-17_HD_pH0901-0950.pdf`], ['2025-06-18', `${LR}House/LegRec_2025-06-18_HD_pH0951-0999.pdf`]]);
    expect(meRecordFiles(RS, '132', 'Senate').get('2025-06-18')).toBe(`${LR}Senate/LegRec_2025-06-18_SD_pS724-0764.pdf`);
    // two files of one day: which holds the vote is not known, so neither is read
    expect(meRecordFiles(recList('House', 'LegRec_2025-06-18_HD_pH0951-0970.pdf', 'LegRec_2025-06-18_HD_pH0971-0999.pdf'), '132', 'House').get('2025-06-18')).toBeNull();
    expect(() => meRecordFiles(RH, '132', 'Senate')).toThrow(/not the Legislative Record's Senate listing of the 132nd/);
    expect(() => meRecordFiles(RH, '131', 'House')).toThrow(/not the Legislative Record's House listing of the 131st/);
    expect(() => meRecordFiles(swap(RH, 'HREF="/Open/LegRec/132/House/LegRec_2025-06-17', 'HREF="/Open/LegRec/131/House/LegRec_2025-06-17'), '132', 'House')).toThrow(/links outside itself/);
    expect(() => meRecordFiles(recList('House', 'LegRec_2025-06-18_SD_pS0951-0999.pdf'), '132', 'House')).toThrow(/a file of the Record's House listing the fetch cannot read: LegRec_2025-06-18_SD/);
    expect(() => meRecordFiles(recList('House'), '132', 'House')).toThrow(/holds no day/);
  });

  it('reads the Record\'s older listings, whose days are "_HP_" or "_SP_" and whose indexes are named by volume (118th to 124th)', () => {
    // names as the listings of the 118th, 121st, 122nd and 124th print them (2026-12-31)
    const listing = (leg: string, ch: string, ...names: string[]) => `<html><head><title>lldc.mainelegislature.org - /Open/LegRec/${leg}/${ch}/</title></head><body>${names.map((n) => `<A HREF="/Open/LegRec/${leg}/${ch}/${n}">${n}</A><br>`).join('')}</body></html>`;
    const at = (leg: string, ch: string, n: string) => `https://lldc.mainelegislature.org/Open/LegRec/${leg}/${ch}/${n}`;
    expect([...meRecordFiles(listing('124', 'House', 'LegRec_2009-05-05_HP_pH0394-0417.pdf', 'LegRec_2009-01-29_HP_pH0070.pdf', 'LegRec124vH3_p1454-1459_Appendix.pdf'), '124', 'House')])
      .toEqual([['2009-05-05', at('124', 'House', 'LegRec_2009-05-05_HP_pH0394-0417.pdf')], ['2009-01-29', at('124', 'House', 'LegRec_2009-01-29_HP_pH0070.pdf')]]);
    expect([...meRecordFiles(listing('124', 'Senate', 'LegRec_2009-05-06_SD_pS0569-0585.pdf', 'LegRec124vD_p0001-0368_SenateIndex.pdf'), '124', 'Senate').keys()]).toEqual(['2009-05-06']);
    expect([...meRecordFiles(listing('118', 'Senate', 'LegRec_1996-12-04_SP_pS0001-0019.pdf', 'LegRec118vS3_pSA0001-0030_Sentiments.pdf', 'LegRec118vS3_pSZ0001-0327_Index.pdf'), '118', 'Senate').keys()]).toEqual(['1996-12-04']);
    // the other chamber's day is still refused, and so is a file of no known form
    expect(() => meRecordFiles(listing('124', 'House', 'LegRec_2009-05-05_SP_pS0394-0417.pdf'), '124', 'House')).toThrow(/cannot read: LegRec_2009-05-05_SP/);
    expect(() => meRecordFiles(listing('124', 'House', 'LegRec_2009-05-05_HP_draft.pdf'), '124', 'House')).toThrow(/cannot read/);
  });

  it('reads a list\'s typed day in each of its forms, and no day that is not one', () => {
    for (const [s, d] of [['06/20/2018', '2018-06-20'], ['6-14-2021', '2021-06-14'], ['06/21/18', '2018-06-21'], ['6-18-25', '2025-06-18']]) expect([s, meListDay(s)]).toEqual([s, d]);
    for (const s of ['02/30/2021', '13/01/2021', '2021-06-14', 'June 14', '']) expect([s, meListDay(s)]).toEqual([s, null]);
  });

  it('reads from the Legislative Record the House vote with no PDF and the Senate rows that link only /LawMakerWeb', () => {
    const noPdf = swap(swap(PDFS, '<strong>4</strong> PDF', '<strong>3</strong> PDF'), /<tr>(?:(?!<tr>).)*?034\.574\.132S1\.pdf.*?<\/tr>/s.exec(PDFS)![0], '');
    const lmw = (n: number) => `<a href="/LawMakerWeb/rollcall.asp?ID=1&amp;chamber=S&amp;serialnumber=${n}"># ${n}</a>`;
    const blocked = swap(SEN, '<a href="/uploads/visual_edit/roll-call-634-ld-1971.pdf"># 634 </a>', lmw(634))
      .replace('<p><a href="/uploads/visual_edit/roll-call-39-', `<p>${lmw(900)}&nbsp;(6-19-25) LD 1971 - "An Act" (Motion: ENACTMENT) ${lmw(901)} (6-20-25) LD 1971 - "An Act" (Motion: ENACTMENT)</p>\n<p><a href="/uploads/visual_edit/roll-call-39-`);
    const bi = meReadVotes(LIST, '132', 'LD 1971', [noPdf, blocked, RH, RS]);
    expect(bi.floor.map((v) => v.url)).toEqual(expect.arrayContaining([`${LR}House/LegRec_2025-06-18_HD_pH0951-0999.pdf#RC574-LD1971`,
      `${LR}Senate/LegRec_2025-06-19_SD_p0765-0800.pdf#RC900-LD1971`, `${LR}Senate/LegRec_2025-06-18_SD_pS724-0764.pdf#RC634-LD1971`]));
    // a day the listing holds no file of is reported with both reasons
    expect(bi.unread).toEqual(['Senate 901 ENACTMENT: the list links no PDF, only a /LawMakerWeb page, which robots.txt closes, and the Legislative Record\'s Senate listing holds no file of 2025-06-20']);
    // a typed day that is not one chooses no file
    expect(meReadVotes(LIST, '132', 'LD 1971', [noPdf, swap(blocked, '(6-19-25)', '(6-31-25)'), RH, RS]).unread).toContain('Senate 900 ENACTMENT: the list links no PDF, only a /LawMakerWeb page, which robots.txt closes, and the list types no day for it, so no file of the Legislative Record is chosen');
    // two files of the day: reported, not read
    const two = recList('House', 'LegRec_2025-06-18_HD_pH0951-0970.pdf', 'LegRec_2025-06-18_HD_pH0971-0999.pdf');
    expect(meReadVotes(LIST, '132', 'LD 1971', [noPdf, SEN, two, RS]).unread).toEqual(['House 574 Enactment: no PDF on the House\'s list, and the Legislative Record\'s House listing holds two files of 2025-06-18']);
    // with no member list saved, a Senate vote read from the Record names no one either
    const was = ME_SENATE_LISTS[132];
    delete ME_SENATE_LISTS[132];
    try {
      expect(meReadVotes(LIST, '132', 'LD 1971', [noPdf, blocked, RH, RS]).unread).toContain('Senate 900 ENACTMENT: no Senate member list of the 132nd Legislature is saved, so its surnames name no one');
    } finally { ME_SENATE_LISTS[132] = was; }
    expect(() => meReadVotes(LIST, '132', 'LD 1971', [noPdf, blocked, RH])).toThrow(/needed/);
  });
});


describe('the legislature\'s own vote list — Hawaii', () => {
  // Cut 2026-11-21 from data.capitol.hawaii.gov (see stateRollCallEvidence.test.ts).
  const page = (name: string): string => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/stateRollCall/${name}.html`, import.meta.url)), 'utf8');
  const B22 = page('hi-hb1688-2022-bill');
  const CITE = 'https://www.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=HB&billnumber=1688&year=2022#';
  /** Change one thing in a page, and fail the test when the change did not apply. */
  const edit = (html: string, from: string, to: string): string => { expect(html.includes(from)).toBe(true); return html.replace(from, to); };

  it('names the bill page on the data host by the session\'s year, in both of Open States\' session names', () => {
    expect(hiYear('2017 Regular Session')).toBe(2017);
    expect(hiYear('2024')).toBe(2024);
    expect(hiYear('2024 Special Session')).toBeNull();
    expect(INDEX.HI.billUrl('2022 Regular Session', 'HB 1688')).toBe('https://data.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=HB&billnumber=1688&year=2022');
    expect(INDEX.HI.billUrl('2026', 'SB0012')).toBe('https://data.capitol.hawaii.gov/session/measure_indiv.aspx?billtype=SB&billnumber=12&year=2026');
    expect(INDEX.HI.billUrl('2026', 'Bill 12')).toBeNull();
    expect(INDEX.HI.minGapMs).toBe(1_000);
  });

  it('cites each floor vote on www with the vote after a #, with the Senate\'s printed tally; counts committee votes and motions', () => {
    const bi = hiReadBillPage(B22, '2022 Regular Session', 'HB 1688');
    expect(bi.floor.map((v) => [v.url.replace(CITE, ''), v.tally])).toEqual([
      ['2022-05-03-House-Final-Reading', null], ['2022-05-03-Senate-Final-Reading', [25, 0, 0]],
      ['2022-04-12-Senate-Third-Reading', [25, 0, 0]], ['2022-03-03-House-Third-Reading', null]]);
    // three committee reports and the conference committee's vote; a second reading and a report adopted and referred
    expect([bi.committee, bi.motion, bi.earlier]).toEqual([4, 2, undefined]);
    expect(bi.motions!.map((m) => m.slice(0, 22))).toEqual(['2022-02-17 House Repor', '2022-02-08 House Passe']);
  });

  it('reads no vote of the year before on a carried-over bill\'s page: that year\'s session reads it, once', () => {
    const bi = hiReadBillPage(edit(B22, '<td><font color="Black">3/3/2022</font></td><td><font color="Black">H</font></td><td><font color="Black">Passed Third Reading with',
      '<td><font color="Black">3/3/2021</font></td><td><font color="Black">H</font></td><td><font color="Black">Passed Third Reading with'), '2022 Regular Session', 'HB 1688');
    expect(bi.floor.map((v) => v.url.replace(CITE, ''))).not.toContain('2021-03-03-House-Third-Reading');
    expect([bi.floor.length, bi.earlier]).toEqual([3, 1]);
  });

  it('refuses a page of another bill or year, and a floor vote it cannot read', () => {
    expect(() => hiReadBillPage(B22, '2022 Regular Session', 'HB 1689')).toThrow(/not the status page of HB 1689: HB 1688/);
    expect(() => hiReadBillPage(B22, '2026', 'HB 1688')).toThrow(/is of 2022, not 2026/);
    expect(() => hiReadBillPage(edit(B22, 'Representative(s) McDermott, Ward voting no (2)', 'Representative(s) McDermott, Ward voting no (3)'), '2022 Regular Session', 'HB 1688'))
      .toThrow(/a count that is not the members named/);
  });
});

describe('the legislature\'s own vote list — Massachusetts', () => {
  const fxMa = (name: string) => readFileSync(fileURLToPath(new URL(`../../../src/lib/__fixtures__/ma/${name}`, import.meta.url)), 'utf8');
  const H4517_1 = fxMa('history-190-H4517-p1.html');
  const H4517_2 = fxMa('history-190-H4517-p2.html');
  const H4670 = fxMa('history-190-H4670-p1.html');
  const S9 = fxMa('history-192-S9-p1.html');
  const RC = 'https://malegislature.gov/RollCall/';
  // the PDFs as the fetch keeps them: positioned text with widths (maItemsBody)
  const pdf = (name: string) => maItemsBody(JSON.parse(fxMa(`${name}.json`)));

  it('names the history of a bill of a General Court, page by page, and asks page 2 on as the page\'s script does', () => {
    expect(INDEX.MA.billUrl('190th', 'H 4670')).toBe('https://malegislature.gov/Bills/190/H4670/BillHistory?pageNumber=1');
    expect(maHistoryUrl('192nd', 'S 9', 2)).toBe('https://malegislature.gov/Bills/192/S9/BillHistory?pageNumber=2');
    expect(INDEX.MA.billUrl('190', 'H 4670')).toBeNull();
    expect(INDEX.MA.billUrl('190nd', 'H 4670')).toBeNull();
    expect(INDEX.MA.billUrl('190th', 'HD 4266')).toBeNull();
    expect(maCourt('191st')).toBe('191');
    expect(INDEX.MA.xhr!('https://malegislature.gov/Bills/190/H4517/BillHistory?pageNumber=2')).toBe(true);
    expect(INDEX.MA.xhr!(`${RC}190/HouseRollCall389.pdf`)).toBe(false);
    expect(maFollow(H4517_1, '190th', 'H 4517')).toEqual(['https://malegislature.gov/Bills/190/H4517/BillHistory?pageNumber=2']);
    expect(maFollow(H4670, '190th', 'H 4670')).toEqual([]);
  });

  it('reads every roll call on both pages of H.4517 (2018), each cited on its PDF with its day', () => {
    const bi = maReadHistory(H4517_1, '190th', 'H 4517', [H4517_2]);
    expect(bi.floor.map((v) => [v.url.replace(RC, ''), v.tally, v.date])).toEqual([
      ['190/HouseRollCall352.pdf', [42, 111, -1], '2018-05-23'],
      ['190/HouseRollCall354.pdf', [34, 119, -1], '2018-05-23'],
      ['190/HouseRollCall355.pdf', [36, 118, -1], '2018-05-23'],
      ['190/HouseRollCall356.pdf', [40, 113, -1], '2018-05-23'],
      ['190/HouseRollCall357.pdf', [36, 116, -1], '2018-05-23'],
      ['190/HouseRollCall358.pdf', [35, 118, -1], '2018-05-23'],
      ['190/HouseRollCall359.pdf', [139, 14, -1], '2018-05-23'],
    ]);
    expect(bi.floor[0].motion).toBe('Amendment 6 rejected');
    expect(bi.floor[6].motion).toBe('Passed to be engrossed');
    // page 1 alone: the tool knows it has not read the whole history
    expect(() => maReadHistory(H4517_1, '190th', 'H 4517')).toThrow(/read 25 of the 39 actions/);
  });

  it('reads a Senate row\'s link and its two tally forms, and a 2021 House row\'s link', () => {
    const h = maReadHistory(H4670, '190th', 'H 4670');
    expect(h.floor.map((v) => [v.url.replace(RC, ''), v.tally])).toEqual([
      ['190/HouseRollCall389.pdf', [132, 15, -1]], ['190/SenateRollCall435.pdf', [36, 1, -1]], ['190/HouseRollCall390.pdf', [133, 15, -1]],
    ]);
    const s = maReadHistory(S9, '192nd', 'S 9');
    expect(s.floor.map((v) => [v.url.replace(RC, ''), v.tally])).toContainEqual(['192/SenateRollCall19.pdf', [39, 1, -1]]);
    expect(s.floor.map((v) => v.url.replace(RC, ''))).toContain('192/HouseRollCall15.pdf');
    const flipped = H4670.replace('(Yeas 36 to Nays 1)', '(36 Yeas to 1 Nays)');
    expect(flipped).not.toBe(H4670);
    expect(maReadHistory(flipped, '190th', 'H 4670').floor[1].tally).toEqual([36, 1, -1]);
  });

  it('stops on another bill\'s history, a vote row of a form it does not know, and a link that is not the row\'s own', () => {
    expect(() => maReadHistory(H4670, '190th', 'H 4517')).toThrow(/history is of H.4670, not H 4517/);
    const odd = H4670.replace('(See YEA and NAY in Supplement, No. 390)', '(See the YEA and NAY list)');
    expect(odd).not.toBe(H4670);
    expect(() => maReadHistory(odd, '190th', 'H 4670')).toThrow(/form the tool cannot read/);
    const wrongLink = S9.replace("href='/RollCall/192/HouseRollCall15.pdf'", "href='/RollCall/192/HouseRollCall16.pdf'");
    expect(wrongLink).not.toBe(S9);
    expect(() => maReadHistory(wrongLink, '192nd', 'S 9')).toThrow(/not its own/);
    const otherCourt = H4670.replace("href='/RollCall/190/SenateRollCall435.pdf'", "href='/RollCall/191/SenateRollCall435.pdf'");
    expect(otherCourt).not.toBe(H4670);
    expect(() => maReadHistory(otherCourt, '190th', 'H 4670')).toThrow(/not its own/);
  });

  it('builds a House roll call from its PDF: the history\'s tally may differ by no more than the members recorded after the vote', () => {
    const [v389] = maReadHistory(H4670, '190th', 'H 4670').floor;
    const rc = buildRollCall('H 4670', v389, pdf('HouseRollCall-190-389'), '190th');
    expect('refused' in rc).toBe(false);
    if ('refused' in rc) return;
    // the history types 132 yeas; the PDF lists 133, two of them marked "*" (Holmes, Matias)
    expect([rc.chamber, rc.date, rc.yea, rc.nay, rc.absent, rc.passed, rc.history_tally, rc.after_vote]).toEqual(['H', '2018-06-28', 133, 15, 5, 1, [132, 15], ['Holmes', 'Matias']]);
    expect(rc.groups.Yea).toContain('Mr. Speaker');
    expect(rc.groups.Yea).toContain('Moran M.');
    // more than the late votes apart: refused
    expect(buildRollCall('H 4670', { ...v389, tally: [130, 15, -1] }, pdf('HouseRollCall-190-389'))).toEqual({ refused: expect.stringMatching(/not the history's 130-15 \(2 recorded after the vote\)/) });
    // roll call 355: 118 nays in the history, 117 on the PDF, 5 nays marked "*"
    const v355 = maReadHistory(H4517_1, '190th', 'H 4517', [H4517_2]).floor[2];
    const r355 = buildRollCall('H 4517', v355, pdf('HouseRollCall-190-355'));
    expect('refused' in r355 ? r355.refused : [r355.yea, r355.nay, r355.passed]).toEqual([36, 117, 0]);
  });

  it('refuses a PDF of another bill, another number or another day', () => {
    const [v389] = maReadHistory(H4670, '190th', 'H 4670').floor;
    expect(buildRollCall('H 4517', v389, pdf('HouseRollCall-190-389'))).toEqual({ refused: 'the page is for H.4670, not H 4517' });
    expect(buildRollCall('H 4670', { ...v389, url: `${RC}190/HouseRollCall390.pdf` }, pdf('HouseRollCall-190-389'))).toEqual({ refused: 'the PDF is roll call 389, not 390' });
    expect(buildRollCall('H 4670', { ...v389, date: '2018-06-27' }, pdf('HouseRollCall-190-389'))).toEqual({ refused: 'the PDF is dated 2018-06-28, the history 2018-06-27' });
    expect(buildRollCall('H 4670', v389, 'not kept as items')).toEqual({ refused: 'the PDF was not kept as positioned text' });
  });

  it('builds a Senate roll call, dated by the history, whose tally must be the history\'s', () => {
    const v435 = maReadHistory(H4670, '190th', 'H 4670').floor[1];
    const rc = buildRollCall('H 4670', v435, pdf('SenateRollCall-190-435'), '190th');
    if ('refused' in rc) throw new Error(rc.refused);
    expect([rc.chamber, rc.date, rc.yea, rc.nay, rc.absent, rc.passed, rc.history_tally]).toEqual(['S', '2018-06-28', 36, 1, 1, 1, undefined]);
    expect(rc.groups.Nay).toEqual(['Tran, Dean A.']);
    expect(buildRollCall('H 4670', { ...v435, tally: [35, 1, -1] }, pdf('SenateRollCall-190-435'))).toEqual({ refused: "the page's tally 36-1-1 is not the history's 35-1" });
    expect(buildRollCall('H 4670', { ...v435, date: undefined }, pdf('SenateRollCall-190-435'))).toEqual({ refused: 'no day: the PDF prints none and the history gave none' });
  });
});
