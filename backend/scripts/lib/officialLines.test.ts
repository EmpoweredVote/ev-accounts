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
});
