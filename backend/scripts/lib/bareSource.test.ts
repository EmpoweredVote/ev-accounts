import { describe, expect, it } from 'vitest';
import { isBareRoot, isPlainBallotpedia, keepPreciseSources, onlyPlainBallotpedia, wouldBecomeBare } from './bareSource.js';

const ROOT = 'https://shookforcongress.com';
const ANCHORED = 'https://shookforcongress.com/#17b945f4-7126-4ae7-b5ce-14b44729811e';

describe('bareSource', () => {
  it('reads a site root as bare, and a path or an anchor as precise', () => {
    for (const u of [ROOT, `${ROOT}/`, 'http://www.Example.org//']) expect(isBareRoot(u)).toBe(true);
    for (const u of [ANCHORED, `${ROOT}/issues`, `${ROOT}/?p=3`]) expect(isBareRoot(u)).toBe(false);
  });

  it('keeps the current anchored citation when the new one is the bare root of the same site', () => {
    expect(keepPreciseSources([ROOT], [ANCHORED])).toEqual([ANCHORED]);
    expect(keepPreciseSources(['https://a.gov/1', 'https://www.shookforcongress.com/'], [ANCHORED])).toEqual(['https://a.gov/1', ANCHORED]);
  });

  it('never borrows another site\'s path, never guesses between two, and leaves a precise source alone', () => {
    expect(keepPreciseSources([ROOT], ['https://other.com/issues'])).toEqual([ROOT]);
    expect(keepPreciseSources([ROOT], [`${ROOT}/a`, `${ROOT}/b`])).toEqual([ROOT]);
    expect(keepPreciseSources([`${ROOT}/new`], [ANCHORED])).toEqual([`${ROOT}/new`]);
    expect(keepPreciseSources([ROOT], null)).toEqual([ROOT]);
  });

  it('flags only a write that makes a row all-bare', () => {
    expect(wouldBecomeBare([ROOT], ['https://other.com/issues'])).toBe(true);
    expect(wouldBecomeBare([ROOT], null)).toBe(true);
    expect(wouldBecomeBare([ROOT], [ROOT])).toBe(false);
    expect(wouldBecomeBare([ROOT, 'https://a.gov/1'], null)).toBe(false);
  });

  // 2026-12-27: a rewrite replaced a survey link with the plain page its finding carried; master was red for 11 hours.
  const PAGE = 'https://ballotpedia.org/Jane_Doe';
  const SURVEY = `${PAGE}#Campaign_themes`;

  it('reads a Ballotpedia page as plain unless it links the survey section', () => {
    for (const u of [PAGE, `${PAGE}#Biography`, 'https://ballotpedia.org/Some_District_5_candidate_surveys,_2022']) expect(isPlainBallotpedia(u)).toBe(true);
    for (const u of [SURVEY, SURVEY.toLowerCase(), 'https://example.gov/Jane_Doe']) expect(isPlainBallotpedia(u)).toBe(false);
  });

  it('keeps the current survey link when the new one is the plain page of the same person', () => {
    expect(keepPreciseSources(['https://a.gov/1', PAGE], [SURVEY])).toEqual(['https://a.gov/1', SURVEY]);
    expect(keepPreciseSources([PAGE], ['https://www.ballotpedia.org/Jane_Doe/#Campaign_themes'])).toEqual(['https://www.ballotpedia.org/Jane_Doe/#Campaign_themes']);
  });

  it('never borrows another person\'s survey link, and never adds a link the row did not have', () => {
    expect(keepPreciseSources([PAGE], ['https://ballotpedia.org/John_Roe#Campaign_themes'])).toEqual([PAGE]);
    expect(keepPreciseSources([PAGE], [PAGE])).toEqual([PAGE]);
    expect(keepPreciseSources([PAGE], null)).toEqual([PAGE]);
    expect(keepPreciseSources([SURVEY], [PAGE])).toEqual([SURVEY]);
  });

  it('flags a list of nothing but plain Ballotpedia pages', () => {
    expect(onlyPlainBallotpedia([PAGE])).toBe(true);
    expect(onlyPlainBallotpedia([PAGE, SURVEY])).toBe(false);
    expect(onlyPlainBallotpedia([PAGE, 'https://a.gov/1'])).toBe(false);
    expect(onlyPlainBallotpedia([])).toBe(false);
  });
});
