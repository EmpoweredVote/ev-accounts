import { describe, expect, it } from 'vitest';
import { personKey, resolveMember, normName, seatedOn, validateRoster, type RosterFile } from './roster.js';

const matchMember = resolveMember;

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
  it('matches a hyphenated bare surname only as the whole surname', () => {
    expect('member' in matchMember(R, 'Pena-Ruiz', '2024-03-01')).toBe(true);
    // The surname is the whole last word, "Peña-Ruiz": part of it is not a match (an alias can say so).
    expect('error' in matchMember(R, 'Ruiz', '2024-03-01')).toBe(true);
    expect('error' in matchMember(R, 'Pena', '2024-03-01')).toBe(true);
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

/** The review's identity scenarios: a printed name is turned into a roster person, never grouped as text. */
describe('resolveMember: the one way a printed name becomes a person', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const succession: RosterFile = {
    city: R.city,
    members: [
      { name: 'Pat Smith', seat: 'D5', from: '2025-01-01', to: '2026-03-31', ...src },
      { name: 'Lee Smith', seat: 'D5', from: '2026-04-01', to: null, ...src },
    ],
  };
  it('a same-surname succession resolves "Smith" to a different person on each side of the change', () => {
    const before = resolveMember(succession, 'Smith', '2026-03-31');
    const after = resolveMember(succession, 'Smith', '2026-04-01');
    expect('member' in before && before.member.name).toBe('Pat Smith');
    expect('member' in after && after.member.name).toBe('Lee Smith');
    expect('member' in before && 'member' in after && personKey(before.member) !== personKey(after.member)).toBe(true);
  });
  const together: RosterFile = {
    city: R.city,
    members: [
      { name: 'Ann Smith', seat: 'D1', from: '2025-01-01', to: null, ...src },
      { name: 'Bob Smith', seat: 'D2', from: '2025-01-01', to: null, ...src },
    ],
  };
  it('"A. Smith" and "B. Smith" seated together are two people', () => {
    const a = resolveMember(together, 'A. Smith', '2026-01-01');
    const b = resolveMember(together, 'B. Smith', '2026-01-01');
    expect('member' in a && a.member.name).toBe('Ann Smith');
    expect('member' in b && b.member.name).toBe('Bob Smith');
  });
  it('a bare surname that fits two seated members is an error naming both', () => {
    const r = resolveMember(together, 'Smith', '2026-01-01');
    expect('error' in r && r.error).toMatch(/Ann Smith.*Bob Smith/);
  });
  it('a full printed name matches the roster person a bare surname also names', () => {
    const r = resolveMember(succession, 'Pat Smith', '2026-01-01');
    expect('member' in r && r.member.name).toBe('Pat Smith');
  });
  it('"Ann Smith" does not match "Mary Ann Smith" unless an alias says so', () => {
    const one: RosterFile = { city: R.city, members: [{ name: 'Mary Ann Smith', seat: 'D1', from: '2025-01-01', to: null, ...src }] };
    expect('error' in resolveMember(one, 'Ann Smith', '2026-01-01')).toBe(true);
    one.members[0].aliases = ['Ann Smith'];
    const r = resolveMember(one, 'Ann Smith', '2026-01-01');
    expect('member' in r && r.member.name).toBe('Mary Ann Smith');
  });
  it('an alias matches by normalised equality only', () => {
    const one: RosterFile = { city: R.city, members: [{ name: 'Robert Jones', seat: 'D1', from: '2025-01-01', to: null, aliases: ['Bobby Jones'], ...src }] };
    expect('member' in resolveMember(one, 'BOBBY  JONES', '2026-01-01')).toBe(true);
    expect('error' in resolveMember(one, 'Bobby J. Jonesy', '2026-01-01')).toBe(true);
  });
  it('a three-word printed name never falls back to a surname match', () => {
    const one: RosterFile = { city: R.city, members: [{ name: 'Ann Smith', seat: 'D1', from: '2025-01-01', to: null, ...src }] };
    expect('error' in resolveMember(one, 'Mary Ann Smith', '2026-01-01')).toBe(true);
  });
  it('personKey is the normalised roster name, shared by two rows of one person', () => {
    expect(personKey(R.members[0])).toBe(personKey(R.members[3]));
    expect(personKey(R.members[0])).toBe('jose pena ruiz');
  });
  it('validateRoster rejects an empty alias', () => {
    const bad = structuredClone(together) as RosterFile;
    bad.members[0].aliases = [''];
    expect(validateRoster(bad).ok).toBe(false);
  });
});
