/**
 * merge.ts — fold one speaker label into another, ported from on-the-record `src/review.py`
 * (merge_speakers, voice_similarity, merge_voice_verdict).
 *
 * Voice-similarity bands were calibrated on a 25-case duplicate-name triage: pairs confirmed to be
 * one person split across two labels scored >= 0.6, pairs confirmed to be different people scored
 * <= 0.42. Between them is a real ambiguity band, so it warns rather than decides.
 */
import type { PoolClient } from 'pg';
import { readReviewJson, writeReviewJson } from './reviewFiles.js';

export const MERGE_SIM_MISMATCH = 0.42; // at or below: different people
export const MERGE_SIM_CONFIDENT = 0.6; // at or above: same person

export type MergeVerdict = 'unknown' | 'mismatch' | 'uncertain' | 'match';
type Embeddings = Record<string, Array<number | null>>;

/** True when every element is a finite number (null, NaN and Infinity make a vector unmeasurable). */
const isFiniteVector = (v: unknown): v is number[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'number' && Number.isFinite(x));

/** Cosine similarity of two labels' voice vectors; null when unmeasurable (missing, NaN, zero-norm, shape mismatch). */
export function voiceSimilarity(emb: Embeddings, a: string, b: string): number | null {
  const va = emb?.[a];
  const vb = emb?.[b];
  if (!isFiniteVector(va) || !isFiniteVector(vb) || va.length !== vb.length) return null;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < va.length; i++) {
    const x = va[i];
    const y = vb[i];
    dot += x * y;
    na += x * x;
    nb += y * y;
  }
  if (na === 0 || nb === 0) return null;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** 'unknown' reads as permissive: a merge is never blocked for lack of data. */
export function mergeVerdict(sim: number | null): MergeVerdict {
  if (sim === null) return 'unknown';
  if (sim <= MERGE_SIM_MISMATCH) return 'mismatch';
  if (sim < MERGE_SIM_CONFIDENT) return 'uncertain';
  return 'match';
}

/** New embeddings with source folded into target (speech-time weighted) and source dropped. Input is not mutated. */
export function combineEmbeddings(emb: Embeddings, speech: Record<string, number>, source: string, target: string): Embeddings {
  const out: Embeddings = { ...emb };
  const src = emb[source];
  const tgt = emb[target];
  if (src && tgt) {
    // Unmeasurable pair (length mismatch or non-finite element): keep the target unchanged, never write NaN.
    if (!isFiniteVector(src) || !isFiniteVector(tgt) || src.length !== tgt.length) {
      delete out[source];
      return out;
    }
    const wSrc = speech[source] ?? 0;
    const wTgt = speech[target] ?? 0;
    const total = wSrc + wTgt;
    out[target] = tgt.map((t, i) => (total > 0 ? (wTgt * t + wSrc * src[i]) / total : (t + src[i]) / 2));
  } else if (src) {
    out[target] = [...src];
  }
  delete out[source];
  return out;
}

interface SpeakerRow {
  id: string;
  label: string;
  display_name: string | null;
  confidence: number | null;
  id_method: string | null;
  politician_id: string | null;
  politician_slug: string | null;
  local_slug: string | null;
}

/**
 * Applies a merge inside the caller's transaction. All DB writes come first, then the two storage
 * writes; if a storage write throws, the caller rolls back the DB. Absent bucket files are skipped.
 */
export async function applyMerge(
  client: PoolClient,
  meetingId: string,
  source: string,
  target: string
): Promise<{ movedSegments: number }> {
  if (source === target) throw new Error('Cannot merge a speaker into itself.');
  const { rows } = await client.query<SpeakerRow>(
    `SELECT id, label, display_name, confidence, id_method, politician_id, politician_slug, local_slug
       FROM meetings.speakers WHERE meeting_id = $1 AND label = ANY($2) FOR UPDATE`,
    [meetingId, [source, target]]
  );
  const src = rows.find((r) => r.label === source);
  const tgt = rows.find((r) => r.label === target);
  if (!src || !tgt) throw new Error('Unknown speaker label');

  const { rows: speechRows } = await client.query<{ label: string; seconds: number | string }>(
    `SELECT sp.label, COALESCE(SUM(s.end_time - s.start_time), 0) AS seconds
       FROM meetings.segments s JOIN meetings.speakers sp ON sp.id = s.speaker_id
      WHERE s.meeting_id = $1 AND sp.label = ANY($2) GROUP BY sp.label`,
    [meetingId, [source, target]]
  );
  const speech: Record<string, number> = {};
  for (const r of speechRows) speech[r.label] = Number(r.seconds);

  const moved = await client.query(
    `UPDATE meetings.segments SET speaker_id = $1 WHERE meeting_id = $2 AND speaker_id = $3`,
    [tgt.id, meetingId, src.id]
  );

  // (meetings.speakers has no needs_review column, so merge_speakers' needs_review reset is omitted.)
  // The target adopts the source's name when it has none (as merge_speakers does), and with it the
  // source's politician / local-person link, so the adopted name never loses its identity.
  let name = tgt.display_name;
  let slug = tgt.politician_slug;
  if (!name && src.display_name) {
    name = src.display_name;
    slug = src.politician_slug;
    await client.query(
      `UPDATE meetings.speakers
          SET display_name = $1, confidence = $2, id_method = $3,
              politician_id = $4, politician_slug = $5, local_slug = $6
        WHERE id = $7`,
      [
        name,
        Math.max(tgt.confidence ?? 0, src.confidence ?? 0),
        src.id_method,
        src.politician_id,
        src.politician_slug,
        src.local_slug,
        tgt.id,
      ]
    );
  }
  // Every target segment (its own and the moved ones) carries the target's final name and slug.
  await client.query(
    `UPDATE meetings.segments SET speaker_name = $1, politician_slug = $2 WHERE meeting_id = $3 AND speaker_id = $4`,
    [name, slug, meetingId, tgt.id]
  );

  await client.query(`DELETE FROM meetings.speaker_reviews WHERE meeting_id = $1 AND label = $2`, [meetingId, source]);
  await client.query(`DELETE FROM meetings.speakers WHERE id = $1`, [src.id]);
  await client.query(
    `UPDATE meetings.pending_merges SET applied_at = now()
      WHERE meeting_id = $1 AND source_label = $2 AND target_label = $3 AND applied_at IS NULL`,
    [meetingId, source, target]
  );

  const [emb, diar] = await Promise.all([
    readReviewJson<Embeddings>(meetingId, 'embeddings.json'),
    readReviewJson<Array<{ speaker_label?: string }>>(meetingId, 'diarization.json'),
  ]);
  // diarization.json first: its relabel is safely re-runnable, embeddings.json is not.
  if (diar) {
    await writeReviewJson(
      meetingId,
      'diarization.json',
      diar.map((s) => (s.speaker_label === source ? { ...s, speaker_label: target } : s))
    );
  }
  if (emb) await writeReviewJson(meetingId, 'embeddings.json', combineEmbeddings(emb, speech, source, target));
  return { movedSegments: moved.rowCount ?? 0 };
}
