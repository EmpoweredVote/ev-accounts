import { describe, expect, it } from 'vitest';
import { parseOfficialLine } from '../../src/lib/officialRecordEvidence.js';
import { officialPerson, takeOfficialLines, takeUnmapped, withOwnPages, type PersonLine, type Unmapped, unlistedHosts } from './officialLines.js';

const J = 'https://le.utah.gov/~2021/journal/h0045.pdf';
const V = 'https://le.utah.gov/DynaBill/svotes.jsp?sessionid=2021GS&voteid=1298&house=H';
const line = 'Official record UT 2021 General Session SCR8 (House, 2021-03-05): "Brooks" (Walt Brooks, District 75) voted Yea.';
const lines = new Map<string, PersonLine[]>([['Walt Brooks', [{ url: J, line, parsed: parseOfficialLine(line)! }]]]);
const tallies = new Map([[`${J}|SCR8|House|2021-03-05`, '55-16']]);
const map = { 'UT-SCR-8-2021|H|2021-03-05|55-16': { legiscan: V, date: '2021-03-05', yea: 55, nay: 16 } };
const need = { url: V, official: 'https://le.utah.gov/~2021/bills/static/SCR008.html', act: 'yea', instrument: 'UT-SCR-8-2021' };
const head = 'full_name,topic_key,source_url,snippet,snippet_index\n';
const take = (o: { map?: typeof map; csv?: string; tallies?: typeof tallies; need?: typeof need[] } = {}) =>
  takeOfficialLines({ 'Walt Brooks': o.need ?? [need] }, o.map ?? map, o.csv ?? head, lines, o.tallies ?? tallies);

describe('takeOfficialLines', () => {
  it('points a vote with no line at the saved page that prints it', () => {
    const r = take();
    expect(r.added).toEqual([{ name: 'Walt Brooks', url: J, line }]);
    expect(r.needs['Walt Brooks'][0]).toEqual({ ...need, url: J });
    expect(r.left).toBe(0);
  });
  it("never takes a saved amendment vote of that day and tally for the vote on the bill", () => {
    const go = (id: string) => takeOfficialLines({ 'Walt Brooks': [need] }, map, head, lines, tallies, new Map(), new Map([[`${J}|SCR8|House|2021-03-05`, id]]));
    expect(go('UT-SCR-8-AMDT-95-2021').added).toEqual([]); expect(go('UT-SCR-8-2021').added).toHaveLength(1);
  });
  it('leaves a vote that already has a line', () => {
    const r = take({ csv: `${head}Walt Brooks,t,${V},"x voted Yea.",1\n` });
    expect(r.added).toEqual([]); expect(r.left).toBe(0); expect(r.needs['Walt Brooks'][0].url).toBe(V);
  });
  it('reads a name with a comma or quote marks in the lines it already has', () => {
    for (const n of ['Luther H. Cifers, III', 'J.D. "Danny" Diggs']) {
      const r = takeOfficialLines({ [n]: [need] }, map, `${head}"${n.replace(/"/g, '""')}",t,${V},"x voted Yea.",1\n`, new Map(), tallies);
      expect(r.left, n).toBe(0);
    }
  });
  const k = 'UT-SCR-8-2021|H|2021-03-05|55-16' as const;
  it.each([
    ['another day', { map: { [k]: { ...map[k], date: '2021-03-04' } } }],
    ['another tally', { tallies: new Map([[`${J}|SCR8|House|2021-03-05`, '54-16']]) }],
    ['another chamber', { map: { 'UT-SCR-8-2021|S|2021-03-05|55-16': map[k] } as unknown as typeof map }],
    ['another bill', { need: [{ ...need, instrument: 'UT-SCR-80-2021' }] }],
  ])('does not use the line for %s', (_, o) => {
    const r = take(o); expect(r.added).toEqual([]); expect(r.left).toBe(1); expect(r.needs['Walt Brooks'][0].url).toBe(V);
  });
  it('refuses two votes of one person on one page', () => { expect(() => take({ need: [need, need] })).toThrow(/two votes/); });
  it('tells two votes under one address apart by their own key (Washington)', () => {
    const A = 'https://ws.leg.wa.gov/GetRollCalls?billNumber=5145';
    const P = ['https://leg.wa.gov/sj_19_031.pdf', 'https://leg.wa.gov/sj_19_099.pdf'];
    const L = [['2019-02-13', '29-18'], ['2019-04-22', '30-19']].map(([d, tally], i) => ({ tally, url: P[i],
      line: `Official record WA 66th Legislature SB5145 (Senate, ${d}): "Braun" (John Braun, District 20) voted Nay.` }));
    const calls = Object.fromEntries(['2019-02-13|29-18', '2019-04-22|30-19'].map((x) => {
      const [date, y] = x.split('|'); return [`WA-SB-5145-2019|S|${x}`, { legiscan: A, date, yea: Number(y.split('-')[0]), nay: Number(y.split('-')[1]) }];
    }));
    const two = Object.keys(calls).map((call) => ({ url: A, official: 'https://app.leg.wa.gov/5145', act: 'nay', instrument: 'WA-SB-5145-2019', call }));
    const r = takeOfficialLines({ 'John Braun': two }, calls, head, new Map([['John Braun', L.map((l) => ({ ...l, parsed: parseOfficialLine(l.line)! }))]]),
      new Map(L.map((l) => [`${l.url}|SB5145|Senate|${parseOfficialLine(l.line)!.date}`, l.tally])));
    expect(r.needs['John Braun'].map((n) => n.url)).toEqual(P); expect(r.left).toBe(0);
  });
  it('takes a sponsorship only from the list of the same bill in the same session', () => {
    const T = 'https://lawfilesext.leg.wa.gov/4003.htm';
    const s = 'Official record WA 68th Legislature HJM4003 (House): "Berry" (Liz Berry, District 36) is listed as a sponsor.';
    const own = new Map([['Liz Berry', [{ url: T, line: s, parsed: parseOfficialLine(s)! }]]]);
    const go = (instrument: string) => takeOfficialLines({ 'Liz Berry': [{ url: 'https://legiscan.com/WA/bill/HJM4003', official: 'x', act: 'sponsor', instrument }] },
      {}, head, own, new Map(), new Map([[`${T}|HJM4003|House`, 'WA-HJM-4003-2023']]));
    expect(go('WA-HJM-4003-2023').added).toEqual([{ name: 'Liz Berry', url: T, line: s }]);
    expect(go('WA-HJM-4003-2025').added).toEqual([]); expect(go('WA-HJM-4003-2025').left).toBe(1);
  });
  it('offers a sponsorship left on the bill page only when a saved sponsor list names that bill (South Dakota)', () => {
    const U = 'https://sdlegislature.gov/Session/Bill/24265';
    const s = 'Official record SD 2023 Regular Session HB1163 (House and Senate): "May" (Liz May, District 27) is listed as a sponsor.';
    const sponsored = new Map([[`${U}|HB1163|House and Senate`, 'SD-HB-1163-2023']]);
    const own: [string, string, string, string][] = [['Liz M. May', U, 'SD-HB-1163-2023', 'sponsor'], ['Liz M. May', 'https://sdlegislature.gov/Session/Bill/1', 'SD-SB-193-2023', 'sponsor']];
    const needs = withOwnPages({}, own, sponsored);
    expect(needs).toEqual({ 'Liz M. May': [{ url: U, official: U, act: 'sponsor', instrument: 'SD-HB-1163-2023' }] });
    expect(withOwnPages(needs, own, sponsored)).toEqual(needs); // a second run adds nothing
    const r = takeOfficialLines(needs, {}, head, new Map([['Liz M. May', [{ url: U, line: s, parsed: parseOfficialLine(s)! }]]]), new Map(), sponsored);
    expect(r.added).toEqual([{ name: 'Liz M. May', url: U, line: s }]); expect(r.left).toBe(0);
  });
});

describe('takeUnmapped', () => {
  const H = 'https://le.utah.gov/~2021/bills/static/SCR008.html';
  const vote = (over: Partial<Record<0 | 1 | 2 | 3, string>> = {}): Unmapped =>
    Object.assign(['Walt Brooks', H, 'UT-SCR-8-2021', 'yea: 0 LegiScan roll calls on 2021-03-05 with 55-16'], over) as Unmapped;
  it('answers a vote older than the datasets from the saved page', () => {
    const r = takeUnmapped({ 'Walt Brooks': [need] }, [vote()], lines, tallies);
    expect(r.added).toEqual([{ name: 'Walt Brooks', url: J, line }]); expect(r.left).toEqual([]);
    expect(r.needs['Walt Brooks']).toEqual([need, { url: J, official: H, act: 'yea', instrument: 'UT-SCR-8-2021' }]);
  });
  it('keeps the act of the finding, so the merge sees a side that differs', () => {
    const r = takeUnmapped({}, [vote({ 3: 'nay: 0 LegiScan roll calls on 2021-03-05 with 55-16' })], lines, tallies);
    expect(r.needs['Walt Brooks'][0].act).toBe('nay');
  });
  it.each([
    ['another person', { 0: 'Someone Else' }], ['another bill', { 2: 'UT-SCR-80-2021' }],
    ['another day', { 3: 'yea: 0 LegiScan roll calls on 2021-03-04 with 55-16' }],
    ['another tally', { 3: 'yea: 0 LegiScan roll calls on 2021-03-05 with 54-16' }],
    ['a tie LegiScan does hold', { 3: 'yea: 2 LegiScan roll calls on 2021-03-05 with 55-16' }],
    ['a signature', { 3: 'act signed' }],
  ])('leaves %s unmapped', (_, over) => {
    const r = takeUnmapped({}, [vote(over)], lines, tallies); expect(r.added).toEqual([]); expect(r.left).toHaveLength(1); expect(r.needs).toEqual({});
  });
  it("answers a floor amendment's vote from the saved journal, on its own day and tally only (Texas)", () => {
    const key = [...tallies.keys()].find((k) => k.startsWith(J))!; const here = key.split('|')[2]; const other = here === 'Senate' ? 'House' : 'Senate';
    const amdt = (when: string, ch = here, id = 'UT-SCR-8-AMDT-95-2021') => takeUnmapped({}, [vote({ 2: 'UT-SCR-8-AMDT-95-2021', 3: `yea: an amendment's roll call in the ${ch} on ${when}` })], lines, tallies, new Map([[key, id]]));
    expect(amdt('2021-03-05 with 55-16').needs['Walt Brooks']).toEqual([{ url: J, official: H, act: 'yea', instrument: 'UT-SCR-8-AMDT-95-2021' }]);
    expect(amdt('2021-03-05 with 54-16').added).toEqual([]); expect(amdt('2021-03-04 with 55-16').added).toEqual([]);
    // the same day and tally in the other chamber, on another amendment, or on the bill itself, is another vote (review, 2026-12-30)
    expect(amdt('2021-03-05 with 55-16', other).added).toEqual([]); expect(amdt('2021-03-05 with 55-16', here, 'UT-SCR-8-AMDT-96-2021').added).toEqual([]); expect(amdt('2021-03-05 with 55-16', here, 'UT-SCR-8-2021').added).toEqual([]);
  });
  it("answers a vote on one vetoed item of a budget, and never with the vote on the bill (Ohio, 2026-12-16)", () => {
    const key = [...tallies.keys()].find((k) => k.startsWith(J))!; const here = key.split('|')[2]; const ID = 'UT-SCR-8-ITEM-27-2021';
    const item = (id: string) => takeUnmapped({}, [vote({ 2: ID, 3: `yea: a vetoed item's roll call in the ${here} on 2021-03-05 with 55-16` })], lines, tallies, new Map([[key, id]]));
    expect(item(ID).needs['Walt Brooks']).toEqual([{ url: J, official: H, act: 'yea', instrument: ID }]); expect(item('UT-SCR-8-2021').added).toEqual([]); expect(item('UT-SCR-8-ITEM-28-2021').added).toEqual([]);
  });
  it('answers a final vote whose LegiScan roll calls of that day and tally are all labelled otherwise (Texas SB 1, 2023)', () => {
    const tie = (tail: string) => takeUnmapped({}, [vote({ 3: `yea: 2 LegiScan roll calls on 2021-03-05 with 55-16${tail}` })], lines, tallies);
    const here = [...tallies.keys()].find((k) => k.startsWith(J))!.split('|')[2]; const other = here === 'Senate' ? 'House' : 'Senate';
    expect(tie(`, none on third reading in the ${here}`).added).toHaveLength(1); expect(tie(`, none on third reading in the ${other}`).added).toEqual([]); expect(tie('').added).toEqual([]);
  });
  it('refuses two votes of one person on one page', () => { expect(() => takeUnmapped({}, [vote(), vote()], lines, tallies)).toThrow(/two votes/); });
});

describe('a joint resolution Michigan names by letter (HJR U of 2004, 2026-12-30)', () => {
  const P = 'https://www.legislature.mi.gov/documents/2003-2004/Journal/House/htm/2004-HJ-03-09-019.htm';
  const L = 'Official record MI 2003-2004 Regular Session HJRU (House, 2004-03-09): "Able" (Ann Able, District not listed) voted Yea.';
  const go = (instrument: string) => takeUnmapped({}, [['Ann Able', P, instrument, 'yea: 0 LegiScan roll calls on 2004-03-09 with 65-38'] as Unmapped],
    new Map<string, PersonLine[]>([['Ann Able', [{ url: P, line: L, parsed: parseOfficialLine(L)! }]]]), new Map([[`${P}|HJRU|House|2004-03-09`, '65-38']]));
  it('takes the line for its own letter', () => { expect(go('MI-HJRU-2004').added).toEqual([{ name: 'Ann Able', url: P, line: L }]); expect(go('MI-HJR-U-2004').left).toEqual([]); });
  it('refuses another letter', () => { expect(go('MI-HJRV-2004').added).toEqual([]); expect(go('MI-HJRV-2004').left).toHaveLength(1); });
});

describe('a bill a governor signed (Maryland, 2026-12-30)', () => {
  const P = 'https://mgaleg.maryland.gov/2023RS/Chapters_noln/CH_199_hb0601t.pdf';
  const L = 'Official record MD 2023 Regular Session HB601: Signed by the Governor on 2023-04-24.';
  const n = { url: 'https://legiscan.com/MD/bill/HB601/2023', official: P, act: 'signed', instrument: 'MD-HB-601-2023' };
  const go = (instrument: string, who = 'Ann Able') => takeOfficialLines({ [who]: [n] }, {}, head, new Map(), new Map(), new Map(), new Map(),
    new Map([[`Ann Able|${instrument}`, { url: P, line: L }]]));
  it('takes the line for the signature on its own bill', () => {
    const r = go('MD-HB-601-2023');
    expect(r.added).toEqual([{ name: 'Ann Able', url: P, line: L }]); expect(r.needs['Ann Able'][0].url).toBe(P); expect(r.left).toBe(0);
  });
  it('refuses the signature on another bill, or of another person', () => {
    expect(go('MD-HB-601-2021').left).toBe(1); expect(go('MD-HB-601-2023', 'Bo Baker').left).toBe(1);
  });
});

describe('officialPerson', () => {
  it('takes the surname from the full name, as the verifier does', () => {
    expect(officialPerson('p', 'Gay Lynn Bennion')).toEqual({ fullName: 'Gay Lynn Bennion', lastName: 'Bennion', politicianId: 'p' });
    expect(officialPerson('p', 'R. Neil Walter Jr.').lastName).toBe('Walter');
  });
});

describe('unlistedHosts', () => {
  const journals = ['https://www.azhouse.gov/HouseJournals/2026.pdf#sb1142-2026', 'https://www.azsenate.gov/SenateJournals/2017.pdf#sb1431-2017'];
  it('names the journal hosts a state recipe leaves out (Arizona az-01)', () => {
    expect(unlistedHosts(journals, 'apps.azleg.gov,www.azleg.gov', 'legiscan-plan')).toEqual(['www.azhouse.gov', 'www.azsenate.gov']);
  });
  it('is quiet when every host is listed, also by a part of its name', () => {
    expect(unlistedHosts(journals, 'www.azhouse.gov, azsenate.gov', 'legiscan-plan')).toEqual([]);
  });
  it('is quiet for a federal batch, which answers state votes from unmapped.json', () => {
    expect(unlistedHosts(journals, 'www.congress.gov', 'federal')).toEqual([]);
  });
});
