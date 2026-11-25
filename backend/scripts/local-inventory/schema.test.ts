import { describe, expect, it } from 'vitest';
import { fixture } from './fixture.js';
import { validateInventory } from './schema.js';

const TOPICS = ['residential-zoning', 'housing'];

describe('validateInventory', () => {
  it('accepts a minimal valid file', () => {
    expect(validateInventory(fixture(), TOPICS)).toEqual({ ok: true, errors: [] });
  });

  it('rejects a topic_key that is neither listed nor "none"', () => {
    const f = fixture();
    f.items[0].topic_key = 'zonning';
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('topic_key');
    expect(r.errors[0]).toContain(f.items[0].id);
  });

  it('accepts topic_key "none"', () => {
    const f = fixture();
    f.items[0].topic_key = 'none';
    expect(validateInventory(f, TOPICS).ok).toBe(true);
  });

  it('rejects a coverage topic_key that is not listed', () => {
    const f = fixture();
    f.coverage[0].topic_key = 'nope';
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('topic_key');
  });

  it('rejects ACTION_ITEM_NAMED with no members', () => {
    const f = fixture();
    f.items[0].members = [];
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('members');
  });

  it('rejects an empty subject', () => {
    const f = fixture();
    f.items[0].subject = '  ';
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('subject');
  });

  it('rejects an item dated outside the window', () => {
    const f = fixture();
    f.items[0].date = '2024-01-01';
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('window');
  });

  it('rejects names_from "reader summary" on ACTION_ITEM_NAMED', () => {
    const f = fixture();
    f.items[0].names_from = 'reader summary';
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('names_from');
  });

  it('rejects a scope that is not place:<7 digits>', () => {
    const f = fixture();
    f.city.scope = 'place:18001';
    expect(validateInventory(f, TOPICS).ok).toBe(false);
  });

  it('rejects council_source "blocked" with items present', () => {
    const f = fixture();
    f.council_source = 'blocked';
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('council_source');
  });

  it('rejects two items with the same id', () => {
    const f = fixture();
    f.items.push({ ...f.items[0] });
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('duplicate');
  });
  it('rejects a named record whose split flag contradicts its members', () => {
    const f = fixture(); // one yes, one no
    f.items[0].split = false;
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('split');
  });

  it('rejects a named record whose plain "Y-N" tally does not match its members', () => {
    const f = fixture();
    f.items[0].tally = '8-1'; // only two members listed
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('tally');
  });

  it('rejects a file that claims the council record was read but holds no items', () => {
    const f = fixture();
    f.items = [];
    const r = validateInventory(f, TOPICS);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toContain('no items');
  });
});
