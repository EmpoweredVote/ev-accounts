import { describe, it, expect } from 'vitest';
import { districtKey, learnChamberTypes, matchPerson, spansOf, type OsPerson, type Entry } from './legislativeServiceMatch.js';

const J = 'ocd-jurisdiction/country:us/state:tn/government';
const person = (id: string, name: string, family: string, roles: OsPerson['roles'], given?: string): OsPerson =>
  ({ id, name, family_name: family, given_name: given ?? name.split(' ')[0], roles });

const white = person('ocd-person/white', 'Dawn White', 'White', [
  { type: 'upper', district: '13', start_date: '2018-11-06', jurisdiction: J },
  { type: 'upper', district: '13', start_date: '2013-01-08', end_date: '2018-11-05', jurisdiction: J },
  { type: 'lower', district: '37', end_date: '2018-11-05', jurisdiction: J },
]);
const smith = person('ocd-person/smith', 'Ann Smith', 'Smith', [{ type: 'lower', district: '5', start_date: '2022-11-08', jurisdiction: J }]);
const smith2 = person('ocd-person/smith2', 'Bob Smith', 'Smith', [{ type: 'lower', district: '6', start_date: '2020-11-03', jurisdiction: J }]);
const people = [white, smith, smith2];

const seated = (pid: string, full_name: string, chamber: string, district: string): Entry =>
  ({ politician_id: pid, full_name, kinds: new Set(['seated']), seats: [{ chamber, district }] });

describe('learnChamberTypes — our chamber names mapped to upper/lower by the YAML of id-matched members', () => {
  it('learns each chamber from the open roles of members matched by id', () => {
    const r = learnChamberTypes([
      { chamber: 'Tennessee Senate', district: '13', person: white },
      { chamber: 'Tennessee House of Representatives', district: '5', person: smith },
    ]);
    expect(r.map).toEqual({ 'Tennessee Senate': 'upper', 'Tennessee House of Representatives': 'lower' });
    expect(r.conflicts).toEqual([]);
  });
  it('reports a chamber the YAML places in both houses, and maps it to nothing (fail closed)', () => {
    const r = learnChamberTypes([
      { chamber: 'Senate', district: '13', person: white },
      { chamber: 'Senate', district: '5', person: smith },
    ]);
    expect(r.map).toEqual({});
    expect(r.conflicts[0]).toMatch(/Senate.*upper.*lower|Senate.*lower.*upper/);
  });
  it('lets a 90% majority of at least 10 votes decide, and reports the stray vote (ME, 2026-12-05)', () => {
    const senators = Array.from({ length: 9 }, (_, i) => person(`ocd-person/s${i}`, `Sen ${i}`, `S${i}`, [{ type: 'upper', district: String(i + 10), jurisdiction: J }]));
    const r = learnChamberTypes([
      ...senators.map((p, i) => ({ chamber: 'Maine Senate', district: String(i + 10), person: p })),
      { chamber: 'Maine Senate', district: '5', person: smith },
    ]);
    expect(r.map).toEqual({ 'Maine Senate': 'upper' });
    expect(r.conflicts).toEqual([]);
    expect(r.outliers).toEqual(['Maine Senate = upper (9 of 10); stray: Ann Smith (lower 5)']);
    // 8 of 9 is a majority but too few votes: still a conflict.
    const few = learnChamberTypes([
      ...senators.slice(0, 8).map((p, i) => ({ chamber: 'Maine Senate', district: String(i + 10), person: p })),
      { chamber: 'Maine Senate', district: '5', person: smith },
    ]);
    expect(few.map).toEqual({});
    expect(few.conflicts).toHaveLength(1);
  });
  it('compares districts by one spelling: MA county lists, letters and leading zeros', () => {
    expect(districtKey('Norfolk-Plymouth-Bristol')).toBe(districtKey('Norfolk, Plymouth and Bristol'));
    expect(districtKey('Barnstable-Dukes-Nantucket')).toBe(districtKey('Barnstable, Dukes and Nantucket'));
    expect(districtKey('12A')).toBe(districtKey('12a'));
    expect(districtKey('05')).toBe('5');
    expect(districtKey('1')).not.toBe(districtKey('10'));
    expect(districtKey('1st Barnstable')).not.toBe(districtKey('2nd Barnstable'));
  });
  it('ignores a member whose open roles do not include the seat district (no vote, no guess)', () => {
    const r = learnChamberTypes([{ chamber: 'Senate', district: '99', person: white }]);
    expect(r.map).toEqual({});
  });
});

describe('matchPerson — Open States id first, then seat + surname, then a unique name', () => {
  const types = { 'Tennessee Senate': 'upper', 'Tennessee House of Representatives': 'lower' } as const;
  it('matches by the Open States id held in the id map', () => {
    const m = matchPerson(seated('p1', 'Dawn White', 'Tennessee Senate', '13'), people, ['ocd-person/white'], types);
    expect(m.os?.id).toBe('ocd-person/white');
    expect(m.method).toBe('openstates id (id map)');
    expect(m.flags).toEqual([]);
  });
  it('reads a family name with a period ("St. Germaine", MI 2026-12-05)', () => {
    const stg = person('ocd-person/stg', 'Alicia St. Germaine', 'St. Germaine', [{ type: 'lower', district: '62', start_date: '2025-01-01', jurisdiction: J }]);
    const m = matchPerson(seated('p1', 'Alicia St. Germaine', 'Tennessee House of Representatives', '62'), [stg], ['ocd-person/stg'], types);
    expect(m.os?.id).toBe('ocd-person/stg');
  });
  it('refuses an id whose person has a different surname, and does not fall back to a name match', () => {
    const m = matchPerson(seated('p1', 'Dawn White', 'Tennessee Senate', '13'), people, ['ocd-person/smith'], types);
    expect(m.os).toBeUndefined();
    expect(m.flags).toContain('id-surname-disagrees');
  });
  it('treats a hyphen and a space in a two-part surname as the same (MS: Angela Turner Ford = Turner-Ford)', () => {
    const tf = person('ocd-person/tf', 'Angela Turner-Ford', 'Turner-Ford', [{ type: 'upper', district: '16', start_date: '2013-01-08', jurisdiction: J }]);
    const gi = person('ocd-person/gi', 'Theresa Gillespie Isom', 'Gillespie Isom', [{ type: 'lower', district: '3', start_date: '2024-01-02', jurisdiction: J }]);
    expect(matchPerson(seated('p1', 'Angela Turner Ford', 'Tennessee Senate', '16'), [tf], ['ocd-person/tf'], types).os?.id).toBe('ocd-person/tf');
    expect(matchPerson(seated('p2', 'Theresa Gillespie-Isom', 'Tennessee House of Representatives', '3'), [gi], ['ocd-person/gi'], types).os?.id).toBe('ocd-person/gi');
    // Half of a two-part surname is a disagreement unless the record also sits in our seat (next test).
    expect(matchPerson(seated('p3', 'Angela Ford', 'Tennessee Senate', '17'), [tf], ['ocd-person/tf'], types).flags).toContain('id-surname-disagrees');
  });
  it('accepts half of a compound family name only with our id AND the record in our seat (NC Gardner Helfrich, MD Bagnall Tudball)', () => {
    const gh = person('ocd-person/gh', 'Beth Gardner Helfrich', 'Gardner Helfrich', [{ type: 'lower', district: '98', start_date: '2025-01-01', jurisdiction: J }]);
    const ok = matchPerson(seated('p1', 'Beth Helfrich', 'Tennessee House of Representatives', '98'), [gh], ['ocd-person/gh'], types);
    expect(ok.os?.id).toBe('ocd-person/gh');
    expect(ok.flags).toContain('surname-part-of-compound');
    // The other half also counts (a paternal surname kept alone).
    expect(matchPerson(seated('p2', 'Beth Gardner', 'Tennessee House of Representatives', '98'), [gh], ['ocd-person/gh'], types).os?.id).toBe('ocd-person/gh');
    // Not in our seat: refused, no fallback.
    const off = matchPerson(seated('p3', 'Beth Helfrich', 'Tennessee House of Representatives', '99'), [gh], ['ocd-person/gh'], types);
    expect(off.os).toBeUndefined();
    expect(off.flags).toContain('id-surname-disagrees');
    // A word inside the surname is not a part of it ("Helf" is not "Helfrich"), and a one-word family name has no parts.
    expect(matchPerson(seated('p4', 'Beth Helf', 'Tennessee House of Representatives', '98'), [gh], ['ocd-person/gh'], types).flags).toContain('id-surname-disagrees');
    // Without an id in our map, the seat alone does not accept half a surname.
    expect(matchPerson(seated('p5', 'Beth Helfrich', 'Tennessee House of Representatives', '98'), [gh], [], types).os).toBeUndefined();
    // Same in the Senate with a hyphenated record (Turner-Ford, seat 16).
    const tf = person('ocd-person/tf', 'Angela Turner-Ford', 'Turner-Ford', [{ type: 'upper', district: '16', start_date: '2013-01-08', jurisdiction: J }]);
    expect(matchPerson(seated('p6', 'Angela Ford', 'Tennessee Senate', '16'), [tf], ['ocd-person/tf'], types).flags).toContain('surname-part-of-compound');
  });
  it('treats a Unicode hyphen (U+2010) as a hyphen (OH: Lawson‐Rowe in the YAML)', () => {
    const lr = person('ocd-person/lr', 'Meredith Lawson‐Rowe', 'Lawson‐Rowe', [{ type: 'lower', district: '5', start_date: '2025-01-01', jurisdiction: J }]);
    expect(matchPerson(seated('p1', 'Meredith R. Lawson-Rowe', 'Tennessee House of Representatives', '5'), [lr], ['ocd-person/lr'], types).os?.id).toBe('ocd-person/lr');
  });
  it('accepts a surname the record itself lists in a "Last, First" other name (MO Van Schoiack, TX Ramos, TX Fairly)', () => {
    const withOther = (p: OsPerson, names: string[]): OsPerson => ({ ...p, other_names: names.map((name) => ({ name })) });
    const vs = withOther(person('ocd-person/vs', 'Dean VanSchoiack', 'VanSchoiack', [{ type: 'lower', district: '9', start_date: '2021-01-06', jurisdiction: J }]), ['Van Schoiack, Dean', 'Dean Van Schoiack']);
    const rr = withOther(person('ocd-person/rr', 'Ana-Maria Rodriguez Ramos', 'Rodriguez Ramos', [{ type: 'lower', district: '102', start_date: '2019-01-08', jurisdiction: J }]), ['Ramos, Ana-Maria']);
    const cf = withOther(person('ocd-person/cf', 'Caroline Dunmoyer', 'Dunmoyer', [{ type: 'lower', district: '87', start_date: '2025-01-14', jurisdiction: J }]), ['Fairly, Caroline', 'Caroline Fairly']);
    expect(matchPerson(seated('p1', 'Dean Van Schoiack', 'Tennessee House of Representatives', '9'), [vs], ['ocd-person/vs'], types).os?.id).toBe('ocd-person/vs');
    expect(matchPerson(seated('p2', 'Ana-Maria Ramos', 'Tennessee House of Representatives', '102'), [rr], ['ocd-person/rr'], types).os?.id).toBe('ocd-person/rr');
    // No id in our map: the seat, with the surname from the record's other names.
    const m = matchPerson(seated('p3', 'Caroline Fairly', 'Tennessee House of Representatives', '87'), [cf], [], types);
    expect(m.os?.id).toBe('ocd-person/cf');
    expect(m.method).toBe('seat lower 87 + surname');
    // A "First Last" other name is not read as a surname source; only the explicit "Last, First" form is.
    const firstLast = withOther(person('ocd-person/fl', 'Caroline Dunmoyer', 'Dunmoyer', [{ type: 'lower', district: '87', start_date: '2025-01-14', jurisdiction: J }]), ['Caroline Fairly']);
    expect(matchPerson(seated('p4', 'Caroline Fairly', 'Tennessee House of Representatives', '87'), [firstLast], ['ocd-person/fl'], types).flags).toContain('id-surname-disagrees');
  });
  it('refuses two different ids for one person', () => {
    const m = matchPerson(seated('p1', 'Ann Smith', 'Tennessee House of Representatives', '5'), people, ['ocd-person/smith', 'ocd-person/smith2'], types);
    expect(m.os).toBeUndefined();
    expect(m.flags).toContain('id-map-ambiguous-2');
  });
  it('falls back to the seat when the id is not in the people data', () => {
    const m = matchPerson(seated('p1', 'Ann Smith', 'Tennessee House of Representatives', '5'), people, ['ocd-person/gone'], types);
    expect(m.os?.id).toBe('ocd-person/smith');
    expect(m.method).toBe('seat lower 5 + surname');
    expect(m.flags).toContain('openstates-id-not-in-people');
  });
  it('falls back to the seat when there is no id, using the learned chamber type', () => {
    const m = matchPerson(seated('p1', 'Ann Smith', 'Tennessee House of Representatives', '5'), people, [], types);
    expect(m.method).toBe('seat lower 5 + surname');
  });
  it('cannot seat-match in a chamber the YAML did not place; a non-unique name then stays unmatched', () => {
    const m = matchPerson(seated('p1', 'Ann Smith', 'Mystery Chamber', '5'), [smith, person('x', 'Ann Smith', 'Smith', smith2.roles)], [], types);
    expect(m.os).toBeUndefined();
    expect(m.flags).toContain('openstates-ambiguous-2');
  });
  it('flags an id match whose person holds no open role in the seat (kept: the id map matched by seat)', () => {
    const m = matchPerson(seated('p1', 'Dawn White', 'Tennessee Senate', '14'), people, ['ocd-person/white'], types);
    expect(m.os?.id).toBe('ocd-person/white');
    expect(m.flags).toContain('id-seat-differs');
  });
});

describe('spansOf — dates exactly as the source gives them', () => {
  it('treats an end date after today as not yet ended (UT: a sitting member whose term ends 2027-01-01)', () => {
    const p = person('x', 'Nelson Abbott', 'Abbott', [
      { type: 'lower', district: '57', start_date: '2023-01-01', end_date: '2027-01-01', jurisdiction: J },
      { type: 'lower', district: '60', start_date: '2021-01-01', end_date: '2023-01-01', jurisdiction: J },
    ]);
    const { spans } = spansOf(p, J, '2026-12-05');
    expect(spans[0]).toEqual({ chamber: 'lower', district: '57', service_start: '2023-01-01', start_precision: 'day', service_end: null, end_precision: null });
    expect(spans[1].service_end).toBe('2023-01-01');
    // An end date of today or earlier is a real end.
    expect(spansOf(p, J, '2027-01-01').spans[0].service_end).toBe('2027-01-01');
  });
  it('keeps an unknown start as unknown, never a guess', () => {
    const p = person('x', 'Raumesh Akbari', 'Akbari', [
      { type: 'upper', district: '29', start_date: '2018-11-06', jurisdiction: J },
      { type: 'lower', district: '91', end_date: '2018-11-05', jurisdiction: J },
    ]);
    const { spans, flags } = spansOf(p, J);
    expect(flags).toEqual([]);
    expect(spans).toEqual([
      { chamber: 'upper', district: '29', service_start: '2018-11-06', start_precision: 'day', service_end: null, end_precision: null },
      { chamber: 'lower', district: '91', service_start: null, start_precision: 'unknown', service_end: '2018-11-05', end_precision: 'day' },
    ]);
  });
  it('drops and flags a span that ends before it starts', () => {
    const p = person('x', 'X Y', 'Y', [{ type: 'lower', district: '1', start_date: '2020-11-04', end_date: '2018-11-06', jurisdiction: J }]);
    const r = spansOf(p, J);
    expect(r.spans).toHaveLength(0);
    expect(r.flags).toContain('source-span-inverted');
  });
  it('drops every CLOSED span that overlaps another by more than a day: one of them is wrong, and we cannot tell which', () => {
    const p = person('x', 'Gloria Johnson', 'Johnson', [
      { type: 'lower', district: '90', start_date: '2022-11-08', jurisdiction: J },
      { type: 'lower', district: '90', start_date: '2018-11-06', end_date: '2022-11-07', jurisdiction: J },
      { type: 'lower', district: '13', start_date: '2018-11-06', end_date: '2022-11-08', jurisdiction: J },
    ]);
    const r = spansOf(p, J);
    expect(r.spans.map((s) => s.district)).toEqual(['90']);
    expect(r.spans[0].service_end).toBeNull();
    expect(r.flags).toContain('source-spans-overlap-2');
  });
  it('treats an unknown start as open-ended backwards when testing overlap (both chambers at once is impossible)', () => {
    const r = spansOf(white, J);
    expect(r.spans).toEqual([{ chamber: 'upper', district: '13', service_start: '2018-11-06', start_precision: 'day', service_end: null, end_precision: null }]);
    expect(r.flags).toContain('source-spans-overlap-2');
  });
  it('never drops the open span, even when a closed one overlaps it', () => {
    const p = person('x', 'X Y', 'Y', [
      { type: 'upper', district: '1', start_date: '2018-11-06', jurisdiction: J },
      { type: 'lower', district: '2', start_date: '2016-11-08', end_date: '2020-11-03', jurisdiction: J },
    ]);
    const r = spansOf(p, J);
    expect(r.spans.map((s) => s.chamber)).toEqual(['upper']);
    expect(r.flags).toContain('source-spans-overlap-1');
  });
  it('does not flag a hand-over where one span ends the day the next begins', () => {
    const p = person('x', 'X Y', 'Y', [
      { type: 'upper', district: '18', start_date: '2013-01-08', jurisdiction: J },
      { type: 'upper', district: '18', start_date: '2010-11-22', end_date: '2013-01-08', jurisdiction: J },
    ]);
    expect(spansOf(p, J).flags).toEqual([]);
  });
  it('ignores roles in another jurisdiction and non-legislative roles', () => {
    const p = person('x', 'X Y', 'Y', [
      { type: 'lower', district: '1', start_date: '2020-01-01', jurisdiction: 'ocd-jurisdiction/country:us/state:ky/government' },
      { type: 'governor', district: '', start_date: '2020-01-01', jurisdiction: J },
    ]);
    expect(spansOf(p, J).spans).toEqual([]);
  });
});
