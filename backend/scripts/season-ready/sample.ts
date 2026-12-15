/**
 * The season page's seeded sample (spec 2026-12-12 §9.1): 20 seats and 20 checked summaries per topic.
 *
 * Method, stated on every topic page: the seed is written to `<out>/topics/<key>.sample-seed.txt` BEFORE the draw
 * (an existing seed file is kept, so a re-run draws the same set); the ids are ordered by the hex sha256 of
 * `seed + id` and the first 20 are taken; fewer than 20 ids means all of them. Anyone can repeat the draw from the
 * seed and the id list alone.
 */
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const SAMPLE_SIZE = 20;
export const METHOD = `ids ordered by sha256(seed + id), first ${SAMPLE_SIZE} taken (all of them when there are fewer); the seed was written before the draw`;

const key = (seed: string, id: string) => createHash('sha256').update(seed + id).digest('hex');

export function draw(seed: string, ids: readonly string[], n = SAMPLE_SIZE): string[] {
  return [...new Set(ids)]
    .map((id) => ({ id, h: key(seed, id) }))
    .sort((a, b) => (a.h < b.h ? -1 : a.h > b.h ? 1 : a.id.localeCompare(b.id)))
    .slice(0, n)
    .map((x) => x.id);
}

/** The seed in `path`, or a new random one written there first. Only the first line counts. */
export function ensureSeed(path: string): string {
  if (existsSync(path)) {
    const s = readFileSync(path, 'utf8').split('\n')[0].trim();
    if (s) return s;
  }
  const s = createHash('sha256').update(randomBytes(32)).update(new Date().toISOString()).digest('hex');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, s + '\n');
  return s;
}
