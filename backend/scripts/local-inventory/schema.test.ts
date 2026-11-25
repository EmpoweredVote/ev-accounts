import { describe, expect, it } from 'vitest';
import { fixture, memStore, strictFixture } from './fixture.js';
import { compareCopies, COPY_PROVENANCE_FIELDS, isRecord, validateInventory } from './schema.js';
import type { RosterFile } from './roster.js';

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

describe('strict validation (G1)', () => {
  const strict = (f: ReturnType<typeof strictFixture>) =>
    validateInventory(f.file, ['residential-zoning'], { roster: f.roster, strict: true, readStore: memStore(f.store) });
  /** Run one mutation; the result must fail with exactly one error that names the item and the subject. */
  function oneError(mutate: (f: ReturnType<typeof strictFixture>) => void, subject: RegExp) {
    const f = strictFixture();
    mutate(f);
    const r = strict(f);
    expect(r.ok).toBe(false);
    const hits = r.errors.filter((e) => subject.test(e));
    expect(hits, r.errors.join('\n')).toHaveLength(1);
    expect(f.file.items.some((it) => hits[0].startsWith(`${it.id}:`))).toBe(true);
    return r;
  }

  it('the strict fixture passes', () => {
    const { file, roster, readStore } = strictFixture();
    expect(validateInventory(file, ['residential-zoning'], { roster, strict: true, readStore })).toEqual({ ok: true, errors: [] });
  });
  it('pilot-shaped files still pass without opts', () => {
    expect(validateInventory(fixture(), ['residential-zoning']).ok).toBe(true);
  });
  it('isRecord reads status', () => {
    const { file } = strictFixture();
    expect(file.items.map(isRecord)).toEqual([true, false]);
  });
  it('rule 1: an item with no status', () => oneError((f) => delete f.file.items[1].status, /status/));
  it('rule 2: a record with no deciding_quote', () => oneError((f) => (f.file.items[0].deciding_quote = ''), /deciding_quote/));
  it('rule 2: a record with no text_store_path', () => oneError((f) => delete f.file.items[0].text_store_path, /text_store_path/));
  it('rule 2: a record whose text was not read', () => oneError((f) => (f.file.items[0].text_read = false), /text_read/));
  it('rule 3: an on-topic record with no item_kind', () => oneError((f) => delete f.file.items[0].item_kind, /item_kind/));
  it('rule 3: a lead that carries an item_kind', () => oneError((f) => (f.file.items[1].item_kind = 'policy'), /item_kind/));
  it('rule 3: a "none" item that carries an item_kind', () =>
    oneError((f) => {
      f.file.items[0].topic_key = 'none';
    }, /item_kind/));
  it('rule 4: a CONSENT record', () =>
    oneError((f) => {
      f.file.items[0].record_type = 'CONSENT';
    }, /CONSENT/));
  it('rule 5: a named on-topic record with no own_item', () => oneError((f) => delete f.file.items[0].own_item, /own_item/));
  it('rule 5: an own_item that is not confirmed', () =>
    oneError((f) => (f.file.items[0].own_item = { confirmed: false, source: 'minutes p.2' }), /own_item/));
  it('rule 5: an own_item with an empty source', () =>
    oneError((f) => (f.file.items[0].own_item = { confirmed: true, source: ' ' }), /own_item/));
  it('rule 6: a statement with no sponsors and no reason', () =>
    oneError((f) => {
      f.file.items[0].item_kind = 'statement';
      f.file.items[0].sponsors = [];
    }, /sponsors/));
  it('rule 6: a statement with "sponsors not found:" and a reason passes that rule', () => {
    const f = strictFixture();
    f.file.items[0].item_kind = 'statement';
    f.file.items[0].sponsors = [];
    f.file.items[0].notes = 'sponsors not found: minutes do not list a sponsor';
    expect(strict(f).ok).toBe(true);
  });
  it('rule 6: "sponsors not found:" with no reason does not count', () =>
    oneError((f) => {
      f.file.items[0].item_kind = 'statement';
      f.file.items[0].sponsors = [];
      f.file.items[0].notes = 'sponsors not found:  ';
    }, /sponsors/));
  it('rule 7: an off-roster voter is rejected with the roster error', () => {
    const { file, roster, readStore } = strictFixture();
    file.items[0].members.push({ name: 'Nobody Here', vote: 'yes' });
    file.items[0].tally = null;
    const r = validateInventory(file, ['residential-zoning'], { roster, strict: true, readStore });
    expect(r.errors.some((e) => /Nobody Here/.test(e))).toBe(true);
  });
  it('rule 7: a voter who had left the council by the meeting date', () =>
    oneError((f) => (f.roster.members[1].to = '2026-01-01'), /Bob Beta/));
  it('rule 7: a seated member missing from the roll call', () =>
    oneError(
      (f) => {
        f.roster.members.push({ name: 'Cy Gamma', seat: 'D3', from: '2020-01-01', to: null, source_url: 'u', store_path: 'p' });
      },
      /Cy Gamma/,
    ));
  it('rule 7: a missing member is allowed with "partial roll call:" in notes', () => {
    const f = strictFixture();
    f.roster.members.push({ name: 'Cy Gamma', seat: 'D3', from: '2020-01-01', to: null, source_url: 'u', store_path: 'p' });
    f.file.items[0].notes = 'partial roll call: minutes list two of three';
    expect(strict(f).ok).toBe(true);
  });
  it('rule 8: derived votes with a tally that does not close', () =>
    oneError((f) => {
      f.file.items[0].members[0].derived = true;
      f.file.items[0].tally = '5-1';
    }, /derived/));
  it('rule 8: derived votes with a non-plain tally', () =>
    oneError((f) => {
      f.file.items[0].members[0].derived = true;
      f.file.items[0].tally = 'passed on voice vote';
    }, /derived/));
  it('rule 8: derived votes with a closing tally pass', () => {
    const f = strictFixture();
    f.file.items[0].members[0].derived = true;
    expect(strict(f).ok).toBe(true);
  });
  it('strict rules do not fire without strict', () => {
    const f = strictFixture();
    delete f.file.items[0].deciding_quote;
    expect(validateInventory(f.file, ['residential-zoning'], { roster: f.roster }).ok).toBe(true);
  });
  it('strict without a roster is an error, not a silent skip of rule 7', () => {
    const { file, readStore } = strictFixture();
    const r = validateInventory(file, ['residential-zoning'], { strict: true, readStore });
    expect(r.ok).toBe(false);
    expect(r.errors.filter((e) => /needs a roster/.test(e))).toHaveLength(1);
  });
  it('strict without a store is an error, not a silent skip of the text check', () => {
    const { file, roster } = strictFixture();
    const r = validateInventory(file, ['residential-zoning'], { strict: true, roster });
    expect(r.ok).toBe(false);
    expect(r.errors.filter((e) => /needs a store/.test(e))).toHaveLength(1);
  });
  it('rule 8 also covers an item that is not ACTION_ITEM_NAMED', () =>
    oneError((f) => {
      f.file.items[1].record_type = 'ACTION_ITEM_TALLY';
      f.file.items[1].members = [{ name: 'Ann Alpha', vote: 'yes', derived: true }];
      f.file.items[1].tally = 'voice vote';
    }, /derived/));
  it('rule 4: a CONSENT item with no status reports one fault, not two', () => {
    const f = strictFixture();
    delete f.file.items[1].status;
    const r = strict(f);
    expect(r.errors.filter((e) => /Res 26-05/.test(e))).toHaveLength(1);
    expect(r.errors.some((e) => /CONSENT/.test(e))).toBe(false);
  });
  it('rule 7 applies to a named lead too', () => {
    const f = strictFixture();
    f.file.items[1].record_type = 'ACTION_ITEM_NAMED';
    f.file.items[1].members = [{ name: 'Nobody Here', vote: 'yes' }];
    const r = strict(f);
    expect(r.errors.filter((e) => /Res 26-05.*Nobody Here/.test(e))).toHaveLength(1);
  });
  it('a non-named record needs no own_item', () => {
    const f = strictFixture();
    f.file.items[0].record_type = 'ACTION_ITEM_TALLY';
    delete f.file.items[0].own_item;
    expect(strict(f).ok).toBe(true);
  });
  it('the roster check runs on a TALLY item that lists members', () =>
    oneError((f) => {
      f.file.items[0].record_type = 'ACTION_ITEM_TALLY';
      f.file.items[0].members.push({ name: 'Nobody Atall', vote: 'yes' });
      f.file.items[0].tally = null;
    }, /Nobody Atall/));
  it('rule 9: a record whose saved text is missing from the store', () =>
    oneError((f) => {
      f.file.items[0].text_store_path = 'items/does-not-exist.txt';
    }, /text_store_path.*missing/));
  it('rule 9: a record whose saved text is empty', () =>
    oneError((f) => {
      f.store[f.file.items[0].text_store_path!] = '  \n ';
    }, /text_store_path.*empty/));
  it('rule 9: a deciding quote that is not in the saved text', () =>
    oneError((f) => {
      f.file.items[0].deciding_quote = 'made up';
    }, /deciding_quote is not in the saved text/));
  it('rule 9: the quote is found after whitespace is collapsed on both sides', () => {
    const f = strictFixture();
    f.file.items[0].deciding_quote = '  The Council approves   Ordinance 26-01 by a vote of 1-1\nwith the Mayor breaking the tie. ';
    expect(strict(f).errors).toEqual([]);
  });
  // Fix wave 2, fault 4: finding the quote in the file is not enough.
  it('rule 9: a deciding quote that is the title is refused (the quote is the operative sentence)', () =>
    oneError((f) => {
      const it = f.file.items[0];
      it.deciding_quote = it.title.toUpperCase();
      f.store[it.text_store_path!] += `\n${it.title}\n`;
    }, /deciding_quote is the item's title/));
  it('rule 9: a deciding quote that is part of the title is refused', () =>
    oneError((f) => {
      const it = f.file.items[0];
      it.title = 'Ordinance 26-01: The Council approves Ordinance 26-01 by a vote of 1-1 with the Mayor breaking the tie.';
      f.store[it.text_store_path!] += `\n${it.title}\n`;
    }, /deciding_quote is the item's title/));
  it('rule 9: a title-only file (the title and the quote, nothing else) is refused', () =>
    oneError((f) => {
      const it = f.file.items[0];
      f.store[it.text_store_path!] = `${it.title}\n${it.deciding_quote}\n`;
    }, /holds only \d+ characters beyond/));
  // Fix wave 3, minor 2: the boundary of MIN_TEXT_BEYOND_QUOTE (200).
  it('rule 9: one character under the minimum fails, exactly at it passes', () => {
    const at = (n: number) => {
      const f = strictFixture();
      const it = f.file.items[0];
      f.store[it.text_store_path!] = `${it.title}\n${it.deciding_quote}\n${'x'.repeat(n)}\n`;
      return validateInventory(f.file, ['residential-zoning'], { roster: f.roster, strict: true, readStore: memStore(f.store) }).errors;
    };
    expect(at(199).join('\n')).toMatch(/holds only 199 characters beyond .*at least 200/);
    expect(at(200)).toEqual([]);
  });
  it('rule 9: one file reused by three records with one quote is refused, naming the ids', () => {
    const f = strictFixture();
    const a = f.file.items[0];
    const copies = [1, 2].map((n) => ({ ...structuredClone(a), id: `${a.id}-copy${n}`, item_no: `${a.item_no}-${n}`, title: `Another ordinance ${n}` }));
    f.file.items.push(...copies);
    const r = strict(f);
    const hits = r.errors.filter((e) => /backs 3 records/.test(e));
    expect(hits, r.errors.join('\n')).toHaveLength(1);
    for (const id of [a.id, ...copies.map((c) => c.id)]) expect(hits[0]).toContain(id);
  });
  it('rule 9: one file may back several records when it holds each title and each has its own quote', () => {
    const f = strictFixture();
    const a = f.file.items[0];
    const b = { ...structuredClone(a), id: `${a.id}-b`, item_no: 'Ord 26-01b', title: 'Second ordinance of the packet', deciding_quote: 'Section 2. Effective date.' };
    f.file.items.push(b);
    f.store[a.text_store_path!] += `\n${a.title}\n${b.title}\n`;
    expect(strict(f).errors).toEqual([]);
  });
  it('rule 9: a store error is reported with the path', () => {
    const f = strictFixture();
    const r = validateInventory(f.file, ['residential-zoning'], { roster: f.roster, strict: true, readStore: () => ({ error: 'escapes the store root' }) });
    expect(r.errors.filter((e) => /escapes the store root/.test(e))).toHaveLength(1);
  });
});

describe('compareCopies (G1: a full and a deep copy of one id must agree)', () => {
  const pair = () => {
    const full = strictFixture().file;
    const deep = structuredClone(full);
    deep.pass = 'deep';
    return { full, deep };
  };
  it('two identical copies agree', () => {
    const { full, deep } = pair();
    expect(compareCopies([full, deep])).toEqual([]);
  });
  it('copies whose votes differ are an error naming the id', () => {
    const { full, deep } = pair();
    deep.items[0].members[1].vote = 'yes';
    const e = compareCopies([full, deep]);
    expect(e).toHaveLength(1);
    expect(e[0]).toContain(full.items[0].id);
    expect(e[0]).toMatch(/members or votes differ/);
  });
  it('copies whose members differ are an error', () => {
    const { full, deep } = pair();
    deep.items[0].members[1].name = 'Cy Gamma';
    expect(compareCopies([full, deep])).toHaveLength(1);
  });
  // Fix wave 2, fault 1: a key that collapses to the surname hid a swap between two same-surname members.
  const smiths = () => {
    const { full, deep } = pair();
    full.items[0].members = [{ name: 'A. Smith', vote: 'yes' }, { name: 'B. Smith', vote: 'no' }];
    deep.items[0].members = [{ name: 'A. Smith', vote: 'no' }, { name: 'B. Smith', vote: 'yes' }];
    const roster: RosterFile = { city: full.city, members: [
      { name: 'Ann Smith', seat: 'D1', from: '2020-01-01', to: null, source_url: 'u', store_path: 'p' },
      { name: 'Bob Smith', seat: 'D2', from: '2020-01-01', to: null, source_url: 'u', store_path: 'p' },
    ] };
    return { full, deep, roster };
  };
  it('with a roster: two same-surname members whose votes are swapped in the deep copy are an error', () => {
    const { full, deep, roster } = smiths();
    const e = compareCopies([full, deep], roster);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatch(/Ann Smith/);
  });
  it('without a roster: the swap is an error too (exact printed names, never a surname key)', () => {
    const { full, deep } = smiths();
    expect(compareCopies([full, deep])).toHaveLength(1);
  });
  it('with a roster: two spellings of one person in the two copies agree', () => {
    const { full, deep, roster } = smiths();
    deep.items[0].members = [{ name: 'Ann Smith', vote: 'yes' }, { name: 'Bob Smith', vote: 'no' }];
    expect(compareCopies([full, deep], roster)).toEqual([]);
  });
  it('with a roster: a printed name that does not resolve is an error naming it', () => {
    const { full, deep, roster } = smiths();
    deep.items[0].members = [{ name: 'A. Smith', vote: 'yes' }, { name: 'Smith', vote: 'no' }];
    const e = compareCopies([full, deep], roster);
    expect(e.join('\n')).toMatch(/"Smith"/);
  });
  // Fix wave 3, Important 1: every field a gate, the second reader, the census or a pattern reads must agree.
  const fields: [string, (it: ReturnType<typeof pair>['deep']['items'][number]) => void][] = [
    ['topic_key', (it) => { it.topic_key = 'housing'; }],
    ['item_kind', (it) => { it.item_kind = 'project'; }],
    ['status', (it) => { it.status = 'lead'; }],
    ['date', (it) => { it.date = '2026-06-11'; }],
    ['title', (it) => { it.title = 'Another title'; }],
    ['deciding_quote', (it) => { it.deciding_quote = 'Another quote.'; }],
    ['own_item', (it) => { it.own_item = { confirmed: false, source: '' }; }],
    ['body', (it) => { it.body = 'Board of Works'; }],
    ['tally', (it) => { it.tally = '2-0'; }],
    ['split', (it) => { it.split = false; }],
    ['record_type', (it) => { it.record_type = 'ACTION_ITEM_TALLY'; }],
  ];
  for (const [field, change] of fields) {
    it(`copies that differ only in ${field} are an error naming the id and the field`, () => {
      const { full, deep } = pair();
      change(deep.items[0]);
      const e = compareCopies([full, deep]);
      expect(e).toHaveLength(1);
      expect(e[0]).toContain(full.items[0].id);
      expect(e[0]).toContain(`differ in ${field}`);
    });
  }
  it('copies that differ only in a derived mark are an error naming derived', () => {
    const { full, deep } = pair();
    deep.items[0].members[0].derived = true;
    const e = compareCopies([full, deep]);
    expect(e).toHaveLength(1);
    expect(e[0]).toMatch(/differ in derived/);
  });
  it('the item_kind project-vs-policy break of the review is caught with a roster too', () => {
    const { full, deep, roster } = smiths();
    deep.items[0].members = structuredClone(full.items[0].members);
    deep.items[0].item_kind = 'project';
    expect(compareCopies([full, deep], roster).join('\n')).toMatch(/differ in item_kind \("policy" vs "project"\)/);
  });
  it('fields that only say where a copy was collected from may differ, and are named in one constant', () => {
    expect([...COPY_PROVENANCE_FIELDS].sort()).toEqual(['names_from', 'notes', 'text_store_path', 'url_item', 'url_minutes']);
    const { full, deep } = pair();
    deep.items[0].url_item = 'https://example.gov/elsewhere';
    deep.items[0].url_minutes = null;
    deep.items[0].names_from = 'page text';
    deep.items[0].notes = 'found again on the deep pass';
    deep.items[0].text_store_path = 'items/other.txt';
    expect(compareCopies([full, deep])).toEqual([]);
  });
});

