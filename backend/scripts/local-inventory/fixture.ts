import type { InventoryFile, StoreReader } from './schema.js';
import type { RosterFile } from './roster.js';

/**
 * Body text a saved record needs beyond its quote and title (schema.ts MIN_TEXT_BEYOND_QUOTE, 200 characters):
 * what a fetched ordinance holds and a caption does not.
 */
export const BODY_TEXT =
  'Section 1. Findings. The Council finds that the matters set out in this measure serve the public health, safety and welfare of the residents of the city. ' +
  'Section 3. Severability. If any part of this measure is held invalid, the remaining parts stay in full force and effect. Passed and adopted on the date shown.\n';

/** A store reader over an in-memory map of store-relative path -> text. */
export function memStore(files: Record<string, string>): StoreReader {
  return (rel) => (rel in files ? { text: files[rel] } : { error: 'file is missing from the store' });
}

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
        tally: '1-1',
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

/**
 * A file that passes strict validation: a two-member roster, one split named record carrying every
 * new field, and one lead. Each strict test changes exactly one thing.
 */
export function strictFixture(): { file: InventoryFile; roster: RosterFile; store: Record<string, string>; readStore: StoreReader } {
  const file = fixture();
  const record = file.items[0];
  record.status = 'record';
  record.item_kind = 'policy';
  record.deciding_quote = 'The Council approves Ordinance 26-01 by a vote of 1-1 with the Mayor breaking the tie.';
  record.text_store_path = 'local-inventory/store/testville/2026-06-10-ord-26-01.txt';
  record.own_item = { confirmed: true, source: 'minutes 2026-06-10, item 6' };
  const lead = {
    ...record,
    id: 'place:1800001:2026-07-08:Res 26-05',
    date: '2026-07-08',
    item_no: 'Res 26-05',
    title: 'Routine claims',
    instrument: 'resolution' as const,
    record_type: 'CONSENT' as const,
    split: false,
    tally: null,
    members: [],
    sponsors: [],
    subject: 'routine claims',
    status: 'lead' as const,
    text_read: false,
    notes: '',
  };
  delete lead.item_kind;
  delete lead.deciding_quote;
  delete lead.text_store_path;
  delete lead.own_item;
  file.items.push(lead);
  const roster: RosterFile = {
    city: file.city,
    members: [
      { name: 'Ann Alpha', seat: 'D1', from: '2020-01-01', to: null, source_url: 'https://example.gov/council', store_path: 'local-inventory/store/testville/roster.html' },
      { name: 'Bob Beta', seat: 'D2', from: '2020-01-01', to: null, source_url: 'https://example.gov/council', store_path: 'local-inventory/store/testville/roster.html' },
    ],
  };
  // The saved text of the record: the deciding quote sits inside it, wrapped across lines as a PDF would.
  const store = {
    [record.text_store_path]: 'ORDINANCE 26-01\nThe Council approves Ordinance 26-01 by a vote\n of 1-1 with the Mayor breaking the tie.\nSection 2. Effective date.\n' + BODY_TEXT,
  };
  return { file, roster, store, readStore: memStore(store) };
}
