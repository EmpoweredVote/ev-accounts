import { describe, expect, it } from 'vitest';
import { compareKnownVotes, type KnownVotes } from './known.js';
import { BODY_TEXT, fixture, memStore, strictFixture } from './fixture.js';
import type { RosterFile } from './roster.js';
import type { InventoryFile } from './schema.js';

const ROSTER = strictFixture().roster;

const SPLIT_ID = 'place:1800001:2026-06-10:Ord 26-01';
const UNANIMOUS_ID = 'place:1800001:2026-07-08:Res 26-05';

/** A file with one split item and one unanimous item. */
function twoItemFile(): InventoryFile {
  const f = fixture();
  const base = f.items[0];
  f.items.push({
    ...base,
    id: UNANIMOUS_ID,
    date: '2026-07-08',
    item_no: 'Res 26-05',
    split: false,
    tally: '2-0',
    members: [
      { name: 'Ann Alpha', vote: 'yes' },
      { name: 'Bob Beta', vote: 'yes' },
    ],
  });
  return f;
}

const src = { source: 'held copy', source_url: 'https://example.org/held', store_path: 'minutes/held.txt', quote: 'Roll call: Alpha and Beta voted.' };
const splitKnown = {
  item_id: SPLIT_ID,
  ...src,
  members: [
    { name: 'Ann Alpha', vote: 'yes' as const },
    { name: 'Bob Beta', vote: 'no' as const },
  ],
};
const unanimousKnown = {
  item_id: UNANIMOUS_ID,
  ...src,
  members: [
    { name: 'Ann Alpha', vote: 'yes' as const },
    { name: 'Bob Beta', vote: 'yes' as const },
  ],
};

describe('compareKnownVotes (G3)', () => {
  it('passes a matching file with 2 known, 1 split', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [splitKnown, unanimousKnown] }, ROSTER);
    expect(r).toEqual({ ok: true, examined: 2, split: 1, errors: [] });
  });

  it('names both members when two votes are swapped', () => {
    const f = twoItemFile();
    f.items[0].members = [
      { name: 'Ann Alpha', vote: 'no' },
      { name: 'Bob Beta', vote: 'yes' },
    ];
    const r = compareKnownVotes([f], { votes: [splitKnown, unanimousKnown] }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('Ann Alpha'))).toBe(true);
    expect(r.errors.some((e) => e.includes('Bob Beta'))).toBe(true);
  });

  it('reports a missing item id', () => {
    const r = compareKnownVotes([twoItemFile()], {
      votes: [splitKnown, { ...unanimousKnown, item_id: 'place:1800001:2026-09-09:Nope' }],
    }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('place:1800001:2026-09-09:Nope'))).toBe(true);
  });

  it('fails when 2 known votes are both unanimous', () => {
    // Two DISTINCT unanimous items (the same id twice now counts once).
    const f = twoItemFile();
    f.items[0].members = unanimousKnown.members.map((m) => ({ ...m }));
    f.items[0].split = false;
    f.items[0].tally = '2-0';
    const r = compareKnownVotes([f], { votes: [unanimousKnown, { ...unanimousKnown, item_id: SPLIT_ID, source: 'other' }] }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.examined).toBe(2);
    expect(r.split).toBe(0);
    expect(r.errors).toContain('no split vote among the known votes');
  });

  it('fails with 1 known vote', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [splitKnown] }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.examined).toBe(1);
    expect(r.errors.some((e) => e.includes('need at least 2'))).toBe(true);
  });

  it('reports a member missing from, or extra in, the inventory', () => {
    const f = twoItemFile();
    f.items[0].members = [{ name: 'Ann Alpha', vote: 'yes' }];
    const r = compareKnownVotes([f], { votes: [splitKnown, unanimousKnown] }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('Bob Beta'))).toBe(true);
  });

  it('matches names through normName and finds the item in any given file', () => {
    const a = fixture();
    const b = twoItemFile();
    b.items[0].members = [
      { name: 'ANN ALPHA', vote: 'yes' },
      { name: 'Bob Beta Jr.', vote: 'no' },
    ];
    const r = compareKnownVotes([a, b], { votes: [splitKnown, unanimousKnown] }, ROSTER);
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('the same known vote listed twice counts once (distinct item ids)', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [splitKnown, { ...splitKnown, source: 'a second copy' }] }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.examined).toBe(1);
    expect(r.errors.some((e) => e.includes('need at least 2'))).toBe(true);
  });

  const src2 = { source_url: 'u', store_path: 'p' };
  it('both sides are resolved to roster persons: "Pat Smith" in the minutes is "Smith" in the feed', () => {
    const f = twoItemFile();
    const roster: RosterFile = { city: f.city, members: [
      { name: 'Pat Smith', seat: 'D5', from: '2025-01-01', to: '2026-12-31', ...src2 },
      { name: 'Bob Beta', seat: 'D2', from: '2020-01-01', to: null, ...src2 },
    ] };
    for (const it of f.items) it.members[0].name = 'Smith';
    const known = { votes: [
      { ...splitKnown, members: [{ name: 'Pat Smith', vote: 'yes' as const }, { name: 'Bob Beta', vote: 'no' as const }] },
      { ...unanimousKnown, members: [{ name: 'Pat Smith', vote: 'yes' as const }, { name: 'Bob Beta', vote: 'yes' as const }] },
    ] };
    const r = compareKnownVotes([f], known, roster);
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });

  it('"A. Smith" and "B. Smith" are two people, not one name listed twice', () => {
    const f = twoItemFile();
    const roster: RosterFile = { city: f.city, members: [
      { name: 'Ann Smith', seat: 'D1', from: '2020-01-01', to: null, ...src2 },
      { name: 'Bob Smith', seat: 'D2', from: '2020-01-01', to: null, ...src2 },
    ] };
    f.items[0].members = [{ name: 'A. Smith', vote: 'yes' }, { name: 'B. Smith', vote: 'no' }];
    f.items[1].members = [{ name: 'A. Smith', vote: 'yes' }, { name: 'B. Smith', vote: 'yes' }];
    const known = { votes: [
      { ...splitKnown, members: [{ name: 'Ann Smith', vote: 'yes' as const }, { name: 'Bob Smith', vote: 'no' as const }] },
      { ...unanimousKnown, members: [{ name: 'Ann Smith', vote: 'yes' as const }, { name: 'Bob Smith', vote: 'yes' as const }] },
    ] };
    expect(compareKnownVotes([f], known, roster)).toEqual({ ok: true, examined: 2, split: 1, errors: [] });
    // And a swap between the two Smiths is caught.
    f.items[0].members = [{ name: 'A. Smith', vote: 'no' }, { name: 'B. Smith', vote: 'yes' }];
    const r = compareKnownVotes([f], known, roster);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/Ann Smith.*Bob Smith|Bob Smith.*Ann Smith/);
  });

  it('a name that resolves to no seated member is an error, never skipped', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [{ ...splitKnown, members: [...splitKnown.members, { name: 'Nobody Atall', vote: 'yes' as const }] }, unanimousKnown] }, ROSTER);
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/Nobody Atall/);
  });
});

describe('compareKnownVotes: the known vote\'s saved text (fix wave 3)', () => {
  const good = `MINUTES\nRoll call: Alpha and Beta voted.\n${BODY_TEXT}`;
  it('passes when the saved text holds the quote, real text and every surname', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [splitKnown, unanimousKnown] }, ROSTER, memStore({ 'minutes/held.txt': good }));
    expect(r.errors).toEqual([]);
  });
  it('fails a one-word file, a caption with the quote under it, and a missing file', () => {
    const run = (text: string | null) => compareKnownVotes([twoItemFile()], { votes: [splitKnown, unanimousKnown] }, ROSTER, memStore(text === null ? {} : { 'minutes/held.txt': text })).errors.join('\n');
    expect(run('minutes')).toMatch(/known vote store_path minutes\/held\.txt: quote is not in the saved text/);
    expect(run(`Roll call: Alpha and Beta voted.\nminutes`)).toMatch(/characters beyond/);
    expect(run(null)).toMatch(/missing/);
  });
  it('a text that holds the quote but not a listed member\'s surname fails, naming it', () => {
    const k = { ...splitKnown, quote: 'Roll call: Alpha voted.' };
    const r = compareKnownVotes([twoItemFile()], { votes: [k, { ...unanimousKnown, quote: 'Roll call: Alpha voted.' }] }, ROSTER, memStore({ 'minutes/held.txt': `Roll call: Alpha voted.\n${BODY_TEXT}` }));
    expect(r.errors.join('\n')).toMatch(/surname.*"Beta"/);
  });
});

