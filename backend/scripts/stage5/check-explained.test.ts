import { describe, expect, it } from 'vitest';
import { verdict, pagesProblem, codeMismatch, missing, unreadWords, laterWords, pagesLeftOut, type ExplainedRow, unknownOptions, quotesSetAside, codedNotInDraft, wordsNotStored } from './check-explained.js';

const row = (o: Partial<ExplainedRow>): ExplainedRow =>
  ({ politician_id: 'p', outcome: 'seated', has_answer: true, has_explanation: true, sources: 1, passages: 0, quotes: 1, ...o });

describe('check-explained', () => {
  it('a placement needs an answer, an explanation and a source', () => {
    expect(missing(row({}))).toBeNull();
    expect(missing(row({ sources: 0 }))).toMatch(/no source/);
    expect(missing(row({ has_explanation: false }))).toMatch(/no explanation/);
    expect(missing(row({ has_answer: false }))).toMatch(/no answer row/);
  });
  it('a placement needs a stored quote too: the profile shows it beside the source (2 people, 2020-election, 2026-12-27)', () => {
    expect(missing(row({ quotes: 0 }))).toMatch(/no stored quote/);
    expect(missing(row({ quotes: undefined }))).toMatch(/no stored quote/);
    // someone who is not placed needs none
    expect(missing(row({ outcome: 'doesnt-fit', has_answer: false, quotes: 0 }))).toBeNull();
    expect(missing(row({ outcome: 'no-stance', has_answer: false, quotes: 0 }))).toBeNull();
  });
  it('someone who fits no rung, or for whom nothing was found, has no rung left in the draft (Healthcare, 2026-12-30)', () => {
    // The new blank waited for approval, the outcome and the explanation were already new, and the old rung stayed.
    expect(missing(row({ outcome: 'doesnt-fit', has_answer: true }))).toMatch(/still holds a rung/);
    expect(missing(row({ outcome: 'no-stance', has_answer: true }))).toMatch(/still holds a rung/);
    expect(missing(row({ outcome: 'doesnt-fit', has_answer: false }))).toBeNull();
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

describe('laterWords', () => {
  const f = (o = {}) => ({ id: 'a', kind: 'own-words', topic_keys: ['abortion'], provenance: { fetched_at: '2026-12-26T22:59:00Z' }, ...o });
  const code = { outcome: 'seated', value: 3, coded_at: '2026-12-24T10:00:00Z', seen_finding_ids: ['b'] };
  it('names a person with a result whose own words were filed after the code was made (6 people, 4 of them moved, 2026-12-26)', () => {
    expect(laterWords({ findings: [f()] }, 'abortion', code)).toBe(true);
    expect(laterWords({ findings: [f()] }, 'abortion', { ...code, outcome: 'doesnt-fit' })).toBe(true);
  });
  it('passes words the coder saw or cited, words filed before the code, another topic, a bill record, and "nothing found"', () => {
    expect(laterWords({ findings: [f({ id: 'b' })] }, 'abortion', code)).toBe(false);
    expect(laterWords({ findings: [f()] }, 'abortion', { ...code, finding_ids: ['a'] })).toBe(false);
    expect(laterWords({ findings: [f({ provenance: { fetched_at: '2026-12-24T09:59:00Z' } })] }, 'abortion', code)).toBe(false);
    expect(laterWords({ findings: [f({ topic_keys: ['gun-policy'] })] }, 'abortion', code)).toBe(false);
    expect(laterWords({ findings: [f({ kind: 'record' })] }, 'abortion', code)).toBe(false);
    expect(laterWords({ findings: [f()] }, 'abortion', { ...code, outcome: 'no-stance' })).toBe(false);
    expect(laterWords(null, 'abortion', code)).toBe(false);
  });
});

describe('pagesLeftOut', () => {
  const f = (id: string, url: string, kind = 'own-words') => ({ id, url, kind, topic_keys: ['healthcare'] });
  const store = { findings: [f('old', 'https://archive.example/2020'), f('new', 'https://site.example/now'), f('bill', 'https://leg.example/b', 'record'), f('other', 'https://x.example')] };
  const code = { outcome: 'seated', value: 2, finding_ids: ['old', 'new', 'bill'] };
  it('names the page of cited own words that is not among the sources, also when another quote is stored (healthcare, 2027-01-01)', () => {
    expect(pagesLeftOut({ outcome: 'seated', source_urls: ['https://site.example/now'] }, store, code)).toEqual(['https://archive.example/2020']);
  });
  it('passes when every cited page is a source, for a blank, for a bill record, and for words the code does not cite', () => {
    expect(pagesLeftOut({ outcome: 'seated', source_urls: ['https://site.example/now', 'https://archive.example/2020'] }, store, code)).toEqual([]);
    expect(pagesLeftOut({ outcome: 'doesnt-fit', source_urls: [] }, store, code)).toEqual([]);
    expect(pagesLeftOut({ outcome: 'seated', source_urls: [] }, store, { ...code, finding_ids: ['bill'] })).toEqual([]);
    expect(pagesLeftOut({ outcome: 'seated', source_urls: [] }, null, code)).toEqual([]);
  });
});

describe('verdict', () => {
  const ok = { missing: 0, differ: 0, leftOut: 0, lost: null };
  it('a page left out holds the topic open, although everyone is explained (7 people on healthcare, 2027-01-01)', () => {
    expect(verdict(ok)).toEqual({ line: 'OK: everyone is explained', code: 0 });
    expect(verdict({ ...ok, leftOut: 1 })).toEqual({ line: expect.stringMatching(/^NOT DONE.*PAGE LEFT OUT/), code: 1 });
  });
  it('the other faults keep their words', () => {
    expect(verdict({ ...ok, missing: 2 })).toEqual({ line: 'NOT EXPLAINED', code: 1 });
    expect(verdict({ ...ok, missing: 2, differ: 1, leftOut: 1 }).line).toMatch(/code files differ/);
    expect(verdict({ ...ok, lost: 'PAGES  x' })).toEqual({ line: expect.stringMatching(/missing from the store/), code: 1 });
  });
});

describe('pagesProblem', () => {
  it('a topic closes only when the page check says yes: missing pages, a wrong name and a check that did not run all hold it', () => {
    expect(pagesProblem(0)).toBeNull();
    for (const c of [1, 2, null]) expect(pagesProblem(c)).toMatch(/^PAGES/);
  });
});

describe('wordsNotStored', () => {
  const reasoning = 'In a 2024 newsletter, the senator wrote: "It simply would have banned pornography in schools". That matches "Ban all books".';
  const row = (snippets: string[], over = {}) => ({ outcome: 'seated', statement: true, reasoning, snippets, ...over });
  it('names a person whose only stored quote is the footer of the page', () => {
    expect(wordsNotStored(row(['My bill passed the Senate unanimously but failed in the House. District 2 Senator P.O. Box 40402 Olympia, WA']))).toBe(true);
  });
  it('passes when the quoted words are stored, whatever the quotation marks and punctuation', () => {
    expect(wordsNotStored(row(['District 2 Senator P.O. Box 40402', 'It simply would have banned pornography in schools, using the language in Washington law']))).toBe(false);
  });
  it('passes when the stored passage starts a word later than the quotation (ranked-choice-voting, 2026-12-28)', () => {
    const r = { reasoning: 'He said: "So, I\'m not a big fan of it. The fact that it\'s so confusing to a person who pays attention suggests a change".' };
    expect(wordsNotStored(row(["I'm not a big fan of it. The fact that it's so confusing to a person who pays"], r))).toBe(false);
    expect(wordsNotStored(row(["He is a big fan of baseball and of the people who pay for it"], r))).toBe(true);
  });
  it('leaves alone votes, blanks, texts that quote nothing, and people with no stored quote (a fault of its own)', () => {
    expect(wordsNotStored(row(['Official record: voted Yea.'], { statement: false }))).toBe(false);
    expect(wordsNotStored(row(['footer'], { outcome: 'doesnt-fit' }))).toBe(false);
    expect(wordsNotStored(row(['footer'], { reasoning: 'No quotation here.' }))).toBe(false);
    expect(wordsNotStored(row([]))).toBe(false);
  });
  it('the answer the words match is not a quotation of the person (5 of 30 names on 2020-election were this, 2026-12-28)', () => {
    const stored = ['When asked if Joe Biden won the election, Lee answered “no,” while Ray said “yes.”'];
    expect(wordsNotStored(row(stored, { reasoning: 'Asked if Joe Biden won, Lee answered "no". That matches "The election was stolen from Donald Trump."' }))).toBe(false);
    // the person's own words after it still count
    expect(wordsNotStored(row(stored, { reasoning: 'That matches "The election was stolen." Lee also wrote "every ballot must be counted again".' }))).toBe(true);
  });
  it('our own answer after "fits" or "meets" is no quotation either (3 of 102 names on fossil-fuels, 2026-12-28)', () => {
    const stored = ['New oil and gas has no place in the future of this county.'];
    expect(wordsNotStored(row(stored, { reasoning: 'Lee said new oil and gas has no place there. That fits "Stop approving new drilling and mining."' }))).toBe(false);
    expect(wordsNotStored(row(stored, { reasoning: 'Lee answered "Yes", which meets "Make it easier or cheaper to drill and mine."' }))).toBe(false);
    expect(wordsNotStored(row(stored, { reasoning: 'That fits "Stop approving new drilling." Lee also wrote "every well must be closed by then".' }))).toBe(true);
  });
  it('a stored passage that is a stretch of the quotation counts from five words on (abortion, 2026-12-28)', () => {
    const r = { reasoning: 'Lee wrote: "I fully support the recent bill and will continue to support legislation that seeks to end it altogether."' };
    expect(wordsNotStored(row(['will continue to support legislation that seeks to end it altogether'], r))).toBe(false);
    expect(wordsNotStored(row(['support the recent bill'], r))).toBe(true); // four words say too little
    expect(wordsNotStored(row(['will continue to support legislation that seeks to open new schools'], r))).toBe(true);
  });
  it('a one-word answer counts when it stands right after its question', () => {
    const r = { reasoning: 'Asked when it should be allowed, Lee answered: "None". Lee agreed that it "deserves legal protection from the first day".' };
    expect(wordsNotStored(row(['Under what circumstances should it be allowed? None'], r))).toBe(false);
    expect(wordsNotStored(row(['None of the committee members were present at the meeting.'], r))).toBe(true);
    expect(wordsNotStored(row(['Under what circumstances should it be allowed? Nonetheless we go on'], r))).toBe(true);
  });
  it('a quotation shortened with "..." is looked up piece by piece', () => {
    const r = { reasoning: 'The bill says: "providing proof of residence ... By the written statement of an elector".' };
    expect(wordsNotStored(row(['making an oath in the form prescribed by the department and providing proof of residence.'], r))).toBe(false);
    expect(wordsNotStored(row(['LegiScan PA SB442: Ann Lee is listed as a cosponsor.'], r))).toBe(true);
  });
});
