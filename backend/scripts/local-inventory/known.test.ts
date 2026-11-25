import { describe, expect, it } from 'vitest';
import { compareKnownVotes, type KnownVotes } from './known.js';
import { fixture } from './fixture.js';
import type { InventoryFile } from './schema.js';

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

const src = { source: 'held copy', source_url: 'https://example.org/held' };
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
    const r = compareKnownVotes([twoItemFile()], { votes: [splitKnown, unanimousKnown] });
    expect(r).toEqual({ ok: true, examined: 2, split: 1, errors: [] });
  });

  it('names both members when two votes are swapped', () => {
    const f = twoItemFile();
    f.items[0].members = [
      { name: 'Ann Alpha', vote: 'no' },
      { name: 'Bob Beta', vote: 'yes' },
    ];
    const r = compareKnownVotes([f], { votes: [splitKnown, unanimousKnown] });
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('Ann Alpha'))).toBe(true);
    expect(r.errors.some((e) => e.includes('Bob Beta'))).toBe(true);
  });

  it('reports a missing item id', () => {
    const r = compareKnownVotes([twoItemFile()], {
      votes: [splitKnown, { ...unanimousKnown, item_id: 'place:1800001:2026-09-09:Nope' }],
    });
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('place:1800001:2026-09-09:Nope'))).toBe(true);
  });

  it('fails when 2 known votes are both unanimous', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [unanimousKnown, { ...unanimousKnown, source: 'other' }] });
    expect(r.ok).toBe(false);
    expect(r.examined).toBe(2);
    expect(r.split).toBe(0);
    expect(r.errors).toContain('no split vote among the known votes');
  });

  it('fails with 1 known vote', () => {
    const r = compareKnownVotes([twoItemFile()], { votes: [splitKnown] });
    expect(r.ok).toBe(false);
    expect(r.examined).toBe(1);
    expect(r.errors.some((e) => e.includes('need at least 2'))).toBe(true);
  });

  it('reports a member missing from, or extra in, the inventory', () => {
    const f = twoItemFile();
    f.items[0].members = [{ name: 'Ann Alpha', vote: 'yes' }];
    const r = compareKnownVotes([f], { votes: [splitKnown, unanimousKnown] });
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
    const r = compareKnownVotes([a, b], { votes: [splitKnown, unanimousKnown] });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
  });
});
