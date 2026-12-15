/** season:ready, the seeded draw: order ids by sha256(seed + id), take the first 20 (spec §9.1). */
import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { draw, ensureSeed, SAMPLE_SIZE } from './sample.js';
import { tempRoot } from './testkit.js';

const ids = Array.from({ length: 60 }, (_, i) => `id-${i}`);

describe('seeded sample', () => {
  it('same seed, same 20, whatever the order of the ids', () => {
    const a = draw('seed-1', ids);
    const b = draw('seed-1', [...ids].reverse());
    expect(a).toHaveLength(SAMPLE_SIZE);
    expect(SAMPLE_SIZE).toBe(20);
    expect(b).toEqual(a);
  });

  it('different seed, different set', () => {
    expect(new Set(draw('seed-2', ids))).not.toEqual(new Set(draw('seed-1', ids)));
  });

  it('fewer than 20: all of them', () => {
    expect(new Set(draw('seed-1', ids.slice(0, 7)))).toEqual(new Set(ids.slice(0, 7)));
  });

  it('is the order of sha256(seed + id), repeatable from the seed alone', () => {
    const h = (id: string) => createHash('sha256').update('seed-1' + id).digest('hex');
    const want = [...ids].sort((x, y) => h(x).localeCompare(h(y))).slice(0, 20);
    expect(draw('seed-1', ids)).toEqual(want);
  });

  it('writes the seed before drawing and keeps it on a re-run', () => {
    const r = tempRoot();
    const p = join(r.out, 'topics', 'aa.sample-seed.txt');
    expect(existsSync(p)).toBe(false);
    const s = ensureSeed(p);
    expect(readFileSync(p, 'utf8').trim()).toBe(s);
    expect(s).toMatch(/^[0-9a-f]{64}$/);
    expect(ensureSeed(p)).toBe(s);
  });
});
