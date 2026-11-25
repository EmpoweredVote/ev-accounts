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
  confirmations: [{ item_id: id, minutes_url: 'https://example.gov/m', store_path: 'store/m.txt', date: '2026-06-10', members }],
});

describe('confirmedVotes', () => {
  it('an item with no derived member is confirmed without any row', () => {
    expect(confirmedVotes(item(), { confirmations: [] })).toEqual({ confirmed: true, mismatch: [] });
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

  it('a row whose vote differs yields a mismatch', () => {
    const it = derivedItem();
    const r = confirmedVotes(it, conf(it.id, [{ name: 'Ann Alpha', vote: 'no' }, { name: 'Bob Beta', vote: 'no' }]));
    expect(r.confirmed).toBe(false);
    expect(r.mismatch).toHaveLength(1);
  });
});

describe('countsUnderLocalRule', () => {
  it('passes a confirmed, named, on-topic record', () => {
    expect(countsUnderLocalRule(item())).toBe(true);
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
