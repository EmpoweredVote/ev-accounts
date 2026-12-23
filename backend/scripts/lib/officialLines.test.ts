import { describe, expect, it } from 'vitest';
import { parseOfficialLine } from '../../src/lib/officialRecordEvidence.js';
import { takeOfficialLines, type PersonLine } from './officialLines.js';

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
});
