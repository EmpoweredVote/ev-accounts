import type { InventoryFile } from './schema.js';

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
