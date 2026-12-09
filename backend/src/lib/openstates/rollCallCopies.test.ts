import { describe, expect, it } from 'vitest';
import { copyCandidates, loadCopies, parseCopies, partOf, sameVoters, sameVotersBySurname, sessionCopies } from './rollCallCopies.js';

const H = 'state\tsource\tsession\tcopy_id\tkept_id\tdecision\tevidence\tchecked\tnote';
const r = (copy: string, kept: string, decision = 'copy', evidence = 'https://example.org') => `NV\tlegiscan\t1981\t${copy}\t${kept}\t${decision}\t${evidence}\t2026-12-07\t`;

describe('parseCopies', () => {
  it('reads decisions and skips comment lines', () => {
    const d = parseCopies(['# a comment', H, r('legiscan-2', 'legiscan-1'), r('legiscan-4', 'legiscan-3', 'real')].join('\n'));
    const s = sessionCopies(d, 'NV', 'legiscan', '1981');
    expect([...s.copies]).toEqual([['legiscan-2', 'legiscan-1']]);
    expect(s.real.has('legiscan-3|legiscan-4')).toBe(true);
  });
  it('refuses a row without the legislature record, a copy listed twice, and a kept roll call that is itself a copy', () => {
    expect(() => parseCopies([H, r('legiscan-2', 'legiscan-1', 'copy', 'LegiScan said so')].join('\n'))).toThrow(/legislature/);
    expect(() => parseCopies([H, r('legiscan-2', 'legiscan-1'), r('legiscan-2', 'legiscan-3')].join('\n'))).toThrow(/twice/);
    expect(() => parseCopies([H, r('legiscan-2', 'legiscan-1'), r('legiscan-1', 'legiscan-3')].join('\n'))).toThrow(/itself listed/);
    expect(() => parseCopies([H, r('legiscan-1', 'legiscan-1')].join('\n'))).toThrow(/two ids/);
  });
  it('reads a "partial" decision: acted on as a copy (never written, stored rows replaced), and known as partial', () => {
    const d = parseCopies([H, r('legiscan-2', 'legiscan-1', 'partial')].join('\n'));
    const s = sessionCopies(d, 'NV', 'legiscan', '1981');
    expect([...s.copies]).toEqual([['legiscan-2', 'legiscan-1']]);
    expect(s.partial.has('legiscan-2')).toBe(true);
    expect(() => parseCopies([H, r('legiscan-2', 'legiscan-1', 'superseded')].join('\n'))).toThrow(/decision/);
  });
  it('the file in the repo parses', () => {
    expect(loadCopies().length).toBeGreaterThan(0);
  });
});

describe('sameVoters / copyCandidates', () => {
  const m = (o: Record<string, string>) => new Map(Object.entries(o));
  it('allows a renamed voter with the same vote, not a changed vote', () => {
    expect(sameVoters(m({ a: 'yes', b: 'yes' }), m({ a: 'yes', 'district 29': 'yes' }))).toBe(true);
    expect(sameVoters(m({ a: 'yes', b: 'yes' }), m({ a: 'yes', b: 'no' }))).toBe(false);
    expect(sameVoters(m({ a: 'yes', b: 'yes' }), m({ a: 'yes', c: 'no' }))).toBe(false);
    expect(sameVoters(m({ a: 'yes', b: 'yes' }), m({ a: 'yes', c: 'yes' }), 0)).toBe(false);
  });
  it('sameVotersBySurname: a later scrape prints departed members as "Rep <Surname>" (OR 2018 SB 689, five House members)', () => {
    const kept = m({ 'cliff bentz': 'yes', 'jodi hack': 'yes', 'ann lininger': 'yes', 'paul evans': 'yes', 'tina kotek': 'absent' });
    const later = m({ 'rep bentz': 'yes', 'rep hack': 'yes', 'rep lininger': 'yes', 'paul evans': 'yes', 'tina kotek': 'absent' });
    expect(sameVoters(kept, later)).toBe(false); // three renames: over sameVoters' two
    expect(sameVotersBySurname(kept, later)).toBe(true);
    // a renamed member who voted differently
    expect(sameVotersBySurname(kept, m({ ...Object.fromEntries(later), 'rep hack': 'no' }))).toBe(false);
    // a rename whose surname matches no member of the kept roll call
    const other = new Map(later); other.delete('rep hack'); other.set('rep smith', 'yes');
    expect(sameVotersBySurname(kept, other)).toBe(false);
    // a surname two members of the kept list share is ambiguous
    const two = m({ 'cliff bentz': 'yes', 'amy bentz': 'yes', 'paul evans': 'yes' });
    expect(sameVotersBySurname(two, m({ 'rep bentz': 'yes', 'sen bentz': 'yes', 'paul evans': 'yes' }))).toBe(false);
    // a member left out of the later listing
    const fewer = new Map(later); fewer.delete('rep hack');
    expect(sameVotersBySurname(kept, fewer)).toBe(false);
  });
  it('marks a group whose rows were created hours apart, and not one created seconds apart', () => {
    const v = m({ a: 'yes' });
    const g = copyCandidates([
      { id: 'x1', key: 'k', voters: v, createdAt: 0 }, { id: 'x2', key: 'k', voters: v, createdAt: 8 * 3600e3 },
      { id: 'y1', key: 'j', voters: v, createdAt: 0 }, { id: 'y2', key: 'j', voters: v, createdAt: 16e3 },
      { id: 'z1', key: 'i', voters: v, createdAt: 0 },
    ]);
    expect(g).toEqual([{ ids: ['x1', 'x2'], severalScrapes: true }, { ids: ['y1', 'y2'], severalScrapes: false }]);
  });
  it('leaves out a roll call that lists no voter: it writes no member vote, so it cannot count twice (AZ voice votes)', () => {
    // Arizona 2019 HB 2475, 2019-05-21, House "Passed" 0-0 twice (azleg floor actions 189659 and 189722: the passage
    // and a reconsideration motion, both by voice vote), scraped two days apart.
    const none = m({});
    expect(copyCandidates([
      { id: 'e1', key: 'k', voters: none, createdAt: 0 }, { id: 'e2', key: 'k', voters: none, createdAt: 48 * 3600e3 },
    ])).toEqual([]);
    // One with voters beside an empty one of the same key is not a group either; two with voters still are.
    const v = m({ a: 'yes' });
    expect(copyCandidates([
      { id: 'f1', key: 'k', voters: v, createdAt: 0 }, { id: 'f2', key: 'k', voters: none, createdAt: 48 * 3600e3 },
      { id: 'f3', key: 'k', voters: v, createdAt: 48 * 3600e3 },
    ])).toEqual([{ ids: ['f1', 'f3'], severalScrapes: true }]);
  });
});

describe('partOf', () => {
  const m = (o: Record<string, string>) => new Map(Object.entries(o));
  const full = m({ a: 'yes', b: 'yes', c: 'no', d: 'yes' });
  it('an incomplete listing: every member it names voted the same on the full one, which names more', () => {
    expect(partOf(m({ a: 'yes', b: 'yes', c: 'no' }), full)).toBe(true);
    expect(partOf(m({ a: 'yes', 'district 29': 'yes', c: 'no' }), full)).toBe(true); // a renamed voter, as sameVoters
  });
  it('not a member who voted differently, not a list as long as the full one, not one with an extra member', () => {
    expect(partOf(m({ a: 'yes', b: 'no', c: 'no' }), full)).toBe(false);
    expect(partOf(full, full)).toBe(false);
    expect(partOf(m({ a: 'yes', b: 'yes', c: 'no', d: 'yes', e: 'no' }), full)).toBe(false);
    expect(partOf(m({ a: 'yes', x: 'no', y: 'no', z: 'no' }), full)).toBe(false);
  });
});
