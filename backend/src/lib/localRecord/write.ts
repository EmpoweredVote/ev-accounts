// The writer: every write is an upsert, so a run can be repeated safely.
import { itemNumberForms } from './itemNumber.js';
import type { RecordBill } from './recordBills.js';
import { externalVoteId, type Queryable } from './store.js';
import { normaliseItemNumber, sponsorSubject, type Sponsorship } from './sponsorships.js';
import { EXCEPTION_CAUSES } from './types.js';
import { queueBills } from '../recordTopics/sourceSubjects.js';
import type { CheckResult, CityScope, ExceptionCause, FeedItem, MinutesRollCall } from './types.js';

/** Year of a feed number: '2026-02' -> 2026, '21-23' -> 2021. Falls back to the Final action's year. */
function numberYear(item: FeedItem): string {
  const m = /^(\d{4}|\d{2})-/.exec(item.number);
  if (m) return m[1].length === 4 ? m[1] : String(2000 + Number(m[1]));
  return item.final ? item.final.date.slice(0, 4) : 'unknown';
}

/** The `onboard-<year>` session for a year, made when absent. `cache` holds ids already read in this run. */
async function sessionForYear(db: Queryable, city: CityScope, year: string, cache?: Map<string, string>): Promise<string> {
  const cached = cache?.get(year);
  if (cached) return cached;
  const ext = `onboard-${year}`;
  // No unique index is known for sessions, so insert only when absent, then read the id back.
  await db.query(
    `INSERT INTO essentials.legislative_sessions (id, jurisdiction, name, external_id, is_current, source)
     SELECT gen_random_uuid(), $1, $2, $3, false, 'onboard'
     WHERE NOT EXISTS (
       SELECT 1 FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $3)`,
    [city, `${year} Common Council`, ext],
  );
  const found = await db.query(
    `SELECT id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 ORDER BY id LIMIT 1`,
    [city, ext],
  );
  const id = found.rows[0].id as string;
  cache?.set(year, id);
  return id;
}

/** The session `writeFeed` uses for an item number, by the number's year ('Ord 21-05' -> onboard-2021). */
export async function sessionFor(
  db: Queryable,
  city: CityScope,
  itemNumber: string,
  cache?: Map<string, string>,
): Promise<string> {
  const m = /(\d{4}|\d{2})-\d+$/.exec(itemNumber);
  if (!m) throw new Error(`No year in item number "${itemNumber}"`);
  return sessionForYear(db, city, m[1].length === 4 ? m[1] : String(2000 + Number(m[1])), cache);
}

/**
 * The one `onboard` bill for an item number, in either year form ('Ord 21-05' = 'Ord 2021-05'). Two rows: 'ambiguous'
 * ((jurisdiction, number) is not unique, so a caller never guesses). None: null.
 */
export async function findBill(
  db: Queryable,
  city: CityScope,
  itemNumber: string,
): Promise<{ id: string; externalId: string } | 'ambiguous' | null> {
  const found = await db.query(
    `SELECT id, external_id FROM essentials.legislative_bills
     WHERE jurisdiction = $1 AND source = 'onboard' AND number = ANY($2) LIMIT 2`,
    [city, itemNumberForms(itemNumber)],
  );
  if (found.rows.length > 1) return 'ambiguous';
  const row = found.rows[0] as { id: string; external_id: string } | undefined;
  return row ? { id: row.id, externalId: row.external_id } : null;
}

/**
 * Bill rows for items proven by a heading in a city document (see recordBills.ts). Never changes a feed row. An
 * existing record-made row takes the given title: callers pass only the winning heading of what they read. No row
 * is made when the number is ambiguous.
 */
export async function writeRecordBills(
  db: Queryable,
  city: CityScope,
  bills: RecordBill[],
): Promise<{ made: number; retitled: number; skipped: number }> {
  const sessions = new Map<string, string>();
  let made = 0;
  let retitled = 0;
  let skipped = 0;
  for (const bill of bills) {
    const have = await findBill(db, city, bill.itemNumber);
    if (have === 'ambiguous' || (have && !have.externalId?.startsWith('onboard-record:'))) {
      skipped++;
      continue;
    }
    if (have) {
      const up = await db.query(
        `UPDATE essentials.legislative_bills SET title = $2 WHERE id = $1 AND title IS DISTINCT FROM $2`,
        [have.id, bill.title],
      );
      if ((up.rowCount ?? 0) > 0) {
        retitled++;
        await queueBills(db, [have.id], 'title');
      }
      continue;
    }
    const sessionId = await sessionFor(db, city, bill.itemNumber, sessions);
    const ins = await db.query(
      `INSERT INTO essentials.legislative_bills
         (id, session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label,
          passed_at, url, source)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, '', '', '', NULL, NULL, 'onboard')
       ON CONFLICT (external_id, jurisdiction) DO NOTHING
       RETURNING id`,
      [sessionId, `onboard-record:${bill.itemNumber}`, city, bill.itemNumber, bill.title],
    );
    if ((ins.rowCount ?? 0) > 0) {
      made++;
      await queueBills(db, [ins.rows[0].id], 'new');
    }
  }
  return { made, retitled, skipped };
}

/**
 * Feed entries grouped by item number (either year form), one group per number in first-seen order. The city lists
 * one item twice when it failed and was brought back under the same number: 2022 lists 'Ord 22-05 (Failed)' (failed
 * 4-5 on 2022-04-06) and 'Ord 22-05' (adopted 9-0 on 2022-06-01), same title and petitioner. The council's minutes
 * call both votes 'Ord 22-05', so it is one item with two votes, and it gets one bill row. `kept` is the entry the row
 * is written from: the one acted on last (latest first action, then the higher feed id; the later entry in the list
 * on a full tie, so the year read last still wins for an item listed in two feed years).
 */
export function groupFeedByNumber(items: FeedItem[]): { kept: FeedItem; entries: FeedItem[] }[] {
  const groups = new Map<string, FeedItem[]>();
  for (const item of items) {
    const key = normaliseItemNumber(item.itemNumber);
    const g = groups.get(key);
    if (g) g.push(item);
    else groups.set(key, [item]);
  }
  const later = (a: FeedItem, b: FeedItem): boolean => {
    const da = a.firstActionDate ?? '';
    const dbb = b.firstActionDate ?? '';
    return da !== dbb ? da > dbb : a.feedId >= b.feedId;
  };
  return [...groups.values()].map((entries) => ({
    kept: entries.reduce((best, e) => (later(e, best) ? e : best)),
    entries,
  }));
}

/**
 * Sessions (one per number year), bills, and a pending roll call for each feed Final not yet confirmed. One bill row
 * per item number (see groupFeedByNumber): an entry that is not `kept` writes no row, and its Final, if any, goes on
 * the kept entry's row. `folded` counts the entries that wrote no row of their own.
 */
export async function writeFeed(
  db: Queryable,
  city: CityScope,
  items: FeedItem[],
): Promise<{ bills: number; pending: number; folded: number }> {
  const sessionIds = new Map<string, string>();
  let bills = 0;
  let pending = 0;
  let folded = 0;

  for (const { kept: item, entries } of groupFeedByNumber(items)) {
    folded += entries.filter((e) => e.feedId !== item.feedId).length;
    const sessionId = await sessionForYear(db, city, numberYear(item), sessionIds);
    const feedExt = `onboard-${item.feedId}`;

    // A row made from a city heading becomes the feed's row (same id, so its votes and sponsors stay attached),
    // unless the feed already has its own row.
    await db.query(
      `UPDATE essentials.legislative_bills SET external_id = $2
       WHERE jurisdiction = $1 AND external_id LIKE 'onboard-record:%' AND number = ANY($3)
         AND NOT EXISTS (SELECT 1 FROM essentials.legislative_bills WHERE external_id = $2 AND jurisdiction = $1)`,
      [city, feedExt, itemNumberForms(item.itemNumber)],
    );

    // `prior` reads the row as it stood before this statement (one snapshot), so `topic_inputs_changed` says
    // whether the title or summary the topic classifier reads is new (CA_0440).
    const bill = await db.query(
      `WITH prior AS (
         SELECT title, summary FROM essentials.legislative_bills WHERE external_id = $2 AND jurisdiction = $3
       ), up AS (
       INSERT INTO essentials.legislative_bills AS b
         (id, session_id, external_id, jurisdiction, number, title, summary, raw_status, status_label,
          passed_at, url, source)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $7, $8, $9, 'onboard')
       ON CONFLICT (external_id, jurisdiction) DO UPDATE SET
         session_id = EXCLUDED.session_id, number = EXCLUDED.number, title = EXCLUDED.title,
         summary = EXCLUDED.summary, raw_status = EXCLUDED.raw_status, status_label = EXCLUDED.status_label,
         passed_at = EXCLUDED.passed_at, url = EXCLUDED.url
       RETURNING id, title, summary)
       SELECT up.id,
              NOT EXISTS (SELECT 1 FROM prior p WHERE (p.title, p.summary) IS NOT DISTINCT FROM (up.title, up.summary))
                AS topic_inputs_changed
         FROM up`,
      [
        sessionId, feedExt, city, item.itemNumber, item.title, item.synopsis ?? '', item.status,
        item.final?.outcome === 'passed' ? item.final.date : null, item.pageUrl,
      ],
    );
    bills++;
    if (bill.rows[0]?.topic_inputs_changed) await queueBills(db, [bill.rows[0].id], 'feed');

    // Every entry's Final, on the one row (each has its own date, so its own roll call).
    const finals = new Map<string, NonNullable<FeedItem['final']>>();
    for (const e of [...entries, item]) if (e.final) finals.set(e.final.date, e.final);
    for (const final of finals.values()) {
      const question = 'Final passage';
      const t = final.tally;
      await db.query(
        `INSERT INTO essentials.legislative_roll_calls AS r
           (id, city_scope, bill_id, external_vote_id, meeting_date, question, question_order, outcome,
            yes_count, no_count, abstain_count, state)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, 0, $6, $7, $8, $9, 'pending_minutes')
         ON CONFLICT (city_scope, external_vote_id) DO UPDATE SET
           outcome = EXCLUDED.outcome, yes_count = EXCLUDED.yes_count, no_count = EXCLUDED.no_count,
           abstain_count = EXCLUDED.abstain_count, meeting_date = EXCLUDED.meeting_date, updated_at = now()
         WHERE r.state = 'pending_minutes'
           AND (r.outcome, r.yes_count, r.no_count, r.abstain_count, r.meeting_date)
               IS DISTINCT FROM (EXCLUDED.outcome, EXCLUDED.yes_count, EXCLUDED.no_count, EXCLUDED.abstain_count,
                                 EXCLUDED.meeting_date)`,
        [
          city, bill.rows[0].id, externalVoteId(city, final.date, item.itemNumber, question),
          final.date, question, final.outcome, t?.yes ?? null, t?.no ?? null, t?.abstain ?? null,
        ],
      );
      pending++;
    }
  }
  return { bills, pending, folded };
}

/**
 * Confirm one roll call from a vote document (the Memorandum, later the formal Minutes). The roll call takes its
 * counts from that document; each member's vote is upserted with the name as printed. `meetingDate` is needed
 * because a parsed roll call does not carry it.
 */
export async function writeConfirmed(
  db: Queryable,
  city: CityScope,
  rc: MinutesRollCall,
  result: Extract<CheckResult, { ok: true }>,
  billId: string,
  meetingDate: string,
  voteDocId: string,
  /** What the vote rows record as their source. Only the owner-checked path passes anything else. */
  source: 'onboard-minutes' | 'owner-check' = 'onboard-minutes',
): Promise<void> {
  const xid = externalVoteId(city, meetingDate, rc.itemNumber, rc.question);
  // The upsert returns nothing when the row is already identical (no updated_at bump), so read the id back.
  const roll = await db.query(
    `WITH up AS (
       INSERT INTO essentials.legislative_roll_calls AS r
         (id, city_scope, bill_id, external_vote_id, meeting_date, question, question_order, outcome,
          yes_count, no_count, abstain_count, not_present_count, state, confirmed_from, feed_disagreement)
       VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'confirmed', $12, $13)
       ON CONFLICT (city_scope, external_vote_id) DO UPDATE SET
         bill_id = EXCLUDED.bill_id, meeting_date = EXCLUDED.meeting_date, question = EXCLUDED.question,
         question_order = EXCLUDED.question_order, outcome = EXCLUDED.outcome, yes_count = EXCLUDED.yes_count,
         no_count = EXCLUDED.no_count, abstain_count = EXCLUDED.abstain_count,
         not_present_count = EXCLUDED.not_present_count, state = 'confirmed',
         confirmed_from = EXCLUDED.confirmed_from, feed_disagreement = EXCLUDED.feed_disagreement,
         updated_at = now()
       WHERE (r.bill_id, r.meeting_date, r.question, r.question_order, r.outcome, r.yes_count, r.no_count,
              r.abstain_count, r.not_present_count, r.state, r.confirmed_from, r.feed_disagreement)
             IS DISTINCT FROM
             (EXCLUDED.bill_id, EXCLUDED.meeting_date, EXCLUDED.question, EXCLUDED.question_order,
              EXCLUDED.outcome, EXCLUDED.yes_count, EXCLUDED.no_count, EXCLUDED.abstain_count,
              EXCLUDED.not_present_count, EXCLUDED.state, EXCLUDED.confirmed_from, EXCLUDED.feed_disagreement)
       RETURNING id)
     SELECT id FROM up
     UNION ALL
     SELECT id FROM essentials.legislative_roll_calls WHERE city_scope = $1 AND external_vote_id = $3
     LIMIT 1`,
    [
      city, billId, xid, meetingDate, rc.question, rc.index, rc.outcome, rc.tally.yes, rc.tally.no,
      rc.tally.abstain, result.votes.filter((v) => v.position === 'absent').length, voteDocId,
      result.feedDisagreement,
    ],
  );
  const rollCallId: string = roll.rows[0].id;

  const rows = result.votes.map((v) => ({
    politicianId: v.politicianId, position: v.position, nameAsPrinted: v.nameAsPrinted, workedOut: v.workedOut,
  }));
  if (rows.length) await db.query(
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
      billId, xid, rc.question, meetingDate, rc.outcome, rc.tally.yes, rc.tally.no, rollCallId, voteDocId,
      JSON.stringify(rows), source,
    ],
  );

  // The latest vote document governs: drop votes of this roll call that it no longer contains.
  await db.query(
    `DELETE FROM essentials.legislative_votes WHERE roll_call_id = $1::uuid AND politician_id <> ALL($2::uuid[])`,
    [rollCallId, rows.map((r) => r.politicianId)],
  );
}

/**
 * Log something a person must look at. One row per (city, cause, subject). A resolved row stays resolved when the
 * detail is unchanged; if the detail changed, it is reopened (opened_at restarts) and the old resolution is cleared.
 */
export async function recordException(
  db: Queryable,
  city: CityScope,
  runId: string,
  cause: ExceptionCause,
  subject: string,
  detail: unknown,
): Promise<void> {
  if (!(EXCEPTION_CAUSES as readonly string[]).includes(cause)) throw new Error(`Unknown exception cause "${cause}"`);
  await db.query(
    `INSERT INTO essentials.local_record_exceptions AS e (id, city_scope, run_id, cause, subject, detail, opened_at)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, $5::jsonb, now())
     ON CONFLICT (city_scope, cause, subject) DO UPDATE SET
       run_id = EXCLUDED.run_id,
       opened_at = CASE WHEN e.detail IS DISTINCT FROM EXCLUDED.detail AND e.status = 'resolved'
                        THEN now() ELSE e.opened_at END,
       updated_at = now(),
       status = CASE WHEN e.detail IS DISTINCT FROM EXCLUDED.detail THEN 'open' ELSE e.status END,
       resolved_by = CASE WHEN e.detail IS DISTINCT FROM EXCLUDED.detail THEN NULL ELSE e.resolved_by END,
       resolution = CASE WHEN e.detail IS DISTINCT FROM EXCLUDED.detail THEN NULL ELSE e.resolution END,
       detail = EXCLUDED.detail`,
    [city, runId, cause, subject, JSON.stringify(detail ?? {})],
  );
}

/**
 * Write who sponsored and co-sponsored each item and amendment. Every row is an upsert on (bill, amendment, member).
 * Nothing is ever deleted. The writer is a guard as well as a writer, because the weekly job reads sources at
 * different times (the feed every week, a document only when it is new):
 *   - A subject with an open sponsor_disagrees exception is never written: a person must settle it first.
 *   - A subject that already has stored rows is written only when what was read names exactly the same members in
 *     the same roles. Any difference (a member added, a member missing, a role changed) raises sponsor_disagrees with
 *     both sets and writes nothing for that subject.
 * Stored rows are compared for every subject that has rows to write, and for every subject in `subjectsRead`.
 */
export async function writeSponsorships(
  db: Queryable,
  city: CityScope,
  runId: string,
  rows: Sponsorship[],
  opts: { subjectsRead: Set<string> },
): Promise<{ written: number; unknownItems: number; dropped: number; keptStored: number }> {
  let written = 0;
  let unknownItems = 0;
  let dropped = 0;
  // Packet-only subjects already stored with the same members: left exactly as stored (a packet never rewrites a row).
  let keptStored = 0;

  const bySubject = new Map<string, { itemNumber: string; label: string | null; rows: Sponsorship[] }>();
  for (const r of rows) {
    const subject = sponsorSubject(r.itemNumber, r.label);
    const g = bySubject.get(subject);
    if (g) g.rows.push(r);
    else bySubject.set(subject, { itemNumber: r.itemNumber, label: r.label, rows: [r] });
  }
  // A subject read from the source that produced no rows is still compared with what is stored.
  for (const subject of opts.subjectsRead) {
    if (bySubject.has(subject)) continue;
    const at = subject.indexOf(' / ');
    bySubject.set(subject, {
      itemNumber: at < 0 ? subject : subject.slice(0, at),
      label: at < 0 ? null : subject.slice(at + 3),
      rows: [],
    });
  }

  // Subjects held for a person: an open disagreement (from this run, the first load or an earlier week).
  const heldRows = await db.query(
    `SELECT subject FROM essentials.local_record_exceptions WHERE city_scope = $1 AND cause = 'sponsor_disagrees' AND status = 'open'`,
    [city],
  );
  const held = new Set((heldRows.rows as { subject: string }[]).map((x) => x.subject));

  for (const [subject, group] of bySubject) {
    if (held.has(subject)) {
      dropped += group.rows.length;
      continue;
    }
    const bill = await findBill(db, city, group.itemNumber);
    if (bill === 'ambiguous') {
      // (jurisdiction, number) is not unique: never guess which bill a sponsor belongs to.
      unknownItems++;
      dropped += group.rows.length;
      await recordException(db, city, runId, 'unknown_item', subject, { reason: 'ambiguous_bill', number: group.itemNumber });
      continue;
    }
    const billId: string | undefined = bill?.id;
    if (!billId) {
      unknownItems++;
      dropped += group.rows.length;
      await recordException(db, city, runId, 'unknown_item', subject, { itemNumber: group.itemNumber, reason: 'no_bill' });
      continue;
    }

    // What is stored for this subject, compared with what was read, as "member:role" pairs.
    const pair = (id: string, role: string) => `${id}:${role}`;
    const readSet = [...new Set(group.rows.map((r) => pair(r.politicianId, r.role)))].sort();
    if (group.rows.length > 0 || opts.subjectsRead.has(subject)) {
      // Labels compared without leading zeros, as the first load's apply does: "Amendment 01" = "Amendment 1".
      const stored = await db.query(
        `SELECT politician_id, role, amendment_label FROM essentials.legislative_sponsorships
         WHERE bill_id = $1
           AND regexp_replace(coalesce(amendment_label, ''), ' 0*([0-9]+)$', ' \\1') = regexp_replace(coalesce($2, ''), ' 0*([0-9]+)$', ' \\1')`,
        [billId, group.label],
      );
      const storedRows = stored.rows as { politician_id: string; role: string; amendment_label?: string | null }[];
      // Stored only under another padding of the label ("Amendment 1" for a read "Amendment 01").
      const paddedOnly = storedRows.length > 0
        && storedRows.every((x) => x.amendment_label !== undefined && (x.amendment_label ?? null) !== group.label);
      const storedSet = [...new Set(storedRows.map((x) => pair(x.politician_id, x.role)))].sort();
      if (storedSet.length > 0 && storedSet.join('|') !== readSet.join('|')) {
        dropped += group.rows.length;
        await recordException(db, city, runId, 'sponsor_disagrees', subject, {
          reason: 'stored_differs',
          stored: storedSet,
          read: readSet,
          sentences: [...new Set(group.rows.map((r) => r.sentence))],
        });
        continue;
      }
      // Only packets read this subject and a row is already stored with the same members: keep the stored row as it
      // is (its sentence, source and document stay those of the governing source). Never an INSERT or UPDATE.
      // The same when the stored label differs only in padding, from any source: an existing row is never changed,
      // and writing under the read label would add a twin.
      if (storedSet.length > 0 && group.rows.length > 0 && (paddedOnly || group.rows.every((r) => r.sourceKind === 'packet'))) {
        keptStored++;
        continue;
      }
    }

    const count = new Map<string, number>();
    for (const r of group.rows) count.set(r.politicianId, (count.get(r.politicianId) ?? 0) + 1);

    for (const r of group.rows) {
      if ((count.get(r.politicianId) ?? 0) > 1) continue; // raised once below, per person
      if (!r.sourceDocumentId) {
        dropped++;
        await recordException(db, city, runId, 'sponsor_unresolved', subject, {
          reason: 'no_document',
          politicianId: r.politicianId,
          nameAsPrinted: r.nameAsPrinted,
          sourceKind: r.sourceKind,
        });
        continue;
      }
      await db.query(
        `INSERT INTO essentials.legislative_sponsorships AS s
           (id, city_scope, bill_id, amendment_label, politician_id, role, name_as_printed, sentence, source_kind,
            source_document_id, document_page, synopsis)
         VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         ON CONFLICT (bill_id, coalesce(amendment_label, ''), politician_id) DO UPDATE SET
           role = EXCLUDED.role,
           name_as_printed = EXCLUDED.name_as_printed,
           sentence = EXCLUDED.sentence,
           source_kind = EXCLUDED.source_kind,
           source_document_id = EXCLUDED.source_document_id,
           -- Page and synopsis describe the source document: a new document brings its own (or none); the same
           -- document read without them (a run that did not lay the PDF out) keeps what is stored.
           document_page = CASE WHEN EXCLUDED.source_document_id = s.source_document_id
                                THEN coalesce(EXCLUDED.document_page, s.document_page) ELSE EXCLUDED.document_page END,
           synopsis = CASE WHEN EXCLUDED.source_document_id = s.source_document_id
                           THEN coalesce(EXCLUDED.synopsis, s.synopsis) ELSE EXCLUDED.synopsis END,
           updated_at = now()`,
        [
          city, billId, r.label, r.politicianId, r.role, r.nameAsPrinted, r.sentence, r.sourceKind, r.sourceDocumentId,
          r.documentPage ?? null, r.label ? r.synopsis ?? null : null,
        ],
      );
      written++;
    }

    const twice = [...count].filter(([, n]) => n > 1).map(([id]) => id);
    if (twice.length > 0) {
      dropped += group.rows.filter((r) => twice.includes(r.politicianId)).length;
      await recordException(db, city, runId, 'sponsor_disagrees', subject, {
        reason: 'same_person_twice',
        people: twice.map((id) => {
          const mine = group.rows.filter((r) => r.politicianId === id);
          return { politicianId: id, roles: mine.map((r) => r.role), sentences: mine.map((r) => r.sentence) };
        }),
      });
    }
  }
  return { written, unknownItems, dropped, keptStored };
}
