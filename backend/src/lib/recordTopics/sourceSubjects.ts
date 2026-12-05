/**
 * Source subjects (what LegiScan, the CRS or Open States said a bill is about) and the topic work queue.
 *
 * Loaders call these; they never call a model. The record-topics job drains the queue later
 * (design: docs/superpowers/specs/2026-11-29-record-topic-tags-design.md, migration CA_0440).
 */

/** 'openstates': a state's own subject labels from the Open States dump (bill-history backfill, CA_0501). */
export type SubjectSource = 'legiscan' | 'crs_policy_area' | 'crs_subject' | 'openstates';

export interface SourceSubjectRow {
  billId: string;
  source: SubjectSource;
  subject: string;
}

export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: any[]; rowCount?: number | null }>;
}

/**
 * Bring the stored subjects of `billIds` for `sources` in line with `rows`: delete what is gone, insert what is new,
 * and queue every bill whose subjects changed. A bill in `billIds` with no rows ends with no subjects of those
 * sources. Rows outside `billIds` are ignored. Idempotent: an unchanged set writes nothing.
 */
export const SYNC_SOURCE_SUBJECTS = `
  WITH want AS (
    SELECT DISTINCT (x->>'bill_id')::uuid AS bill_id, x->>'source' AS source, x->>'subject' AS subject
      FROM jsonb_array_elements($1::jsonb) x
     WHERE (x->>'bill_id')::uuid = ANY($2::uuid[])
  ), del AS (
    DELETE FROM essentials.bill_source_subjects s
     WHERE s.bill_id = ANY($2::uuid[]) AND s.source = ANY($3::text[])
       AND NOT EXISTS (SELECT 1 FROM want w WHERE w.bill_id = s.bill_id AND w.source = s.source AND w.subject = s.subject)
    RETURNING s.bill_id
  ), ins AS (
    INSERT INTO essentials.bill_source_subjects (bill_id, source, subject)
    SELECT bill_id, source, subject FROM want
    ON CONFLICT DO NOTHING
    RETURNING bill_id
  ), q AS (
    INSERT INTO essentials.bill_topic_queue (bill_id, reason)
    SELECT DISTINCT bill_id, 'subjects' FROM (SELECT bill_id FROM del UNION SELECT bill_id FROM ins) c
    ON CONFLICT (bill_id) DO NOTHING
    RETURNING 1
  )
  SELECT (SELECT count(*) FROM del)::int AS removed, (SELECT count(*) FROM ins)::int AS added,
         (SELECT count(*) FROM q)::int AS queued`;

/** Clean a subject label: trim, collapse whitespace; empty labels are dropped by the caller. */
export function cleanSubject(s: unknown): string {
  return typeof s === 'string' ? s.replace(/\s+/g, ' ').trim() : '';
}

/** Subject rows for a LegiScan bill JSON (`bill.subjects[].subject_name`). */
export function legiscanSubjectRows(billId: string, bill: { subjects?: Array<{ subject_name?: unknown }> }): SourceSubjectRow[] {
  const out: SourceSubjectRow[] = [];
  const seen = new Set<string>();
  for (const s of bill.subjects ?? []) {
    const subject = cleanSubject(s?.subject_name);
    if (!subject || seen.has(subject)) continue;
    seen.add(subject);
    out.push({ billId, source: 'legiscan', subject });
  }
  return out;
}

export async function syncSourceSubjects(
  db: Queryable, billIds: string[], sources: SubjectSource[], rows: SourceSubjectRow[],
): Promise<{ removed: number; added: number; queued: number }> {
  if (!billIds.length) return { removed: 0, added: 0, queued: 0 };
  const payload = rows.map((r) => ({ bill_id: r.billId, source: r.source, subject: r.subject }));
  const { rows: out } = await db.query(SYNC_SOURCE_SUBJECTS, [JSON.stringify(payload), billIds, sources]);
  return out[0] ?? { removed: 0, added: 0, queued: 0 };
}

/** Queue bills for (re)classification. Already-queued bills keep their place. */
export async function queueBills(db: Queryable, billIds: string[], reason: string): Promise<number> {
  if (!billIds.length) return 0;
  const r = await db.query(
    `INSERT INTO essentials.bill_topic_queue (bill_id, reason)
     SELECT DISTINCT unnest($1::uuid[]), $2 ON CONFLICT (bill_id) DO NOTHING`,
    [billIds, reason],
  );
  return r.rowCount ?? 0;
}
