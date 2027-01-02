import { describe, expect, it } from 'vitest';
import { pageKey, planFaults, watchFaults, type Plan, type StoredContext, type StoredQuote } from './draft-quotes.js';

const site = 'https://www.able.example/issues/';
const quotes: StoredQuote[] = [
  { id: 'menu', politician_id: 'p', source_url: 'https://able.example/issues', snippet: 'Home About Donate' },
  { id: 'real', politician_id: 'p', source_url: site, snippet: 'I support a public plan.' },
];
const contexts: StoredContext[] = [{ politician_id: 'p', sources: [site], reasoning: 'text', summary_sha256: null }];
const plan = (over: Partial<Plan>): Plan => ({ rows: [], drop: [], ev: [], src: [], text: [], ...over });
const add = (over = {}) => ({ id: 'new', politician_id: 'p', source_url: site, snippet: 'words', snippet_index: 2, batch_id: 'words-not-stored-2027-01-01', ...over });
const menuOut = { drop: ['menu'], ev: [{ id: 'menu', snippet: 'Home About Donate' }] };

describe('draft-quotes', () => {
  it('sees one page behind two spellings of its address, and two pages where there are two', () => {
    expect(pageKey('http://WWW.Able.example/issues/')).toBe(pageKey('https://able.example/issues'));
    expect(pageKey('https://able.example/')).toBe(pageKey('able.example'));
    expect(pageKey('https://able.example/issues/?p=1')).toBe(pageKey('https://able.example/issues?p=1'));
    expect(pageKey('https://able.example/issues?p=1')).not.toBe(pageKey('https://able.example/issues?p=2'));
    expect(pageKey('https://able.example/Issues')).not.toBe(pageKey('https://able.example/issues'));
    expect(pageKey('https://web.archive.org/web/2020/https://able.example/issues')).not.toBe(pageKey('https://able.example/issues'));
  });
  it('takes a menu out when the cited page keeps another quote', () => {
    expect(planFaults(plan(menuOut), quotes, contexts)).toEqual([]);
  });
  it('refuses to leave a cited page without a quote, also when the two addresses are spelled differently', () => {
    expect(planFaults(plan(menuOut), [quotes[0]], contexts)).toEqual(['a cited page would be left without a quote: p: https://able.example/issues']);
    expect(planFaults(plan({ ...menuOut, rows: [add()] }), [quotes[0]], contexts)).toEqual([]);
  });
  it('lets a quote go whose page is no source', () => {
    expect(planFaults(plan(menuOut), [quotes[0]], [{ ...contexts[0], sources: ['https://other.example/'] }])).toEqual([]);
  });
  it('refuses a quote nobody read, one that changed, one of another topic, and an empty plan', () => {
    expect(planFaults(plan({ drop: ['menu'] }), quotes, contexts)[0]).toMatch(/read it first/);
    expect(planFaults(plan({ drop: ['menu'], ev: [{ id: 'menu', snippet: 'old' }] }), quotes, contexts)[0]).toMatch(/changed since/);
    expect(planFaults(plan({ drop: ['x'], ev: [{ id: 'x', snippet: '' }] }), quotes, contexts)[0]).toMatch(/not in this topic/);
    expect(planFaults(plan({}), quotes, contexts)).toEqual(['the plan is empty']);
  });
  it('refuses a new quote from Vote Smart, from a page not cited, or without the batch name that protects it', () => {
    const vs = 'https://justfacts.votesmart.org/public-statement/1';
    expect(planFaults(plan({ rows: [add({ source_url: vs })], src: [{ politician_id: 'p', url: vs }] }), quotes, contexts)[0]).toMatch(/pointer/);
    expect(planFaults(plan({ rows: [add({ source_url: 'https://b.example/' })] }), quotes, contexts)[0]).toMatch(/not among/);
    expect(planFaults(plan({ rows: [add({ batch_id: 'st-01' })] }), quotes, contexts)[0]).toMatch(/words-not-stored/);
  });
  it('refuses a source that is there already and a written summary', () => {
    expect(planFaults(plan({ src: [{ politician_id: 'p', url: 'http://able.example/issues' }] }), quotes, contexts)[0]).toMatch(/already there/);
    expect(planFaults(plan({ text: [{ politician_id: 'p', old: 'text', new: 'b' }] }), quotes, [{ ...contexts[0], summary_sha256: 'a' }])[0]).toMatch(/7b/);
  });
  it('calls an empty comparison a fault, not a pass', () => {
    const full = { a: { n: 2, h: 'x' } };
    expect(watchFaults(full, { a: { n: 2, h: 'x' } })).toEqual([]);
    expect(watchFaults(full, { a: { n: 2, h: 'y' } })).toEqual(['a: changed']);
    expect(watchFaults({ a: { n: 0, h: null } }, { a: { n: 0, h: null } })).toEqual(['a: nothing to compare']);
    expect(watchFaults({}, {})).toEqual(['nothing was compared']);
  });
});
