import { describe, expect, it } from 'vitest';
import { matchMember, normName, seatedOn, validateRoster, type RosterFile } from './roster.js';

const R: RosterFile = {
  city: { name: 'Testville', state: 'IN', scope: 'place:1800000' },
  members: [
    { name: 'José Peña-Ruiz', seat: 'D1', from: '2024-01-01', to: '2025-06-30', source_url: 'u', store_path: 'p' },
    { name: 'Ann B. Smith', seat: 'D2', from: '2024-01-01', to: null, source_url: 'u', store_path: 'p' },
    { name: 'Al Smith Jr.', seat: 'D3', from: '2025-07-01', to: null, source_url: 'u', store_path: 'p' },
    { name: 'José Peña-Ruiz', seat: 'AL', from: '2026-01-01', to: null, source_url: 'u', store_path: 'p' },
  ],
};

describe('roster by date', () => {
  it('normalises accents, initials and suffixes', () => {
    expect(normName('José PEÑA-Ruiz')).toBe('jose pena ruiz');
    expect(normName('Ann B. Smith')).toBe('ann smith');
    expect(normName('Al Smith Jr.')).toBe('al smith');
  });
  it('bounds are inclusive', () => {
    expect(seatedOn(R, '2025-06-30').map((m) => m.seat)).toEqual(['D1', 'D2']);
    expect(seatedOn(R, '2025-07-01').map((m) => m.seat)).toEqual(['D2', 'D3']);
  });
  it('honours a member who left and came back', () => {
    expect('error' in matchMember(R, 'Jose Pena-Ruiz', '2025-09-01')).toBe(true);
    expect('member' in matchMember(R, 'Jose Pena-Ruiz', '2026-02-01')).toBe(true);
  });
  it('refuses a surname that fits two seated members', () => {
    const r = matchMember(R, 'Smith', '2025-08-01');
    expect('error' in r && r.error).toMatch(/Ann B\. Smith.*Al Smith Jr\./);
  });
  it('matches a unique surname', () => {
    expect('member' in matchMember(R, 'Smith', '2024-03-01')).toBe(true);
  });
  it('deletes apostrophes instead of splitting on them', () => {
    expect(normName("O'Brien")).toBe('obrien');
    expect(normName('O\u2019Brien')).toBe('obrien');
    expect(normName('Smith-Jones')).toBe('smith jones');
  });
  it('uses the surname fallback only for a single-token printed name', () => {
    const one: RosterFile = { ...R, members: [R.members[1]] };
    expect('error' in matchMember(one, 'Bob Smith', '2024-03-01')).toBe(true);
    expect('member' in matchMember(one, 'Smith', '2024-03-01')).toBe(true);
  });
  it('matches a hyphenated bare surname by whole trailing tokens', () => {
    expect('member' in matchMember(R, 'Pena-Ruiz', '2024-03-01')).toBe(true);
    expect('error' in matchMember(R, 'Ruiz', '2024-03-01')).toBe(false); // trailing token "ruiz" is whole
    expect('error' in matchMember(R, 'Pena', '2024-03-01')).toBe(true); // "pena" is not the trailing token
  });
  it('initial plus surname needs the initial to fit the first name', () => {
    const one: RosterFile = { ...R, members: [R.members[1]] };
    expect('error' in matchMember(one, 'J. Smith', '2024-03-01')).toBe(true);
    expect('member' in matchMember(one, 'A. Smith', '2024-03-01')).toBe(true);
    expect('member' in matchMember(R, 'J. Pena-Ruiz', '2024-03-01')).toBe(true);
  });
  it('an initial that fits two seated members is an error naming both', () => {
    const r = matchMember(R, 'A. Smith', '2025-08-01');
    expect('error' in r && r.error).toMatch(/Ann B\. Smith.*Al Smith Jr\./);
  });
  it('normName output is unchanged for initials', () => {
    expect(normName('J. Smith')).toBe('smith');
  });
  it('accepts a valid roster', () => {
    expect(validateRoster(R)).toEqual({ ok: true, errors: [] });
  });
  it('rejects overlapping rows for one person', () => {
    const bad = structuredClone(R);
    bad.members[3].from = '2025-01-01';
    expect(validateRoster(bad).ok).toBe(false);
  });
  it('rejects from after to', () => {
    const bad = structuredClone(R);
    bad.members[0].to = '2023-01-01';
    expect(validateRoster(bad).ok).toBe(false);
  });
  it('rejects a member with no source', () => {
    const bad = structuredClone(R);
    bad.members[0].source_url = '';
    expect(validateRoster(bad).ok).toBe(false);
  });
});
