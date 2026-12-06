import { describe, expect, it } from 'vitest';
import { ConfirmationsSchema, confirmedVotes, countsUnderLocalRule, type Confirmations } from './confirm.js';
import { strictFixture } from './fixture.js';
import type { InventoryItem } from './schema.js';

const item = (): InventoryItem => {
  const it = structuredClone(strictFixture().file.items[0]);
  it.item_kind = 'project';
  return it;
};
const derivedItem = (): InventoryItem => {
  const it = item();
  it.members = [
    { name: 'Ann Alpha', vote: 'yes', derived: true },
    { name: 'Bob Beta', vote: 'no' },
  ];
  return it;
};
const conf = (id: string, members: { name: string; vote: 'yes' | 'no' | 'abstain' | 'absent' | 'recused' }[]): Confirmations => ({
  confirmations: [{ item_id: id, minutes_url: 'https://example.gov/m', store_path: 'store/m.txt', quote: 'q', date: '2026-06-10', members }],
});

describe('confirmedVotes', () => {
  it('an item with no derived member is confirmed without any row', () => {
    expect(confirmedVotes(item(), { confirmations: [] })).toEqual({ confirmed: true, mismatch: [] });
  });

  it('an item with no derived member but a confirmation row that disagrees is a mismatch, not silently confirmed', () => {
    const it = item();
    const r = confirmedVotes(it, conf(it.id, it.members.map((m, i) => ({ name: m.name, vote: i === 0 ? (m.vote === 'yes' ? 'no' : 'yes') : m.vote }))));
    expect(r.confirmed).toBe(false);
    expect(r.mismatch.length).toBe(1);
  });
  it('an item with no derived member and a row that agrees is confirmed', () => {
    const it = item();
    expect(confirmedVotes(it, conf(it.id, it.members.map((m) => ({ name: m.name, vote: m.vote }))))).toEqual({ confirmed: true, mismatch: [] });
  });

  it('a derived item with no row is not confirmed, and that is not a mismatch', () => {
    expect(confirmedVotes(derivedItem(), { confirmations: [] })).toEqual({ confirmed: false, mismatch: [] });
  });

  it('a derived item is confirmed when the row agrees, by normalised name', () => {
    const it = derivedItem();
    const c = conf(it.id, [{ name: 'ANN  alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }]);
    expect(confirmedVotes(it, c)).toEqual({ confirmed: true, mismatch: [] });
  });

  it('a row whose names differ yields a mismatch', () => {
    const it = derivedItem();
    const r = confirmedVotes(it, conf(it.id, [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Cy Gamma', vote: 'no' }]));
    expect(r.confirmed).toBe(false);
    expect(r.mismatch.join(' ')).toMatch(/bob beta/);
    expect(r.mismatch.join(' ')).toMatch(/cy gamma/);
  });

  it('a duplicate normalised name in the item or in the row is a mismatch, not a silent collapse', () => {
    const it = derivedItem();
    it.members.push({ name: 'ann  ALPHA', vote: 'no' });
    const r = confirmedVotes(it, conf(it.id, [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }]));
    expect(r.confirmed).toBe(false);
    expect(r.mismatch.join(' ')).toMatch(/duplicate.*ann alpha/);
    const it2 = derivedItem();
    const r2 = confirmedVotes(it2, conf(it2.id, [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'ann alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }]));
    expect(r2.confirmed).toBe(false);
    expect(r2.mismatch.join(' ')).toMatch(/duplicate.*ann alpha/);
  });

  it('more than one row for the same item id is a mismatch', () => {
    const it = derivedItem();
    const one = conf(it.id, [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }]);
    const two = { confirmations: [...one.confirmations, ...one.confirmations] };
    const r = confirmedVotes(it, two);
    expect(r.confirmed).toBe(false);
    expect(r.mismatch).toContain(`2 confirmation rows for ${it.id}`);
  });

  it('a row whose vote differs yields a mismatch', () => {
    const it = derivedItem();
    const r = confirmedVotes(it, conf(it.id, [{ name: 'Ann Alpha', vote: 'no' }, { name: 'Bob Beta', vote: 'no' }]));
    expect(r.confirmed).toBe(false);
    expect(r.mismatch).toHaveLength(1);
  });
});

describe('confirmedVotes with a roster (persons, not printed names)', () => {
  const src = { source_url: 'u', store_path: 'p' };
  const roster = {
    city: strictFixture().roster.city,
    members: [
      { name: 'Pat Smith', seat: 'D5', from: '2020-01-01', to: null, ...src },
      { name: 'Bob Beta', seat: 'D2', from: '2020-01-01', to: null, ...src },
    ],
  };
  const smithItem = (): InventoryItem => {
    const it = item();
    it.members = [{ name: 'Smith', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'no' }];
    return it;
  };
  it('a minutes copy printing "Pat Smith" where the feed prints "Smith" confirms', () => {
    const it = smithItem();
    expect(confirmedVotes(it, conf(it.id, [{ name: 'Pat Smith', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }]), roster)).toEqual({ confirmed: true, mismatch: [] });
  });
  it('without the roster the same pair is a mismatch (printed names differ)', () => {
    const it = smithItem();
    expect(confirmedVotes(it, conf(it.id, [{ name: 'Pat Smith', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }]), null).confirmed).toBe(false);
  });
  it('a minutes name that resolves to nobody seated is a mismatch', () => {
    const it = smithItem();
    const r = confirmedVotes(it, conf(it.id, [{ name: 'Pat Smith', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }, { name: 'Nobody Atall', vote: 'no' }]), roster);
    expect(r.confirmed).toBe(false);
    expect(r.mismatch.join(' ')).toMatch(/Nobody Atall/);
  });
  it('a vote that differs is reported with the roster name', () => {
    const it = smithItem();
    const r = confirmedVotes(it, conf(it.id, [{ name: 'Pat Smith', vote: 'no' }, { name: 'Bob Beta', vote: 'no' }]), roster);
    expect(r.mismatch).toEqual([`${it.id}: Pat Smith is yes in the inventory but no in the confirmed minutes`]);
  });
});

describe('countsUnderLocalRule', () => {
  it('passes a confirmed, named, on-topic record', () => {
    expect(countsUnderLocalRule(item())).toBe(true);
  });
  it('refuses an item whose text was not read', () => {
    const it = item();
    it.text_read = false;
    expect(countsUnderLocalRule(it)).toBe(false);
  });
  it.each([
    ['a lead', (i: InventoryItem) => { i.status = 'lead'; }],
    ['a consent item', (i: InventoryItem) => { i.record_type = 'CONSENT'; }],
    ['a tally-only item', (i: InventoryItem) => { i.record_type = 'ACTION_ITEM_TALLY'; }],
    ['an item whose ownership is unconfirmed', (i: InventoryItem) => { i.own_item = { confirmed: false, source: 'x' }; }],
    ['an item with no ownership', (i: InventoryItem) => { delete i.own_item; }],
    ['an off-topic item', (i: InventoryItem) => { i.topic_key = 'none'; }],
  ])('refuses %s', (_n, tamper) => {
    const it = item();
    tamper(it);
    expect(countsUnderLocalRule(it)).toBe(false);
  });
});

describe('ConfirmationsSchema', () => {
  it('rejects a row with no minutes_url', () => {
    expect(ConfirmationsSchema.safeParse({ confirmations: [{ item_id: 'a', store_path: 's', date: '2026-01-01', members: [] }] }).success).toBe(false);
  });
});
