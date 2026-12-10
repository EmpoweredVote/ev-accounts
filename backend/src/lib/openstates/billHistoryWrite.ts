/**
 * billHistoryWrite.ts — write one planned history session to the bill tables (ADR 0010, Task 3.3).
 *
 * The plan comes from billHistory.ts (Open States dump) or legiscan/diskHistory.ts (a LegiScan dataset folder on
 * disk, task 4.IN-b). This file only writes it. The plan's session row names its source (`openstates` or
 * `legiscan`), and every row is written with that source. The caller runs it inside one transaction per
 * session, so a session is either loaded whole or not at all.
 *
 * Rules carried out here (ADR 0010 § 3 "Each importer changes only its own rows"):
 *   - Every upsert conflicts only on the source's own ids, and every DO UPDATE carries
 *     `WHERE <table>.source = '<the plan's source>'`. A conflict with another source's row updates nothing and
 *     returns nothing, and the writer then throws, so the transaction rolls back. It never overwrites another
 *     source's row.
 *   - Writes go in batches (BILL_BATCH, VOTE_BATCH). One statement carries at most 65,535 values.
 *   - Every bill written goes on essentials.bill_topic_queue (reason 'openstates-backfill'), in the same
 *     transaction, and its subjects are stored in essentials.bill_source_subjects with source 'openstates'
 *     (CA_0501). Task 1.4 (decision by Chris Andrews, 2026-12-05): every old bill gets subject tags. The
 *     record-topics job skips a re-queued bill whose inputs are unchanged, so a re-run costs no model call.
 */
import type { SessionPlan } from './billHistory.js';
import { queueBills, syncSourceSubjects, type SourceSubjectRow } from '../recordTopics/sourceSubjects.js';

type Query = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;

export const BILL_BATCH = 1000; // 13 values a row
export const COSPONSOR_BATCH = 5000; // 2 values a row
export const VOTE_BATCH = 5000; // 10 values a row

export interface WriteResult {
  sessionId: string;
  bills: number;
  sponsors: number;
  cosponsorsInserted: number;
  /** Stored cosponsor links of a bill's planned sponsor, removed: a sponsor is never also the bill's cosponsor. An
   *  earlier run stored the member as a cosponsor when it could name no lead (South Dakota before task 39). */
  cosponsorsDroppedAsSponsor: number;
  votes: number;
  /** Subject rows inserted and removed (an unchanged re-run inserts and removes none). */
  subjectsAdded: number;
  subjectsRemoved: number;
  /** Bills newly put on the topic queue (a bill already queued keeps its place and is not counted). */
  queued: number;
}

/** The reason every Open States bill goes on the topic queue with (task 1.4). */
export const QUEUE_REASON = 'openstates-backfill';
/** The reason every bill loaded from a LegiScan dataset folder on disk goes on the topic queue with (task 4.IN-b). */
export const LEGISCAN_DISK_QUEUE_REASON = 'legiscan-backfill';

type HistorySource = 'openstates' | 'legiscan';
const sourceOf = (plan: SessionPlan): HistorySource => (plan.session?.source === 'legiscan' ? 'legiscan' : 'openstates');

/**
 * The session external_id each source writes (ADR 0010 § 2); the database CHECK legislative_sessions_external_id_shape agrees.
 * A LegiScan row is the dataset id below 900001 (CA_0480), or `<id>:<from>-<to>` for one bill-number series of the dataset
 * (crosswalk `[series FROM-TO]`, TN 112S1; CA_0705).
 */
export function sessionIdShapeOk(source: HistorySource, externalId: string): boolean {
  if (source === 'openstates') return externalId.startsWith('openstates:');
  const m = externalId.match(/^([1-9][0-9]{0,5})(?::([0-9]{1,6})-([0-9]{1,6}))?$/);
  return !!m && Number(m[1]) < 900001 && (m[2] === undefined || Number(m[2]) <= Number(m[3]));
}

/**
 * Store the plan's subjects for its bills (the plan's source only) and put every bill on the topic queue.
 * `billIds` maps each bill's Open States id to its row id; every plan bill must be in it. Batched by BILL_BATCH.
 * Also used alone (openstates-import.ts --subjects-only) for sessions loaded before task 1.4.
 */
export async function writeSubjectsAndQueue(
  query: Query, plan: SessionPlan, billIds: Map<string, string>,
): Promise<{ subjectsAdded: number; subjectsRemoved: number; queued: number }> {
  const db = { query: (text: string, params?: unknown[]) => query(text, params ?? []) };
  const source = sourceOf(plan);
  const reason = source === 'legiscan' ? LEGISCAN_DISK_QUEUE_REASON : QUEUE_REASON;
  let subjectsAdded = 0, subjectsRemoved = 0, queued = 0;
  for (let i = 0; i < plan.bills.length; i += BILL_BATCH) {
    const part = plan.bills.slice(i, i + BILL_BATCH);
    const ids: string[] = [];
    const rows: SourceSubjectRow[] = [];
    for (const b of part) {
      const id = billIds.get(b.externalId);
      if (!id) throw new Error(`${plan.identifier}: bill ${b.externalId} has no row id; nothing written`);
      ids.push(id);
      for (const subject of b.subjects) rows.push({ billId: id, source, subject });
    }
    const sync = await syncSourceSubjects(db, ids, [source], rows);
    subjectsAdded += sync.added;
    subjectsRemoved += sync.removed;
    queued += sync.queued + await queueBills(db, ids, reason);
  }
  return { subjectsAdded, subjectsRemoved, queued };
}

const ph = (row: number, casts: string[]) => `(${casts.map((c, k) => `$${row * casts.length + k + 1}::${c}`).join(', ')})`;

/** Options for writeSessionPlan. */
export interface WriteOptions {
  /**
   * openstates-import.ts --only-people on a loaded session (task 9x FL follow-ups, 2026-12-08): a stored primary sponsor is
   * kept and a planned one only fills a NULL. A LegiScan supplement from disk (ADR 0010 § 3a) fills sponsor_id on Open States
   * bills where the dump named no held lead; a plain upsert would write the plan's NULL back over those fills. The
   * "sponsor is not also a cosponsor" step then drops a link only where the stored sponsor IS the planned one.
   */
  fillSponsorOnly?: boolean;
}

export async function writeSessionPlan(query: Query, plan: SessionPlan, opts: WriteOptions = {}): Promise<WriteResult> {
  if (plan.status !== 'load' || !plan.session) throw new Error(`${plan.identifier}: not a session to load`);
  const s = plan.session;
  // SRC is one of two literals, never input text, so it is safe to place in the SQL below.
  const SRC: HistorySource = s.source === 'legiscan' ? 'legiscan' : 'openstates';
  if (s.source !== SRC || !sessionIdShapeOk(SRC, s.externalId)) {
    throw new Error(`${plan.identifier}: session ${s.externalId} is not a ${s.source} session row this writer knows`);
  }

  // --- Session.
  const ses = await query(
    `INSERT INTO essentials.legislative_sessions (id, jurisdiction, name, external_id, start_date, end_date, is_current, source)
     VALUES (gen_random_uuid(), $1, $2, $3, $4::timestamptz, $5::timestamptz, $6, '${SRC}')
     ON CONFLICT (external_id, jurisdiction) DO UPDATE SET
       name = EXCLUDED.name, start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, is_current = EXCLUDED.is_current
     WHERE essentials.legislative_sessions.source = '${SRC}'
     RETURNING id`,
    [s.jurisdiction, s.name, s.externalId, s.startDate, s.endDate, s.isCurrent],
  );
  if (ses.rows.length !== 1) throw new Error(`${plan.identifier}: session ${s.externalId} exists with another source; nothing written`);
  const sessionId = String(ses.rows[0].id);

  // --- Bills, with the primary sponsor. RETURNING gives the row id for cosponsors and votes.
  const billIds = new Map<string, string>();
  const SPONSOR_SET = opts.fillSponsorOnly ? 'COALESCE(essentials.legislative_bills.sponsor_id, EXCLUDED.sponsor_id)' : 'EXCLUDED.sponsor_id';
  const BILL_CASTS = ['uuid', 'text', 'text', 'text', 'text', 'text', 'text', 'text', 'uuid', 'timestamptz', 'timestamptz', 'timestamptz', 'text'];
  for (let i = 0; i < plan.bills.length; i += BILL_BATCH) {
    const part = plan.bills.slice(i, i + BILL_BATCH);
    const params: unknown[] = [];
    for (const b of part) {
      params.push(sessionId, b.externalId, s.jurisdiction, b.number, b.title, b.summary, b.rawStatus, b.statusLabel,
        b.sponsorId, b.introducedAt, b.passedAt, b.signedAt, b.url);
    }
    const res = await query(
      `INSERT INTO essentials.legislative_bills
         (session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label,
          sponsor_id, introduced_at, passed_at, signed_at, url, source)
       SELECT v.*, '${SRC}' FROM (VALUES ${part.map((_, r) => ph(r, BILL_CASTS)).join(', ')})
         AS v(session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label,
              sponsor_id, introduced_at, passed_at, signed_at, url)
       ON CONFLICT (external_id, jurisdiction) DO UPDATE SET
         session_id = EXCLUDED.session_id, number = EXCLUDED.number, title = EXCLUDED.title, summary = EXCLUDED.summary,
         raw_status = EXCLUDED.raw_status, status_label = EXCLUDED.status_label, sponsor_id = ${SPONSOR_SET},
         introduced_at = EXCLUDED.introduced_at, passed_at = EXCLUDED.passed_at, signed_at = EXCLUDED.signed_at, url = EXCLUDED.url
       WHERE essentials.legislative_bills.source = '${SRC}'
       RETURNING external_id, id`,
      params,
    );
    for (const r of res.rows) billIds.set(String(r.external_id), String(r.id));
    if (res.rows.length !== part.length) {
      throw new Error(`${plan.identifier}: ${part.length - res.rows.length} bill(s) already held under another source; nothing written`);
    }
  }

  // --- A bill's sponsor is not also its cosponsor: drop such a stored link, for the planned (bill, sponsor) pairs only.
  // The unique key (bill_id, politician_id) finds each row.
  const spRows: Array<[string, string]> = [];
  for (const b of plan.bills) if (b.sponsorId) spRows.push([billIds.get(b.externalId)!, b.sponsorId]);
  let cosponsorsDroppedAsSponsor = 0;
  for (let i = 0; i < spRows.length; i += COSPONSOR_BATCH) {
    const part = spRows.slice(i, i + COSPONSOR_BATCH);
    const res = await query(
      `DELETE FROM essentials.legislative_bill_cosponsors c
        USING (VALUES ${part.map((_, r) => ph(r, ['uuid', 'uuid'])).join(', ')}) AS v(bill_id, politician_id), essentials.legislative_bills b
        WHERE c.bill_id = v.bill_id AND c.politician_id = v.politician_id AND b.id = c.bill_id AND b.source = '${SRC}'${opts.fillSponsorOnly ? ' AND b.sponsor_id = v.politician_id' : ''}`,
      part.flat(),
    );
    cosponsorsDroppedAsSponsor += res.rowCount ?? 0;
  }

  // --- Cosponsors. The unique key is (bill_id, politician_id), on this source's bills only.
  const coRows: Array<[string, string]> = [];
  for (const b of plan.bills) for (const pid of b.cosponsorIds) coRows.push([billIds.get(b.externalId)!, pid]);
  let cosponsorsInserted = 0;
  for (let i = 0; i < coRows.length; i += COSPONSOR_BATCH) {
    const part = coRows.slice(i, i + COSPONSOR_BATCH);
    const res = await query(
      `INSERT INTO essentials.legislative_bill_cosponsors (bill_id, politician_id)
       SELECT v.bill_id, v.politician_id FROM (VALUES ${part.map((_, r) => ph(r, ['uuid', 'uuid'])).join(', ')}) AS v(bill_id, politician_id)
       ON CONFLICT (bill_id, politician_id) DO NOTHING`,
      part.flat(),
    );
    cosponsorsInserted += res.rowCount ?? 0;
  }

  // --- Member votes. Unique key idx_leg_vote (politician_id, bill_id, session_id, external_vote_id).
  const VOTE_CASTS = ['uuid', 'uuid', 'uuid', 'text', 'text', 'text', 'timestamptz', 'text', 'bigint', 'bigint'];
  let votes = 0;
  for (let i = 0; i < plan.votes.length; i += VOTE_BATCH) {
    const part = plan.votes.slice(i, i + VOTE_BATCH);
    const params: unknown[] = [];
    for (const v of part) {
      const billId = billIds.get(v.billExternalId);
      if (!billId) throw new Error(`${plan.identifier}: vote ${v.externalVoteId} names bill ${v.billExternalId}, which is not in the plan`);
      params.push(v.politicianId, billId, sessionId, v.externalVoteId, v.voteQuestion, v.position, v.voteDate, v.result, v.yeaCount, v.nayCount);
    }
    const res = await query(
      `INSERT INTO essentials.legislative_votes
         (politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count, source)
       SELECT v.*, '${SRC}' FROM (VALUES ${part.map((_, r) => ph(r, VOTE_CASTS)).join(', ')})
         AS v(politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count)
       ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO UPDATE SET
         vote_question = EXCLUDED.vote_question, position = EXCLUDED.position, vote_date = EXCLUDED.vote_date,
         result = EXCLUDED.result, yea_count = EXCLUDED.yea_count, nay_count = EXCLUDED.nay_count
       WHERE essentials.legislative_votes.source = '${SRC}'`,
      params,
    );
    if ((res.rowCount ?? 0) !== part.length) {
      throw new Error(`${plan.identifier}: ${part.length - (res.rowCount ?? 0)} vote row(s) already held under another source; nothing written`);
    }
    votes += part.length;
  }

  // --- Subjects and the topic queue (task 1.4).
  const sq = await writeSubjectsAndQueue(query, plan, billIds);

  return { sessionId, bills: billIds.size, sponsors: plan.bills.filter((b) => b.sponsorId).length, cosponsorsInserted, cosponsorsDroppedAsSponsor, votes, ...sq };
}

/** A legislature's own source value (ADR 0010 § 4): `<st>-legislature`, the lowercase state code. */
export const LEGISLATURE_SOURCE = /^[a-z]{2}-legislature$/;

export interface LegislatureVoteRow {
  politicianId: string;
  billId: string;
  externalVoteId: string;
  voteQuestion: string;
  position: string;
  voteDate: string | null;
  result: string;
  yeaCount: number;
  nayCount: number;
}

/**
 * Write a legislature's roll calls (Task 5.b) into a session another source holds: member votes only, on the holder's
 * bills. Never a session, a bill or a cosponsor row. The caller runs it inside the session's transaction.
 * The upsert conflicts on the table's unique key, whose external_vote_id is `<source>:…`, and its DO UPDATE carries
 * `WHERE source = '<source>'`: a row of any other source is never changed, and a conflict with one makes the writer
 * throw. Rows go in politician_id order (fewer index pages touched, ADR 0010 § 7).
 */
export async function writeLegislatureVotes(query: Query, sessionId: string, source: string, rows: LegislatureVoteRow[]): Promise<number> {
  // SRC is checked against a fixed pattern before it is placed in the SQL below.
  if (!LEGISLATURE_SOURCE.test(source)) throw new Error(`source ${source} is not <st>-legislature`);
  const SRC = source;
  for (const r of rows) {
    if (!r.externalVoteId.startsWith(`${SRC}:`)) throw new Error(`vote ${r.externalVoteId} is not a ${SRC} id; nothing written`);
  }
  const sorted = [...rows].sort((a, b) => a.politicianId.localeCompare(b.politicianId) || a.externalVoteId.localeCompare(b.externalVoteId));
  const VOTE_CASTS = ['uuid', 'uuid', 'uuid', 'text', 'text', 'text', 'timestamptz', 'text', 'bigint', 'bigint'];
  let written = 0;
  for (let i = 0; i < sorted.length; i += VOTE_BATCH) {
    const part = sorted.slice(i, i + VOTE_BATCH);
    const params: unknown[] = [];
    for (const v of part) params.push(v.politicianId, v.billId, sessionId, v.externalVoteId, v.voteQuestion, v.position, v.voteDate, v.result, v.yeaCount, v.nayCount);
    const res = await query(
      `INSERT INTO essentials.legislative_votes
         (politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count, source)
       SELECT v.*, '${SRC}' FROM (VALUES ${part.map((_, r) => ph(r, VOTE_CASTS)).join(', ')})
         AS v(politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count)
       ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO UPDATE SET
         vote_question = EXCLUDED.vote_question, position = EXCLUDED.position, vote_date = EXCLUDED.vote_date,
         result = EXCLUDED.result, yea_count = EXCLUDED.yea_count, nay_count = EXCLUDED.nay_count
       WHERE essentials.legislative_votes.source = '${SRC}'`,
      params,
    );
    if ((res.rowCount ?? 0) !== part.length) {
      throw new Error(`${part.length - (res.rowCount ?? 0)} vote row(s) already held under another source; nothing written`);
    }
    written += part.length;
  }
  return written;
}
