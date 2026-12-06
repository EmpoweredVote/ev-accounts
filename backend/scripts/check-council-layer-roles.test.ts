import { describe, it, expect } from 'vitest';

import {
  layerFingerprint,
  groupByLayer,
  compareLayers,
  inspectResolverSource,
  assertPopulationRead,
} from './check-council-layer-roles.mjs';

/**
 * The gate's judgement is pure and tested here. The SQL that feeds it is exercised by `--selftest`,
 * which plants rows in a transaction and watches the gate go red.
 */

const row = (mtfcc: string, geo_id: string, label: string) => ({ mtfcc, geo_id, label });

describe('layerFingerprint', () => {
  it('ignores order and duplicate rows', () => {
    const a = [row('X1', 'g1', 'District 1'), row('X1', 'g2', 'District 2')];
    const b = [row('X1', 'g2', 'District 2'), row('X1', 'g1', 'District 1'), row('X1', 'g1', 'District 1')];
    expect(layerFingerprint(a)).toBe(layerFingerprint(b));
  });

  it('changes when a label changes on the same geo_id', () => {
    expect(layerFingerprint([row('X1', 'g1', 'District 1')])).not.toBe(layerFingerprint([row('X1', 'g1', 'District 1 ')]));
  });
});

describe('compareLayers', () => {
  const layers = groupByLayer([
    row('X0001', 'a1', 'Ward 1'),
    row('X-CA-SPD', 's1', 'Division 1'),
    row('X0066', 'w1', 'District 1'),
    row('X0099', 'n1', 'District 1'),
  ]);
  const roles = new Map([
    ['X0001', 'council'],
    ['X-CA-SPD', 'not_council'],
    ['X0024', 'not_council'], // classified, but no LOCAL rows now
  ]);
  const defects = [{ mtfcc: 'X0066', rows_sha256: layerFingerprint(layers.get('X0066')) }];

  it('flags an unclassified layer that is not a written-down defect as NEW', () => {
    const r = compareLayers(layers, roles, defects);
    expect(r.fresh.map((f) => f.mtfcc)).toEqual(['X0099']);
    expect(r.changed).toEqual([]);
  });

  it('accepts a defect whose rows match its fingerprint, and flags CHANGED when they do not', () => {
    const grown = groupByLayer([...layers.get('X0066'), row('X0066', 'w2', 'District 2')]);
    const both = new Map([...layers, ...grown]);
    const r = compareLayers(both, roles, defects);
    expect(r.changed.map((f) => f.mtfcc)).toEqual(['X0066']);
  });

  it('reports a defect that is now classified as FIXED, without failing', () => {
    const r = compareLayers(layers, new Map([...roles, ['X0066', 'not_council']]), defects);
    expect(r.fixed).toEqual(['X0066']);
    expect(r.changed).toEqual([]);
  });

  it('reports a classified layer with no LOCAL rows as UNUSED', () => {
    expect(compareLayers(layers, roles, defects).unused).toEqual(['X0024']);
  });

  it('flags a role outside the four the resolver knows', () => {
    const r = compareLayers(layers, new Map([...roles, ['X0099', 'ward']]), defects);
    expect(r.badRole).toEqual([{ mtfcc: 'X0099', role: 'ward' }]);
  });
});

describe('inspectResolverSource', () => {
  const pad = '\n'.repeat(600);
  const good = `${pad} LEFT JOIN connect.council_layer_roles r ON r.mtfcc = gb.mtfcc WHERE gb.mtfcc LIKE 'X%' AND r.role IS DISTINCT FROM 'not_council'`;

  it('passes a source that reads the table and names no layer', () => {
    expect(inspectResolverSource(good)).toEqual([]);
  });

  it("does not read the LIKE pattern 'X%' as a layer code", () => {
    expect(inspectResolverSource(good).join(' ')).not.toContain("'X%'");
  });

  it('flags a layer code written into the function', () => {
    const bad = good.replace("'not_council'", "'not_council' AND gb.mtfcc NOT IN ('X-CA-SPD', 'X0024')");
    const problems = inspectResolverSource(bad);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("'X-CA-SPD'");
    expect(problems[0]).toContain("'X0024'");
  });

  it('flags a source that no longer reads the table', () => {
    expect(inspectResolverSource(good.replace('connect.council_layer_roles', 'connect.other'))).toEqual([
      'the resolver does not read connect.council_layer_roles',
    ]);
  });

  it('refuses a missing or truncated source rather than passing it', () => {
    expect(inspectResolverSource(undefined)).toHaveLength(1);
    expect(inspectResolverSource('short')).toHaveLength(1);
  });
});

describe('assertPopulationRead', () => {
  it('throws when nothing was read', () => {
    expect(() => assertPopulationRead(0, 54)).toThrow(/BROKEN DETECTOR/);
    expect(() => assertPopulationRead(57, 0)).toThrow(/BROKEN DETECTOR/);
    expect(() => assertPopulationRead(57, 54)).not.toThrow();
  });
});
