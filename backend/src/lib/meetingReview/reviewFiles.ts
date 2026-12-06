/**
 * reviewFiles.ts — read/write the per-meeting review JSON files in the private
 * `meeting-review` storage bucket. Layout: `<meetingId>/<name>`.
 *
 * Every write first copies the current object to `<name minus .json>.<ISO timestamp>.json`
 * so a bad edit can be undone by hand.
 */
import { supabaseAdmin } from '../supabase.js';

export const REVIEW_BUCKET = 'meeting-review';

export type ReviewFileName = 'diarization.json' | 'embeddings.json' | 'name_suggestions.json' | 'quality.json';

const AUDIO_NAME = 'audio.opus';
const SIGNED_URL_SECONDS = 3600;

interface StorageError { message: string; statusCode?: string | number }

function isNotFound(err: StorageError): boolean {
  const code = String(err.statusCode ?? '');
  return code === '404' || /not.?found/i.test(err.message);
}

const bucket = () => supabaseAdmin.storage.from(REVIEW_BUCKET);

/** Parsed JSON, or null when the file is absent. Other storage errors throw. */
export async function readReviewJson<T>(meetingId: string, name: ReviewFileName): Promise<T | null> {
  const { data, error } = await bucket().download(`${meetingId}/${name}`);
  if (error) {
    if (isNotFound(error as StorageError)) return null;
    throw new Error(`reviewFiles: read ${name} failed: ${error.message}`);
  }
  if (!data) return null;
  const text = await data.text();
  // Python's json.dump writes bare NaN/Infinity into embeddings.json (labels and numbers only);
  // standard JSON.parse rejects them, so turn them into null first.
  return JSON.parse(name === 'embeddings.json' ? text.replace(/-?\b(?:NaN|Infinity)\b/g, 'null') : text) as T;
}

export async function writeReviewJson(meetingId: string, name: ReviewFileName, data: unknown): Promise<void> {
  const path = `${meetingId}/${name}`;
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = `${meetingId}/${name.replace(/\.json$/, '')}.${stamp}.json`;
  const { error: copyError } = await bucket().copy(path, backup);
  if (copyError && !isNotFound(copyError as StorageError)) {
    throw new Error(`reviewFiles: backup of ${name} failed: ${copyError.message}`);
  }
  const { error } = await bucket().upload(path, Buffer.from(JSON.stringify(data)), {
    contentType: 'application/json',
    upsert: true,
  });
  if (error) throw new Error(`reviewFiles: write ${name} failed: ${error.message}`);
}

/** One-hour signed URL for audio.opus, or null when the file is absent. */
export async function signedAudioUrl(meetingId: string): Promise<string | null> {
  const { data, error } = await bucket().createSignedUrl(`${meetingId}/${AUDIO_NAME}`, SIGNED_URL_SECONDS);
  if (error || !data) return null;
  return data.signedUrl;
}
