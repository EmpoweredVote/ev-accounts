import { describe, expect, it } from 'vitest';
import { loadCodebook } from './codebook.js';
import { deriveFromSubjects, indexMap, type MapRow } from './subjectMap.js';

const { codebook: cb } = loadCodebook();
const taxes = cb.topics.find((t) => t.topic_key === 'taxes')!;
const taxCat = cb.categories.find((c) => c.title === taxes.categories[0])!;
const otherCat = cb.categories.find((c) => !taxes.categories.includes(c.title))!;

const rows: MapRow[] = [
  { source: 'crs_policy_area', subject: 'Taxation', target_kind: 'topic', topic_id: taxes.id, category_id: null },
  { source: 'crs_policy_area', subject: 'Taxation', target_kind: 'category', topic_id: null, category_id: taxCat.id },
  { source: 'crs_policy_area', subject: 'Health', target_kind: 'category', topic_id: null, category_id: otherCat.id },
  { source: 'crs_policy_area', subject: 'Commemorations', target_kind: 'ceremonial', topic_id: null, category_id: null },
  { source: 'crs_policy_area', subject: 'Private Legislation', target_kind: 'none', topic_id: null, category_id: null },
];
const map = indexMap(rows);
const pa = (subject: string) => ({ source: 'crs_policy_area', subject });

describe('deriveFromSubjects', () => {
  it('returns null when no subject is mapped, so the bill stays unclassified', () => {
    expect(deriveFromSubjects(cb, map, [pa('Unknown'), { source: 'crs_subject', subject: 'Taxation' }])).toBeNull();
  });
  it('a topic suppresses the category it sits in; another category survives', () => {
    const r = deriveFromSubjects(cb, map, [pa('Taxation'), pa('Health')])!;
    expect(r.tags).toEqual({ ceremonial: false, topicIds: [taxes.id], categoryIds: [otherCat.id] });
  });
  it('ceremonial wins and carries nothing', () => {
    expect(deriveFromSubjects(cb, map, [pa('Commemorations'), pa('Taxation')])!.tags)
      .toEqual({ ceremonial: true, topicIds: [], categoryIds: [] });
  });
  it('a none mapping is a decision: classified, no topics', () => {
    expect(deriveFromSubjects(cb, map, [pa('Private Legislation')])!.tags)
      .toEqual({ ceremonial: false, topicIds: [], categoryIds: [] });
  });
  it('the digest moves when the mapping moves', () => {
    const a = deriveFromSubjects(cb, map, [pa('Health')])!.digest;
    const moved = indexMap([{ ...rows[2], category_id: taxCat.id }]);
    expect(deriveFromSubjects(cb, moved, [pa('Health')])!.digest).not.toBe(a);
  });
});
