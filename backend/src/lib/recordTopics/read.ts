/**
 * Read side of record topic tags (design §6). One query per response, by bill id.
 *
 * For each bill:
 *   null  — not classified yet, or classified but held (model work before the gold check). The frontend shows no topics.
 *   []    — classified and published: ceremonial, or no Compass topic fits.
 *   [...] — Compass topic ids (uuid strings), then category titles where only a category fits.
 *
 * Raw source subjects are never returned. Only published tags are. A missing table (the code deployed before
 * CA_0440 was applied) reads as "not classified", so the four routes never fail on it.
 */
import { pool } from '../db.js';

export type TopicTags = string[] | null;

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

function isUndefinedTable(err: unknown): boolean {
  return (err as { code?: string })?.code === '42P01';
}

export async function loadTopicTags(billIds: Array<string | null | undefined>): Promise<Map<string, TopicTags>> {
  const ids = [...new Set(billIds.filter((x): x is string => !!x))];
  const out = new Map<string, TopicTags>();
  if (!ids.length) return out;
  try {
    const { rows } = await pool.query(TOPIC_TAGS_SQL, [ids]);
    for (const r of rows) out.set(r.bill_id, r.tags as string[]);
  } catch (err) {
    if (!isUndefinedTable(err)) throw err;
  }
  return out;
}

/** Tags for one bill from a loaded map: absent means null (not classified, or held). */
export function tagsFor(map: Map<string, TopicTags>, billId: string | null | undefined): TopicTags {
  return billId ? map.get(billId) ?? null : null;
}
