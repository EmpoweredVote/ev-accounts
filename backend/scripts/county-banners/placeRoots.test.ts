/**
 * 🔴 A PLACE INSIDE A COUNTY IS NOT RELIABLY A SUBCATEGORY OF IT. Measured 2026-12-02: none of
 * Allen County, Indiana's seven places is a subcategory of Category:Allen County, Indiana, and
 * Fort Wayne alone holds 95 files the county sweep never saw — against 128 for the whole county.
 * Pike's and Pulaski's places ARE subcategories, so the assumption is true in some counties and
 * false in others and nothing in a run says which.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { placeCategoryRoots } from './sweep.js';
import { buildStateCandidates } from './build-state-candidates.js';

describe('placeCategoryRoots', () => {
  it('names one Commons category per place, in the state the county is in', () => {
    expect(placeCategoryRoots(['Fort Wayne', 'New Haven'], 'Indiana'))
      .toEqual(['Category:Fort Wayne, Indiana', 'Category:New Haven, Indiana']);
  });

  it('de-duplicates and drops blanks rather than asking Commons for "Category:, Indiana"', () => {
    expect(placeCategoryRoots(['Winslow', 'Winslow', '', '   '], 'Indiana'))
      .toEqual(['Category:Winslow, Indiana']);
  });

  it('returns nothing for a state with no place polygons, instead of inventing a root', () => {
    expect(placeCategoryRoots([], 'Nebraska')).toEqual([]);
  });
});

describe('the sweep asks for the county AND its places', () => {
  it('passes every place category to the sweep as a root of its own', async () => {
    const roots: string[][] = [];
    const query = vi.fn(async (sql: string) => {
      // PLACES_SQL names BOTH layers, so the G4110 test has to come first — matching on
      // 'G4020' alone answers the places query with a county row and the places lane goes quiet.
      if (sql.includes('G4110')) return [{ state_places: 2, places: ['Fort Wayne city', 'New Haven city'] }];
      if (sql.includes('G4020')) {
        return [{ geo_id: '18003', name: 'Allen County', geom_null: false, geom_valid: true, geom_in_bounds: true }];
      }
      return [];
    });

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'banner-placeroots-'));
    await buildStateCandidates('IN', dir, {
      query,
      sweep: async (r) => { roots.push(r); return []; },
      attach: async (f) => f,
      assign: async () => ({ located: new Map(), unlocated: [], outside: [] }),
      render: async () => null,
    } as never);
    fs.rmSync(dir, { recursive: true, force: true });

    expect(roots).toHaveLength(1);
    // The LSAD suffix is stripped, because a Commons category says "Fort Wayne", never
    // "Fort Wayne city" — the same strip the caption lane already relies on.
    expect(roots[0]).toContain('Category:Fort Wayne, Indiana');
    expect(roots[0]).toContain('Category:New Haven, Indiana');
    expect(roots[0]).toContain('Category:Allen County, Indiana');
  });
});
