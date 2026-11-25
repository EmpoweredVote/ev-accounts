import { describe, expect, it } from 'vitest';
import { renderMarkdown, rollup } from './rollup.js';
import { fixture } from './fixture.js';

const cell = (r: ReturnType<typeof rollup>, city: string, topic: string) =>
  r.cells.find((c) => c.city === city && c.topic_key === topic);

describe('rollup', () => {
  it('counts a split named record', () => {
    const c = cell(rollup([fixture()]), 'Testville', 'residential-zoning')!;
    expect(c.named_split).toBe(1);
    expect(c.named_unanimous).toBe(0);
    expect(c.members_with_named_record).toBe(2);
    expect(c.coverage_items).toBe(1);
    expect(c.direct_quote_items).toBe(1);
  });

  it('counts an item present in full and deep once (same id)', () => {
    const full = fixture();
    const deep = fixture();
    deep.pass = 'deep';
    deep.coverage = [];
    const c = cell(rollup([full, deep]), 'Testville', 'residential-zoning')!;
    expect(c.named_split).toBe(1);
  });

  it('does not count text_read:false as a named record', () => {
    const f = fixture();
    f.items[0].text_read = false;
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.named_split + c.named_unanimous).toBe(0);
    expect(c.text_not_read).toBe(1);
    expect(c.members_with_named_record).toBe(0);
  });

  it('prints "blocked" for a city whose council_source is blocked', () => {
    const f = fixture();
    f.council_source = 'blocked';
    f.items = [];
    const md = renderMarkdown(rollup([f]));
    expect(md).toContain('| blocked |');
    expect(md).not.toMatch(/Testville \| residential-zoning \| 0 \| 0 \|/);
  });

  it('warns when every named vote in a city is unanimous', () => {
    const f = fixture();
    f.items[0].split = false;
    const r = rollup([f]);
    expect(r.city_notes[0].warnings).toContain('all named votes unanimous');
    expect(cell(r, 'Testville', 'residential-zoning')!.named_unanimous).toBe(1);
  });

  it('warns when a city has zero items and council_source is read', () => {
    const f = fixture();
    f.items = [];
    expect(rollup([f]).city_notes[0].warnings).toContain('council record read but zero items');
  });

  it('does not warn for a city with split votes', () => {
    expect(rollup([fixture()]).city_notes[0].warnings).toEqual([]);
  });

  it('groups topic_key "none" items under none_subjects by subject', () => {
    const f = fixture();
    f.items[0].topic_key = 'none';
    f.items.push({ ...f.items[0], id: 'second', item_no: 'Ord 26-02' });
    const r = rollup([f]);
    expect(r.none_subjects).toEqual([
      { city: 'Testville', subject: 'allowing duplexes in single-family zones', items: 2 },
    ]);
  });

  it('counts distinct members across items for members_with_named_record', () => {
    const f = fixture();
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
    const f = fixture();
    f.items[0].members[1].vote = 'absent';
    expect(cell(rollup([f]), 'Testville', 'residential-zoning')!.members_with_named_record).toBe(1);
  });

  it('counts tally-only and consent items in their own columns', () => {
    const f = fixture();
    f.items.push({ ...f.items[0], id: 't', record_type: 'ACTION_ITEM_TALLY', members: [] });
    f.items.push({ ...f.items[0], id: 'c', record_type: 'CONSENT', members: [] });
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.tally_only).toBe(1);
    expect(c.consent).toBe(1);
    expect(c.named_split).toBe(1);
  });
  it('counts named records with at least 10% of votes cast against (the stance programme rule C46)', () => {
    const f = fixture(); // 1 yes, 1 no -> 50% against
    f.items.push({
      ...f.items[0],
      id: 'eleven',
      members: [
        ...Array.from({ length: 10 }, (_, n) => ({ name: `Y${n}`, vote: 'yes' as const })),
        { name: 'N0', vote: 'no' as const },
      ], // 1 of 11 = 9.1% against: split, but under the 10% line
    });
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.named_split).toBe(2);
    expect(c.named_ten_pct_against).toBe(1);
  });

  it('ignores absent, abstaining and recused members when measuring 10% against', () => {
    const f = fixture();
    f.items[0].members = [
      ...Array.from({ length: 8 }, (_, n) => ({ name: `Y${n}`, vote: 'yes' as const })),
      { name: 'N0', vote: 'no' as const },
      { name: 'A0', vote: 'absent' as const },
      { name: 'A1', vote: 'abstain' as const },
    ]; // 1 of 9 cast = 11.1%
    expect(cell(rollup([f]), 'Testville', 'residential-zoning')!.named_ten_pct_against).toBe(1);
  });
  it('counts named records whose item sets a policy on the topic (the item test)', () => {
    const f = fixture();
    f.items[0].item_kind = 'policy';
    f.items.push({ ...f.items[0], id: 'p2', item_kind: 'project' });
    f.items.push({ ...f.items[0], id: 'p3', item_kind: 'step' });
    f.items.push({ ...f.items[0], id: 'p4', item_kind: 'statement' });
    f.items.push({ ...f.items[0], id: 'p5', item_kind: undefined });
    const c = cell(rollup([f]), 'Testville', 'residential-zoning')!;
    expect(c.named_policy).toBe(1);
    expect(c.named_split).toBe(5);
  });
  it('reports each member\'s yes and no counts across single-project items on a topic', () => {
    const f = fixture();
    f.items[0].item_kind = 'project'; // Alpha yes, Beta no
    f.items.push({ ...f.items[0], id: 'q2', members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'yes' }] });
    f.items.push({ ...f.items[0], id: 'q3', members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'absent' }] });
    f.items.push({ ...f.items[0], id: 'q4', item_kind: 'policy' }); // not a project: left out
    const r = rollup([f]);
    expect(r.patterns).toEqual([
      { city: 'Testville', topic_key: 'residential-zoning', member: 'Ann Alpha', yes: 3, no: 0, project_items: 3 },
      { city: 'Testville', topic_key: 'residential-zoning', member: 'Bob Beta', yes: 1, no: 1, project_items: 3 },
    ]);
    expect(renderMarkdown(r)).toContain('| Testville | residential-zoning | Bob Beta | 1 of 2 | 3 |');
  });
  it('keeps two cities with the same name apart, and a blocked one stays blocked', () => {
    const a = fixture();
    const b = fixture();
    b.city = { name: 'Testville', state: 'MO', scope: 'place:2900001' };
    b.council_source = 'blocked';
    b.items = [];
    b.coverage = [];
    const r = rollup([a, b]);
    expect(r.city_notes.map((n) => [n.city, n.council])).toEqual([['Testville, IN', 'read'], ['Testville, MO', 'blocked']]);
    expect(renderMarkdown(r)).toContain('| Testville, MO | (all) | blocked |');
  });

  it('prefers the copy whose text was read when the same id is in two files, in either order', () => {
    const unread = fixture();
    unread.items[0].text_read = false;
    const read = fixture();
    read.pass = 'deep';
    for (const files of [[unread, read], [read, unread]]) {
      const c = cell(rollup(files), 'Testville', 'residential-zoning')!;
      expect(c.named_split).toBe(1);
      expect(c.text_not_read).toBe(0);
    }
  });

  it('does not call votes unanimous when a split is unknown', () => {
    const f = fixture();
    f.items[0].split = null;
    expect(rollup([f]).city_notes[0].warnings).not.toContain('all named votes unanimous');
  });
});
