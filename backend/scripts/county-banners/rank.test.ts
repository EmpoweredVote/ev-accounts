import { describe, it, expect } from 'vitest';
import { rankCandidates, selectSpread, spreadKmFor, PAGE_SIZE } from './rank.js';
import type { CandidateFile } from './types.js';

const c = (title: string, width: number, height: number): CandidateFile => ({
  title, url: 'u', width, height, licence: 'CC BY 4.0', author: 'A', date: null,
  sourceCategory: 'c', lat: null, lon: null,
});

describe('rankCandidates', () => {
  it('prefers a source with vertical slack over one already at the asset ratio', () => {
    // 3.148:1 has NO slack; the operator could set neither crop lever on it.
    const flat = c('flat.jpg', 3148, 1000);
    const tall = c('tall.jpg', 3000, 2000);
    expect(rankCandidates([flat, tall])[0].title).toBe('tall.jpg');
  });

  it('prefers a larger source at equal shape', () => {
    expect(rankCandidates([c('small.jpg', 1800, 1200), c('big.jpg', 3000, 2000)])[0].title).toBe('big.jpg');
  });

  it('is a total order with no ties, so the ranking is reproducible', () => {
    const items = [c('b.jpg', 2000, 1200), c('a.jpg', 2000, 1200), c('c.jpg', 2000, 1200)];
    expect(rankCandidates(items).map((x) => x.title)).toEqual(rankCandidates([...items].reverse()).map((x) => x.title));
  });

  it('does not rank by category name', () => {
    const a = { ...c('a.jpg', 2000, 1200), sourceCategory: 'Category:Zebra' };
    const b = { ...c('b.jpg', 2000, 1200), sourceCategory: 'Category:Aardvark' };
    expect(rankCandidates([a, b]).map((x) => x.title)).toEqual(['a.jpg', 'b.jpg']);
  });

  it('does not mutate its input', () => {
    const items = [c('b.jpg', 1800, 1200), c('a.jpg', 3000, 2000)];
    rankCandidates(items);
    expect(items.map((x) => x.title)).toEqual(['b.jpg', 'a.jpg']);
  });

  it('shows five at a time', () => { expect(PAGE_SIZE).toBe(5); });
});

describe('rankCandidates — slack is a threshold, not a prize', () => {
  it('prefers an ordinary landscape over an ordinary portrait', () => {
    // Slack rises monotonically with tallness, so a naive sort puts every portrait
    // above every landscape. On a county with hundreds of candidates and a page of
    // five, that is suppression, not ordering.
    const landscape = c('landscape.jpg', 4000, 2667);
    const portrait = c('portrait.jpg', 2667, 4000);
    expect(rankCandidates([portrait, landscape])[0].title).toBe('landscape.jpg');
  });

  it('puts a tall vertical strip below an ordinary landscape', () => {
    expect(rankCandidates([c('strip.jpg', 1700, 5000), c('landscape.jpg', 4000, 2667)])[0].title).toBe('landscape.jpg');
  });

  it('still rejects a source with no slack at all in favour of one that has some', () => {
    expect(rankCandidates([c('flat.jpg', 3148, 1000), c('landscape.jpg', 4000, 2667)])[0].title).toBe('landscape.jpg');
  });
});

/**
 * 🔴 THE REGRESSION THIS GUARDS. On California 2026-12-06 both counties the operator sent
 * back had all five options inside one car park — Merced 0.37 km across (Castle Air
 * Museum), San Bernardino 0.64 km (Chino), in the largest county in the contiguous US.
 */
const at = (title: string, lat: number, lon: number): CandidateFile => ({
  title, url: 'u', width: 4000, height: 2000, licence: 'CC BY 4.0', author: 'A', date: null,
  sourceCategory: 'c', lat, lon,
});

describe('selectSpread', () => {
  // A museum cluster: ten strong candidates within ~400 m, then real places further out.
  const museum = Array.from({ length: 10 }, (_, i) => at(`plane${i}.jpg`, 37.368 + i * 0.0005, -120.579));
  const elsewhere = [
    at('house.jpg', 37.47, -120.85),
    at('campus.jpg', 37.36, -120.42),
    at('reservoir.jpg', 37.06, -121.07),
    at('town.jpg', 37.30, -120.48),
  ];

  it('refuses to fill the page from one cluster', () => {
    const page = selectSpread(rankCandidates([...museum, ...elsewhere]), 5);
    const planes = page.filter((f) => f.title.startsWith('plane'));
    expect(planes).toHaveLength(1);
    expect(page).toHaveLength(5);
  });

  it('keeps the top-ranked candidate, cluster or not — it narrows, it does not overrule', () => {
    const ranked = rankCandidates([...museum, ...elsewhere]);
    expect(selectSpread(ranked, 5)[0].title).toBe(ranked[0].title);
  });

  it('returns the page in rank order, not in the order spreading happened to find it', () => {
    const ranked = rankCandidates([...museum, ...elsewhere]);
    const page = selectSpread(ranked, 5);
    const positions = page.map((f) => ranked.findIndex((r) => r.title === f.title));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('never ships a short page: a county genuinely all in one town still gets five', () => {
    const page = selectSpread(rankCandidates(museum), 5);
    expect(page).toHaveLength(5);
  });

  it('scales the rule to the county, so a small county can still offer five', () => {
    // Everything inside ~3 km, as a dense city county would be.
    const city = Array.from({ length: 12 }, (_, i) => at(`c${i}.jpg`, 37.75 + i * 0.002, -122.44));
    expect(selectSpread(rankCandidates(city), 5)).toHaveLength(5);
  });

  it('passes a short list straight through', () => {
    const three = elsewhere.slice(0, 3);
    expect(selectSpread(rankCandidates(three), 5)).toHaveLength(3);
  });

  it('does not drop a candidate that has no coordinates', () => {
    const noGeo = c('caption-found.jpg', 4000, 2000);
    const page = selectSpread(rankCandidates([...museum, noGeo]), 5);
    expect(page).toHaveLength(5);
  });
});
