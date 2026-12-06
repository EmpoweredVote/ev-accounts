import { describe, expect, it } from 'vitest';
import { patterns, renderMarkdown, rollup } from './rollup.js';
import { fixture, strictFixture } from './fixture.js';
import type { RosterFile } from './roster.js';
import type { Confirmations } from './confirm.js';
import type { InventoryFile, InventoryItem } from './schema.js';

/** A fixture whose single item is a record, as the ruled vote rule reads it. */
const recordFixture = (): InventoryFile => {
  const f = fixture();
  f.items[0].status = 'record';
  return f;
};
const TOPIC = 'residential-zoning';
/** The city's roster (Ann Alpha, Bob Beta, seated from 2020): patterns are keyed on these persons. */
const ROSTERS: RosterFile[] = [strictFixture().roster];
/** One project record per vote: the named member votes `vote`, the rest vote yes. */
const projectItem = (n: number, vote: 'yes' | 'no' | 'absent' | 'abstain' | 'recused', over: Partial<InventoryItem> = {}): InventoryItem => ({
  ...fixture().items[0],
  id: `p${n}`,
  status: 'record',
  item_kind: 'project',
  own_item: { confirmed: true, source: 's' },
  split: vote === 'no',
  tally: null,
  members: [{ name: 'Ann Alpha', vote }, { name: 'Bob Beta', vote: 'yes' }],
  ...over,
});
const patternFile = (votes: ('yes' | 'no' | 'absent')[]): InventoryFile => {
  const f = fixture();
  f.items = votes.map((v, i) => projectItem(i, v));
  return f;
};

const cell = (r: ReturnType<typeof rollup>, city: string, topic: string) =>
  r.cells.find((c) => c.city === city && c.topic_key === topic);

describe('rollup', () => {
  it('counts a split named record', () => {
    const c = cell(rollup([recordFixture()]), 'Testville', 'residential-zoning')!;
    expect(c.named_split).toBe(1);
    expect(c.named_unanimous).toBe(0);
    expect(c.members_with_named_record).toBe(2);
    expect(c.coverage_items).toBe(1);
    expect(c.direct_quote_items).toBe(1);
  });

  it('counts an item present in full and deep once (same id)', () => {
    const full = recordFixture();
    const deep = recordFixture();
    deep.pass = 'deep';
    deep.coverage = [];
    const c = cell(rollup([full, deep]), 'Testville', 'residential-zoning')!;
    expect(c.named_split).toBe(1);
  });

  it('does not count text_read:false as a named record', () => {
    const f = recordFixture();
    f.items[0].text_read = false;
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.named_split + c.named_unanimous).toBe(0);
    expect(c.text_not_read).toBe(1);
    expect(c.members_with_named_record).toBe(0);
  });

  it('prints "blocked" for a city whose council_source is blocked', () => {
    const f = recordFixture();
    f.council_source = 'blocked';
    f.items = [];
    const md = renderMarkdown(rollup([f]));
    expect(md).toContain('| blocked |');
    expect(md).not.toMatch(/Testville \| residential-zoning \| 0 \| 0 \|/);
  });

  it('warns when every named vote in a city is unanimous', () => {
    const f = recordFixture();
    f.items[0].split = false;
    const r = rollup([f]);
    expect(r.city_notes[0].warnings).toContain('all named votes unanimous');
    expect(cell(r, 'Testville', 'residential-zoning')!.named_unanimous).toBe(1);
  });

  it('warns when a city has zero items and council_source is read', () => {
    const f = recordFixture();
    f.items = [];
    expect(rollup([f]).city_notes[0].warnings).toContain('council record read but zero items');
  });

  it('does not warn for a city with split votes', () => {
    expect(rollup([recordFixture()]).city_notes[0].warnings).toEqual([]);
  });

  it('groups topic_key "none" items under none_subjects by subject', () => {
    const f = recordFixture();
    f.items[0].topic_key = 'none';
    f.items.push({ ...f.items[0], id: 'second', item_no: 'Ord 26-02' });
    const r = rollup([f]);
    expect(r.none_subjects).toEqual([
      { city: 'Testville', subject: 'allowing duplexes in single-family zones', items: 2 },
    ]);
  });

  it('counts distinct members across items for members_with_named_record', () => {
    const f = recordFixture();
    f.items.push({
      ...f.items[0],
      id: 'second',
      members: [
        { name: 'Ann Alpha', vote: 'yes' },
        { name: 'Cy Gamma', vote: 'yes' },
      ],
    });
    expect(cell(rollup([f]), 'Testville', 'residential-zoning')!.members_with_named_record).toBe(3);
  });

  it('does not count absent or recused members as holding a named record', () => {
    const f = recordFixture();
    f.items[0].members[1].vote = 'absent';
    expect(cell(rollup([f]), 'Testville', 'residential-zoning')!.members_with_named_record).toBe(1);
  });

  it('counts tally-only and consent items in their own columns', () => {
    const f = recordFixture();
    f.items.push({ ...f.items[0], id: 't', record_type: 'ACTION_ITEM_TALLY', members: [] });
    f.items.push({ ...f.items[0], id: 'c', record_type: 'CONSENT', members: [] });
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.tally_only).toBe(1);
    expect(c.consent).toBe(1);
    expect(c.named_split).toBe(1);
  });
  it('counts a policy record in records_policy, and a project or step record in no named column', () => {
    const f = recordFixture();
    f.items[0].item_kind = 'policy';
    f.items.push({ ...f.items[0], id: 'p2', item_kind: 'project' });
    f.items.push({ ...f.items[0], id: 'p3', item_kind: 'step' });
    f.items.push({ ...f.items[0], id: 'p4', item_kind: 'statement' });
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.records_policy).toBe(1);
    expect(c.named_split).toBe(1);
    expect(c.statements).toBe(1);
    expect(c.members_with_named_record).toBe(2);
  });

  it('a step record counts nowhere', () => {
    const f = recordFixture();
    f.items[0].item_kind = 'step';
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect([c.named_split, c.named_unanimous, c.named_unknown, c.records_policy, c.statements, c.leads, c.members_with_named_record]).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it('a lead never enters a record column', () => {
    const f = fixture(); // no status: a lead
    f.items[0].item_kind = 'policy';
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.leads).toBe(1);
    expect([c.named_split, c.named_unanimous, c.records_policy, c.members_with_named_record]).toEqual([0, 0, 0, 0]);
    f.items[0].status = 'lead';
    expect(cell(rollup([f]), 'Testville', 'residential-zoning')!.leads).toBe(1);
  });

  it('a pattern at exactly 5 qualifying votes disappears when one item has text_read false', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    expect(patterns([f], null, ROSTERS).find((x) => x.member === 'Ann Alpha')?.cast).toBe(5);
    f.items[2].text_read = false;
    expect(patterns([f], null, ROSTERS).find((x) => x.member === 'Ann Alpha')).toBeUndefined();
  });

  it('a policy record whose text was not read is not counted in records_policy', () => {
    const f = recordFixture();
    f.items[0].item_kind = 'policy';
    f.items[0].text_read = false;
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.records_policy).toBe(0);
    expect(c.text_not_read).toBe(1);
  });

  it('an untagged record counts as a named record but not in records_policy', () => {
    const c = cell(rollup([recordFixture()]), 'Testville', 'residential-zoning')!;
    expect(c.named_split).toBe(1);
    expect(c.records_policy).toBe(0);
  });

  it('the same item in a full and a deep file counts once in a pattern', () => {
    const full = patternFile(['yes', 'yes', 'yes', 'yes']);
    const deep = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    deep.pass = 'deep';
    // ids p0..p3 are shared; only p4 is new: 5 distinct items, not 9.
    const ann = patterns([full, deep], null, ROSTERS).find((x) => x.member === 'Ann Alpha')!;
    expect(ann.cast).toBe(5);
  });

  it('conf given while no item has a derived member: confirmed, not provisional', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    const ann = patterns([f], { confirmations: [] }, ROSTERS).find((x) => x.member === 'Ann Alpha')!;
    expect(ann).toMatchObject({ unconfirmed: 0, provisional: false });
  });

  it('a member with 4 project votes has no pattern, with 5 has one', () => {
    expect(patterns([patternFile(['yes', 'yes', 'yes', 'yes'])], null, ROSTERS)).toEqual([]);
    const p = patterns([patternFile(['yes', 'yes', 'yes', 'yes', 'no'])], null, ROSTERS);
    const ann = p.find((x) => x.member === 'Ann Alpha')!;
    expect(ann).toMatchObject({ city: 'Testville', topic_key: TOPIC, yes: 4, no: 1, cast: 5, unconfirmed: 0, provisional: false });
  });

  it('an absence does not count toward the 5', () => {
    expect(patterns([patternFile(['yes', 'yes', 'yes', 'yes', 'absent'])], null, ROSTERS).find((x) => x.member === 'Ann Alpha')).toBeUndefined();
    const p = patterns([patternFile(['yes', 'yes', 'yes', 'yes', 'absent', 'yes'])], null, ROSTERS).find((x) => x.member === 'Ann Alpha')!;
    expect(p.cast).toBe(5);
  });

  it('a consent item, a lead, an unconfirmed-ownership item or a policy item never enters a pattern', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes']);
    f.items.push(projectItem(10, 'yes', { record_type: 'CONSENT' }));
    f.items.push(projectItem(11, 'yes', { status: 'lead' }));
    f.items.push(projectItem(12, 'yes', { own_item: { confirmed: false, source: 's' } }));
    f.items.push(projectItem(13, 'yes', { item_kind: 'policy' }));
    expect(patterns([f], null, ROSTERS)).toEqual([]);
  });

  it('a pattern with derived votes and no confirmations is provisional, with the right unconfirmed count', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    f.items[0].members = [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'yes' }];
    f.items[1].members = [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'yes' }];
    const ann = patterns([f], null, ROSTERS).find((x) => x.member === 'Ann Alpha')!;
    expect(ann).toMatchObject({ cast: 5, unconfirmed: 2, provisional: true });
    const bob = patterns([f], null, ROSTERS).find((x) => x.member === 'Bob Beta')!;
    expect(bob.unconfirmed).toBe(2); // Bob's own votes sit on the same unconfirmed items
  });

  it('with matching confirmations the pattern is not provisional; a mismatch leaves it provisional and is reported', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    f.items[0].members = [{ name: 'Ann Alpha', vote: 'yes', derived: true }, { name: 'Bob Beta', vote: 'yes' }];
    const row = (members: { name: string; vote: 'yes' | 'no' }[]): Confirmations => ({
      confirmations: [{ item_id: f.items[0].id, minutes_url: 'u', store_path: 's', quote: 'q', date: '2026-06-10', members }],
    });
    const good = row([{ name: 'ann alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'yes' }]);
    expect(patterns([f], good, ROSTERS).find((x) => x.member === 'Ann Alpha')).toMatchObject({ unconfirmed: 0, provisional: false });
    expect(rollup([f], good, ROSTERS).confirmation_mismatches).toEqual([]);
    const bad = row([{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Cy Gamma', vote: 'yes' }]);
    expect(patterns([f], bad, ROSTERS).find((x) => x.member === 'Ann Alpha')).toMatchObject({ unconfirmed: 1, provisional: true });
    const r = rollup([f], bad, ROSTERS);
    expect(r.confirmation_mismatches).toHaveLength(2); // Bob only in the inventory, Cy only in the minutes
    expect(renderMarkdown(r)).toMatch(/WARNING.*confirmation/i);
  });

  it('keys a pattern by normalised name and prints the first spelling seen', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    f.items[1].members[0].name = 'ANN alpha';
    const p = patterns([f], null, ROSTERS).filter((x) => x.member.toLowerCase() === 'ann alpha');
    expect(p).toHaveLength(1);
    expect(p[0].member).toBe('Ann Alpha');
  });

  it('renders a pattern with its count, and says provisional when votes are unconfirmed', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'no']);
    const md = renderMarkdown(rollup([f], null, ROSTERS));
    expect(md).toMatch(/\d+ of \d+ Yes/);
    expect(md).toContain('4 of 5 Yes');
    expect(md).not.toContain('provisional');
    f.items[0].members[0] = { name: 'Ann Alpha', vote: 'yes', derived: true };
    expect(renderMarkdown(rollup([f], null, ROSTERS))).toContain('4 of 5 Yes, 1 not yet confirmed — provisional');
  });

  it('counts the members with a pattern in the cell', () => {
    const c = cell(rollup([patternFile(['yes', 'yes', 'yes', 'yes', 'no'])]), 'Testville', TOPIC)!;
    expect(c.patterns_members).toBe(2);
  });

  it('keeps two cities with the same name apart, and a blocked one stays blocked', () => {
    const a = recordFixture();
    const b = recordFixture();
    b.city = { name: 'Testville', state: 'MO', scope: 'place:2900001' };
    b.council_source = 'blocked';
    b.items = [];
    b.coverage = [];
    const r = rollup([a, b]);
    expect(r.city_notes.map((n) => [n.city, n.council])).toEqual([['Testville, IN', 'read'], ['Testville, MO', 'blocked']]);
    expect(renderMarkdown(r)).toContain('| Testville, MO | (all) | blocked |');
  });

  it('prefers the copy whose text was read when the same id is in two files, in either order', () => {
    const unread = recordFixture();
    unread.items[0].text_read = false;
    const read = recordFixture();
    read.pass = 'deep';
    for (const files of [[unread, read], [read, unread]]) {
      const c = cell(rollup(files), 'Testville', 'residential-zoning')!;
      expect(c.named_split).toBe(1);
      expect(c.text_not_read).toBe(0);
    }
  });

  it('does not call votes unanimous when a split is unknown', () => {
    const f = recordFixture();
    f.items[0].split = null;
    expect(rollup([f]).city_notes[0].warnings).not.toContain('all named votes unanimous');
  });

  it('without a roster for the city a pattern is still printed, but provisional, with the reason', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    const ann = patterns([f], null).find((x) => x.member === 'Ann Alpha')!;
    expect(ann).toMatchObject({ cast: 5, unconfirmed: 0, provisional: true });
    expect(ann.reasons).toContain('no roster: grouped by printed name');
    expect(renderMarkdown(rollup([f]))).toContain('no roster: grouped by printed name');
  });

  const src = { source_url: 'u', store_path: 'p' };
  it('a same-surname succession printed "Smith" is two people, neither reaching 5 (review scenario 1)', () => {
    const f = fixture();
    const dates = ['2026-01-10', '2026-02-10', '2026-03-10', '2026-04-10', '2026-05-10', '2026-06-10'];
    f.items = dates.map((d, i) => projectItem(i, 'yes', { date: d, members: [{ name: 'Smith', vote: 'yes' }, { name: 'Bob Beta', vote: 'yes' }] }));
    const roster: RosterFile = { city: f.city, members: [
      { name: 'Pat Smith', seat: 'D5', from: '2025-01-01', to: '2026-03-31', ...src },
      { name: 'Lee Smith', seat: 'D5', from: '2026-04-01', to: null, ...src },
      { name: 'Bob Beta', seat: 'D2', from: '2020-01-01', to: null, ...src },
    ] };
    const p = patterns([f], null, [roster]);
    expect(p.map((x) => x.member)).toEqual(['Bob Beta']);
    expect(p[0]).toMatchObject({ cast: 6, provisional: false, seat: 'D2', scope: 'place:1800001' });
  });

  it('"A. Smith" and "B. Smith" seated together are two patterns, not one of 12 (review scenario 2)', () => {
    const f = fixture();
    f.items = Array.from({ length: 6 }, (_, i) => projectItem(i, 'yes', { members: [{ name: 'A. Smith', vote: 'yes' }, { name: 'B. Smith', vote: 'no' }], split: true }));
    const roster: RosterFile = { city: f.city, members: [
      { name: 'Ann Smith', seat: 'D1', from: '2020-01-01', to: null, ...src },
      { name: 'Bob Smith', seat: 'D2', from: '2020-01-01', to: null, ...src },
    ] };
    const p = patterns([f], null, [roster]);
    expect(p.map((x) => [x.member, x.yes, x.no, x.cast])).toEqual([['Ann Smith', 6, 0, 6], ['Bob Smith', 0, 6, 6]]);
  });

  it('Sr. then Jr. in one seat are two people: their votes and patterns are kept apart (fix wave 2)', () => {
    const f = fixture();
    const dates = ['2025-12-10', '2025-12-11', '2025-12-12', '2025-12-13', '2025-12-14', '2026-01-10', '2026-01-11', '2026-01-12', '2026-01-13', '2026-01-14'];
    f.items = dates.map((d, i) => projectItem(i, 'yes', { date: d, members: [{ name: 'Pat Smith', vote: d < '2026' ? 'yes' : 'no' }, { name: 'Bob Beta', vote: 'yes' }], split: d >= '2026' }));
    const roster: RosterFile = { city: f.city, members: [
      { name: 'Pat Smith Sr.', seat: 'D5', from: '2020-01-01', to: '2025-12-31', person_id: 'pat-smith-sr', ...src },
      { name: 'Pat Smith Jr.', seat: 'D5', from: '2026-01-01', to: null, person_id: 'pat-smith-jr', ...src },
      { name: 'Bob Beta', seat: 'D2', from: '2020-01-01', to: null, ...src },
    ] };
    const p = patterns([f], null, [roster]);
    expect(p.filter((x) => x.member.startsWith('Pat')).map((x) => [x.member, x.yes, x.no, x.cast])).toEqual([['Pat Smith Jr.', 0, 5, 5], ['Pat Smith Sr.', 5, 0, 5]]);
  });

  it('without a roster, "A. Smith" and "B. Smith" are grouped as two printed names, never one surname', () => {
    const f = fixture();
    f.items = Array.from({ length: 6 }, (_, i) => projectItem(i, 'yes', { members: [{ name: 'A. Smith', vote: 'yes' }, { name: 'B. Smith', vote: 'no' }], split: true }));
    const p = patterns([f], null);
    expect(p.map((x) => [x.member, x.cast])).toEqual([['A. Smith', 6], ['B. Smith', 6]]);
  });

  it('a printed name the roster cannot resolve makes its pattern provisional, naming the reason', () => {
    const f = patternFile(['yes', 'yes', 'yes', 'yes', 'yes']);
    for (const it of f.items) it.members[0].name = 'Nobody Atall';
    const p = patterns([f], null, ROSTERS).find((x) => x.member === 'Nobody Atall')!;
    expect(p.provisional).toBe(true);
    expect(p.reasons.join(' ')).toMatch(/not resolved/);
  });

  it('members_with_named_record counts roster persons: two spellings of one person count once', () => {
    const f = recordFixture();
    const second = { ...f.items[0], id: 'x2', members: [{ name: 'A. Alpha', vote: 'yes' as const }, { name: 'Bob Beta', vote: 'no' as const }] };
    f.items.push(second);
    expect(cell(rollup([f], null, ROSTERS), 'Testville', TOPIC)!.members_with_named_record).toBe(2);
  });
});
