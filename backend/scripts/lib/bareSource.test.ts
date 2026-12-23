import { describe, expect, it } from 'vitest';
import { isBareRoot, keepPreciseSources, wouldBecomeBare } from './bareSource.js';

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
});
