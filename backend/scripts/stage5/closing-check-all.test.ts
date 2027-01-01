import { describe, expect, it } from 'vitest';
import { exitFor, finishedTopics, skippedTopics } from './closing-check-all.js';

describe('closing-check-all', () => {
  it('reads the finished topics from the tracker, so a topic finished later is checked too', () => {
    expect(finishedTopics({ topics: { a: { done: 7 }, b: { done: 6 }, c: {}, d: { done: 7 } } })).toEqual(['a', 'd']);
    expect(() => finishedTopics({ topics: { b: { done: 6 } } })).toThrow(/no finished topic/);
    expect(() => finishedTopics({})).toThrow(/no finished topic/);
  });
  it('names every topic it passes over (same-sex-marriage was closed at stage 0, 2026-12-31)', () => {
    const p = { topics: { a: { done: 7 }, b: { done: 4 }, c: {} } };
    expect(skippedTopics(p, finishedTopics(p))).toEqual(['b (stage 4 of 7)', 'c (stage 0 of 7)']);
    expect(skippedTopics(p, ['a', 'b', 'c'])).toEqual([]);
  });
  it('a check that did not run is never a pass, and outranks a missing person', () => {
    const ran = "a: 10 on today's roster, 0 without a result";
    expect(exitFor([{ code: 0, out: ran }, { code: 0, out: ran }])).toBe(0);
    expect(exitFor([{ code: 0, out: ran }, { code: 1, out: ran }])).toBe(1);
    expect(exitFor([{ code: 1, out: ran }, { code: 2, out: 'boom' }])).toBe(2);
    expect(exitFor([{ code: 1, out: 'Error: cannot reach the database' }])).toBe(2); // a crash also exits 1
    expect(exitFor([{ code: null, out: ran }])).toBe(2);
    expect(exitFor([])).toBe(2);
  });
});
