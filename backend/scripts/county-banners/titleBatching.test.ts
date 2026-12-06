/**
 * Batching the `titles=` list by URL LENGTH, not just by count.
 *
 * 🔴 THE BUG THIS PINS. attachCoordinates batched at the MediaWiki API's 50-title cap, which is
 * real — but the request is a GET, so the server's ~8 KB URL cap binds first whenever the titles
 * are long, and nothing counted bytes. Measured against Commons itself on 2026-12-01 with real
 * swept titles:
 *
 *     50 LONGEST  titles -> URL 14,865 chars -> HTTP 414 URI Too Long
 *     50 shortest titles -> URL  1,234 chars -> HTTP 200
 *
 * 🔴 AND THE FAILURE WAS INVISIBLE AS A BUG. A 414 is not retryable, but the client retried it
 * four times and then threw, failing the WHOLE county. Allen County (128 files) and Posey County
 * (307) therefore died at exactly the same file count on every run — across four sweeps of
 * Indiana neither ever completed, which reads like a hang rather than a deterministic rejection.
 *
 * ⚠ National, not an Indiana quirk: any county whose photographs have long filenames hits it, and
 * the symptom is a county quietly absent from the state's candidates.
 */
import { describe, it, expect } from 'vitest';
import { batchTitles } from './locate.js';
import type { CandidateFile } from './types.js';

const file = (title: string): CandidateFile => ({
  title, url: 'u', width: 3000, height: 2000, licence: 'CC BY 4.0', author: 'A', date: null,
  sourceCategory: 'c', lat: null, lon: null,
});

/** The encoded length of the `titles=` value a batch would produce — what the server sees. */
const encodedLen = (batch: CandidateFile[]) => encodeURIComponent(batch.map((f) => f.title).join('|')).length;

describe('batchTitles', () => {
  it('keeps the MediaWiki 50-title cap for ordinary short titles', () => {
    const files = Array.from({ length: 120 }, (_, i) => file(`File:A${i}.jpg`));
    const batches = batchTitles(files);
    expect(batches.every((b) => b.length <= 50)).toBe(true);
    expect(batches.flat()).toHaveLength(120);
    // Short titles must NOT be split more than the 50-cap requires — a length rule that also
    // shrank ordinary batches would triple the request count for every county in the country.
    expect(batches).toHaveLength(3);
  });

  it('splits on LENGTH before the 50-title cap when titles are long', () => {
    // 244 characters is the longest real title measured in the Indiana sweep.
    const long = 'File:' + 'Wabash and Erie Canal aqueduct over the river near '.repeat(4) + '.jpg';
    const files = Array.from({ length: 50 }, (_, i) => file(long.replace('.jpg', `${i}.jpg`)));
    const batches = batchTitles(files);

    // The old code made ONE batch of 50 here, and that batch is what Commons answered 414 to.
    expect(batches.length).toBeGreaterThan(1);
    for (const b of batches) expect(encodedLen(b)).toBeLessThanOrEqual(5000);
    expect(batches.flat()).toHaveLength(50);
  });

  it('never loses or duplicates a file', () => {
    const files = Array.from({ length: 137 }, (_, i) => file(`File:${'x'.repeat(i % 200)}-${i}.jpg`));
    const flat = batchTitles(files).flat().map((f) => f.title);
    expect(flat).toHaveLength(137);
    expect(new Set(flat).size).toBe(137);
    expect(flat).toEqual(files.map((f) => f.title));   // order preserved
  });

  it('still emits a batch for a single title longer than the whole budget', () => {
    // Degenerate input must not produce an empty batch set and silently drop the file.
    const huge = file('File:' + 'y'.repeat(9000) + '.jpg');
    const batches = batchTitles([huge]);
    expect(batches).toHaveLength(1);
    expect(batches[0]).toHaveLength(1);
  });
});
