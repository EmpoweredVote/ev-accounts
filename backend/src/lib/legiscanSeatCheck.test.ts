import { describe, expect, it } from 'vitest';
import {
  billKey, billsVerdict, givenAgrees, pairLegiscanPerson, parseLegiscanSeat, parseOurSeat, seatsAgree, sponsorTotals,
  type SeatCandidate,
} from './legiscanSeatCheck.js';
import { familyAgrees } from './legislatorSeatMatch.js';

describe('parseLegiscanSeat', () => {
  it('reads the district formats seen in the 2026 datasets', () => {
    expect(parseLegiscanSeat('Sen', 'SD-005')).toEqual({ chamber: 'upper', num: '5', words: [] });
    expect(parseLegiscanSeat('Rep', 'HD-001A')).toEqual({ chamber: 'lower', num: '1', words: [] }); // WA position
    expect(parseLegiscanSeat('Rep', 'HD-01-BAR')).toEqual({ chamber: 'lower', num: '1', words: ['bar'] }); // MA
    expect(parseLegiscanSeat('Sen', 'SD-NORFOL')).toEqual({ chamber: 'upper', num: null, words: ['norfol'] });
    expect(parseLegiscanSeat('Del', 'HD-033')).toEqual({ chamber: 'lower', num: '33', words: [] });
  });
  it('gives no seat for committees and empty districts', () => {
    expect(parseLegiscanSeat('Jnt', '')).toBeNull();
    expect(parseLegiscanSeat('Sen', '')).toBeNull();
  });
});

describe('parseOurSeat', () => {
  it('reads our labels', () => {
    expect(parseOurSeat('lower', 'State House District 6')).toEqual({ chamber: 'lower', num: '6', words: [] });
    expect(parseOurSeat('lower', 'Legislative (House) District 26')).toEqual({ chamber: 'lower', num: '26', words: [] });
    expect(parseOurSeat('lower', '1st Barnstable District')).toEqual({ chamber: 'lower', num: '1', words: ['barnstable'] });
    expect(parseOurSeat('upper', 'Fifth Middlesex District')).toEqual({ chamber: 'upper', num: '5', words: ['middlesex'] });
    expect(parseOurSeat('upper', 'Norfolk and Suffolk District')).toEqual({ chamber: 'upper', num: null, words: ['norfolk', 'suffolk'] });
    expect(parseOurSeat('lower', '61')).toEqual({ chamber: 'lower', num: '61', words: [] });
  });
  it('uses the fallback number only when the label is empty', () => {
    expect(parseOurSeat('lower', '', '42')).toEqual({ chamber: 'lower', num: '42', words: [] });
    expect(parseOurSeat('lower', '', '')).toBeNull();
  });
});

describe('seatsAgree', () => {
  const ls = parseLegiscanSeat;
  it('agrees on equal chamber and number', () => {
    expect(seatsAgree(ls('Sen', 'SD-024'), parseOurSeat('upper', 'State Senate District 24'))).toBe('agree');
    expect(seatsAgree(ls('Rep', 'HD-005A'), parseOurSeat('lower', 'Legislative (House) District 5'))).toBe('agree');
  });
  it('disagrees across chambers: the California case (a senator\'s id on an Assembly member)', () => {
    expect(seatsAgree(ls('Sen', 'SD-024'), parseOurSeat('lower', 'Assembly District 26'))).toBe('disagree');
    expect(seatsAgree(ls('Sen', 'SD-026'), parseOurSeat('lower', 'Assembly District 26'))).toBe('disagree');
  });
  it('reads Massachusetts county words, not only numbers', () => {
    expect(seatsAgree(ls('Rep', 'HD-01-BAR'), parseOurSeat('lower', '1st Barnstable District'))).toBe('agree');
    // control planted 2026-12-05: same number, other county
    expect(seatsAgree(ls('Rep', 'HD-04-BRI'), parseOurSeat('lower', '4th Worcester District'))).toBe('disagree');
    // LegiScan cuts Senate names short and drops the first county
    expect(seatsAgree(ls('Sen', 'SD-01-MID'), parseOurSeat('upper', 'First Essex and Middlesex District'))).toBe('agree');
    expect(seatsAgree(ls('Sen', 'SD-NORFOL'), parseOurSeat('upper', 'Norfolk and Suffolk District'))).toBe('agree');
    expect(seatsAgree(ls('Sen', 'SD-CAPE'), parseOurSeat('upper', 'Cape and Islands District'))).toBe('agree');
  });
  it('gives no verdict when one side cannot be read', () => {
    expect(seatsAgree(null, parseOurSeat('lower', 'District 3'))).toBe('unknown');
    expect(seatsAgree(ls('Rep', 'HD-003'), parseOurSeat('lower', 'Barnstable District'))).toBe('unknown');
  });
});

describe('billKey', () => {
  it('folds LegiScan and Open States spellings together', () => {
    expect(billKey('SR0021')).toBe('SR21');
    expect(billKey('SB 408')).toBe('SB408');
    expect(billKey('H.B. 12')).toBe('HB12');
    expect(billKey('HCR 1601')).toBe('HCR1601');
  });
});

describe('billsVerdict', () => {
  const years = new Set([2025, 2026]);
  const k = (n: number) => `HB${n}|2025`;
  /** Open States: `own` sponsors bills 1..20, `other` 101..120, `caucus` cosponsors 1..20 and 101..200. */
  const os = new Map<string, Set<string>>();
  for (let i = 1; i <= 20; i++) os.set(k(i), new Set(['own', 'caucus']));
  for (let i = 101; i <= 120; i++) os.set(k(i), new Set(['other', 'caucus']));
  for (let i = 121; i <= 200; i++) os.set(k(i), new Set(['caucus']));
  const totals = sponsorTotals(os, years);
  const ours = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => k(from + i));

  it('confirms when the closest sponsor is the politician\'s own Open States id', () => {
    const v = billsVerdict(ours(1, 20), os, totals, new Set(['own']));
    expect(v.verdict).toBe('confirmed');
    expect(v.top).toBe('own');
  });
  it('is not fooled by a prolific cosponsor who is on every one of the bills', () => {
    // caucus is on all 20 bills, but on 120 bills overall: overlap 20/120 against own's 20/20
    const v = billsVerdict(ours(1, 20), os, totals, new Set(['own']));
    expect(v.topScore).toBe(1);
    expect(v.secondScore).toBeCloseTo(20 / 120);
  });
  it('calls a conflict when another person clearly matches and the own id does not', () => {
    const v = billsVerdict(ours(101, 120), os, totals, new Set(['own']));
    expect(v.verdict).toBe('conflicts');
    expect(v.top).toBe('other');
  });
  it('gives no verdict on a near tie (a caucus that cosponsors as a block)', () => {
    const tie = new Map<string, Set<string>>();
    for (let i = 1; i <= 20; i++) tie.set(k(i), new Set(['a', 'b']));
    const v = billsVerdict(ours(1, 20), tie, sponsorTotals(tie, years), new Set(['own']));
    expect(v.verdict).toBe('unknown');
  });
  it('gives no verdict on too few bills, or without a trusted Open States id', () => {
    expect(billsVerdict(ours(1, 3), os, totals, new Set(['own'])).verdict).toBe('unknown');
    expect(billsVerdict(ours(1, 20), os, totals, new Set()).verdict).toBe('unknown');
  });
  it('confirms on a low score only with a two-to-one lead, and never calls a conflict that way', () => {
    // Open States names the sponsor on only some bills (Utah): own overlaps 0.3, nobody else above 0.1
    const sparse = new Map<string, Set<string>>();
    for (let i = 1; i <= 6; i++) sparse.set(k(i), new Set(['own']));
    for (let i = 7; i <= 20; i++) sparse.set(k(i), new Set([`x${i}`]));
    const t = sponsorTotals(sparse, years);
    expect(billsVerdict(ours(1, 20), sparse, t, new Set(['own'])).verdict).toBe('confirmed');
    expect(billsVerdict(ours(1, 20), sparse, t, new Set(['someone-else'])).verdict).toBe('unknown');
  });
  it('finds a bill filed in December under the next year', () => {
    const dec = new Map([[`HB5|2026`, new Set(['own'])]]);
    expect(billsVerdict(['HB5|2025'], dec, sponsorTotals(dec, years), new Set(['own'])).found).toBe(1);
  });
});

describe('pairLegiscanPerson', () => {
  const cand = (id: string, name: string, ch: 'upper' | 'lower', label: string, trusted = true): SeatCandidate =>
    ({ politicianId: id, fullName: name, seats: [parseOurSeat(ch, label)], hasTrustedOpenStatesId: trusted });
  const ca = [
    cand('ahrens', 'Patrick J. Ahrens', 'lower', 'Assembly District 26'),
    cand('allen', 'Benjamin Allen', 'upper', 'State Senate District 24'),
    cand('durazo', 'Maria Elena Durazo', 'upper', 'State Senate District 26'),
  ];
  it('pairs by seat and family name', () => {
    const r = pairLegiscanPerson({ role: 'Sen', district: 'SD-024', name: 'Benjamin Allen' }, ca, familyAgrees);
    expect(r).toMatchObject({ ok: true, politicianId: 'allen' });
  });
  it('never pairs across chambers, whatever the district number', () => {
    const r = pairLegiscanPerson({ role: 'Sen', district: 'SD-026', name: 'Patrick Ahrens' }, ca, familyAgrees);
    expect(r.ok).toBe(false);
  });
  it('refuses a seat whose holder has another family name', () => {
    const r = pairLegiscanPerson({ role: 'Rep', district: 'HD-026', name: 'Someone Else' }, ca, familyAgrees);
    expect(r).toMatchObject({ ok: false });
  });
  it('refuses two holders of one seat who share the family name', () => {
    const wa = [cand('a', 'Jim Smith', 'lower', 'Legislative (House) District 5'), cand('b', 'Ann Smith', 'lower', 'Legislative (House) District 5')];
    const r = pairLegiscanPerson({ role: 'Rep', district: 'HD-005A', name: 'Jim Smith' }, wa, familyAgrees);
    expect(r.ok).toBe(false);
  });
  it('waits for the Open States id before pairing', () => {
    const r = pairLegiscanPerson({ role: 'Sen', district: 'SD-024', name: 'Benjamin Allen' }, [cand('allen', 'Benjamin Allen', 'upper', 'State Senate District 24', false)], familyAgrees);
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.reason).toMatch(/Open States/);
  });
  it('refuses a same-seat, same-family predecessor with another given name (NC HD-47, OH SD-13, 2026-12-06)', () => {
    const nc = [cand('john', 'John L. Lowery', 'lower', 'State House District 47')];
    const r = pairLegiscanPerson({ role: 'Rep', district: 'HD-047', name: 'Jarrod Lowery', first_name: 'Jarrod' }, nc, familyAgrees);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/given name/);
    expect(pairLegiscanPerson({ role: 'Rep', district: 'HD-047', name: 'John Lowery', first_name: 'John' }, nc, familyAgrees))
      .toMatchObject({ ok: true, politicianId: 'john' });
    const oh = [cand('gayle', 'Gayle Manning', 'upper', 'State Senate District 13')];
    expect(pairLegiscanPerson({ role: 'Sen', district: 'SD-013', name: 'Nathan Manning' }, oh, familyAgrees).ok).toBe(false);
  });
  it('refuses a same-seat, same-family member whose initials differ (TN HD-93, task 63)', () => {
    // LegiScan 7170 "G.A. Hardaway" sat in TN HD-93; our "T.J. Hardaway" is a different person (Open States holds two).
    const tn = [cand('tj', 'T.J. Hardaway', 'lower', 'State House District 93')];
    const r = pairLegiscanPerson({ role: 'Rep', district: 'HD-093', name: 'G.A. Hardaway', first_name: 'G.A.' }, tn, familyAgrees);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(/given name/);
    expect(pairLegiscanPerson({ role: 'Rep', district: 'HD-093', name: 'T.J. Hardaway', first_name: 'T.J.' }, tn, familyAgrees))
      .toMatchObject({ ok: true, politicianId: 'tj' });
  });
  it('refuses a record with no seat', () => {
    expect(pairLegiscanPerson({ role: 'Jnt', district: '', name: 'Joint Committee on Rules' }, ca, familyAgrees).ok).toBe(false);
  });
});

describe('givenAgrees', () => {
  it('disagrees only when both sides name a given name and none of them can be the other', () => {
    expect(givenAgrees('John L. Lowery', { name: 'Jarrod Lowery', first_name: 'Jarrod' })).toBe('disagree');
    expect(givenAgrees('Gayle Manning', { name: 'Nathan Manning' })).toBe('disagree');
  });
  it('accepts the spellings seen on real links (2026-12-06 run and CA_0531)', () => {
    expect(givenAgrees('César Blanco', { name: 'Cesar Blanco' })).toBe('agree'); // accent
    expect(givenAgrees('Jose Manuel Lozano', { name: 'J.M. Lozano', first_name: 'J.M.' })).toBe('agree'); // initials
    expect(givenAgrees('R. Lee James', { name: 'Robert James', first_name: 'Robert' })).toBe('agree'); // leading initial
    expect(givenAgrees('A. Cory Maloy', { name: 'Cory Maloy' })).toBe('agree'); // middle name used
    expect(givenAgrees('Jen Plumb', { name: 'Jennifer Plumb' })).toBe('agree'); // short form, prefix
    expect(givenAgrees('Robert Smith', { name: 'Bob Smith' })).toBe('agree'); // nickname table
    expect(givenAgrees('Robert Smith', { name: 'Rob Smith', nickname: 'Bob' })).toBe('agree');
    expect(givenAgrees('Sylvia Wayfer Baker', { name: 'Sylvia Baker' })).toBe('agree');
  });
  it('gives no verdict when one side has no given name', () => {
    expect(givenAgrees('Lowery', { name: 'Jarrod Lowery' })).toBe('unknown');
    expect(givenAgrees('John Lowery', { name: 'Lowery' })).toBe('unknown');
  });
  it('lets an initial stand for the name a legislator goes by, and still refuses other names', () => {
    expect(givenAgrees('Robert B Johnson', { name: 'Blake Johnson', first_name: 'Blake' })).toBe('agree'); // IN HD-100
    expect(givenAgrees('John L. Lowery', { name: 'Jarrod Lowery' })).toBe('disagree');
  });
  it('disagrees when both sides give initials only and no initial is shared (TN "G.A." vs "T.J.", task 63)', () => {
    expect(givenAgrees('T.J. Hardaway', { name: 'G.A. Hardaway', first_name: 'G.A.' })).toBe('disagree');
    expect(givenAgrees('G. A. Hardaway', { name: 'T.J. Hardaway' })).toBe('disagree');
    // A shared initial is no verdict either way: "J." may be "J.M.".
    expect(givenAgrees('J. Smith', { name: 'J.M. Smith', first_name: 'J.M.' })).not.toBe('disagree');
    expect(givenAgrees('T.J. Hardaway', { name: 'T.J. Hardaway', first_name: 'T.J.' })).not.toBe('disagree');
  });
  it('still accepts initials against full names and the nicknames tonight\'s links rest on (task 63)', () => {
    expect(givenAgrees('Cory Maloy', { name: 'A. Cory Maloy', first_name: 'A.' })).toBe('agree');
    expect(givenAgrees('Cheryl Acton', { name: 'Cheryl K. Acton', first_name: 'Cheryl K.' })).toBe('agree');
    expect(givenAgrees('Shane Massey', { name: 'A. Shane Massey', first_name: 'A.' })).toBe('agree');
    expect(givenAgrees('Robert B Johnson', { name: 'Blake Johnson', first_name: 'Blake' })).toBe('agree');
    expect(givenAgrees('T.J. Hardaway', { name: 'Thomas Hardaway', first_name: 'Thomas' })).toBe('agree');
  });
  it('knows Judy ~ Judith (PA Sens. Schwank and Ward)', () => {
    expect(givenAgrees('Judith L. Schwank', { name: 'Judy Schwank' })).toBe('agree');
    expect(givenAgrees('Judy Ward', { name: 'Judith Ward' })).toBe('agree');
  });
});
