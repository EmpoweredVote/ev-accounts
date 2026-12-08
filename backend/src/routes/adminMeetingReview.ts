/**
 * adminMeetingReview.ts — /api/admin/meetings/:id/review* handlers for the web meeting review page.
 *
 * Open to admins AND meeting_reviewer role holders. Auth is attached PER ROUTE (not router.use)
 * so every other /api/admin/meetings/* path falls through to the admin-only adminMeetings router.
 * Reviewer edits are proposals (reviewStore.proposeChange); an admin approves them later.
 */
import { Router, type Request, type Response } from 'express';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { requireAdmin } from '../middleware/requireAdmin.js';
import { requireMeetingReviewer, isAdminUser } from '../middleware/requireMeetingReviewer.js';
import { pool } from '../lib/db.js';
import { logAdminAction } from '../lib/adminService.js';
import { readReviewJson, signedAudioUrl } from '../lib/meetingReview/reviewFiles.js';
import { approveMeeting } from '../lib/meetingReview/approve.js';
import { applyMerge, mergeVerdict, voiceSimilarity } from '../lib/meetingReview/merge.js';
import {
  listReviews,
  listPendingMerges,
  addPendingMerge,
  proposeChange,
  setRejectedSuggestion,
  type ReviewPatch,
  type SpeakerReview,
} from '../lib/meetingReview/reviewStore.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NAME_MAX = 200;

const guard = [requireAuth, requireMeetingReviewer];

function actorId(req: Request): string {
  return (req as AuthenticatedRequest).userId ?? 'unknown';
}

const fail = (res: Response, status: number, code: string, message: string) =>
  void res.status(status).json({ code, message });
const serverError = (res: Response, tag: string, err: unknown) => {
  console.error(`[${tag}] error:`, err);
  fail(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred');
};

interface Suggestion {
  name: string;
  source: string;
  politicianId?: string | null;
  localSlug?: string | null;
}

interface RawSuggestionFile {
  suggestions?: Array<{
    label: string;
    prefill_name?: string | null;
    lookup?: { source?: string; politician_id?: string | null; local_slug?: string | null };
  }>;
}

/** label -> verified suggestion (only entries with a prefill_name). Empty when the file is absent. */
async function loadSuggestions(meetingId: string): Promise<Map<string, Suggestion>> {
  const out = new Map<string, Suggestion>();
  const file = await readReviewJson<RawSuggestionFile>(meetingId, 'name_suggestions.json');
  for (const s of file?.suggestions ?? []) {
    if (!s.prefill_name) continue;
    out.set(s.label, {
      name: s.prefill_name,
      source: s.lookup?.source ?? 'transcript',
      politicianId: s.lookup?.politician_id ?? null,
      localSlug: s.lookup?.local_slug ?? null,
    });
  }
  return out;
}

interface SpeakerRow {
  label: string;
  display_name: string | null;
  politician_id: string | null;
  politician_slug: string | null;
  local_slug: string | null;
  id_method: string | null;
  confidence: number | null;
}

/**
 * Whether the "learn this voice" switch is shown. Shared rule (a Python twin mirrors it):
 * learn only when speaker_status is null and (politician_id is set, or
 * (local_slug is set and that local person's role is not 'public_comment')).
 * Where a review row exists its identity fields are authoritative (no fallback to the speaker).
 */
function canLearnVoice(sp: SpeakerRow, review: SpeakerReview | null, roles: Map<string, string>): boolean {
  if ((review?.speakerStatus ?? null) !== null) return false;
  // A review row is seeded from the speaker on first proposal, so its identity is authoritative.
  const politicianId = review ? review.politicianId : sp.politician_id;
  const localSlug = review ? review.localSlug : sp.local_slug;
  if (politicianId) return true;
  if (localSlug) return roles.get(localSlug) !== 'public_comment';
  return false;
}

/**
 * canLearnVoice for a review row that was just written, so the page can show or hide the switch
 * without reloading (a name linked to a politician shows it at once; a typed name hides it).
 * The row is authoritative, so the speaker row is not consulted; the role lookup is the same as GET's.
 */
async function canLearnVoiceAfter(review: SpeakerReview): Promise<boolean> {
  const roles = new Map<string, string>();
  if (review.speakerStatus === null && !review.politicianId && review.localSlug) {
    const { rows } = await pool.query<{ slug: string; role: string }>(
      `SELECT slug, role FROM meetings.local_people WHERE slug = ANY($1)`,
      [[review.localSlug]]
    );
    for (const r of rows) roles.set(r.slug, r.role);
  }
  return canLearnVoice(NO_SPEAKER, review, roles);
}
const NO_SPEAKER: SpeakerRow = {
  label: '', display_name: null, politician_id: null, politician_slug: null, local_slug: null, id_method: null, confidence: null,
};

const router = Router();

// GET /api/admin/meetings/review/local-people?q= — registered before /:id routes.
router.get('/review/local-people', ...guard, async (req: Request, res: Response): Promise<void> => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  try {
    const { rows } = await pool.query<{ slug: string; name: string; role: string }>(
      `SELECT slug, name, role FROM meetings.local_people WHERE name ILIKE $1 ORDER BY name LIMIT 20`,
      [`%${q}%`]
    );
    res.status(200).json(rows.map((r) => ({ slug: r.slug, name: r.name, role: r.role })));
  } catch (err) {
    serverError(res, 'GET /admin/meetings/review/local-people', err);
  }
});

router.get('/:id/review', ...guard, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string;
  if (!UUID_REGEX.test(id)) return fail(res, 422, 'INVALID_ID', 'Invalid UUID format');
  try {
    const { rows: meetingRows } = await pool.query(
      `SELECT status, event_kind, playback_kind, audio_source, processing_metadata
         FROM meetings.meetings WHERE id = $1`,
      [id]
    );
    if (meetingRows.length === 0) return fail(res, 404, 'NOT_FOUND', 'Meeting not found');
    const m = meetingRows[0];

    const [{ rows: speakerRows }, { rows: segRows }, reviews, pendingMerges, diarization, suggestions] =
      await Promise.all([
        pool.query<SpeakerRow>(
          `SELECT label, display_name, politician_id, politician_slug, local_slug, id_method, confidence
             FROM meetings.speakers WHERE meeting_id = $1 ORDER BY label`,
          [id]
        ),
        pool.query<{ label: string; start_time: number; end_time: number }>(
          `SELECT sp.label, s.start_time, s.end_time
             FROM meetings.segments s JOIN meetings.speakers sp ON sp.id = s.speaker_id
            WHERE s.meeting_id = $1`,
          [id]
        ),
        listReviews(id),
        listPendingMerges(id),
        readReviewJson<unknown>(id, 'diarization.json'),
        loadSuggestions(id),
      ]);

    const reviewByLabel = new Map(reviews.map((r) => [r.label, r]));
    const slugs = new Set<string>();
    for (const sp of speakerRows) if (sp.local_slug) slugs.add(sp.local_slug);
    for (const r of reviews) if (r.localSlug) slugs.add(r.localSlug);
    const roles = new Map<string, string>();
    if (slugs.size > 0) {
      const { rows } = await pool.query<{ slug: string; role: string }>(
        `SELECT slug, role FROM meetings.local_people WHERE slug = ANY($1)`,
        [[...slugs]]
      );
      for (const r of rows) roles.set(r.slug, r.role);
    }

    const segsByLabel = new Map<string, Array<{ start: number; end: number }>>();
    for (const s of segRows) {
      const list = segsByLabel.get(s.label) ?? [];
      list.push({ start: Number(s.start_time), end: Number(s.end_time) });
      segsByLabel.set(s.label, list);
    }

    const meta = (m.processing_metadata ?? {}) as { gate_verdict?: string | null; gate_coverage?: number | null };
    const audioUrl =
      typeof m.audio_source === 'string' && m.audio_source.startsWith('/') ? await signedAudioUrl(id) : null;

    res.status(200).json({
      meetingId: id,
      status: m.status,
      eventKind: m.event_kind ?? null,
      playbackKind: m.playback_kind ?? null,
      gate: { verdict: meta.gate_verdict ?? null, coverage: meta.gate_coverage ?? null },
      audioUrl,
      filesPresent: diarization !== null,
      speakers: speakerRows.map((sp) => {
        const segs = segsByLabel.get(sp.label) ?? [];
        const review = reviewByLabel.get(sp.label) ?? null;
        return {
          label: sp.label,
          current: {
            displayName: sp.display_name,
            politicianId: sp.politician_id,
            politicianSlug: sp.politician_slug,
            localSlug: sp.local_slug,
            idMethod: sp.id_method,
            confidence: sp.confidence,
          },
          review,
          clips: [...segs].sort((a, b) => b.end - b.start - (a.end - a.start)).slice(0, 3),
          segmentCount: segs.length,
          suggestion: suggestions.get(sp.label) ?? null,
          canLearnVoice: canLearnVoice(sp, review, roles),
        };
      }),
      pendingMerges,
      viewerIsAdmin: await isAdminUser(actorId(req)),
    });
  } catch (err) {
    serverError(res, 'GET /admin/meetings/:id/review', err);
  }
});

/** Pipeline placeholder names (on-the-record normalize_identity) and the speaker_status each one means. */
const PLACEHOLDER_STATUS: Record<string, 'unidentified' | 'non_speaker'> = {
  'unidentified speaker': 'unidentified',
  'non-speaker': 'non_speaker',
};

/** A marked speaker (unidentified / non_speaker) carries no identity: name and every link are null. */
const MARKED_IDENTITY = { displayName: null, politicianId: null, politicianSlug: null, localSlug: null } as const;

/**
 * The speaker's current identity, used to seed a review row on its first proposal. Mirrors the
 * backfill's normalize_identity: a placeholder name seeds the matching speaker_status, no identity.
 */
function seedOf(r: Partial<SpeakerRow>): ReviewPatch {
  const placeholder = PLACEHOLDER_STATUS[(r.display_name ?? '').trim().toLowerCase()];
  if (placeholder) return { ...MARKED_IDENTITY, speakerStatus: placeholder };
  return {
    displayName: r.display_name ?? null,
    politicianId: r.politician_id ?? null,
    politicianSlug: r.politician_slug ?? null,
    localSlug: r.local_slug ?? null,
    speakerStatus: null,
  };
}

/** Validates the meeting id and label; sends 422/404 itself and returns null on failure. */
async function resolveLabel(req: Request, res: Response): Promise<{ id: string; label: string; seed: ReviewPatch } | null> {
  const id = req.params.id as string;
  const label = req.params.label as string;
  if (!UUID_REGEX.test(id)) { fail(res, 422, 'INVALID_ID', 'Invalid UUID format'); return null; }
  const { rows } = await pool.query(
    `SELECT display_name, politician_id, politician_slug, local_slug
       FROM meetings.speakers WHERE meeting_id = $1 AND label = $2 LIMIT 1`,
    [id, label]
  );
  if (rows.length === 0) { fail(res, 404, 'NOT_FOUND', 'Unknown speaker label'); return null; }
  return { id, label, seed: seedOf(rows[0] as Partial<SpeakerRow>) };
}

type PatchBuilder = (
  req: Request,
  ctx: { id: string; label: string; seed: ReviewPatch }
) => Promise<ReviewPatch | { error: string }> | ReviewPatch | { error: string };

/** One reviewer mutation: validate, propose, log, return the updated SpeakerReview. */
function speakerRoute(path: string, verb: string, build: PatchBuilder) {
  router.post(`/:id/review/speakers/:label/${path}`, ...guard, async (req: Request, res: Response): Promise<void> => {
    try {
      const target = await resolveLabel(req, res);
      if (!target) return;
      const patch = await build(req, target);
      if ('error' in patch && typeof patch.error === 'string') return fail(res, 422, 'VALIDATION_ERROR', patch.error);
      const review = await proposeChange(target.id, target.label, patch as ReviewPatch, actorId(req), target.seed);
      await logAdminAction(actorId(req), `meeting_review_${verb}`, null, {
        meetingId: target.id,
        label: target.label,
        patch,
      });
      res.status(200).json({ ...review, canLearnVoice: await canLearnVoiceAfter(review) });
    } catch (err) {
      serverError(res, `POST /admin/meetings/:id/review/speakers/:label/${path}`, err);
    }
  });
}

const cleanName = (v: unknown): string | null => {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t.length > 0 && t.length <= NAME_MAX ? t : null;
};
const NAME_ERR = `name is required (1-${NAME_MAX} characters)`;

speakerRoute('name', 'name', (req) => {
  const name = cleanName(req.body?.name);
  if (!name) return { error: NAME_ERR };
  return { displayName: name, politicianId: null, politicianSlug: null, localSlug: null, speakerStatus: null };
});

speakerRoute('link', 'link', (req) => {
  const { politicianId, politicianSlug } = req.body ?? {};
  const name = cleanName(req.body?.name);
  if (typeof politicianId !== 'string' || !UUID_REGEX.test(politicianId)) return { error: 'politicianId must be a UUID' };
  // Slug is optional: most politicians have none (approve fills it from essentials when one exists).
  if (politicianSlug != null && typeof politicianSlug !== 'string') return { error: 'politicianSlug must be a string or null' };
  if (!name) return { error: NAME_ERR };
  return { politicianId, politicianSlug: typeof politicianSlug === 'string' && politicianSlug.trim() ? politicianSlug.trim() : null, displayName: name, speakerStatus: null };
});

speakerRoute('unlink', 'unlink', () => ({ politicianId: null, politicianSlug: null }));

speakerRoute('local-person', 'local_person', async (req) => {
  const slug = req.body?.localSlug;
  const name = cleanName(req.body?.name);
  if (typeof slug !== 'string' || slug.trim() === '') return { error: 'localSlug is required' };
  if (!name) return { error: NAME_ERR };
  const { rows } = await pool.query(`SELECT 1 FROM meetings.local_people WHERE slug = $1 LIMIT 1`, [slug]);
  if (rows.length === 0) return { error: 'Unknown local person' };
  return { localSlug: slug, displayName: name, speakerStatus: null };
});

speakerRoute('clear-local-person', 'clear_local_person', () => ({ localSlug: null }));

speakerRoute('mark', 'mark', (req) => {
  const status = req.body?.status;
  if (status !== null && status !== 'unidentified' && status !== 'non_speaker') {
    return { error: "status must be 'unidentified', 'non_speaker' or null" };
  }
  // Marking clears the identity; un-marking (null) leaves whatever identity the row has.
  return status === null ? { speakerStatus: null } : { ...MARKED_IDENTITY, speakerStatus: status };
});

speakerRoute('learn', 'learn', (req) => {
  if (typeof req.body?.learn !== 'boolean') return { error: 'learn must be a boolean' };
  return { learnVoice: req.body.learn };
});

/**
 * A suggestion is rejected while the review row holds that exact name; a new name shows again.
 * The web page applies the same rule to `review.rejectedSuggestion` (on-the-record lib/speakerCard.ts).
 */
const isRejected = (s: Suggestion, review: Pick<SpeakerReview, 'rejectedSuggestion'> | null | undefined): boolean =>
  (review?.rejectedSuggestion ?? null) === s.name;

/**
 * Patch that applies a verified suggestion. Never sets a politician and a local person together.
 * Accepting clears an earlier rejection.
 */
function suggestionPatch(s: Suggestion): ReviewPatch {
  const patch: ReviewPatch = { displayName: s.name, acceptedSuggestion: true, rejectedSuggestion: null, speakerStatus: null };
  if (s.politicianId) {
    patch.politicianId = s.politicianId;
    patch.politicianSlug = null; // the suggestion file carries no slug
  } else if (s.localSlug) {
    patch.localSlug = s.localSlug;
  }
  return patch;
}

speakerRoute('accept-suggestion', 'accept_suggestion', async (_req, { id, label }) => {
  const s = (await loadSuggestions(id)).get(label);
  if (!s) return { error: 'No suggestion for this speaker' };
  return suggestionPatch(s);
});

/**
 * Reject / undo a suggestion: records or clears the rejected name on the review row. Not a
 * proposal (it changes nothing that is published), so the review status is left as it is.
 */
function rejectionRoute(path: string, verb: string, reject: boolean) {
  router.post(`/:id/review/speakers/:label/${path}`, ...guard, async (req: Request, res: Response): Promise<void> => {
    try {
      const target = await resolveLabel(req, res);
      if (!target) return;
      const s = (await loadSuggestions(target.id)).get(target.label);
      if (reject && !s) return fail(res, 422, 'VALIDATION_ERROR', 'No suggestion for this speaker');
      const rejected = reject && s ? s.name : null;
      const review = await setRejectedSuggestion(target.id, target.label, rejected, target.seed);
      await logAdminAction(actorId(req), `meeting_review_${verb}`, null, {
        meetingId: target.id,
        label: target.label,
        suggestion: s?.name ?? null,
      });
      res.status(200).json(review);
    } catch (err) {
      serverError(res, `POST /admin/meetings/:id/review/speakers/:label/${path}`, err);
    }
  });
}

rejectionRoute('reject-suggestion', 'reject_suggestion', true);
rejectionRoute('unreject-suggestion', 'unreject_suggestion', false);

router.post('/:id/review/accept-suggestions', ...guard, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string;
  if (!UUID_REGEX.test(id)) return fail(res, 422, 'INVALID_ID', 'Invalid UUID format');
  try {
    const [suggestions, { rows }, reviews] = await Promise.all([
      loadSuggestions(id),
      pool.query<SpeakerRow>(`SELECT label, display_name, politician_id, politician_slug, local_slug FROM meetings.speakers WHERE meeting_id = $1 ORDER BY label`, [id]),
      listReviews(id),
    ]);
    const reviewByLabel = new Map(reviews.map((r) => [r.label, r]));
    const accepted: string[] = [];
    for (const row of rows) {
      const label = row.label;
      const s = suggestions.get(label);
      if (!s || isRejected(s, reviewByLabel.get(label))) continue;
      await proposeChange(id, label, suggestionPatch(s), actorId(req), seedOf(row));
      accepted.push(label);
    }
    await logAdminAction(actorId(req), 'meeting_review_accept_suggestions', null, { meetingId: id, accepted });
    res.status(200).json({ accepted });
  } catch (err) {
    serverError(res, 'POST /admin/meetings/:id/review/accept-suggestions', err);
  }
});

/** Validates meeting id, source and target labels and measures voice similarity; sends 4xx itself and returns null on failure. */
async function resolveMerge(
  id: string,
  source: unknown,
  target: unknown,
  res: Response
): Promise<{ source: string; target: string; similarity: number | null; verdict: ReturnType<typeof mergeVerdict> } | null> {
  if (!UUID_REGEX.test(id)) { fail(res, 422, 'INVALID_ID', 'Invalid UUID format'); return null; }
  if (typeof source !== 'string' || typeof target !== 'string' || !source || !target) {
    fail(res, 422, 'VALIDATION_ERROR', 'source and target are required'); return null;
  }
  if (source === target) { fail(res, 422, 'VALIDATION_ERROR', 'Cannot merge a speaker into itself'); return null; }
  const { rows } = await pool.query<{ label: string }>(
    `SELECT label FROM meetings.speakers WHERE meeting_id = $1 AND label = ANY($2)`,
    [id, [source, target]]
  );
  if (rows.length < 2) { fail(res, 404, 'NOT_FOUND', 'Unknown speaker label'); return null; }
  const emb = await readReviewJson<Record<string, number[]>>(id, 'embeddings.json');
  const similarity = emb ? voiceSimilarity(emb, source, target) : null;
  return { source, target, similarity, verdict: mergeVerdict(similarity) };
}

router.get('/:id/review/merge-check', ...guard, async (req: Request, res: Response): Promise<void> => {
  try {
    const m = await resolveMerge(req.params.id as string, req.query.source, req.query.target, res);
    if (!m) return;
    res.status(200).json({ similarity: m.similarity, verdict: m.verdict, blocked: m.verdict === 'mismatch' });
  } catch (err) {
    serverError(res, 'GET /admin/meetings/:id/review/merge-check', err);
  }
});

// Reviewers record a pending merge; admins apply it at once. A voice mismatch needs confirmMismatch for both,
// and confirmMismatch never lets a reviewer apply anything.
router.post('/:id/review/merge', ...guard, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string;
  try {
    const m = await resolveMerge(id, req.body?.source, req.body?.target, res);
    if (!m) return;
    const confirmMismatch = req.body?.confirmMismatch === true;
    if (m.verdict === 'mismatch' && !confirmMismatch) {
      return fail(res, 409, 'VOICE_MISMATCH', 'These voices look like different people. Confirm to merge anyway.');
    }
    const actor = actorId(req);
    const details = {
      meetingId: id, source: m.source, target: m.target,
      similarity: m.similarity, verdict: m.verdict, confirmMismatch,
    };
    if (!(await isAdminUser(actor))) {
      const pending = await addPendingMerge({
        meetingId: id, sourceLabel: m.source, targetLabel: m.target,
        similarity: m.similarity, verdict: m.verdict, proposedBy: actor,
      });
      await logAdminAction(actor, 'meeting_review_merge_proposed', null, details);
      res.status(202).json(pending);
      return;
    }
    const client = await pool.connect();
    let result: { movedSegments: number };
    try {
      await client.query('BEGIN');
      // Record the merge (applyMerge marks it applied) so an on-the-record re-publish can replay it.
      await client.query(
        `INSERT INTO meetings.pending_merges (meeting_id, source_label, target_label, similarity, verdict, proposed_by)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, m.source, m.target, m.similarity, m.verdict, actor]
      );
      result = await applyMerge(client, id, m.source, m.target);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    try {
      await logAdminAction(actor, 'meeting_review_merge_applied', null, details);
    } catch (logErr) {
      // The merge is already committed; a failed audit write must not turn it into an error.
      console.error('[POST /admin/meetings/:id/review/merge] audit log failed:', logErr);
    }
    res.status(200).json(result);
  } catch (err) {
    serverError(res, 'POST /admin/meetings/:id/review/merge', err);
  }
});

// Admin only (on top of the reviewer gate): apply pending merges and proposed identities, optionally publish.
router.post('/:id/review/approve', ...guard, requireAdmin, async (req: Request, res: Response): Promise<void> => {
  const id = req.params.id as string;
  if (!UUID_REGEX.test(id)) return fail(res, 422, 'INVALID_ID', 'Invalid UUID format');
  const { publish, forceGate = false } = req.body ?? {};
  if (typeof publish !== 'boolean') return fail(res, 422, 'VALIDATION_ERROR', 'publish must be a boolean');
  if (typeof forceGate !== 'boolean') return fail(res, 422, 'VALIDATION_ERROR', 'forceGate must be a boolean');
  try {
    const { rows } = await pool.query(`SELECT status FROM meetings.meetings WHERE id = $1`, [id]);
    if (rows.length === 0) return fail(res, 404, 'NOT_FOUND', 'Meeting not found');
    const actor = actorId(req);
    const result = await approveMeeting(id, { publish, forceGate, actor });
    if (!result.ok) {
      res.status(409).json(result);
      return;
    }
    try {
      await logAdminAction(actor, 'meeting_review_approve', null, {
        meetingId: id,
        approvedLabels: result.approvedLabels,
        mergesApplied: result.mergesApplied,
        skippedMerges: result.skippedMerges,
        unappliedLabels: result.unappliedLabels,
        publish,
        forcedGate: result.forcedGate,
      });
    } catch (logErr) {
      // The approval is already committed; a failed audit write must not turn it into an error.
      console.error('[POST /admin/meetings/:id/review/approve] audit log failed:', logErr);
    }
    res.status(200).json(result);
  } catch (err) {
    serverError(res, 'POST /admin/meetings/:id/review/approve', err);
  }
});

export default router;
