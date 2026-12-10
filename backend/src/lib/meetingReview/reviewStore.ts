import { pool } from '../db.js';

export type ReviewStatus = 'unreviewed' | 'proposed' | 'approved';
export type SpeakerStatus = 'unidentified' | 'non_speaker' | null;

export interface SpeakerReview {
  meetingId: string;
  label: string;
  status: ReviewStatus;
  speakerStatus: SpeakerStatus;
  displayName: string | null;
  politicianId: string | null;
  politicianSlug: string | null;
  localSlug: string | null;
  learnVoice: boolean;
  acceptedSuggestion: boolean;
  /** The suggested name a reviewer rejected for this speaker; null when none is rejected. */
  rejectedSuggestion: string | null;
  proposedBy: string | null;
  proposedAt: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
}

export type ReviewPatch = Partial<
  Pick<
    SpeakerReview,
    'speakerStatus' | 'displayName' | 'politicianId' | 'politicianSlug' | 'localSlug' | 'learnVoice' | 'acceptedSuggestion' | 'rejectedSuggestion'
  >
>;

export interface PendingMerge {
  id: string;
  meetingId: string;
  sourceLabel: string;
  targetLabel: string;
  similarity: number | null;
  verdict: string;
  proposedBy: string;
  appliedAt: string | null;
}

interface ReviewRow {
  meeting_id: string;
  label: string;
  status: ReviewStatus;
  speaker_status: 'unidentified' | 'non_speaker' | null;
  display_name: string | null;
  politician_id: string | null;
  politician_slug: string | null;
  local_slug: string | null;
  learn_voice: boolean;
  accepted_suggestion: boolean;
  rejected_suggestion: string | null;
  proposed_by: string | null;
  proposed_at: Date | string | null;
  approved_by: string | null;
  approved_at: Date | string | null;
}

interface MergeRow {
  id: string;
  meeting_id: string;
  source_label: string;
  target_label: string;
  similarity: number | null;
  verdict: string;
  proposed_by: string;
  applied_at: Date | string | null;
}

const iso = (v: Date | string | null): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString();

const REVIEW_COLUMNS = `meeting_id, label, status, speaker_status, display_name, politician_id,
  politician_slug, local_slug, learn_voice, accepted_suggestion, rejected_suggestion,
  proposed_by, proposed_at, approved_by, approved_at`;

const MERGE_COLUMNS = `id, meeting_id, source_label, target_label, similarity, verdict, proposed_by, applied_at`;

function mapReview(r: ReviewRow): SpeakerReview {
  return {
    meetingId: r.meeting_id,
    label: r.label,
    status: r.status,
    speakerStatus: r.speaker_status,
    displayName: r.display_name,
    politicianId: r.politician_id,
    politicianSlug: r.politician_slug,
    localSlug: r.local_slug,
    learnVoice: r.learn_voice,
    acceptedSuggestion: r.accepted_suggestion,
    rejectedSuggestion: r.rejected_suggestion,
    proposedBy: r.proposed_by,
    proposedAt: iso(r.proposed_at),
    approvedBy: r.approved_by,
    approvedAt: iso(r.approved_at),
  };
}

function mapMerge(r: MergeRow): PendingMerge {
  return {
    id: r.id,
    meetingId: r.meeting_id,
    sourceLabel: r.source_label,
    targetLabel: r.target_label,
    similarity: r.similarity,
    verdict: r.verdict,
    proposedBy: r.proposed_by,
    appliedAt: iso(r.applied_at),
  };
}

const PATCH_COLUMNS: Record<keyof ReviewPatch, string> = {
  speakerStatus: 'speaker_status',
  displayName: 'display_name',
  politicianId: 'politician_id',
  politicianSlug: 'politician_slug',
  localSlug: 'local_slug',
  learnVoice: 'learn_voice',
  acceptedSuggestion: 'accepted_suggestion',
  rejectedSuggestion: 'rejected_suggestion',
};

export async function listReviews(meetingId: string): Promise<SpeakerReview[]> {
  const { rows } = await pool.query<ReviewRow>(
    `SELECT ${REVIEW_COLUMNS} FROM meetings.speaker_reviews WHERE meeting_id = $1 ORDER BY label`,
    [meetingId]
  );
  return rows.map(mapReview);
}

export async function proposeChange(
  meetingId: string,
  label: string,
  patch: ReviewPatch,
  actor: string,
  seed?: ReviewPatch
): Promise<SpeakerReview> {
  // One identity at a time: a politician link and a local person exclude each other.
  const effective: ReviewPatch = { ...patch };
  const setsPolitician = (patch.politicianId ?? null) !== null || (patch.politicianSlug ?? null) !== null;
  const setsLocal = (patch.localSlug ?? null) !== null;
  if (setsPolitician && !setsLocal) effective.localSlug = null;
  else if (setsLocal && !setsPolitician) {
    effective.politicianId = null;
    effective.politicianSlug = null;
  }

  // The first proposal seeds the row with the speaker's current identity (patch wins), so a
  // later null means "cleared", not "untouched". ON CONFLICT only writes the patch columns.
  const allKeys = Object.keys(PATCH_COLUMNS) as (keyof ReviewPatch)[];
  // A new row learns no voice unless the patch asks for it (on-the-record#325): written here,
  // not left to the column default. Insert-only, so an edit never resets a row's existing choice.
  const inserted: ReviewPatch = { learnVoice: false, ...seed, ...effective };
  const patchKeys = allKeys.filter((k) => effective[k] !== undefined);
  const insertKeys = allKeys.filter((k) => inserted[k] !== undefined);
  const cols = patchKeys.map((k) => PATCH_COLUMNS[k]);
  const insertColNames = insertKeys.map((k) => PATCH_COLUMNS[k]);
  const params: unknown[] = [meetingId, label, actor, ...insertKeys.map((k) => inserted[k])];
  const insertCols = ['meeting_id', 'label', 'status', 'proposed_by', 'proposed_at', 'updated_at', ...insertColNames];
  const insertVals = ['$1', '$2', `'proposed'`, '$3', 'now()', 'now()', ...insertColNames.map((_, i) => `$${i + 4}`)];
  const updates = [
    `status = 'proposed'`,
    'proposed_by = EXCLUDED.proposed_by',
    'proposed_at = now()',
    'updated_at = now()',
    'approved_by = NULL',
    'approved_at = NULL',
    ...cols.map((c) => `${c} = EXCLUDED.${c}`),
  ];

  const { rows } = await pool.query<ReviewRow>(
    `INSERT INTO meetings.speaker_reviews (${insertCols.join(', ')})
     VALUES (${insertVals.join(', ')})
     ON CONFLICT (meeting_id, label) DO UPDATE SET ${updates.join(', ')}
     RETURNING ${REVIEW_COLUMNS}`,
    params
  );
  return mapReview(rows[0]);
}

/**
 * Records (a name) or clears (null) a rejected suggestion WITHOUT touching the review status:
 * rejecting a suggestion changes nothing that is published, so it neither needs approval nor
 * sends an approved speaker back to 'proposed'. A first write seeds the row with the speaker's
 * current identity (status 'unreviewed', learn voice off) so the row never blanks the name.
 */
export async function setRejectedSuggestion(
  meetingId: string,
  label: string,
  rejected: string | null,
  seed: ReviewPatch = {}
): Promise<SpeakerReview> {
  const inserted: ReviewPatch = { learnVoice: false, ...seed, rejectedSuggestion: rejected };
  const keys = (Object.keys(PATCH_COLUMNS) as (keyof ReviewPatch)[]).filter((k) => inserted[k] !== undefined);
  const cols = ['meeting_id', 'label', 'status', 'updated_at', ...keys.map((k) => PATCH_COLUMNS[k])];
  const vals = ['$1', '$2', `'unreviewed'`, 'now()', ...keys.map((_, i) => `$${i + 3}`)];
  const { rows } = await pool.query<ReviewRow>(
    `INSERT INTO meetings.speaker_reviews (${cols.join(', ')})
     VALUES (${vals.join(', ')})
     ON CONFLICT (meeting_id, label) DO UPDATE
       SET rejected_suggestion = EXCLUDED.rejected_suggestion, updated_at = now()
     RETURNING ${REVIEW_COLUMNS}`,
    [meetingId, label, ...keys.map((k) => inserted[k])]
  );
  return mapReview(rows[0]);
}

export async function addPendingMerge(m: Omit<PendingMerge, 'id' | 'appliedAt'>): Promise<PendingMerge> {
  const { rows } = await pool.query<MergeRow>(
    `INSERT INTO meetings.pending_merges (meeting_id, source_label, target_label, similarity, verdict, proposed_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${MERGE_COLUMNS}`,
    [m.meetingId, m.sourceLabel, m.targetLabel, m.similarity, m.verdict, m.proposedBy]
  );
  return mapMerge(rows[0]);
}

export async function listPendingMerges(meetingId: string): Promise<PendingMerge[]> {
  const { rows } = await pool.query<MergeRow>(
    `SELECT ${MERGE_COLUMNS} FROM meetings.pending_merges
      WHERE meeting_id = $1 AND applied_at IS NULL ORDER BY proposed_at`,
    [meetingId]
  );
  return rows.map(mapMerge);
}
