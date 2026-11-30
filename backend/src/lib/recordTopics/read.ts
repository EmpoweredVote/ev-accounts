/**
 * Read side of record tags (design §6, §9b). One query per response, by bill id.
 *
 * Two fields per item, with the same null / [] rules:
 *   null  — not classified yet, or classified but held. The frontend shows nothing.
 *   []    — classified and published: ceremonial, or nothing fits.
 *
 *   subjects   (§9b) — [{ key, label, category }]: the item's subjects; an Other box is { key: null, label: <category>,
 *                       category: <category> }. What the record page filters by, grouped by category.
 *   topic_tags (§6)  — Compass topic ids, then category titles. Kept for the Essentials frontend until it reads
 *                       `subjects`. Once subject tables exist it is DERIVED from subjects through
 *                       essentials.compass_topic_subjects: the topics that point at the item's subjects, then a
 *                       category title for each Other box and each subject no topic points at, leaving out any
 *                       category a returned topic already sits in (the CA_0440 rule).
 *
 * Raw source subjects are never returned. Only published tags are. While essentials.bill_subject_tags does not exist
 * (code deployed before its migration), the CA_0440 query is used and `subjects` is null. A missing CA_0440 table
 * reads as "not classified", so the routes never fail on either.
 */
import { pool } from '../db.js';

export type TopicTags = string[] | null;
export interface SubjectTag { key: string | null; label: string; category: string }
export type SubjectTags = SubjectTag[] | null;
export interface RecordTags { topics: TopicTags; subjects: SubjectTags }

export const TOPIC_TAGS_SQL = `
  SELECT k.bill_id::text AS bill_id,
         CASE WHEN k.ceremonial THEN '{}'::text[]
              ELSE coalesce((
                SELECT array_agg(coalesce(t.topic_id::text, c.title) ORDER BY (t.topic_id IS NULL), c.title, t.topic_id)
                  FROM essentials.bill_topic_tags t
                  LEFT JOIN inform.compass_categories c ON c.id = t.category_id
                 WHERE t.bill_id = k.bill_id AND t.status = 'published'
                   AND (t.topic_id IS NOT NULL OR c.title IS NOT NULL)), '{}'::text[])
         END AS tags
    FROM essentials.bill_record_class k
   WHERE k.bill_id = ANY($1::uuid[]) AND k.status = 'published'`;

/** Per published item: its published subject rows, each with the topics pointing at it and those topics' categories. */
export const SUBJECT_TAGS_SQL = `
  SELECT k.bill_id::text AS bill_id, k.ceremonial,
         CASE WHEN k.ceremonial THEN '[]'::jsonb
              ELSE coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                         'key', t.subject_key,
                         'label', coalesce(s.label, oc.title),
                         'category', coalesce(sc.title, oc.title),
                         'topic_ids', coalesce((
                           SELECT jsonb_agg(m.topic_id::text ORDER BY m.topic_id::text)
                             FROM essentials.compass_topic_subjects m WHERE m.subject_key = t.subject_key), '[]'::jsonb),
                         'topic_categories', coalesce((
                           SELECT jsonb_agg(DISTINCT cc.title)
                             FROM essentials.compass_topic_subjects m
                             JOIN inform.compass_topic_categories tc ON tc.topic_id = m.topic_id
                             JOIN inform.compass_categories cc ON cc.id = tc.category_id
                            WHERE m.subject_key = t.subject_key), '[]'::jsonb))
                       ORDER BY t.subject_key NULLS LAST, oc.title)
                  FROM essentials.bill_subject_tags t
                  LEFT JOIN essentials.record_subjects s ON s.key = t.subject_key
                  LEFT JOIN inform.compass_categories sc ON sc.id = s.category_id
                  LEFT JOIN inform.compass_categories oc ON oc.id = t.category_id
                 WHERE t.bill_id = k.bill_id AND t.status = 'published'
                   AND (s.key IS NOT NULL OR oc.title IS NOT NULL)), '[]'::jsonb)
         END AS items
    FROM essentials.bill_record_class k
   WHERE k.bill_id = ANY($1::uuid[]) AND k.status = 'published'`;

export interface SubjectRow {
  key: string | null;
  label: string;
  category: string;
  topic_ids: string[];
  topic_categories: string[];
}

/** Pure: one item's subject rows → both response fields. */
export function composeRecordTags(ceremonial: boolean, rows: SubjectRow[]): RecordTags {
  if (ceremonial) return { topics: [], subjects: [] };
  const subjects = rows.map((r) => ({ key: r.key, label: r.label, category: r.category }));
  const topicIds = [...new Set(rows.flatMap((r) => r.topic_ids))].sort();
  const covered = new Set(rows.filter((r) => r.topic_ids.length).flatMap((r) => r.topic_categories));
  const categories = [...new Set(rows.filter((r) => !r.key || !r.topic_ids.length).map((r) => r.category))]
    .filter((c) => !covered.has(c))
    .sort();
  return { topics: [...topicIds, ...categories], subjects };
}

function isUndefinedTable(err: unknown): boolean {
  return (err as { code?: string })?.code === '42P01';
}

export async function loadRecordTags(billIds: Array<string | null | undefined>): Promise<Map<string, RecordTags>> {
  const ids = [...new Set(billIds.filter((x): x is string => !!x))];
  const out = new Map<string, RecordTags>();
  if (!ids.length) return out;
  try {
    const { rows } = await pool.query(SUBJECT_TAGS_SQL, [ids]);
    for (const r of rows) out.set(r.bill_id, composeRecordTags(r.ceremonial === true, (r.items ?? []) as SubjectRow[]));
    return out;
  } catch (err) {
    if (!isUndefinedTable(err)) throw err;
  }
  try {
    const { rows } = await pool.query(TOPIC_TAGS_SQL, [ids]);
    for (const r of rows) out.set(r.bill_id, { topics: r.tags as string[], subjects: null });
  } catch (err) {
    if (!isUndefinedTable(err)) throw err;
  }
  return out;
}

/** Back-compatible name: the same map; read topic_tags with tagsFor and subjects with subjectsFor. */
export const loadTopicTags = loadRecordTags;

/** topic_tags for one item from a loaded map: absent means null (not classified, or held). */
export function tagsFor(map: Map<string, RecordTags>, billId: string | null | undefined): TopicTags {
  return billId ? map.get(billId)?.topics ?? null : null;
}

/** subjects for one item from a loaded map: absent means null. */
export function subjectsFor(map: Map<string, RecordTags>, billId: string | null | undefined): SubjectTags {
  return billId ? map.get(billId)?.subjects ?? null : null;
}
