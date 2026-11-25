import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strictFixture } from './fixture.js';
import { assertPlanted, main, plant, runFaults, type Fault } from './plant.js';
import type { KnownVotes } from './known.js';
import type { InventoryFile } from './schema.js';

const TOPICS = ['residential-zoning'];
const SPLIT_ID = 'place:1800001:2026-06-10:Ord 26-01';
const UNANIMOUS_ID = 'place:1800001:2026-06-17:Ord 26-02';
const OTHER_ID = 'place:1800001:2026-06-24:Ord 26-03';
const src = { source: 'held copy', source_url: 'https://example.org/held' };

/** strictFixture plus two unanimous named records (one known, one not), and a 2-vote known file. */
function setup() {
  const { file, roster } = strictFixture();
  const base = file.items[0];
  const unanimous = (id: string, date: string, no: string) => ({
    ...base,
    id,
    date,
    item_no: no,
    split: false,
    tally: '2-0',
    members: [
      { name: 'Ann Alpha', vote: 'yes' as const },
      { name: 'Bob Beta', vote: 'yes' as const },
    ],
  });
  file.items.push(unanimous(UNANIMOUS_ID, '2026-06-17', 'Ord 26-02'), unanimous(OTHER_ID, '2026-06-24', 'Ord 26-03'));
  const known: KnownVotes = {
    votes: [
      { item_id: SPLIT_ID, ...src, members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }] },
      { item_id: UNANIMOUS_ID, ...src, members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'yes' }] },
    ],
  };
  return { file, ctx: { roster, known } };
}

describe('plant', () => {
  it('tally: adds 1 to Y on the first plain-tally named item, members untouched', () => {
    const { file, ctx } = setup();
    const { file: p, marker } = plant(file, 'tally', ctx);
    expect(p.items[0].tally).toBe('2-1');
    expect(p.items[0].members).toEqual(file.items[0].members);
    expect(file.items[0].tally).toBe('1-1');
    expect(() => assertPlanted(file, p, marker)).not.toThrow();
  });

  it('off-roster: adds an unseated yes member and closes the tally', () => {
    const { file, ctx } = setup();
    const { file: p, marker } = plant(file, 'off-roster', ctx);
    const planted = p.items.find((i) => i.members.some((m) => m.name === 'Zz Planted Fault'))!;
    expect(planted.id).toBe(OTHER_ID); // prefers an item the known file does not name
    expect(planted.tally).toBe('3-0');
    expect(() => assertPlanted(file, p, marker)).not.toThrow();
  });

  it('swap-known: swaps one yes and one no on the split known vote, tally unchanged', () => {
    const { file, ctx } = setup();
    const { file: p, marker } = plant(file, 'swap-known', ctx);
    expect(p.items[0].members).toEqual([
      { name: 'Ann Alpha', vote: 'no' },
      { name: 'Bob Beta', vote: 'yes' },
    ]);
    expect(p.items[0].tally).toBe('1-1');
    expect(() => assertPlanted(file, p, marker)).not.toThrow();
  });

  it('throws when there is no plain tally to tamper', () => {
    const { file, ctx } = setup();
    for (const it of file.items) if (it.tally) it.tally = '7-0-2';
    expect(() => plant(file, 'tally', ctx)).toThrow('no item with a plain tally to tamper');
    expect(() => plant(file, 'off-roster', ctx)).toThrow('no item with a plain tally to tamper');
  });

  it('swap-known throws when no known vote is split', () => {
    const { file, ctx } = setup();
    ctx.known.votes = ctx.known.votes.filter((v) => v.item_id !== SPLIT_ID);
    expect(() => plant(file, 'swap-known', ctx)).toThrow(/split/);
  });

  it('does not change the original', () => {
    const { file, ctx } = setup();
    const before = JSON.stringify(file);
    for (const f of ['tally', 'off-roster', 'swap-known'] as Fault[]) plant(file, f, ctx);
    expect(JSON.stringify(file)).toBe(before);
  });
});

describe('assertPlanted', () => {
  it('throws when the two files are the same', () => {
    const { file } = setup();
    expect(() => assertPlanted(file, file, 'x')).toThrow();
  });
  it('throws when the marker is not in the planted file', () => {
    const { file } = setup();
    const other: InventoryFile = structuredClone(file);
    other.collector = 'changed';
    expect(() => assertPlanted(file, other, 'no-such-marker-xyz')).toThrow(/marker/);
  });
});

describe('runFaults', () => {
  it('catches each fault with the check meant for it; clean file passes', () => {
    const { file, ctx } = setup();
    const r = runFaults(file, ctx, TOPICS);
    expect(r.clean).toBe(true);
    expect(r.results.map((x) => [x.fault, x.intended, x.fired, x.caught])).toEqual([
      ['tally', 'tally', 'tally', true],
      ['off-roster', 'roster', 'roster', true],
      ['swap-known', 'known', 'known', true],
    ]);
  });

  it('reports clean false when the untouched file already fails', () => {
    const { file, ctx } = setup();
    file.items[0].tally = '5-5';
    expect(runFaults(file, ctx, TOPICS).clean).toBe(false);
  });

  // The watched-failing control: switch one check off and its own fault must go uncaught.
  for (const skip of ['tally', 'roster', 'known'] as const) {
    it(`with the ${skip} check switched off, only its own fault goes uncaught`, () => {
      const { file, ctx } = setup();
      const r = runFaults(file, ctx, TOPICS, { skip });
      for (const x of r.results) {
        expect(x.caught, `${x.fault} with skip ${skip}`).toBe(x.intended !== skip);
      }
      expect(r.results.find((x) => x.intended === skip)!.fired).toBe('none');
    });
  }
});

describe('main', () => {
  function files() {
    const { file, ctx } = setup();
    const dir = mkdtempSync(join(tmpdir(), 'plant-'));
    const w = (n: string, v: unknown) => {
      const p = join(dir, n);
      writeFileSync(p, JSON.stringify(v));
      return p;
    };
    return {
      args: ['--file', w('f.json', file), '--roster', w('r.json', ctx.roster), '--known', w('k.json', ctx.known), '--topics', w('t.json', TOPICS)],
      w,
      dir,
    };
  }

  it('prints a PASS last line and returns 0', () => {
    const lines: string[] = [];
    const code = main(files().args, (s) => lines.push(s));
    expect(code).toBe(0);
    expect(lines.length).toBe(4);
    expect(lines[lines.length - 1]).toBe('G4 PASS — 3 of 3 caught by the check named; clean file passes');
  });

  it('prints a FAIL last line and returns 1 when the clean file fails', () => {
    const { args, w } = files();
    const bad = setup().file;
    bad.items[0].tally = '5-5';
    args[1] = w('bad.json', bad);
    const lines: string[] = [];
    expect(main(args, (s) => lines.push(s))).toBe(1);
    expect(lines[lines.length - 1]).toBe('G4 FAIL — 1 of 3 caught by the check named; clean file fails');
  });

  it('returns 2 on missing arguments', () => {
    expect(main([], () => {})).toBe(2);
  });
});
