import { describe, expect, it } from 'vitest';
import { codeMismatch, missing, unreadWords, type ExplainedRow, unknownOptions, quotesSetAside, codedNotInDraft } from './check-explained.js';

const row = (o: Partial<ExplainedRow>): ExplainedRow =>
  ({ politician_id: 'p', outcome: 'seated', has_answer: true, has_explanation: true, sources: 1, passages: 0, ...o });

describe('check-explained', () => {
  it('a placement needs an answer, an explanation and a source', () => {
    expect(missing(row({}))).toBeNull();
    expect(missing(row({ sources: 0 }))).toMatch(/no source/);
    expect(missing(row({ has_explanation: false }))).toMatch(/no explanation/);
    expect(missing(row({ has_answer: false }))).toMatch(/no answer row/);
  });
  it('a placement explained in our working words is not finished; the same words in a quotation are fine', () => {
    expect(missing(row({ reasoning: 'Ann Lee voted Yes on HB 2 (2025). That matches "Keep them".' }))).toBeNull();
    expect(missing(row({ reasoning: 'The bar decides it, so rung 1 holds.' }))).toMatch(/working words/);
    expect(missing(row({ reasoning: 'Ann Lee said "one more rung on the ladder".' }))).toBeNull();
  });
  it('a blank with evidence needs an explanation and a source', () => {
    const blank = { outcome: 'doesnt-fit', has_answer: false };
    expect(missing(row(blank))).toBeNull();
    expect(missing(row({ ...blank, sources: 0 }))).toMatch(/no source/);
    expect(missing(row({ ...blank, has_explanation: false, sources: 0 }))).toMatch(/no explanation/);
  });
  it('a blank that shows their own words still needs the sentence that says why they fit no rung (193 people, 2026-12-23)', () => {
    const blank = { outcome: 'doesnt-fit', has_answer: false };
    expect(missing(row({ ...blank, has_explanation: false, sources: 0, passages: 1 }))).toMatch(/quotation but no reason/);
    expect(missing(row({ ...blank, passages: 1 }))).toBeNull();
    // the passage carries its own source, so the explanation beside it needs no second one
    expect(missing(row({ ...blank, sources: 0, passages: 1 }))).toBeNull();
  });
  it('no-stance is explained by the outcome itself; an unknown outcome is never a pass', () => {
    expect(missing(row({ outcome: 'no-stance', has_answer: false, has_explanation: false, sources: 0 }))).toBeNull();
    expect(missing(row({ outcome: 'other' }))).toMatch(/unknown outcome/);
  });
});

describe('codeMismatch: the draft holds what the newest code file says', () => {
  const row = { politician_id: 'p1', outcome: 'seated', value: 5 };
  it('passes when the outcome and the rung match', () => expect(codeMismatch(row, { outcome: 'seated', value: 5 })).toBeNull());
  it('names a recode that was never saved: another rung', () =>
    expect(codeMismatch({ ...row, value: 2 }, { outcome: 'seated', value: 3 })).toBe('draft seated 2, code file seated 3'));
  it('names a recode that was never saved: a rung taken away', () =>
    expect(codeMismatch(row, { outcome: 'doesnt-fit', value: null })).toBe('draft seated 5, code file doesnt-fit'));
  it('names a placement with no code file behind it', () => expect(codeMismatch(row, null)).toBe('in the draft with no code file'));
  it('ignores the blank answer value 0 of a person with no rung', () =>
    expect(codeMismatch({ politician_id: 'p1', outcome: 'doesnt-fit', value: 0 }, { outcome: 'doesnt-fit' })).toBeNull());
});

describe('unknownOptions: an option the tool does not know is refused, never skipped', () => {
  it('names a misspelled or newer option', () => expect(unknownOptions(['--topic', 'gun-policy', '--code', 'x'])).toEqual(['--code']));
  it('accepts the options it has', () => expect(unknownOptions(['--topic', 'gun-policy', '--codes', 'x', '--list'])).toEqual([]));
});

describe('quotesSetAside', () => {
  const a = { id: 'a', url: 'https://www.guide.example/candidate/1' };
  const b = { id: 'b', url: 'https://own.example/issues' };
  const store = { findings: [b], set_aside: [{ finding: a }] };
  it('names a row that cites the page of a finding taken out of use', () => {
    expect(quotesSetAside({ source_urls: ['http://guide.example/candidate/1/'], passage_findings: [] }, store)).toMatch(/cites a page/);
  });
  it('names a row that still shows its passage', () => {
    expect(quotesSetAside({ source_urls: [b.url], passage_findings: ['a'] }, store)).toMatch(/shows a passage/);
  });
  it('passes when another finding in use has the same page, and when nothing was set aside', () => {
    expect(quotesSetAside({ source_urls: [a.url], passage_findings: ['c'] }, { ...store, findings: [{ id: 'c', url: a.url }] })).toBeNull();
    expect(quotesSetAside({ source_urls: [a.url], passage_findings: ['a'] }, { findings: [a] })).toBeNull();
    expect(quotesSetAside({ source_urls: [a.url], passage_findings: [] }, null)).toBeNull();
  });
});

describe('codedNotInDraft', () => {
  // abortion step 15, 2026-12-26: 19 people had a code for two days and no draft row; the run printed "19" and passed.
  it('names the people with a code file and no draft row', () => {
    expect(codedNotInDraft(['c', 'a', 'b'], ['a'])).toEqual(['b', 'c']);
  });
  it('names nobody when every code is in the draft', () => {
    expect(codedNotInDraft(['a'], ['a', 'z'])).toEqual([]);
  });
});

describe('unreadWords', () => {
  const f = (o = {}) => ({ id: 'a', url: 'https://guide.example/1', kind: 'own-words', topic_keys: ['border-security'], ...o });
  const none = { outcome: 'no-stance' };
  it('names a person with "nothing found" whose own words another topic filed under this one (8 people, 2026-12-26)', () => {
    expect(unreadWords(none, { findings: [f()] }, 'border-security', [])).toMatch(/nothing found, but/);
  });
  it('passes words the coder has seen, another topic, a bill record, and a person with a result', () => {
    expect(unreadWords(none, { findings: [f()] }, 'border-security', ['a'])).toBeNull();
    expect(unreadWords(none, { findings: [f({ topic_keys: ['abortion'] })] }, 'border-security', [])).toBeNull();
    expect(unreadWords(none, { findings: [f({ kind: 'record' })] }, 'border-security', [])).toBeNull();
    expect(unreadWords({ outcome: 'doesnt-fit' }, { findings: [f()] }, 'border-security', [])).toBeNull();
    expect(unreadWords(none, null, 'border-security', [])).toBeNull();
  });
});
