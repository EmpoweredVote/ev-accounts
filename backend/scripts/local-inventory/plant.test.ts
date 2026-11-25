import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BODY_TEXT, strictFixture } from './fixture.js';
import { assertPlanted, hasRollCall, main, plant, runFaults, type Fault } from './plant.js';
import type { KnownVotes } from './known.js';
import type { InventoryFile } from './schema.js';

const TOPICS = ['residential-zoning'];
const SPLIT_ID = 'place:1800001:2026-06-10:Ord 26-01';
const UNANIMOUS_ID = 'place:1800001:2026-06-17:Ord 26-02';
const OTHER_ID = 'place:1800001:2026-06-24:Ord 26-03';
/** Every known vote rests on one saved minutes text that holds its quote, both surnames and real text. */
const MINUTES = 'minutes/held.txt';
const src = { source: 'held copy', source_url: 'https://example.org/held', store_path: MINUTES, quote: 'Roll call: Alpha and Beta voted.' };

/** strictFixture plus two unanimous named records (one known, one not), and a 2-vote known file. */
function setup() {
  const { file, roster, readStore, store } = strictFixture();
  const base = file.items[0];
  // Each record has its own saved text and quote: one file backing several records with one quote is a G1 error.
  const unanimous = (id: string, date: string, no: string) => {
    const text_store_path = `items/${no}.txt`;
    const deciding_quote = `The Council adopts ${no}.`;
    store[text_store_path] = `${no}\n${deciding_quote}\n${BODY_TEXT}`;
    return {
      ...base,
      id,
      date,
      item_no: no,
      split: false,
      tally: '2-0',
      text_store_path,
      deciding_quote,
      members: [
        { name: 'Ann Alpha', vote: 'yes' as const },
        { name: 'Bob Beta', vote: 'yes' as const },
      ],
    };
  };
  store[MINUTES] = `MINUTES\nRoll call: Alpha and Beta voted.\n${BODY_TEXT}`;
  file.items.push(unanimous(UNANIMOUS_ID, '2026-06-17', 'Ord 26-02'), unanimous(OTHER_ID, '2026-06-24', 'Ord 26-03'));
  const known: KnownVotes = {
    votes: [
      { item_id: SPLIT_ID, ...src, members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'no' }] },
      { item_id: UNANIMOUS_ID, ...src, members: [{ name: 'Ann Alpha', vote: 'yes' }, { name: 'Bob Beta', vote: 'yes' }] },
    ],
  };
  return { file, store, ctx: { roster, known, readStore } };
}

describe('plant', () => {
  it('tally: adds 1 to Y on the first plain-tally named item the known file does not name, members untouched', () => {
    const { file, ctx } = setup();
    const { file: p, marker, onKnown } = plant(file, 'tally', ctx);
    const planted = p.items.find((i) => i.id === OTHER_ID)!;
    expect(planted.tally).toBe('3-0');
    expect(planted.members).toEqual(file.items.find((i) => i.id === OTHER_ID)!.members);
    expect(onKnown).toBe(false);
    expect(p.items[0].tally).toBe('1-1');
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
  it('throws when the marker is only something the original already holds (the item id)', () => {
    const { file } = setup();
    const other: InventoryFile = structuredClone(file);
    other.collector = 'changed';
    expect(() => assertPlanted(file, other, file.items[0].id)).toThrow(/marker/);
  });
  it('each fault\'s marker is the planted change itself, never the item id', () => {
    const { file, ctx } = setup();
    expect(plant(file, 'tally', ctx).marker).toBe('"tally":"3-0"');
    expect(plant(file, 'off-roster', ctx).marker).toBe('{"name":"Zz Planted Fault","vote":"yes"}');
    expect(plant(file, 'swap-known', ctx).marker).toBe('{"name":"Ann Alpha","vote":"no"}');
    for (const f of ['tally', 'off-roster', 'swap-known'] as Fault[]) expect(plant(file, f, ctx).marker).not.toContain(file.items[0].id);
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

describe('runFaults on a deep file (the known comparison also reads the full file)', () => {
  it('passes when the deep file holds the split known vote and a plain tally', () => {
    const { file, ctx } = setup();
    const deep = structuredClone(file);
    deep.pass = 'deep';
    deep.items = deep.items.filter((i) => i.id !== UNANIMOUS_ID);
    const r = runFaults(deep, { ...ctx, companions: [file] }, TOPICS);
    expect(r.clean).toBe(true);
    expect(r.results.every((x) => x.caught)).toBe(true);
  });
  it('swaps the first split known vote that the planted file holds', () => {
    const { file, ctx } = setup();
    const known = { votes: [{ ...ctx.known.votes[0], item_id: 'place:1800001:2025-01-01:Elsewhere' }, ...ctx.known.votes] };
    const { file: p } = plant(file, 'swap-known', { ...ctx, known });
    expect(p.items[0].members.map((m) => m.vote)).toEqual(['no', 'yes']);
  });
  it('cannot plant the swap when the deep file lacks the split known vote', () => {
    const { file, ctx } = setup();
    const deep = structuredClone(file);
    deep.pass = 'deep';
    deep.items = deep.items.filter((i) => i.id !== SPLIT_ID);
    expect(() => runFaults(deep, { ...ctx, companions: [file] }, TOPICS)).toThrow(/split known vote/);
  });
});

describe('main', () => {
  function files() {
    const { file, ctx, store } = setup();
    const dir = mkdtempSync(join(tmpdir(), 'plant-'));
    for (const [rel, text] of Object.entries(store)) {
      mkdirSync(dirname(join(dir, 'store', rel)), { recursive: true });
      writeFileSync(join(dir, 'store', rel), text);
    }
    const w = (n: string, v: unknown) => {
      const p = join(dir, n);
      writeFileSync(p, JSON.stringify(v));
      return p;
    };
    return {
      args: ['--file', w('f.json', file), '--roster', w('r.json', ctx.roster), '--known', w('k.json', ctx.known), '--topics', w('t.json', TOPICS), '--store', join(dir, 'store')],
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

/** Fix wave 3, Important 7: G4 on a small deep file. */
describe('runFaults on a deep file whose only roll call is its split known vote', () => {
  const onlyKnown = () => {
    const { file, ctx } = setup();
    const deep = structuredClone(file);
    deep.pass = 'deep';
    deep.items = deep.items.filter((i) => i.id === SPLIT_ID);
    return { deep, file, ctx };
  };
  it('plants there, counts a fault on a known vote as caught by any gate, and names the gates that caught it', () => {
    const { deep, file, ctx } = onlyKnown();
    const r = runFaults(deep, { ...ctx, companions: [file] }, TOPICS);
    expect(r.clean).toBe(true);
    expect(r.results.map((x) => [x.fault, x.caught, x.on_known])).toEqual([
      ['tally', true, true],
      ['off-roster', true, true],
      ['swap-known', true, true],
    ]);
    const off = r.results.find((x) => x.fault === 'off-roster')!;
    expect(off.caught_by).toBe('G1 roster check + G3 known comparison');
    expect(r.results.find((x) => x.fault === 'tally')!.caught_by).toBe('G1 tally check');
    // The swap is always on the known vote, and is never relaxed: only the tally and off-roster faults are.
    expect(r.results.map((x) => [x.fault, x.any_gate])).toEqual([
      ['tally', true],
      ['off-roster', true],
      ['swap-known', false],
    ]);
  });
  it('a fault on a known vote that no gate catches is still not caught', () => {
    const { deep, file, ctx } = onlyKnown();
    const r = runFaults(deep, { ...ctx, companions: [file] }, TOPICS, { skip: 'tally' });
    expect(r.results.find((x) => x.fault === 'tally')!.caught).toBe(false);
  });
  it('a fault on an item the known file does not name still needs its own check alone', () => {
    const { file, ctx } = setup();
    const r = runFaults(file, ctx, TOPICS);
    for (const x of r.results.filter((y) => y.fault !== 'swap-known')) {
      expect(x.on_known).toBe(false);
      expect(x.any_gate).toBe(false);
      expect(x.caught_by).toBe(x.fault === 'tally' ? 'G1 tally check' : 'G1 roster check');
    }
  });
});

describe('a deep file with no roll call', () => {
  it('hasRollCall is false, and the CLI says G4 is not applicable on it and exits 0', () => {
    const { file, ctx, store } = setup();
    const deep = structuredClone(file);
    deep.pass = 'deep';
    deep.items = deep.items.map((i) => ({ ...i, members: [], record_type: 'ACTION_ITEM_TALLY' as const, tally: 'carried' }));
    expect(hasRollCall(deep)).toBe(false);
    expect(hasRollCall(file)).toBe(true);
    const dir = mkdtempSync(join(tmpdir(), 'plant-'));
    for (const [rel, text] of Object.entries(store)) {
      mkdirSync(dirname(join(dir, 'store', rel)), { recursive: true });
      writeFileSync(join(dir, 'store', rel), text);
    }
    const w = (n: string, v: unknown) => {
      const p = join(dir, n);
      writeFileSync(p, JSON.stringify(v));
      return p;
    };
    const lines: string[] = [];
    const code = main(['--file', w('d.json', deep), '--with', w('f.json', file), '--roster', w('r.json', ctx.roster), '--known', w('k.json', ctx.known), '--topics', w('t.json', TOPICS), '--store', join(dir, 'store')], (x) => lines.push(x));
    expect(lines).toEqual(['G4 not applicable on deep: no roll call']);
    expect(code).toBe(0);
  });
});

