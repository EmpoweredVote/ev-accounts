import { describe, expect, it } from 'vitest';
import { validateInventory, type InventoryFile } from './schema.js';

const TOPICS = ['residential-zoning', 'housing'];

/** A minimal valid file. Each test changes exactly one thing. */
export function fixture(): InventoryFile {
  return {
    city: { name: 'Testville', state: 'IN', scope: 'place:1800001' },
    pass: 'full',
    window: { from: '2025-11-24', to: '2026-11-23' },
    collected_at: '2026-11-24',
    collector: 'test',
    portals: [{ name: 'minutes', url: 'https://example.gov/minutes', status: 'works', note: '' }],
    council_source: 'read',
    items: [
      {
        id: 'place:1800001:2026-06-10:Ord 26-01',
        date: '2026-06-10',
        body: 'Common Council',
        item_no: 'Ord 26-01',
        title: 'To amend the zoning code',
        instrument: 'ordinance',
        record_type: 'ACTION_ITEM_NAMED',
        split: true,
        tally: '5-4',
        members: [
          { name: 'Ann Alpha', vote: 'yes' },
          { name: 'Bob Beta', vote: 'no' },
        ],
        sponsors: ['Ann Alpha'],
        mayor_act: 'signed',
        subject: 'allowing duplexes in single-family zones',
        topic_key: 'residential-zoning',
        text_read: true,
        url_item: 'https://example.gov/ord-26-01',
        url_minutes: 'https://example.gov/minutes/2026-06-10',
        names_from: 'pdf text',
        notes: '',
      },
    ],
    coverage: [
      {
        outlet: 'Test Times',
        url: 'https://example.com/a',
        date: '2026-06-11',
        headline: 'Council splits on duplexes',
        subject: 'duplex vote',
        topic_key: 'residential-zoning',
        members_quoted: ['Ann Alpha'],
        direct_quote: true,
      },
    ],
    searched: ['example.gov'],
    blocked: [],
  };
}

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
});
