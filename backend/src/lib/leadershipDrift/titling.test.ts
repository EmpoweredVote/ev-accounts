import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { fillTitle, wordTitle, PARTY_NAME_RE } from './titling.js';

const mig = (f: string) => readFileSync(new URL(`../../../migrations/${f}`, import.meta.url), 'utf8');

/** Every (title, role_kind, public_title, holder) CA_0444 inserted, read from the migration itself. */
function ca0444Rows() {
  const sql = mig('CA_0444_congressional_leadership_119th.sql');
  const body = sql.slice(sql.indexOf('INSERT INTO ca0444_roles VALUES'), sql.indexOf(';', sql.indexOf('INSERT INTO ca0444_roles VALUES')));
  const re = /\('([A-Z]\d{6})',\s*'((?:[^']|'')+)',\s*'(house|senate)',\s*'((?:[^']|'')+)',\s*'(chamber_office|party_caucus)',\s*(NULL|'((?:[^']|'')+)')/g;
  return [...body.matchAll(re)].map((m) => ({
    bioguide: m[1], name: m[2], title: m[4], roleKind: m[5], publicTitle: m[7] ? m[7].replace(/''/g, "'") : null,
  }));
}

/** CA_0443's two House Democratic caucus rows. */
function ca0443Rows() {
  const sql = mig('CA_0443_leadership_roles_party_neutral.sql');
  const re = /public_title = '((?:[^']|'')+)'\s*WHERE id = '[0-9a-f-]+'\s*AND title = '([^']+)'/g;
  return [...sql.matchAll(re)].map((m) => ({ title: m[2], roleKind: 'party_caucus', publicTitle: m[1].replace(/''/g, "'") }));
}

// Party of each CA_0444 holder for the "their" word: Sanders is the one independent (CA_0444 header).
const partyOf = (bioguide: string) => (bioguide === 'S000033' ? 'Independent' : 'Democrat');

describe('wordTitle reproduces CA_0443 and CA_0444 exactly', () => {
  const rows = ca0444Rows();
  it('read all 25 CA_0444 rows and both CA_0443 rows from the migrations', () => {
    expect(rows).toHaveLength(25);
    expect(ca0443Rows()).toHaveLength(2);
  });

  it.each(ca0444Rows().map((r) => [r.title, r.bioguide, r] as const))('CA_0444 %s (%s)', (_t, _b, r) => {
    const w = wordTitle(r.title);
    expect('held' in w).toBe(false);
    if ('held' in w) return;
    expect(w.roleKind).toBe(r.roleKind);
    expect(w.template === null ? null : fillTitle(w.template, partyOf(r.bioguide))).toBe(r.publicTitle);
  });

  it.each(ca0443Rows().map((r) => [r.title, r] as const))('CA_0443 %s', (_t, r) => {
    const w = wordTitle(r.title);
    expect(w).toMatchObject({ roleKind: 'party_caucus' });
    if ('held' in w || !w.template) throw new Error('not worded');
    expect(fillTitle(w.template, 'Democrat')).toBe(r.publicTitle);
  });
});

describe('the patterns on titles CA_0444 never saw', () => {
  it.each([
    ['House Democratic Caucus Secretary', 'Secretary of their party\'s House caucus'],
    ['Senate Republican Conference Secretary', 'Secretary of their party\'s Senate caucus'],
    ['House Democratic Steering and Policy Committee Chair', null], // "and" is lower-case: no pattern → held
    ['House Republican Steering Committee Chair', 'Chair of their party\'s House steering committee'],
    ['Senate Republican Conference Deputy Secretary', 'Deputy Secretary of their party\'s Senate caucus'],
  ])('%s → %s', (title, shown) => {
    const w = wordTitle(title);
    if (shown === null) expect(w).toMatchObject({ held: expect.stringMatching(/matches no wording pattern/) });
    else expect('held' in w ? null : fillTitle(w.template!, 'Republican')).toBe(shown);
  });
});

// Positive controls (each watched failing with its guard removed; PR description).
describe('controls', () => {
  it('a pattern result that still names a party is held (CA_0443 CHECK)', () => {
    const w = wordTitle('House Republican Democratic Committee Chair');
    expect(w).toEqual({ held: expect.stringMatching(/names a party/) });
  });
  it('an unknown title shape is held', () => {
    expect(wordTitle('Senate Republican Chief Deputy Whip Emeritus')).toEqual({ held: expect.stringMatching(/matches no wording pattern/) });
  });
  it('a holder whose party cannot be placed gets no title', () => {
    expect(fillTitle('Chair of {their} Senate caucus', 'Libertarian')).toBeNull();
    expect(fillTitle('Chair of {their} Senate caucus', undefined)).toBeNull();
  });
  it('the JS regex agrees with CA_0443 on its own words', () => {
    expect(PARTY_NAME_RE.test('Chair of the House Democratic Caucus')).toBe(true);
    expect(PARTY_NAME_RE.test("Chair of their party's House caucus")).toBe(false);
    expect(PARTY_NAME_RE.test('Chair of the House GOP')).toBe(true);
  });
});
