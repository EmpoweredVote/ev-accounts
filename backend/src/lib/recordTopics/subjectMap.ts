/**
 * Tags from the reviewed subject mapping (record_subject_map), used for federal bills (design §4). Pure.
 *
 * Only confirmed mapping rows are passed in. A bill none of whose subjects is mapped gets NO answer here (null),
 * never an empty one: an unmapped subject says we have not decided, not that no topic fits.
 */
import { createHash } from 'node:crypto';
import type { Codebook, DerivedTags } from './codebook.js';

export interface MapRow {
  source: string;
  subject: string;
  target_kind: 'topic' | 'category' | 'none' | 'ceremonial';
  topic_id: string | null;
  category_id: string | null;
}

export interface SubjectRef { source: string; subject: string }

export function mapKey(source: string, subject: string): string {
  return `${source}\u0000${subject}`;
}

export function indexMap(rows: MapRow[]): Map<string, MapRow[]> {
  const out = new Map<string, MapRow[]>();
  for (const r of rows) {
    const k = mapKey(r.source, r.subject);
    const list = out.get(k);
    if (list) list.push(r); else out.set(k, [r]);
  }
  return out;
}

export function deriveFromSubjects(
  cb: Codebook, map: Map<string, MapRow[]>, subjects: SubjectRef[],
): { tags: DerivedTags; digest: string } | null {
  const matched = subjects.flatMap((s) => map.get(mapKey(s.source, s.subject)) ?? []);
  if (!matched.length) return null;
  const digest = createHash('sha256')
    .update(JSON.stringify(matched.map((r) => [r.source, r.subject, r.target_kind, r.topic_id, r.category_id]).sort()))
    .digest('hex').slice(0, 16);
  if (matched.some((r) => r.target_kind === 'ceremonial')) {
    return { tags: { ceremonial: true, topicIds: [], categoryIds: [] }, digest };
  }
  const topicIds = [...new Set(matched.filter((r) => r.target_kind === 'topic' && r.topic_id).map((r) => r.topic_id!))];
  const catIdByTitle = new Map(cb.categories.map((c) => [c.title, c.id]));
  const covered = new Set(
    cb.topics.filter((t) => topicIds.includes(t.id)).flatMap((t) => t.categories).map((title) => catIdByTitle.get(title)),
  );
  const categoryIds = [...new Set(
    matched.filter((r) => r.target_kind === 'category' && r.category_id).map((r) => r.category_id!),
  )].filter((id) => !covered.has(id));
  return { tags: { ceremonial: false, topicIds, categoryIds }, digest };
}
