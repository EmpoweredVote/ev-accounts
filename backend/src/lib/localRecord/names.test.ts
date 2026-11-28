import { describe, expect, it } from 'vitest';
import { normaliseName, resolveName, sharedVariants, type NameFile, type TermSpan } from './names.js';

// Fixture ids stand in for politician ids. Names and term dates come from the
// Bloomington council roster.
const names: NameFile = {
  city: 'place:1805860',
  members: [
    { politicianId: 'p-1', onboardId: null, variants: ['Ron Smith', 'Smith'] },
    // 'Smith' listed for p-2 too: this collision is constructed for the test.
    { politicianId: 'p-2', onboardId: null, variants: ['Isabel Piedmont-Smith', 'Piedmont-Smith', 'Smith'] },
    { politicianId: 'p-3', onboardId: null, variants: ['Isak Nti Asare'] },
  ],
};

const terms: TermSpan[] = [
  { politicianId: 'p-1', start: '2020-01-01', end: '2023-12-31' },
  { politicianId: 'p-2', start: '2020-01-01', end: null },
  { politicianId: 'p-3', start: '2024-01-02', end: null },
];

describe('normaliseName', () => {
  it('strips the remote marker and lower-cases', () => {
    expect(normaliseName('Isak Nti Asare*')).toBe('isak nti asare');
  });
  it('strips titles but keeps hyphens', () => {
    expect(normaliseName('Councilmember Piedmont-Smith')).toBe('piedmont-smith');
    expect(normaliseName('Council President Isabel Piedmont-Smith')).toBe('isabel piedmont-smith');
    expect(normaliseName('Vice President Sue Sgambelluri')).toBe('sue sgambelluri');
  });
  it('normalises dashes and spaced hyphens', () => {
    expect(normaliseName('Piedmont - Smith')).toBe('piedmont-smith');
    expect(normaliseName('Piedmont\u2013Smith')).toBe('piedmont-smith');
    expect(normaliseName('Piedmont\u2014Smith')).toBe('piedmont-smith');
  });
  it('folds accents and collapses spaces and punctuation', () => {
    expect(normaliseName('  José   O’Brien, ')).toBe('jose obrien');
  });
});

describe('resolveName', () => {
  it('resolves a listed variant inside the term', () => {
    expect(resolveName('Isak Nti Asare*', '2024-05-01', names, terms)).toEqual({ politicianId: 'p-3' });
  });
  it('is not_seated outside every term', () => {
    const r = resolveName('Isak Nti Asare', '2023-06-01', names, terms);
    expect(r).toMatchObject({ error: 'not_seated' });
  });
  it('is unknown_name for an unlisted name', () => {
    expect(resolveName('Pat Nobody', '2024-05-01', names, terms)).toMatchObject({ error: 'unknown_name' });
  });
  it('is ambiguous when a variant matches two people seated that day', () => {
    expect(resolveName('Councilmember Smith', '2022-01-01', names, terms)).toMatchObject({ error: 'ambiguous' });
  });
  it('resolves a shared variant when only one person is seated', () => {
    expect(resolveName('Smith', '2024-05-01', names, terms)).toEqual({ politicianId: 'p-2' });
  });
  it('is unknown_name when the only matching entry has no politician id yet, even beside a vacancy span', () => {
    const pending: NameFile = {
      city: 'place:1805860',
      members: [{ politicianId: null, onboardId: null, variants: ['Pat Pending'] }],
    };
    const vacancy = [{ politicianId: null as unknown as string, start: '2024-01-01', end: null }];
    expect(resolveName('Pat Pending', '2024-05-01', pending, vacancy)).toMatchObject({ error: 'unknown_name' });
  });
  it('is unknown_name when the printed name is empty after normalising', () => {
    expect(resolveName('*', '2024-05-01', names, terms)).toMatchObject({ error: 'unknown_name' });
  });
  it('does not match a bare surname to a hyphenated variant', () => {
    const only: NameFile = {
      city: 'place:1805860',
      members: [{ politicianId: 'p-2', onboardId: null, variants: ['Piedmont-Smith'] }],
    };
    expect(resolveName('Smith', '2024-05-01', only, terms)).toMatchObject({ error: 'unknown_name' });
  });
  it('treats term end as inclusive', () => {
    expect(resolveName('Ron Smith', '2023-12-31', names, terms)).toEqual({ politicianId: 'p-1' });
    expect(resolveName('Ron Smith', '2024-01-01', names, terms)).toMatchObject({ error: 'not_seated' });
  });
});

describe('sharedVariants (F3a)', () => {
  it('lists a normalised variant that two members share', () => {
    expect(sharedVariants(names)).toEqual([{ variant: 'smith', members: ['p-1', 'p-2'] }]);
  });
  it('is empty when every variant names one member', () => {
    expect(sharedVariants({ ...names, members: names.members.slice(0, 1).concat(names.members.slice(2)) })).toEqual([]);
  });
  it('one member listing a variant twice is not shared', () => {
    expect(sharedVariants({ city: 'place:1', members: [{ politicianId: 'p-1', onboardId: null, variants: ['Rollo', 'Councilmember Rollo'] }] })).toEqual([]);
  });
});
