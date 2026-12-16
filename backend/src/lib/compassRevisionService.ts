/**
 * compassRevisionService — the review surface's data layer (ADR 0004 §7).
 *
 * WHY THIS EXISTS, AND WHY IT LOOKS LIKE THIS:
 * Migration 061 built a review workflow that was never used once. Two causes,
 * and both are design constraints here:
 *
 *   1. Its publish gate required individually approving every politician answer
 *      on the topic — 2,014 rows for `taxes`. Nothing in this file touches
 *      politician answers. Publishing is a pointer flip.
 *   2. Its one admin screen served both authors (who work in SQL) and reviewers
 *      (non-technical `Compass Stance Editor` holders — exactly ONE account holds
 *      that role today, despite four grant rows). This layer serves
 *      REVIEWERS only. Authoring happens in the author's own tooling, which
 *      writes a `status='draft'` revision row via the propose RPC.
 *
 * The reviewer never sees SQL or JSON. `getRevisionForReview` returns the
 * current and proposed text already paired rung-by-rung, with each rung's
 * disposition resolved from `rung_map`, so the UI renders prose and nothing else.
 *
 * DIFFING IS DELIBERATELY NOT DONE HERE.
 * Revisions are full snapshots, so the diff is a pure function of two strings.
 * Computing it in the browser keeps this layer free of presentation choices and
 * lets the UI mark insertions and deletions as real <ins>/<del> elements —
 * required, because a highlight alone is colour-only signalling and vanishes for
 * a screen reader (ADR 0004 §9).
 *
 * All writes go through SECURITY DEFINER RPCs (CA_0015). Authorisation is the
 * route's job via requireRole('compass_stance_editor'), matching
 * routes/compassContributor.ts. This layer does not re-authorise; it records who
 * acted.
 */

import { pool } from './db.js';
import { adminRpc } from './supabase.js';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ChangeClass = 'editorial' | 'clarifying' | 'substantive';
export type RevisionStatus =
  | 'draft'
  | 'approved'
  | 'published'
  | 'superseded'
  | 'rejected';

/** A rung's fate under a revision. Resolved from rung_map, never guessed. */
export type RungDisposition = 'unchanged' | 'reworded' | 'moved' | 'replaced';

export interface RungPair {
  value: number;
  currentText: string | null;
  proposedText: string | null;
  currentDescription: string | null;
  proposedDescription: string | null;
  /**
   * How to render this rung. `reworded` marks changes inline; `replaced` shows
   * old and new as whole blocks, because marking word-by-word would be noise
   * when nothing survived. A text differ cannot tell these apart — rung_map can.
   */
  disposition: RungDisposition;
  /** Where an answer at this rung goes. null when the rung is invalidated. */
  movesTo: number | null;
}

export interface RevisionSummary {
  id: string;
  topicId: string;
  topicKey: string;
  revision: number;
  version: number;
  changeClass: ChangeClass;
  status: RevisionStatus;
  title: string;
  publicNote: string;
  proposedAt: string;
  proposedByName: string | null;
  approvedByName: string | null;
  /** True when the ladder changed, so the reviewer knows to expect rung work. */
  ladderChanged: boolean;
}

export interface RevisionForReview extends RevisionSummary {
  shortTitle: string | null;
  questionText: string;
  rationale: string;
  reviewRef: string | null;
  rungMap: Record<string, number | 'invalidated'> | null;
  currentRevision: number;
  currentVersion: number;
  currentTitle: string;
  currentShortTitle: string | null;
  currentQuestionText: string;
  rungs: RungPair[];
  /**
   * Set when publishing would be refused, with the reason, so the UI can explain
   * it BEFORE the reviewer clicks rather than surfacing a 422 afterwards.
   */
  publishBlockedReason: string | null;
}

// ---------------------------------------------------------------------------
// Reads
// ---------------------------------------------------------------------------

/**
 * Open proposals, newest first. This is the review queue.
 * Deliberately excludes published/superseded/rejected — those belong to the
 * public record and to history, not to a queue of work.
 */
export async function listOpenRevisions(): Promise<RevisionSummary[]> {
  const { rows } = await pool.query(
    `SELECT r.id, r.topic_id, t.topic_key, r.revision, r.version,
            r.change_class::text AS change_class, r.status::text AS status,
            r.title, r.public_note, r.proposed_at,
            pu.display_name AS proposed_by_name,
            au.display_name AS approved_by_name,
            (r.rung_map IS NOT NULL) AS ladder_changed
     FROM inform.compass_topic_revisions r
     JOIN inform.compass_topics t ON t.id = r.topic_id
     LEFT JOIN public.users pu ON pu.id = r.proposed_by
     LEFT JOIN public.users au ON au.id = r.approved_by
     WHERE r.status IN ('draft', 'approved')
     ORDER BY r.proposed_at DESC`
  );
  return rows.map(mapSummary);
}

/**
 * One proposal, paired against the live revision and ready to render.
 *
 * The rung pairing is a FULL OUTER JOIN on rung value rather than a positional
 * zip: a proposal is required to carry exactly five rungs (the propose RPC
 * enforces it), but pairing by value means a malformed row surfaces as a visible
 * gap instead of silently shifting every rung by one.
 */
export async function getRevisionForReview(
  revisionId: string
): Promise<RevisionForReview | null> {
  const { rows } = await pool.query(
    `SELECT r.id, r.topic_id, t.topic_key, r.revision, r.version,
            r.change_class::text AS change_class, r.status::text AS status,
            r.title, r.short_title, r.question_text,
            r.rationale, r.public_note, r.review_ref, r.rung_map, r.proposed_at,
            pu.display_name AS proposed_by_name,
            au.display_name AS approved_by_name,
            cur.id           AS current_id,
            cur.revision     AS current_revision,
            cur.version      AS current_version,
            cur.title        AS current_title,
            cur.short_title  AS current_short_title,
            cur.question_text AS current_question_text
     FROM inform.compass_topic_revisions r
     JOIN inform.compass_topics t ON t.id = r.topic_id
     LEFT JOIN public.users pu ON pu.id = r.proposed_by
     LEFT JOIN public.users au ON au.id = r.approved_by
     JOIN inform.compass_topic_revisions cur
       ON cur.topic_id = r.topic_id AND cur.is_current
     WHERE r.id = $1`,
    [revisionId]
  );

  const row = rows[0];
  if (!row) return null;

  // Each side is narrowed to its own revision in a CTE BEFORE the join. Putting
  // the revision filter in the join/WHERE instead leaves the left side
  // unconstrained, so every proposed rung pairs with the same-numbered rung of
  // all 44 topics and the WHERE then discards the wrong survivors — a rung can
  // vanish from the result entirely. Narrow first, then join.
  const { rows: rungRows } = await pool.query(
    `WITH cur AS (
       SELECT value, text, description
       FROM inform.compass_stance_revisions WHERE topic_revision_id = $1
     ), prop AS (
       SELECT value, text, description
       FROM inform.compass_stance_revisions WHERE topic_revision_id = $2
     )
     SELECT COALESCE(c.value, p.value) AS value,
            -- Capitalize the first letter for display, matching the voter read
            -- path (ADR 0006 / #217). Applied to both sides identically, so the
            -- unchanged-vs-reworded comparison below is unaffected. Stored text
            -- stays lowercase, verb-first.
            upper(left(c.text, 1)) || substr(c.text, 2) AS current_text,
            upper(left(p.text, 1)) || substr(p.text, 2) AS proposed_text,
            c.description AS current_description, p.description AS proposed_description
     FROM cur c
     FULL OUTER JOIN prop p ON p.value = c.value
     ORDER BY 1`,
    [row.current_id, revisionId]
  );

  const rungMap = (row.rung_map ?? null) as RevisionForReview['rungMap'];

  const rungs: RungPair[] = rungRows.map((r) => {
    const value = Number(r.value);
    const mapped = rungMap ? rungMap[String(value)] : undefined;
    const textSame = r.current_text === r.proposed_text;
    const descSame = r.current_description === r.proposed_description;

    let disposition: RungDisposition;
    let movesTo: number | null = value;

    if (mapped === 'invalidated') {
      disposition = 'replaced';
      movesTo = null;
    } else if (typeof mapped === 'number' && mapped !== value) {
      disposition = 'moved';
      movesTo = mapped;
    } else if (textSame && descSame) {
      disposition = 'unchanged';
    } else {
      disposition = 'reworded';
    }

    return {
      value,
      currentText: r.current_text ?? null,
      proposedText: r.proposed_text ?? null,
      currentDescription: r.current_description ?? null,
      proposedDescription: r.proposed_description ?? null,
      disposition,
      movesTo,
    };
  });

  return {
    ...mapSummary({ ...row, ladder_changed: rungMap !== null }),
    shortTitle: row.short_title ?? null,
    questionText: row.question_text,
    rationale: row.rationale,
    reviewRef: row.review_ref ?? null,
    rungMap,
    currentRevision: Number(row.current_revision),
    currentVersion: Number(row.current_version),
    currentTitle: row.current_title,
    currentShortTitle: row.current_short_title ?? null,
    currentQuestionText: row.current_question_text,
    rungs,
    publishBlockedReason: publishBlockedReason(rungMap),
  };
}

/**
 * The public record for one topic: every revision that has ever been live,
 * newest first. Excludes drafts and rejects — CA_0011's RLS withholds them from
 * anon reads, and this path must not be the hole in that.
 */
export async function getTopicRevisionHistory(topicKey: string) {
  const { rows } = await pool.query(
    `SELECT r.id, r.revision, r.version, r.change_class::text AS change_class,
            r.status::text AS status, r.is_current,
            r.title, r.short_title, r.question_text, r.public_note, r.published_at
     FROM inform.compass_topic_revisions r
     JOIN inform.compass_topics t ON t.id = r.topic_id
     WHERE t.topic_key = $1
       AND r.status IN ('published', 'superseded')
     ORDER BY r.revision DESC`,
    [topicKey]
  );
  return rows.map((r) => ({
    id: r.id,
    revision: Number(r.revision),
    version: Number(r.version),
    changeClass: r.change_class as ChangeClass,
    status: r.status as RevisionStatus,
    isCurrent: r.is_current,
    title: r.title,
    shortTitle: r.short_title ?? null,
    questionText: r.question_text,
    publicNote: r.public_note,
    publishedAt: r.published_at,
  }));
}

// ---------------------------------------------------------------------------
// Writes — all via SECURITY DEFINER RPCs from CA_0015
// ---------------------------------------------------------------------------

export async function approveRevision(revisionId: string, actorId: string): Promise<void> {
  const { error } = await adminRpc(
    'admin_approve_topic_revision',
    { p_revision_id: revisionId, p_actor_id: actorId },
    'inform'
  );
  // Rethrow the RPC's own message unchanged — the route maps its NAMED: prefix
  // to a status code and shows the rest to a human reviewer.
  if (error) throw new Error(error.message);
}

export async function rejectRevision(
  revisionId: string,
  actorId: string,
  reason: string
): Promise<void> {
  const { error } = await adminRpc(
    'admin_reject_topic_revision',
    { p_revision_id: revisionId, p_actor_id: actorId, p_reason: reason },
    'inform'
  );
  if (error) throw new Error(error.message);
}

export async function publishRevision(
  revisionId: string,
  actorId: string
): Promise<{ published_revision: number; published_version: number; superseded_revision: number }> {
  const { data, error } = await adminRpc(
    'admin_publish_topic_revision',
    { p_revision_id: revisionId, p_actor_id: actorId },
    'inform'
  );
  if (error) throw new Error(error.message);
  return data as { published_revision: number; published_version: number; superseded_revision: number };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Mirrors the refusal in admin_publish_topic_revision so the UI can warn up
 * front. Kept as a plain function rather than a second query because it must
 * stay in lockstep with the RPC — if these two ever disagree, the RPC wins and
 * the reviewer sees a 422 they were not warned about.
 */
function publishBlockedReason(
  rungMap: Record<string, number | 'invalidated'> | null
): string | null {
  if (!rungMap) return null;
  const moved = Object.entries(rungMap)
    .filter(([k, v]) => String(v) !== k)
    .map(([k, v]) => (v === 'invalidated' ? `rung ${k} removed` : `rung ${k} → ${v}`));
  if (moved.length === 0) return null;
  return (
    `This change moves or removes rungs (${moved.join(', ')}). It is published when its ` +
    `season opens, after the re-pointing step (inform.repoint_season_answers) has written ` +
    `the season's answers, so publishing it by hand here is disabled. Reword the rungs in ` +
    `place if you need it live sooner.`
  );
}

function mapSummary(r: Record<string, unknown>): RevisionSummary {
  return {
    id: r.id as string,
    topicId: r.topic_id as string,
    topicKey: r.topic_key as string,
    revision: Number(r.revision),
    version: Number(r.version),
    changeClass: r.change_class as ChangeClass,
    status: r.status as RevisionStatus,
    title: r.title as string,
    publicNote: r.public_note as string,
    proposedAt: String(r.proposed_at),
    proposedByName: (r.proposed_by_name as string) ?? null,
    approvedByName: (r.approved_by_name as string) ?? null,
    ladderChanged: Boolean(r.ladder_changed),
  };
}

// ---------------------------------------------------------------------------
// Authoring (the revision editor)
// ---------------------------------------------------------------------------

export interface CurrentTopicContent {
  topicKey: string;
  title: string;
  shortTitle: string | null;
  questionText: string;
  revision: number;
  version: number;
  ladder: LadderRung[];
}

/**
 * One rung as the editor's left column receives it. `description` is null and the two
 * arrays are empty on a rung that has never been given the detail — which, on this corpus,
 * is most of them.
 */
export interface LadderRung {
  value: number;
  text: string;
  description: string | null;
  supporting_points: string[];
  example_perspectives: string[];
}

/**
 * The current published wording of one topic, for the editor's left column.
 * Reads the §12 content views via pool — they are not in the PostgREST types.
 */
export async function getCurrentTopicContent(topicKey: string): Promise<CurrentTopicContent> {
  const { rows } = await pool.query(
    `SELECT c.topic_key, c.title, c.short_title, c.question_text, c.revision, c.version,
            COALESCE(
              -- The detail travels with the rung. Without it the editor's left column could
              -- not show what the live revision says, so an author had nothing to carry
              -- forward and no way to notice it was about to be dropped.
              (SELECT jsonb_agg(jsonb_build_object(
                        'value', s.value,
                        'text', s.text,
                        'description', s.description,
                        'supporting_points', s.supporting_points,
                        'example_perspectives', s.example_perspectives
                      ) ORDER BY s.value)
                 FROM inform.compass_stances_current s
                WHERE s.topic_id = c.id),
              '[]'::jsonb
            ) AS ladder
       FROM inform.compass_topics_current c
      WHERE c.topic_key = $1`,
    [topicKey]
  );
  if (rows.length === 0) {
    // Same NAMED_CODE: prefix contract as the RPCs, so the route maps it to 404.
    throw new Error(`NO_SUCH_TOPIC: ${topicKey}`);
  }
  const r = rows[0];
  return {
    topicKey: r.topic_key,
    title: r.title,
    shortTitle: r.short_title ?? null,
    questionText: r.question_text,
    revision: Number(r.revision),
    version: Number(r.version),
    ladder: (r.ladder as LadderRung[]) ?? [],
  };
}

export interface ProposeRevisionInput {
  topicKey: string;
  changeClass: ChangeClass;
  title: string;
  shortTitle: string | null;
  questionText: string;
  // The three detail fields are optional and pass straight through to the RPC, which reads
  // them by these exact snake_case keys (`v_stance->>'description'`,
  // `v_stance->'supporting_points'`, `v_stance->'example_perspectives'`). An absent key
  // becomes NULL for the description and `'{}'` for either array, which is what the columns
  // already default to — so omitting them keeps the previous behaviour exactly.
  stances: {
    value: number;
    text: string;
    description?: string | null;
    supporting_points?: string[];
    example_perspectives?: string[];
  }[];
  rationale: string;
  publicNote: string;
  reviewRef: string | null;
  /** Identity map when the ladder text changed; null when it did not. */
  rungMap: Record<string, number | 'invalidated'> | null;
}

/**
 * File a proposal into the review queue via the CA_0015/CA_0016 RPC. The RPC
 * owns all content validation (BAD_LADDER, BAD_CHANGE_CLASS, ...); this wrapper
 * rethrows its NAMED_CODE: message unchanged for the route to map.
 */
export async function proposeRevision(
  input: ProposeRevisionInput,
  actorId: string
): Promise<{ revision_id: string }> {
  const { data, error } = await adminRpc(
    'admin_propose_topic_revision',
    {
      p_topic_key: input.topicKey,
      p_actor_id: actorId,
      p_change_class: input.changeClass,
      p_title: input.title,
      p_short_title: input.shortTitle,
      p_question_text: input.questionText,
      p_stances: input.stances,
      p_rationale: input.rationale,
      p_public_note: input.publicNote,
      p_review_ref: input.reviewRef,
      p_rung_map: input.rungMap,
    },
    'inform'
  );
  if (error) throw new Error(error.message);
  return { revision_id: data as string };
}
