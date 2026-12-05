import { describe, it, expect } from 'vitest';

import {
  labelFingerprint,
  findAmbiguous,
  compareToDefects,
  assertPopulationRead,
} from './check-council-label-ambiguity.mjs';

/**
 * The gate's judgement is pure and tested here. The SQL that feeds it is exercised by
 * `--selftest`, which plants a second label in a transaction and watches the gate go red.
 */

describe('labelFingerprint', () => {
  it('ignores order and duplicates', () => {
    expect(labelFingerprint(['B', 'A', 'A'])).toBe(labelFingerprint(['A', 'B']));
  });

  it('treats a trailing space as a different label, as the resolver does', () => {
    expect(labelFingerprint(['District 1', 'X'])).not.toBe(labelFingerprint(['District 1 ', 'X']));
  });
});

describe('findAmbiguous', () => {
  it('keeps only geo_ids with more than one distinct label', () => {
    const found = findAmbiguous([
      { geo_id: 'a', label: 'District 1' },
      { geo_id: 'a', label: 'District 2' },
      { geo_id: 'b', label: 'Council' },
      { geo_id: 'b', label: 'Council' }, // two rows, one label: not ambiguous to the resolver
    ]);
    expect([...found.keys()]).toEqual(['a']);
    expect(found.get('a')).toEqual(['District 1', 'District 2']);
  });
});

describe('compareToDefects', () => {
  const known = [{ geo_id: 'a', labels_sha256: labelFingerprint(['District 1', 'District 2']) }];

  it('passes a known defect whose labels are unchanged', () => {
    const r = compareToDefects(new Map([['a', ['District 1', 'District 2']]]), known);
    expect(r).toEqual({ fresh: [], changed: [], fixed: [] });
  });

  it('fires NEW for an unlisted geo_id', () => {
    const r = compareToDefects(new Map([['z', ['P', 'Q']]]), known);
    expect(r.fresh.map((f) => f.geo_id)).toEqual(['z']);
  });

  it('fires CHANGED when a listed geo_id gains a label', () => {
    const r = compareToDefects(new Map([['a', ['District 1', 'District 2', 'Clerk']]]), known);
    expect(r.changed.map((f) => f.geo_id)).toEqual(['a']);
    expect(r.fresh).toEqual([]);
  });

  it('reports a listed geo_id that is now clean as FIXED, without failing', () => {
    const r = compareToDefects(new Map(), known);
    expect(r).toEqual({ fresh: [], changed: [], fixed: ['a'] });
  });
});

describe('assertPopulationRead', () => {
  it('throws on an empty read instead of reporting clean', () => {
    expect(() => assertPopulationRead(0)).toThrow(/BROKEN DETECTOR/);
  });

  it('accepts a populated read', () => {
    expect(() => assertPopulationRead(1245)).not.toThrow();
  });
});
