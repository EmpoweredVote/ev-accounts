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

/** Fix wave 2, fault 2: a person is the FULL roster name (suffixes and initials kept), or the row's person_id. */
describe('personKey keeps every token, and person_id overrides it', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const srJr: RosterFile = {
    city: R.city,
    members: [
      { name: 'Pat Smith Sr.', seat: 'D5', from: '2020-01-01', to: '2025-12-31', ...src },
      { name: 'Pat Smith Jr.', seat: 'D5', from: '2026-01-01', to: null, ...src },
    ],
  };
  it('Sr. then Jr. in one seat are two people', () => {
    const before = resolveMember(srJr, 'Pat Smith', '2025-06-01');
    const after = resolveMember(srJr, 'Pat Smith', '2026-06-01');
    expect('member' in before && 'member' in after).toBe(true);
    if ('member' in before && 'member' in after) expect(personKey(before.member)).not.toBe(personKey(after.member));
  });
  it('middle initials and suffixes are part of the key', () => {
    expect(personKey({ ...srJr.members[0], name: 'Ann B. Smith' })).toBe('ann b smith');
    expect(personKey(srJr.members[1])).toBe('pat smith jr');
  });
  it('identical names with two person_ids are two people', () => {
    const a = { ...srJr.members[0], name: 'John Lee', person_id: 'john-lee-1' };
    const b = { ...srJr.members[1], name: 'John Lee', person_id: 'john-lee-2' };
    expect(personKey(a)).not.toBe(personKey(b));
    const r: RosterFile = { city: R.city, members: [{ ...a, seat: 'D1', from: '2025-01-01', to: null }, { ...b, seat: 'D2', from: '2025-01-01', to: null }] };
    expect(validateRoster(r)).toEqual({ ok: true, errors: [] });
  });
  it('two rows with one person_id are one person, and may not overlap', () => {
    const r: RosterFile = { city: R.city, members: [{ ...srJr.members[0], person_id: 'p1' }, { ...srJr.members[1], person_id: 'p1', from: '2025-06-01' }] };
    expect(personKey(r.members[0])).toBe(personKey(r.members[1]));
    expect(validateRoster(r).errors.join('\n')).toMatch(/overlapping/);
  });
  it('validateRoster: back-to-back terms in one seat differing only by a suffix need a person_id on each', () => {
    const v = validateRoster(srJr);
    expect(v.ok).toBe(false);
    expect(v.errors.join('\n')).toMatch(/Pat Smith Sr\..*Pat Smith Jr\..*person_id/);
    const noSuffix = structuredClone(srJr);
    noSuffix.members[0].name = 'Pat Smith';
    expect(validateRoster(noSuffix).errors.join('\n')).toMatch(/Pat Smith.*Pat Smith Jr\..*person_id/);
    const withIds = structuredClone(srJr);
    withIds.members[0].person_id = 'pat-smith-sr';
    withIds.members[1].person_id = 'pat-smith-jr';
    expect(validateRoster(withIds)).toEqual({ ok: true, errors: [] });
  });
  it('the same full name re-seated back to back is one person and needs no person_id', () => {
    const r = structuredClone(srJr);
    r.members[1].name = 'Pat Smith Sr.';
    expect(validateRoster(r)).toEqual({ ok: true, errors: [] });
  });
});

/** Fix wave 2, fault 3: an alias matches only by equality of the whole printed string, every token kept. */
describe('aliases match the whole printed string only', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const r: RosterFile = {
    city: R.city,
    members: [
      { name: 'Bob Smith', seat: 'D1', from: '2025-01-01', to: null, aliases: ['B. Smith'], ...src },
      { name: 'Ann Smith', seat: 'D2', from: '2025-01-01', to: null, ...src },
    ],
  };
  it('"A. Smith" is Ann, never Bob by his alias', () => {
    const x = resolveMember(r, 'A. Smith', '2026-01-01');
    expect('member' in x && x.member.name).toBe('Ann Smith');
  });
  it('"Smith" fits both and is an error naming both', () => {
    const x = resolveMember(r, 'Smith', '2026-01-01');
    expect('error' in x && x.error).toMatch(/Bob Smith.*Ann Smith/);
  });
  it('"B. Smith" and "B Smith" are Bob by the alias', () => {
    for (const p of ['B. Smith', 'b  smith']) {
      const x = resolveMember(r, p, '2026-01-01');
      expect('member' in x && x.member.name).toBe('Bob Smith');
    }
  });
  it('validateRoster: an alias that is a bare surname shared by another seated member is an error', () => {
    const bad = structuredClone(r);
    bad.members[0].aliases = ['Smith'];
    const v = validateRoster(bad);
    expect(v.ok).toBe(false);
    expect(v.errors.join('\n')).toMatch(/alias "Smith".*Ann Smith/);
    // Not seated at an overlapping time: allowed.
    bad.members[1].from = '2020-01-01';
    bad.members[1].to = '2024-12-31';
    expect(validateRoster(bad)).toEqual({ ok: true, errors: [] });
  });
});

/** Fix wave 3, Important 2: a person_id names one person. */
describe('a person_id shared by two rows must name one person', () => {
  const src = { source_url: 'u', store_path: 'p' };
  it('two different names under one person_id are an error naming both rows', () => {
    const r: RosterFile = {
      city: R.city,
      members: [
        { name: 'Eve Park', seat: 'D5', from: '2024-01-01', to: '2025-12-31', person_id: 'd5', ...src },
        { name: 'Zoe Quinn', seat: 'D5', from: '2026-01-01', to: null, person_id: 'd5', ...src },
      ],
    };
    const v = validateRoster(r);
    expect(v.ok).toBe(false);
    expect(v.errors.join('\n')).toMatch(/members\[0\] "Eve Park" and members\[1\] "Zoe Quinn" share person_id "d5"/);
  });
  it('one name, or a name the other row lists as an alias, is fine', () => {
    const r: RosterFile = {
      city: R.city,
      members: [
        { name: 'Eve Park', seat: 'D5', from: '2024-01-01', to: '2025-12-31', person_id: 'p1', ...src },
        { name: 'Eve Park', seat: 'AL', from: '2026-01-01', to: null, person_id: 'p1', ...src },
        { name: 'Ann Lee', seat: 'D6', from: '2024-01-01', to: '2025-06-30', person_id: 'p2', ...src },
        { name: 'Ann Lee-Moss', seat: 'D6', from: '2025-07-01', to: null, person_id: 'p2', aliases: ['Ann Lee'], ...src },
      ],
    };
    expect(validateRoster(r)).toEqual({ ok: true, errors: [] });
  });
});

/** Fix wave 3, Important 3: an alias may not capture another seated member's printed name. */
describe('an alias never captures another member', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const r: RosterFile = {
    city: R.city,
    members: [
      { name: 'Bob Smith', seat: 'D1', from: '2025-01-01', to: null, aliases: ['A. Smith'], ...src },
      { name: 'Ann Smith', seat: 'D2', from: '2025-01-01', to: null, ...src },
    ],
  };
  it('validateRoster: an initial alias that another overlapping member fits by initial and surname is an error naming both', () => {
    const v = validateRoster(r);
    expect(v.ok).toBe(false);
    expect(v.errors.join('\n')).toMatch(/Bob Smith: alias "A\. Smith" also fits Ann Smith.*initial and surname/);
  });
  it('validateRoster: an alias equal to another overlapping member\'s full name is an error', () => {
    const bad = structuredClone(r);
    bad.members[0].aliases = ['Ann Smith'];
    expect(validateRoster(bad).errors.join('\n')).toMatch(/alias "Ann Smith" also fits Ann Smith/);
  });
  it('validateRoster: the same alias is fine when the other member is not seated at an overlapping time', () => {
    const ok = structuredClone(r);
    ok.members[1].from = '2020-01-01';
    ok.members[1].to = '2024-12-31';
    expect(validateRoster(ok)).toEqual({ ok: true, errors: [] });
  });
  it('resolveMember: a printed name that is one member\'s alias and fits another seated member is an error naming both', () => {
    const x = resolveMember(r, 'A. Smith', '2026-02-10');
    expect('error' in x && x.error).toMatch(/Bob Smith.*Ann Smith|Ann Smith.*Bob Smith/);
    expect('error' in x && x.error).toMatch(/alias/);
  });
});

/** Fix wave 3, Important 8 and Minor 1: father and son seated together. */
describe('a generational suffix is part of the exact name', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const both: RosterFile = {
    city: R.city,
    members: [
      { name: 'Pat Park Sr.', seat: 'D5', from: '2020-01-01', to: null, person_id: 'pp-sr', ...src },
      { name: 'Pat Park Jr.', seat: 'D6', from: '2024-01-01', to: null, person_id: 'pp-jr', ...src },
    ],
  };
  const name = (x: ReturnType<typeof resolveMember>) => ('member' in x ? x.member.name : x.error);
  it('"Pat Park Jr." is only Jr., "Pat Park Sr." only Sr.', () => {
    expect(name(resolveMember(both, 'Pat Park Jr.', '2026-01-01'))).toBe('Pat Park Jr.');
    expect(name(resolveMember(both, 'PAT PARK, SR', '2026-01-01'))).toBe('Pat Park Sr.');
  });
  it('the same holds with each carrying his full name as an alias (the review\'s case)', () => {
    const r = structuredClone(both);
    r.members[0].aliases = ['Pat Park Sr.'];
    r.members[1].aliases = ['Pat Park Jr.'];
    expect(validateRoster(r)).toEqual({ ok: true, errors: [] });
    expect(name(resolveMember(r, 'Pat Park Jr.', '2026-01-01'))).toBe('Pat Park Jr.');
    expect(name(resolveMember(r, 'Pat Park Sr.', '2026-01-01'))).toBe('Pat Park Sr.');
  });
  it('a bare "Pat Park" with both seated is an error naming both', () => {
    expect(name(resolveMember(both, 'Pat Park', '2026-01-01'))).toMatch(/Pat Park Sr\..*Pat Park Jr\./);
  });
  it('an alias settles a bare "Pat Park"', () => {
    const r = structuredClone(both);
    r.members[0].aliases = ['Pat Park'];
    expect(validateRoster(r)).toEqual({ ok: true, errors: [] });
    expect(name(resolveMember(r, 'Pat Park', '2026-01-01'))).toBe('Pat Park Sr.');
  });
  it('a printed suffix no seated member carries is an error, never the other one', () => {
    const jrOnly: RosterFile = { city: R.city, members: [{ ...both.members[1] }] };
    expect(name(resolveMember(jrOnly, 'Pat Park Sr.', '2026-01-01'))).toMatch(/Sr.*no member seated on 2026-01-01 carries/);
    expect(name(resolveMember(jrOnly, 'Pat Park', '2026-01-01'))).toBe('Pat Park Jr.');
  });
});

/** Fix wave 4, minor 1: one of the two carries no suffix. The same rule as Sr. and Jr. */
describe('an unsuffixed father (or son) seated with a suffixed namesake', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const roster = (a: string, b: string): RosterFile => ({
    city: R.city,
    members: [
      { name: a, seat: 'D5', from: '2020-01-01', to: null, ...src },
      { name: b, seat: 'D6', from: '2024-01-01', to: null, ...src },
    ],
  });
  const name = (x: ReturnType<typeof resolveMember>) => ('member' in x ? x.member.name : x.error);
  it('"Pat Lee" with "Pat Lee" and "Pat Lee Jr." seated is an error naming both', () => {
    expect(name(resolveMember(roster('Pat Lee', 'Pat Lee Jr.'), 'Pat Lee', '2026-01-01'))).toMatch(/fits 2 seated members.*Pat Lee, Pat Lee Jr\./);
  });
  it('fix wave 5, minor 1: the namesake error says an own-name alias is right only when the record never prints the other one bare', () => {
    expect(name(resolveMember(roster('Pat Lee', 'Pat Lee Jr.'), 'Pat Lee', '2026-01-01'))).toMatch(/add an own-name alias to one of them only if the record never prints the other one bare; if it prints both bare, those votes cannot be used/);
  });
  it('"Pat Lee" with "Pat Lee Sr." and "Pat Lee" seated is an error naming both', () => {
    expect(name(resolveMember(roster('Pat Lee Sr.', 'Pat Lee'), 'Pat Lee', '2026-01-01'))).toMatch(/fits 2 seated members.*Pat Lee Sr\..*Pat Lee/);
  });
  it('a printed suffix still picks its holder', () => {
    expect(name(resolveMember(roster('Pat Lee', 'Pat Lee Jr.'), 'Pat Lee Jr.', '2026-01-01'))).toBe('Pat Lee Jr.');
  });
  it('before the son is seated, "Pat Lee" is the father', () => {
    expect(name(resolveMember(roster('Pat Lee', 'Pat Lee Jr.'), 'Pat Lee', '2023-06-01'))).toBe('Pat Lee');
  });
  it('an own-name alias settles it, on either one', () => {
    const f = roster('Pat Lee', 'Pat Lee Jr.');
    f.members[0].aliases = ['Pat Lee'];
    expect(validateRoster(f)).toEqual({ ok: true, errors: [] });
    expect(name(resolveMember(f, 'Pat Lee', '2026-01-01'))).toBe('Pat Lee');
    const s = roster('Pat Lee', 'Pat Lee Jr.');
    s.members[1].aliases = ['Pat Lee'];
    expect(validateRoster(s)).toEqual({ ok: true, errors: [] });
    expect(name(resolveMember(s, 'Pat Lee', '2026-01-01'))).toBe('Pat Lee Jr.');
  });
  it('an alias that is not an own name still may not capture the namesake', () => {
    const r = roster('Pat Lee', 'Pat Lee Jr.');
    r.members[1].aliases = ['P. Lee'];
    expect(validateRoster(r).ok).toBe(false);
  });
});
