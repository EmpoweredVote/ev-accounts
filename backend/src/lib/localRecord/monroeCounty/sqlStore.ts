// The production database step of the county run (see run.ts CountyStore). Same tables and the same upsert rules as
// the Bloomington writer (write.ts, store.ts), with the county's own session, bill and vote ids:
//   - session  legislative_sessions  external_id 'monroe-county-<year>', source 'monroe-county-minutes'
//   - bill     legislative_bills     external_id 'monroe-county-minutes:<date>:<item>', one per meeting and agenda item
//   - roll call legislative_roll_calls city_scope 'county:18105', external_vote_id 'monroe-county-<date>-item-<i>-roll-call-NN'
//   - votes    legislative_votes     one per member, source 'monroe-county-minutes'
// A bill the write makes, or whose title or summary it changes, is queued for topic tagging (essentials.bill_topic_queue)
// through the same queueBills Bloomington's writer uses (write.ts), so record-topics codes county items too (Chris,
// 2026-12-10). An unchanged bill is not queued again.
//
// Other minutes readers write through the same store (the BoardDocs reader, boardDocs/run.ts): `body` sets their
// session id prefix, session name and source. Left out, it is Monroe County's, so the county's rows do not change.
import { queueBills } from '../../recordTopics/sourceSubjects.js';
import { recordException } from '../write.js';
import { saveDocument, sha256Hex, type Queryable, type StorageLike } from '../store.js';
import type { CountyRollCallWrite, CountyStore, StoredRollCall } from './run.js';
import { COUNTY_SOURCE } from './run.js';

const canon = (v: unknown): string =>
  JSON.stringify(v, (_k, x) =>
    x && typeof x === 'object' && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
      : x,
  );

/** What names one body's rows: session `${sessionPrefix}-<year>` called `<year> ${sessionName}`, and the source. */
export interface CountyStoreBody {
  sessionPrefix: string;
  sessionName: string;
  source: string;
}

export const MONROE_COUNTY_BODY: CountyStoreBody = { sessionPrefix: 'monroe-county', sessionName: 'Monroe County Council', source: COUNTY_SOURCE };

export function sqlCountyStore(
  db: Queryable,
  storage: StorageLike & { download(path: string): Promise<Uint8Array> },
  scope: string,
  runId: string,
  body: CountyStoreBody = MONROE_COUNTY_BODY,
): CountyStore {
  const sessions = new Map<string, string>();
  const SOURCE = body.source;

  async function sessionFor(year: string): Promise<string> {
    const cached = sessions.get(year);
    if (cached) return cached;
    const ext = `${body.sessionPrefix}-${year}`;
    await db.query(
      `INSERT INTO essentials.legislative_sessions (id, jurisdiction, name, external_id, is_current, source)
       SELECT gen_random_uuid(), $1, $2, $3, false, $4
       WHERE NOT EXISTS (SELECT 1 FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $3)`,
      [scope, `${year} ${body.sessionName}`, ext, SOURCE],
    );
    const found = await db.query(
      `SELECT id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 ORDER BY id LIMIT 1`,
      [scope, ext],
    );
    const id = found.rows[0].id as string;
    sessions.set(year, id);
    return id;
  }

  /** The confirmed roll calls written from one saved document, with each member's position. */
  async function storedFor(documentId: string): Promise<StoredRollCall[]> {
    const r = await db.query(
      `SELECT r.external_vote_id, r.outcome, r.yes_count, r.no_count, r.abstain_count,
              COALESCE(json_agg(json_build_object('politicianId', v.politician_id, 'position', v.position))
                       FILTER (WHERE v.id IS NOT NULL), '[]'::json) AS votes
       FROM essentials.legislative_roll_calls r
       LEFT JOIN essentials.legislative_votes v ON v.roll_call_id = r.id
       WHERE r.city_scope = $1 AND r.confirmed_from = $2::uuid AND r.state = 'confirmed'
       GROUP BY r.id`,
      [scope, documentId],
    );
    return r.rows.map((x: any) => ({
      externalVoteId: x.external_vote_id, outcome: x.outcome, yes: x.yes_count, no: x.no_count, abstain: x.abstain_count,
      votes: Array.isArray(x.votes) ? x.votes : JSON.parse(x.votes ?? '[]'),
    }));
  }

  async function billFor(b: CountyRollCallWrite['bill']): Promise<string> {
    const sessionId = await sessionFor(b.year);
    const r = await db.query(
      `WITH up AS (
         INSERT INTO essentials.legislative_bills AS lb
           (id, session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label, passed_at, url, source)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, '', '', NULL, NULL, $7)
         ON CONFLICT (external_id, jurisdiction) DO UPDATE SET title = EXCLUDED.title, summary = EXCLUDED.summary
         WHERE (lb.title, lb.summary) IS DISTINCT FROM (EXCLUDED.title, EXCLUDED.summary)
         RETURNING id)
       SELECT id, true AS topic_inputs_changed FROM up
       UNION ALL
       SELECT id, false AS topic_inputs_changed FROM essentials.legislative_bills
        WHERE external_id = $2 AND jurisdiction = $3 AND NOT EXISTS (SELECT 1 FROM up)
       LIMIT 1`,
      [sessionId, b.externalId, scope, b.number, b.title, b.summary, SOURCE],
    );
    const id = r.rows[0].id as string;
    // A row from the upsert means the bill is new, or its title or summary (what the topic classifier reads) changed.
    if (r.rows[0].topic_inputs_changed) await queueBills(db, [id], 'minutes');
    return id;
  }

  return {
    saveDocument: (doc) =>
      saveDocument(db, storage, {
        city: scope, kind: 'minutes', url: doc.url, cityFileId: doc.cityFileId, bytes: doc.bytes,
        // A scan's OCR text copy (run.ts OCR_TEXT_SUFFIX): stored as .txt beside the PDF.
        ...(doc.contentType ? { contentType: doc.contentType } : {}),
      }),

    async knownUrls() {
      const r = await db.query(`SELECT DISTINCT source_url FROM essentials.local_record_source_documents WHERE city_scope = $1`, [scope]);
      return new Set<string>(r.rows.map((x: any) => x.source_url));
    },

    async confirmedMeetings() {
      const r = await db.query(
        `SELECT DISTINCT to_char(r.meeting_date, 'YYYY-MM-DD') AS d, d.id AS doc_id, d.source_url
         FROM essentials.legislative_roll_calls r
         JOIN essentials.local_record_source_documents d ON d.id = r.confirmed_from
         WHERE r.city_scope = $1 AND r.state = 'confirmed'`,
        [scope],
      );
      return new Map(r.rows.map((x: any) => [x.d as string, { documentId: x.doc_id as string, url: x.source_url as string }]));
    },

    async openFileChanged() {
      const r = await db.query(
        `SELECT subject FROM essentials.local_record_exceptions WHERE city_scope = $1 AND cause = 'file_changed' AND status = 'open'`,
        [scope],
      );
      return r.rows.map((x: any) => String(x.subject));
    },

    async writeRollCall(rc, documentId) {
      const billId = await billFor(rc.bill);
      const roll = await db.query(
        `WITH up AS (
           INSERT INTO essentials.legislative_roll_calls AS r
             (id, city_scope, bill_id, external_vote_id, meeting_date, question, question_order, outcome,
              yes_count, no_count, abstain_count, not_present_count, state, confirmed_from, feed_disagreement)
           VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'confirmed', $12, NULL)
           ON CONFLICT (city_scope, external_vote_id) DO UPDATE SET
             bill_id = EXCLUDED.bill_id, meeting_date = EXCLUDED.meeting_date, question = EXCLUDED.question,
             question_order = EXCLUDED.question_order, outcome = EXCLUDED.outcome, yes_count = EXCLUDED.yes_count,
             no_count = EXCLUDED.no_count, abstain_count = EXCLUDED.abstain_count,
             not_present_count = EXCLUDED.not_present_count, state = 'confirmed',
             confirmed_from = EXCLUDED.confirmed_from, updated_at = now()
           WHERE (r.bill_id, r.meeting_date, r.question, r.question_order, r.outcome, r.yes_count, r.no_count,
                  r.abstain_count, r.not_present_count, r.state, r.confirmed_from)
                 IS DISTINCT FROM
                 (EXCLUDED.bill_id, EXCLUDED.meeting_date, EXCLUDED.question, EXCLUDED.question_order, EXCLUDED.outcome,
                  EXCLUDED.yes_count, EXCLUDED.no_count, EXCLUDED.abstain_count, EXCLUDED.not_present_count,
                  EXCLUDED.state, EXCLUDED.confirmed_from)
           RETURNING id)
         SELECT id FROM up
         UNION ALL
         SELECT id FROM essentials.legislative_roll_calls WHERE city_scope = $1 AND external_vote_id = $3
         LIMIT 1`,
        [
          scope, billId, rc.externalVoteId, rc.meetingDate, rc.question, rc.questionOrder, rc.outcome,
          rc.tally.yes, rc.tally.no, rc.tally.abstain, rc.notPresentCount, documentId,
        ],
      );
      const rollCallId: string = roll.rows[0].id;
      const rows = rc.votes.map((v) => ({ politicianId: v.politicianId, position: v.position, nameAsPrinted: v.nameAsPrinted, workedOut: false }));
      if (rows.length) {
        await db.query(
          `INSERT INTO essentials.legislative_votes
             (id, politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result,
              yea_count, nay_count, source, roll_call_id, name_as_printed, worked_out, confirmed_from)
           SELECT gen_random_uuid(), v."politicianId", b.id, b.session_id, $2, $3, v.position, $4::date, $5,
                  $6::int, $7::int, $11::text, $8::uuid, v."nameAsPrinted", v."workedOut", $9::uuid
           FROM jsonb_to_recordset($10::jsonb)
                  AS v("politicianId" uuid, position text, "nameAsPrinted" text, "workedOut" boolean)
           CROSS JOIN essentials.legislative_bills b
           WHERE b.id = $1::uuid
           ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO UPDATE SET
             position = EXCLUDED.position, vote_question = EXCLUDED.vote_question, result = EXCLUDED.result,
             vote_date = EXCLUDED.vote_date, yea_count = EXCLUDED.yea_count, nay_count = EXCLUDED.nay_count,
             roll_call_id = EXCLUDED.roll_call_id, source = EXCLUDED.source, name_as_printed = EXCLUDED.name_as_printed,
             worked_out = EXCLUDED.worked_out, confirmed_from = EXCLUDED.confirmed_from`,
          [
            billId, rc.externalVoteId, rc.question, rc.meetingDate, rc.outcome, rc.tally.yes, rc.tally.no, rollCallId,
            documentId, JSON.stringify(rows), SOURCE,
          ],
        );
      }
      await db.query(
        `DELETE FROM essentials.legislative_votes WHERE roll_call_id = $1::uuid AND politician_id <> ALL($2::uuid[])`,
        [rollCallId, rows.map((r) => r.politicianId)],
      );
    },

    async raise(cause, subject, detail) {
      const seen = await db.query(
        `SELECT detail FROM essentials.local_record_exceptions WHERE city_scope = $1 AND cause = $2 AND subject = $3`,
        [scope, cause, subject],
      );
      const known = seen.rows.length > 0 && canon(seen.rows[0].detail) === canon(detail ?? {});
      await recordException(db, scope, runId, cause, subject, detail);
      return !known;
    },

    async storedRollCalls(documentId) {
      return storedFor(documentId);
    },

    async controlCandidate(seed) {
      const cand = await db.query(
        `SELECT DISTINCT to_char(r.meeting_date, 'YYYY-MM-DD') AS meeting_date, d.id AS doc_id, d.storage_path
         FROM essentials.legislative_roll_calls r
         JOIN essentials.local_record_source_documents d ON d.id = r.confirmed_from
         WHERE r.city_scope = $1 AND r.state = 'confirmed'
         ORDER BY 1, 2`,
        [scope],
      );
      if (!cand.rows.length) return null;
      const pick = cand.rows[parseInt(sha256Hex(new TextEncoder().encode(seed)).slice(0, 8), 16) % cand.rows.length];
      const stored = await storedFor(pick.doc_id);
      return { date: pick.meeting_date, documentId: pick.doc_id, bytes: await storage.download(pick.storage_path), stored };
    },
  };
}
