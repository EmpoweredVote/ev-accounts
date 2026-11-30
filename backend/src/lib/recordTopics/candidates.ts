/**
 * Stance-research candidates from the legislative record (plan §7, design §9b). Pure: SQL text and ordering only;
 * scripts/record-topics/candidate-record-items.ts runs it.
 *
 * A candidate is an item the politician voted on or sponsored that carries a subject the topic points at
 * (essentials.compass_topic_subjects). The topic's category Other box is added only with `widen`: check 1
 * (2026-11-30) found it made lists about 15 times too long, because every topic in a category shares it.
 *
 * 🔴 A tag finds a candidate; it is never evidence. The researcher reads and cites the item itself, and a cached
 * bill_question_links verdict is a lead, not a source (spec §10, risk 3; ruling 2026-11-30).
 *
 * A person's record is not one level: a former member of Congress who now holds a state seat carries their House
 * votes on the same row (check 1, Rob Bishop; CA_0358 covers 59 such people). Every candidate is labelled with the
 * level of the ITEM, from legislative_bills.jurisdiction, never the person's current seat.
 */

export type Level = 'federal' | 'state' | 'local';

/** The level of an item from legislative_bills.jurisdiction (same reading as codebook.ts renderBill). */
export function jurisdictionLevel(j: string | null | undefined): Level {
  const s = (j ?? '').trim();
  if (s === 'federal') return 'federal';
  if (/^(place|county|ocd-division):/.test(s) || /-[a-z]{2}$/.test(s)) return 'local';
  return 'state';
}

/**
 * $1 politician id. One row per (item, act). Four arms, each on an index that leads with its filter column:
 * votes by politician_id (idx_leg_vote); council votes driven FROM legislative_roll_calls (a few hundred rows) into
 * votes by roll_call_id (idx_leg_votes_roll_call_id, CA_0431), so a council lookup never reads all of a person's vote
 * rows (check 1 found the other order did); bills by sponsor_id; cosponsors and council sponsorships by politician_id.
 */
export const PERSON_ACTS_SQL = `
  SELECT v.bill_id, 'vote'::text AS act, v.position AS detail, v.vote_date::date AS acted_on
    FROM essentials.legislative_votes v
   WHERE v.politician_id = $1 AND v.bill_id IS NOT NULL
  UNION ALL
  SELECT r.bill_id, 'vote', lv.position, r.meeting_date::date
    FROM essentials.legislative_roll_calls r
    JOIN LATERAL (SELECT v.position FROM essentials.legislative_votes v
                   WHERE v.roll_call_id = r.id AND v.politician_id = $1 LIMIT 1) lv ON true
   WHERE r.bill_id IS NOT NULL
  UNION ALL
  SELECT b.id, 'sponsor', NULL, b.introduced_at::date FROM essentials.legislative_bills b WHERE b.sponsor_id = $1
  UNION ALL
  SELECT c.bill_id, 'cosponsor', NULL, NULL FROM essentials.legislative_bill_cosponsors c WHERE c.politician_id = $1
  UNION ALL
  SELECT s.bill_id, s.role, s.amendment_label, NULL FROM essentials.legislative_sponsorships s WHERE s.politician_id = $1`;

/**
 * $1 politician id, $2 topic id, $3 topic version served by the season, $4 widen (boolean).
 * Item tags count unless suppressed (held tags are internal; stance research is not voter-facing).
 */
export const CANDIDATES_SQL = `
  WITH acts AS (${PERSON_ACTS_SQL}),
  subjects AS (SELECT subject_key FROM essentials.compass_topic_subjects WHERE topic_id = $2),
  cats AS (SELECT category_id FROM inform.compass_topic_categories WHERE topic_id = $2),
  hits AS (
    SELECT t.bill_id,
           array_agg(DISTINCT t.subject_key) FILTER (WHERE t.subject_key IN (SELECT subject_key FROM subjects)) AS via_subjects,
           bool_or(t.category_id IN (SELECT category_id FROM cats)) AS via_other
      FROM essentials.bill_subject_tags t
     WHERE t.bill_id IN (SELECT bill_id FROM acts) AND t.status <> 'suppressed'
       AND (t.subject_key IN (SELECT subject_key FROM subjects) OR ($4::boolean AND t.category_id IN (SELECT category_id FROM cats)))
     GROUP BY t.bill_id)
  SELECT h.bill_id::text, b.jurisdiction, coalesce(b.number, '') AS number, coalesce(b.title, '') AS title,
         coalesce(h.via_subjects, '{}') AS via_subjects, coalesce(h.via_other, false) AND h.via_subjects IS NULL AS other_only,
         (SELECT jsonb_agg(jsonb_build_object('act', a.act, 'detail', a.detail, 'on', a.acted_on) ORDER BY a.acted_on DESC NULLS LAST)
            FROM acts a WHERE a.bill_id = h.bill_id) AS acts,
         ql.verdict, ql.reason AS verdict_reason,
         (SELECT array_agg(DISTINCT o.topic_version ORDER BY o.topic_version) FROM essentials.bill_question_links o
           WHERE o.bill_id = h.bill_id AND o.topic_id = $2 AND o.topic_version <> $3) AS other_versions
    FROM hits h
    JOIN essentials.legislative_bills b ON b.id = h.bill_id
    LEFT JOIN essentials.bill_question_links ql ON ql.bill_id = h.bill_id AND ql.topic_id = $2 AND ql.topic_version = $3`;

export interface CandidateAct { act: string; detail: string | null; on: string | null }
export interface Candidate {
  bill_id: string;
  jurisdiction: string;
  number: string;
  title: string;
  via_subjects: string[];
  /** Reached only through the category Other box (`widen`). */
  other_only: boolean;
  acts: CandidateAct[];
  /** Cached judgement for THIS topic version, if any. A lead, never a source. */
  verdict: 'speaks' | 'does_not' | null;
  verdict_reason: string | null;
  /** Versions this item was judged at before; a link at another version is stale for this one. */
  other_versions: number[] | null;
}

const latest = (c: Candidate) => c.acts.reduce((m, a) => (a.on && a.on > m ? a.on : m), '');
const voted = (c: Candidate) => c.acts.some((a) => a.act === 'vote');

/**
 * Order for reading: subject-tagged items before Other-box ones, then items that reached a recorded vote, then the
 * most recent act first, then number. Deterministic, so two runs list the same first 40.
 */
export function orderCandidates<T extends Candidate>(cs: T[]): T[] {
  return [...cs].sort((a, b) =>
    Number(a.other_only) - Number(b.other_only)
    || Number(voted(b)) - Number(voted(a))
    || latest(b).localeCompare(latest(a))
    || a.number.localeCompare(b.number)
    || a.bill_id.localeCompare(b.bill_id));
}

export const CANDIDATE_CAP = 40;
