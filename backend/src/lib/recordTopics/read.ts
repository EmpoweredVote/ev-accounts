/**
 * Read side of record tags (design §6, §9b). One query per response, by bill id.
 *
 *   subjects — [{ key, label, category }]: the item's published subjects; an Other box is { key: null,
 *              label: <category>, category: <category> }. What the record page filters by, grouped by category.
 *     null — not classified yet, or classified but held. The frontend shows nothing.
 *     []   — classified and published: ceremonial, or nothing fits.
 *
 * The old `topic_tags` field (Compass topic ids and category titles) is no longer derived or served: Essentials
 * reads `subjects` (essentials#286), and essentials.bill_topic_tags is dropped by CA_0455. Raw source subjects are
 * never returned. Only published tags are. A missing subject table reads as "not classified", so the routes never fail.
 */
import { pool } from '../db.js';

export interface SubjectTag { key: string | null; label: string; category: string }
export type SubjectTags = SubjectTag[] | null;
export interface RecordTags { subjects: SubjectTags }

/** Per published item: its published subject rows. */
export const SUBJECT_TAGS_SQL = `
  SELECT k.bill_id::text AS bill_id, k.ceremonial,
         CASE WHEN k.ceremonial THEN '[]'::jsonb
              ELSE coalesce((
                SELECT jsonb_agg(jsonb_build_object(
                         'key', t.subject_key,
                         'label', coalesce(s.label, oc.title),
                         'category', coalesce(sc.title, oc.title))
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
}

/** Pure: one item's subject rows → its response field. */
export function composeRecordTags(ceremonial: boolean, rows: SubjectRow[]): RecordTags {
  if (ceremonial) return { subjects: [] };
  return { subjects: rows.map((r) => ({ key: r.key, label: r.label, category: r.category })) };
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
  return out;
}

/** subjects for one item from a loaded map: absent means null. */
export function subjectsFor(map: Map<string, RecordTags>, billId: string | null | undefined): SubjectTags {
  return billId ? map.get(billId)?.subjects ?? null : null;
}
