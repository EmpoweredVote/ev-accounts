import { describe, it, expect, vi } from 'vitest';
import { mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixture } from './fixture.js';
import { parseCodebook } from './codebook.js';
import type { InventoryFile, InventoryItem } from './schema.js';
import {
  PreregSchema,
  preregHash,
  rng,
  drawSecondReader,
  drawHidden,
  drawPass2Records,
  preregShapeProblem,
  drawShapeProblem,
  pickHandReadMeetings,
  handReadDraw,
  pass1Worklist,
  pass2Worklist,
  recordedHash,
  runDraw,
  runWorklist2,
  runPrereg,
  type Prereg,
} from './sample.js';

function prereg(over: Record<string, unknown> = {}): Prereg {
  return PreregSchema.parse({
    city_scope: 'place:1800001',
    codebook_version: 'v1',
    seed: 'seed-one',
    quotas: { on_topic: 40, none_own_vote: 40, consent: 20, pass2_records: 60 },
    hidden_sample: 30,
    marks: { none_kept: 0.95, same_topic: 0.9, same_kind: 0.9, hidden_max_on_topic: 1, small_stratum: 20, pattern_min: 5 },
    hand_read: 'one seeded, plus the meeting with the most No votes (ties: earliest)',
    excluded_ids: [],
    ...over,
  });
}

function item(n: number, over: Partial<InventoryItem>): InventoryItem {
  const base = fixture().items[0];
  const day = String((n % 20) + 1).padStart(2, '0');
  return {
    ...base,
    id: `place:1800001:2026-06-${day}:I${n}`,
    date: `2026-06-${day}`,
    item_no: `I${n}`,
    title: `Item ${n}`,
    ...over,
  };
}

/** 200 items: 60 on-topic named, 60 none named, 40 none tally, 40 consent (half on-topic keyed). */
function synth(): InventoryFile {
  const f = fixture();
  const items: InventoryItem[] = [];
  let n = 0;
  for (let i = 0; i < 60; i++) items.push(item(n++, { topic_key: 'residential-zoning', record_type: 'ACTION_ITEM_NAMED', status: 'record' }));
  for (let i = 0; i < 60; i++) items.push(item(n++, { topic_key: 'none', record_type: 'ACTION_ITEM_NAMED' }));
  for (let i = 0; i < 40; i++) items.push(item(n++, { topic_key: 'none', record_type: 'ACTION_ITEM_TALLY' }));
  for (let i = 0; i < 40; i++) items.push(item(n++, { topic_key: i % 2 ? 'none' : 'taxes', record_type: 'CONSENT' }));
  f.items = items;
  return f;
}

const byId = (f: InventoryFile) => new Map(f.items.map((i) => [i.id, i]));

describe('PreregSchema', () => {
  it('parses the registered marks', () => {
    expect(prereg().marks.none_kept).toBe(0.95);
  });
  it('rejects a prereg with none_kept 0.9', () => {
    expect(() => prereg({ marks: { none_kept: 0.9, same_topic: 0.9, same_kind: 0.9, hidden_max_on_topic: 1, small_stratum: 20, pattern_min: 5 } })).toThrow();
  });
  it('rejects other quotas and a changed hand_read sentence', () => {
    expect(() => prereg({ quotas: { on_topic: 41, none_own_vote: 40, consent: 20, pass2_records: 60 } })).toThrow();
    expect(() => prereg({ quotas: { on_topic: 40, none_own_vote: 40, consent: 20, pass2_records: 28 } })).toThrow();
    expect(() => prereg({ hand_read: 'two seeded' })).toThrow();
  });
});

describe('preregHash and rng', () => {
  it('hashes exact bytes as SHA-256 hex', () => {
    expect(preregHash('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(preregHash('abc ')).not.toBe(preregHash('abc'));
  });
  it('rng is deterministic, in [0,1), and seed-sensitive', () => {
    const a = rng('x');
    const b = rng('x');
    const seqA = Array.from({ length: 5 }, () => a());
    expect(seqA).toEqual(Array.from({ length: 5 }, () => b()));
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
    const c = rng('y');
    expect(Array.from({ length: 5 }, () => c())).not.toEqual(seqA);
  });
});

describe('drawSecondReader', () => {
  it('same seed gives the same draw; a different seed differs', () => {
    const f = synth();
    const d1 = drawSecondReader(f, null, prereg());
    expect(drawSecondReader(f, null, prereg())).toEqual(d1);
    expect(drawSecondReader(f, null, prereg({ seed: 'seed-two' }))).not.toEqual(d1);
  });
  it('respects quotas and keeps the strata disjoint and correctly typed', () => {
    const f = synth();
    const d = drawSecondReader(f, null, prereg());
    console.log(`strata drawn: on_topic ${d.on_topic.length}, none_own_vote ${d.none_own_vote.length}, consent ${d.consent.length}`);
    expect(d.on_topic).toHaveLength(40);
    expect(d.none_own_vote).toHaveLength(40);
    expect(d.consent).toHaveLength(20);
    const m = byId(f);
    for (const id of d.on_topic) {
      expect(m.get(id)!.topic_key).not.toBe('none');
      expect(m.get(id)!.record_type).not.toBe('CONSENT');
    }
    for (const id of d.none_own_vote) {
      expect(m.get(id)!.topic_key).toBe('none');
      expect(['ACTION_ITEM_NAMED', 'ACTION_ITEM_TALLY']).toContain(m.get(id)!.record_type);
    }
    for (const id of d.consent) expect(m.get(id)!.record_type).toBe('CONSENT');
    const all = [...d.on_topic, ...d.none_own_vote, ...d.consent];
    expect(new Set(all).size).toBe(all.length);
  });
  it('returns a small on-topic stratum whole (12 items)', () => {
    const f = synth();
    f.items = [...f.items.filter((i) => i.topic_key === 'none' || i.record_type === 'CONSENT'), ...f.items.filter((i) => i.topic_key !== 'none' && i.record_type !== 'CONSENT').slice(0, 12)];
    const d = drawSecondReader(f, null, prereg());
    expect(d.on_topic).toHaveLength(12);
  });
  it('returns [] for an empty consent stratum', () => {
    const f = synth();
    f.items = f.items.filter((i) => i.record_type !== 'CONSENT');
    expect(drawSecondReader(f, null, prereg()).consent).toEqual([]);
  });
  it('never draws an excluded id', () => {
    const f = synth();
    const base = drawSecondReader(f, null, prereg());
    const excluded = [...base.on_topic, ...base.none_own_vote, ...base.consent];
    const d = drawSecondReader(f, null, prereg({ excluded_ids: excluded }));
    for (const id of [...d.on_topic, ...d.none_own_vote, ...d.consent]) expect(excluded).not.toContain(id);
    expect(d.on_topic).toHaveLength(20); // 60 in the stratum, 40 excluded
  });
  it('takes on-topic items from full and deep, deduplicated by id; other strata from full only', () => {
    const full = synth();
    const deep = { ...synth(), pass: 'deep' as const };
    const extra = item(900, { topic_key: 'taxes', record_type: 'ACTION_ITEM_NAMED' });
    const noneExtra = item(901, { topic_key: 'none', record_type: 'ACTION_ITEM_NAMED' });
    deep.items = [...deep.items.slice(0, 5), extra, noneExtra];
    full.items = full.items.filter((i) => i.topic_key === 'none' || i.record_type === 'CONSENT');
    const d = drawSecondReader(full, deep, prereg());
    expect(d.on_topic).toContain(extra.id);
    expect(new Set(d.on_topic).size).toBe(d.on_topic.length);
    expect([...d.none_own_vote, ...d.consent]).not.toContain(noneExtra.id);
  });
});

describe('drawPass2Records (owner decision 2026-11-25: pass 2 reads 60 on-topic records)', () => {
  /** synth()'s 60 on-topic records, plus a deep file holding 15 more on-topic records, 5 on-topic leads and 3 copies of full's records. */
  function bigCity(): { full: InventoryFile; deep: InventoryFile } {
    const full = synth();
    const deep = { ...synth(), pass: 'deep' as const };
    deep.items = [
      ...full.items.slice(0, 3),
      ...Array.from({ length: 15 }, (_, i) => item(500 + i, { topic_key: 'taxes', record_type: 'ACTION_ITEM_TALLY', status: 'record' })),
      ...Array.from({ length: 5 }, (_, i) => item(600 + i, { topic_key: 'taxes', record_type: 'ACTION_ITEM_NAMED', status: 'lead' })),
    ];
    return { full, deep };
  }
  it('draws exactly 60 on-topic records from full and deep, deterministic for the seed', () => {
    const { full, deep } = bigCity();
    const d = drawPass2Records(full, deep, prereg());
    expect(d).toHaveLength(60);
    expect(new Set(d).size).toBe(60);
    const all = new Map([...deep.items, ...full.items].map((i) => [i.id, i]));
    for (const id of d) {
      expect(all.get(id)!.status).toBe('record');
      expect(all.get(id)!.topic_key).not.toBe('none');
    }
    expect(d.some((id) => /:I5\d\d$/.test(id))).toBe(true); // a deep-only record can be drawn
    expect(drawPass2Records(full, deep, prereg())).toEqual(d);
    expect(drawPass2Records(full, deep, prereg({ seed: 'seed-two' }))).not.toEqual(d);
  });
  it('is drawn independently of the pass-1 on-topic stratum (its own sub-seed)', () => {
    const { full, deep } = bigCity();
    const d = drawPass2Records(full, deep, prereg());
    const p1 = drawSecondReader(full, deep, prereg()).on_topic;
    expect(d.slice(0, 40)).not.toEqual(p1);
  });
  it('takes all of them when there are fewer than 60', () => {
    const f = synth();
    f.items = f.items.filter((i) => i.topic_key === 'none' || i.status !== 'record' || Number(i.item_no.slice(1)) < 25);
    const want = f.items.filter((i) => i.topic_key !== 'none' && i.status === 'record').map((i) => i.id).sort();
    expect(want).toHaveLength(25);
    expect([...drawPass2Records(f, null, prereg())].sort()).toEqual(want);
  });
  it('never draws a worked-case id', () => {
    const { full, deep } = bigCity();
    const base = drawPass2Records(full, deep, prereg());
    const excluded = base.slice(0, 10);
    const d = drawPass2Records(full, deep, prereg({ excluded_ids: excluded }));
    expect(d).toHaveLength(60); // 75 records, 10 excluded, 65 left
    for (const id of d) expect(excluded).not.toContain(id);
  });
});

describe('old-shape files (no pass2_records) are named, not crashed on', () => {
  const old = () => ({ ...prereg(), quotas: { on_topic: 40, none_own_vote: 40, consent: 20 } });
  it('preregShapeProblem names the missing quota; a current prereg has none', () => {
    expect(preregShapeProblem(old())).toMatch(/quotas\.pass2_records is missing.*pre-register again/);
    expect(preregShapeProblem(prereg())).toBeNull();
  });
  it('drawShapeProblem names the missing draw; a current draw has none', () => {
    expect(drawShapeProblem({ prereg_sha256: 'x', second_reader: {}, hidden: [], hand_read: {} })).toMatch(/pass2_records is missing.*draw again/);
    expect(drawShapeProblem({ prereg_sha256: 'x', pass2_records: [] })).toBeNull();
  });
  it('runDraw refuses an old-shape prereg with that message (exit 1), and worklist2 an old-shape draw', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sample-old-'));
    const text = JSON.stringify(old(), null, 2) + '\n';
    writeFileSync(join(dir, 'prereg.json'), text);
    writeFileSync(join(dir, 'prereg.sha256'), preregHash(text) + '\n');
    writeFileSync(join(dir, 'full.json'), JSON.stringify(synth()));
    const errs: string[] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((x: unknown) => { errs.push(String(x)); });
    try {
      expect(runDraw({ prereg: join(dir, 'prereg.json'), preregSha: join(dir, 'prereg.sha256'), full: join(dir, 'full.json'), out: join(dir, 'out') })).toBe(1);
      const f = synth();
      const p = prereg();
      writeFileSync(join(dir, 'draw.json'), JSON.stringify({ prereg_sha256: 'f'.repeat(64), second_reader: drawSecondReader(f, null, p), hidden: drawHidden(f, p), hand_read: pickHandReadMeetings(f, p) }));
      writeFileSync(join(dir, 'hidden.json'), JSON.stringify({ results: [] }));
      expect(runWorklist2({ draw: join(dir, 'draw.json'), full: join(dir, 'full.json'), hidden: join(dir, 'hidden.json'), out: join(dir, 'out') })).toBe(1);
    } finally {
      spy.mockRestore();
    }
    expect(errs[0]).toMatch(/quotas\.pass2_records is missing/);
    expect(errs[1]).toMatch(/pass2_records is missing/);
  });
});

describe('drawHidden', () => {
  it('draws 30 none own-vote ids, reproducibly, with its own seed', () => {
    const f = synth();
    const h = drawHidden(f, prereg());
    expect(h).toHaveLength(30);
    expect(drawHidden(f, prereg())).toEqual(h);
    const m = byId(f);
    for (const id of h) expect(m.get(id)!.topic_key).toBe('none');
    expect(drawHidden(f, prereg({ seed: 'seed-two' }))).not.toEqual(h);
  });
  it('never draws an excluded id', () => {
    const f = synth();
    const h = drawHidden(f, prereg());
    const h2 = drawHidden(f, prereg({ excluded_ids: h }));
    for (const id of h2) expect(h).not.toContain(id);
  });
});

describe('pickHandReadMeetings', () => {
  function meetings(): InventoryFile {
    const f = fixture();
    const mk = (date: string, no: number, k: number) =>
      item(k, {
        date,
        id: `place:1800001:${date}:M${k}`,
        members: Array.from({ length: no }, (_, i) => ({ name: `M${i}`, vote: 'no' as const })),
      });
    f.items = [mk('2026-03-01', 2, 1), mk('2026-02-01', 2, 2), mk('2026-04-01', 1, 3), mk('2026-05-01', 0, 4), mk('2026-02-01', 0, 5)];
    return f;
  }
  it('most_no tie goes to the earliest date, and seeded is a different date', () => {
    const r = pickHandReadMeetings(meetings(), prereg());
    expect(r.most_no).toBe('2026-02-01');
    expect(r.seeded).not.toBe('2026-02-01');
    expect(['2026-03-01', '2026-04-01', '2026-05-01']).toContain(r.seeded);
    expect(pickHandReadMeetings(meetings(), prereg())).toEqual(r);
  });
  it('sums No votes across a date, not per item', () => {
    const f = meetings();
    f.items = f.items.filter((i) => i.id.endsWith(':M1') || i.id.endsWith(':M2') || i.id.endsWith(':M3') || i.id.endsWith(':M5'));
    f.items.push(item(7, { date: '2026-04-01', id: 'place:1800001:2026-04-01:M7', members: [{ name: 'A', vote: 'no' }, { name: 'B', vote: 'no' }] }));
    expect(pickHandReadMeetings(f, prereg()).most_no).toBe('2026-04-01');
  });
  it('with one date returns it as most_no and throws for the seeded pick', () => {
    const f = fixture();
    expect(() => pickHandReadMeetings(f, prereg())).toThrow(/need at least two meeting dates/);
  });

  /** One date with the No votes, one date holding an own-vote item, and eight dates holding only OTHER items. */
  function mostlyNoVotes(): InventoryFile {
    const f = fixture();
    const other = (date: string, k: number) =>
      item(k, { date, id: `place:1800001:${date}:O${k}`, record_type: 'OTHER', members: [], tally: null, split: null });
    f.items = [
      item(1, { date: '2026-01-05', id: 'place:1800001:2026-01-05:V1', members: [{ name: 'A', vote: 'no' }, { name: 'B', vote: 'yes' }] }),
      item(2, { date: '2026-01-12', id: 'place:1800001:2026-01-12:V2', record_type: 'ACTION_ITEM_TALLY', members: [], tally: '5-0', split: false }),
      ...Array.from({ length: 8 }, (_, i) => other(`2026-02-${String(i + 1).padStart(2, '0')}`, 10 + i)),
    ];
    return f;
  }
  it('draws the seeded meeting only from dates holding an item with its own vote (Gap 1)', () => {
    const f = mostlyNoVotes();
    for (let s = 0; s < 40; s++) {
      const r = pickHandReadMeetings(f, prereg({ seed: `seed-${s}` }));
      expect(r.most_no).toBe('2026-01-05');
      expect(r.seeded).toBe('2026-01-12');
    }
  });
  it('keeps the earlier pick whenever that pick already held an own vote, so a valid draw does not move', () => {
    // Every date holds an own-vote item: the pick equals the earlier rule (first of the seeded shuffle of all other dates).
    const earlier = (others: string[], seed: string) => {
      const a = [...others];
      const order = rng(`${seed}:hand_read`);
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(order() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a[0];
    };
    for (let s = 0; s < 20; s++) {
      const p = prereg({ seed: `seed-${s}` });
      const d = handReadDraw(meetings(), p);
      expect(d.fallback).toBe(false);
      expect(d.pick.seeded).toBe(earlier(['2026-03-01', '2026-04-01', '2026-05-01'], p.seed));
      expect(pickHandReadMeetings(meetings(), p)).toEqual(d.pick);
    }
  });
  it('falls back to any other date, and says so, when no other date holds an own vote', () => {
    const f = mostlyNoVotes();
    f.items = f.items.filter((it) => !it.id.endsWith(':V2'));
    const d = handReadDraw(f, prereg());
    expect(d.fallback).toBe(true);
    expect(d.pick.most_no).toBe('2026-01-05');
    expect(d.pick.seeded.startsWith('2026-02-')).toBe(true);
    expect(pickHandReadMeetings(f, prereg())).toEqual(d.pick);
    expect(pickHandReadMeetings(f, prereg())).toEqual(d.pick);
  });
  it('the draw output says whether the seeded meeting fell back', () => {
    const run = (f: InventoryFile): string => {
      const dir = mkdtempSync(join(tmpdir(), 'sample-hr-'));
      const text = JSON.stringify(prereg(), null, 2) + '\n';
      writeFileSync(join(dir, 'prereg.json'), text);
      writeFileSync(join(dir, 'prereg.sha256'), preregHash(text) + '\n');
      writeFileSync(join(dir, 'full.json'), JSON.stringify(f));
      const log = vi.spyOn(console, 'log').mockImplementation(() => {});
      try {
        expect(runDraw({ prereg: join(dir, 'prereg.json'), preregSha: join(dir, 'prereg.sha256'), full: join(dir, 'full.json'), out: join(dir, 'out') })).toBe(0);
        return log.mock.calls.map((c) => String(c[0])).join('\n');
      } finally {
        log.mockRestore();
      }
    };
    expect(run(mostlyNoVotes())).toMatch(/hand-read: most No 2026-01-05; seeded 2026-01-12 \(drawn from the meetings that hold an item with its own vote\)/);
    expect(run(mostlyNoVotes())).toMatch(/pass 2: \d+ on-topic records drawn \(quota 60\)/);
    const none = mostlyNoVotes();
    none.items = none.items.filter((it) => !it.id.endsWith(':V2'));
    expect(run(none)).toMatch(/FALLBACK: no meeting other than the most-No one holds an item with its own vote/);
  });
});

describe('worklists', () => {
  const noLeak = ['topic_key', 'subject', 'item_kind', 'status', 'notes', 'record_type'];
  it('pass 1 rows carry exactly id, date, title, summary', () => {
    const items = [item(1, { summary: 'S one' }), item(2, {}), item(3, { topic_key: 'none' })];
    const rows = pass1Worklist(items, rng('w'));
    expect(rows).toHaveLength(3);
    for (const r of rows) {
      expect(Object.keys(r)).toEqual(['id', 'date', 'title', 'summary']);
      for (const k of noLeak) expect(Object.keys(r)).not.toContain(k);
    }
    expect(rows.find((r) => r.id === items[1].id)!.summary).toBe('');
    expect(rows.find((r) => r.id === items[0].id)!.summary).toBe('S one');
  });
  it('pass 2 rows carry exactly id, date, title, text_store_path; missing text is reported', () => {
    const items = [item(1, { text_store_path: 'a/1.txt' }), item(2, { text_store_path: 'a/2.txt' }), item(3, { text_store_path: undefined })];
    const { rows, missing_text } = pass2Worklist(items, rng('w'));
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(Object.keys(r)).toEqual(['id', 'date', 'title', 'text_store_path']);
    expect(missing_text).toEqual([items[2].id]);
  });
  it('shuffles reproducibly with the same order function seed, and does not mutate the input', () => {
    const items = Array.from({ length: 30 }, (_, i) => item(i, { summary: 'x' }));
    const copy = items.map((i) => i.id);
    const a = pass1Worklist(items, rng('w')).map((r) => r.id);
    expect(pass1Worklist(items, rng('w')).map((r) => r.id)).toEqual(a);
    expect(a).not.toEqual(copy);
    expect(items.map((i) => i.id)).toEqual(copy);
  });
});

describe('runDraw', () => {
  function setup(opts: { shaFile?: string | null } = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'sample-'));
    const p = prereg();
    const preregText = JSON.stringify(p, null, 2) + '\n';
    const preregPath = join(dir, 'prereg.json');
    writeFileSync(preregPath, preregText);
    const shaPath = join(dir, 'prereg.sha256');
    if (opts.shaFile !== null) writeFileSync(shaPath, (opts.shaFile ?? preregHash(preregText)) + '\n');
    const fullPath = join(dir, 'full.json');
    writeFileSync(fullPath, JSON.stringify(synth()));
    const out = join(dir, 'out');
    return { dir, preregPath, shaPath, fullPath, out };
  }
  it('writes draw.json and both worklists when the hash matches', () => {
    const s = setup();
    const code = runDraw({ prereg: s.preregPath, preregSha: s.shaPath, full: s.fullPath, out: s.out });
    expect(code).toBe(0);
    const draw = JSON.parse(readFileSync(join(s.out, 'draw.json'), 'utf8'));
    expect(draw.prereg_sha256).toBe(readFileSync(s.shaPath, 'utf8').trim());
    expect(draw.second_reader.on_topic).toHaveLength(40);
    expect(draw.hidden).toHaveLength(30);
    expect(Object.keys(draw.hand_read)).toEqual(['seeded', 'most_no']);
    expect(draw.pass2_records).toHaveLength(60);
    const p1 = JSON.parse(readFileSync(join(s.out, 'pass1-worklist.json'), 'utf8'));
    expect(p1).toHaveLength(100);
    // The draw writes no pass-2 worklist: the hidden texts are read after the draw (worklist2 builds it).
    expect(existsSync(join(s.out, 'pass2-worklist.json'))).toBe(false);
    // re-running gives byte-identical output
    const first = readFileSync(join(s.out, 'draw.json'), 'utf8');
    runDraw({ prereg: s.preregPath, preregSha: s.shaPath, full: s.fullPath, out: s.out });
    expect(readFileSync(join(s.out, 'draw.json'), 'utf8')).toBe(first);
  });
  it('accepts the hash file exactly as `shasum -a 256` writes it (<hash>  <path>)', () => {
    const s = setup();
    writeFileSync(s.shaPath, execFileSync('shasum', ['-a', '256', s.preregPath], { encoding: 'utf8' }));
    expect(readFileSync(s.shaPath, 'utf8')).toMatch(/^[0-9a-f]{64} {2}\//);
    expect(runDraw({ prereg: s.preregPath, preregSha: s.shaPath, full: s.fullPath, out: s.out })).toBe(0);
  });
  it('refuses with exit 1 on a hash mismatch and writes nothing', () => {
    const s = setup({ shaFile: 'deadbeef' });
    expect(runDraw({ prereg: s.preregPath, preregSha: s.shaPath, full: s.fullPath, out: s.out })).toBe(1);
    expect(existsSync(join(s.out, 'draw.json'))).toBe(false);
  });
  it('refuses with exit 1 when the hash file is missing', () => {
    const s = setup({ shaFile: null });
    expect(runDraw({ prereg: s.preregPath, preregSha: s.shaPath, full: s.fullPath, out: s.out })).toBe(1);
    expect(existsSync(join(s.out, 'draw.json'))).toBe(false);
  });
});

describe('recordedHash (shared with trust.ts)', () => {
  it('reads the first word of a hash file, bare or as shasum writes it', () => {
    const h = 'a'.repeat(64);
    expect(recordedHash(`${h}\n`)).toBe(h);
    expect(recordedHash(`${h}  /abs/city/prereg.json\n`)).toBe(h);
    expect(recordedHash('')).toBe('');
  });
});

describe('runWorklist2 (pass 2, built after hidden.json exists)', () => {
  function setup() {
    const dir = mkdtempSync(join(tmpdir(), 'wl2-'));
    const f = synth();
    for (const it of f.items) if (it.status === 'record') it.text_store_path = `items/${it.item_no}.txt`;
    const p = prereg();
    const draw = { prereg_sha256: 'f'.repeat(64), second_reader: drawSecondReader(f, null, p), pass2_records: drawPass2Records(f, null, p), hidden: drawHidden(f, p), hand_read: pickHandReadMeetings(f, p) };
    const w = (n: string, v: unknown) => {
      writeFileSync(join(dir, n), JSON.stringify(v));
      return join(dir, n);
    };
    const hidden = { results: draw.hidden.map((id) => ({ item_id: id, store_path: `hidden/${id.split(':').pop()}.txt`, on_topic: false, topic_key: 'none' })) };
    return { dir, f, draw, hidden, w, out: join(dir, 'draw') };
  }
  it('writes a plain array of on-topic records and the hidden items, with the hidden items\' store paths', () => {
    const s = setup();
    const code = runWorklist2({ draw: s.w('draw.json', s.draw), full: s.w('full.json', s.f), hidden: s.w('hidden.json', s.hidden), out: s.out });
    expect(code).toBe(0);
    const rows = JSON.parse(readFileSync(join(s.out, 'pass2-worklist.json'), 'utf8'));
    expect(Array.isArray(rows)).toBe(true);
    expect(rows).toHaveLength(60 + 30);
    for (const id of s.draw.pass2_records) expect(rows.some((r: { id: string }) => r.id === id)).toBe(true);
    for (const r of rows) expect(Object.keys(r)).toEqual(['id', 'date', 'title', 'text_store_path']);
    for (const id of s.draw.hidden) expect(rows.find((r: { id: string }) => r.id === id).text_store_path).toBe(`hidden/${id.split(':').pop()}.txt`);
    expect(JSON.parse(readFileSync(join(s.out, 'pass2-missing-text.json'), 'utf8'))).toEqual([]);
  });
  it('exits 1 naming the ids when any item has no saved text, and writes no worklist', () => {
    const s = setup();
    s.hidden.results[0].store_path = '';
    const missing = s.hidden.results[0].item_id;
    const errs: string[] = [];
    const orig = console.error;
    console.error = (x: string) => errs.push(x);
    let code: number;
    try {
      code = runWorklist2({ draw: s.w('draw.json', s.draw), full: s.w('full.json', s.f), hidden: s.w('hidden.json', s.hidden), out: s.out });
    } finally {
      console.error = orig;
    }
    expect(code).toBe(1);
    expect(errs.join('\n')).toContain(missing);
    expect(existsSync(join(s.out, 'pass2-worklist.json'))).toBe(false);
    expect(JSON.parse(readFileSync(join(s.out, 'pass2-missing-text.json'), 'utf8'))).toEqual([missing]);
  });
  it('exits 1 when hidden.json does not list the drawn hidden ids', () => {
    const s = setup();
    s.hidden.results.pop();
    const orig = console.error;
    console.error = () => {};
    try {
      expect(runWorklist2({ draw: s.w('draw.json', s.draw), full: s.w('full.json', s.f), hidden: s.w('hidden.json', s.hidden), out: s.out })).toBe(1);
    } finally {
      console.error = orig;
    }
  });
});

describe('prereg: write prereg.json and prereg.sha256 from the constants and the codebook (fix wave 2)', () => {
  const CODEBOOK = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/codebook/local-inventory-tagging.md');
  it('fills every fixed mark, reads the version and worked-case ids from the codebook, and hashes it', () => {
    const out = mkdtempSync(join(tmpdir(), 'prereg-'));
    expect(runPrereg({ city: 'place:1800001', seed: 'fresh-seed-1', codebook: CODEBOOK, out })).toBe(0);
    const text = readFileSync(join(out, 'prereg.json'), 'utf8');
    const p = PreregSchema.parse(JSON.parse(text));
    const cb = parseCodebook(readFileSync(CODEBOOK, 'utf8'));
    expect(p).toMatchObject({ city_scope: 'place:1800001', seed: 'fresh-seed-1', codebook_version: cb.version, hidden_sample: 30 });
    expect(p.excluded_ids).toEqual(cb.workedIds);
    const sha = readFileSync(join(out, 'prereg.sha256'), 'utf8');
    expect(recordedHash(sha)).toBe(preregHash(text));
    expect(sha).toMatch(/^[0-9a-f]{64} {2}\/.*prereg\.json\n$/);
  });
  it('refuses to overwrite a prereg.json (an old one goes to prereg-runs/), and refuses a bad scope or seed', () => {
    const out = mkdtempSync(join(tmpdir(), 'prereg-'));
    expect(runPrereg({ city: 'place:1800001', seed: 's', codebook: CODEBOOK, out })).toBe(0);
    expect(runPrereg({ city: 'place:1800001', seed: 's2', codebook: CODEBOOK, out })).toBe(1);
    expect(runPrereg({ city: 'Testville', seed: 's', codebook: CODEBOOK, out: mkdtempSync(join(tmpdir(), 'prereg-')) })).toBe(2);
    expect(runPrereg({ city: 'place:1800001', seed: ' ', codebook: CODEBOOK, out: mkdtempSync(join(tmpdir(), 'prereg-')) })).toBe(2);
  });
  it('a codebook without a version line is refused, naming it', () => {
    const dir = mkdtempSync(join(tmpdir(), 'prereg-'));
    writeFileSync(join(dir, 'cb.md'), '# not a codebook\n');
    expect(runPrereg({ city: 'place:1800001', seed: 's', codebook: join(dir, 'cb.md'), out: dir })).toBe(2);
  });
});
