/**
 * archive.ts — keep a copy of every LegiScan dataset ZIP the jobs download.
 *
 * 🔴 WHY: on 2026-11-13 LegiScan paused our API key for repeat downloads of datasets that had
 * not changed. The weekly job downloaded each dataset, loaded what the app needs, and threw the
 * ZIP away, so research scripts (Stage 5 vote evidence) had to download the same unchanged
 * dataset again with the same key. LegiScan sees one customer, so those count as repeats.
 *
 * Saving the ZIP here lets research read OUR copy instead of asking LegiScan again
 * (`.planning/research/legiscan-cache/fetch.py` checks this bucket first).
 *
 * Layout: private bucket `legiscan-datasets`, object `<ST>/<session_id>/<dataset_hash>.zip`.
 * The hash is in the name, so a changed dataset is a new object and an old one is never
 * overwritten. Bucket created by migration CA_0382.
 *
 * 🔴 A ZIP over COMPACT_ABOVE_BYTES (45 MiB) is saved instead as `<dataset_hash>.tar.zst`: the same files,
 * repacked and checked by compactArchive.ts. Storage's project-wide 50 MB upload limit refused the US
 * Congress ZIP (≥ 63.5 MiB) on 2026-12-06; repacked it is ~7 MiB. A reader looks for `.zip`, then `.tar.zst`.
 *
 * Saving never fails an import: a refused or failed upload is logged and the run carries on.
 * Dry runs save nothing.
 */
import { COMPACT_ABOVE_BYTES, compactZip } from './compactArchive.js';

export const ARCHIVE_BUCKET = 'legiscan-datasets';

export type ArchiveFormat = 'zip' | 'tar.zst';

const CONTENT_TYPE: Record<ArchiveFormat, string> = { 'zip': 'application/zip', 'tar.zst': 'application/zstd' };

export function archivePath(state: string, sessionId: number, datasetHash: string, format: ArchiveFormat = 'zip'): string {
  if (!/^[A-Z]{2}$/.test(state)) throw new Error(`archivePath: bad state code ${JSON.stringify(state)}`);
  if (!/^[0-9a-f]{6,64}$/i.test(datasetHash)) throw new Error(`archivePath: bad dataset hash for session ${sessionId}`);
  return `${state}/${sessionId}/${datasetHash}.${format}`;
}

type Uploader = (
  path: string,
  bytes: Buffer,
  contentType: string,
) => Promise<{ error: { message: string; statusCode?: string } | null }>;

// Loaded on first use, not at import: supabase.ts validates the whole API env on import, which
// would make every test that imports the importer exit.
const defaultUploader: Uploader = async (path, bytes, contentType) => {
  const { supabaseAdmin } = await import('../supabase.js');
  return supabaseAdmin.storage.from(ARCHIVE_BUCKET).upload(path, bytes, { contentType, upsert: false });
};

export type ArchiveOutcome = 'saved' | 'already-saved' | 'failed' | 'skipped-dry-run';

/**
 * What one run's saves came to, for its ops.job_run_log row. job-health rule (k) names each entry of `failed`
 * (`<ST> <session_id>`): a refused save left only a console line Render labels "info", so the 2026-12-06 US refusal
 * went unseen. A later run does not retry it (the hash is then unchanged), so the alert is the only signal.
 */
export interface ArchiveTally {
  /** Saved now, or already in the bucket. */
  saved: number;
  failed: string[];
}

export const newArchiveTally = (): ArchiveTally => ({ saved: 0, failed: [] });

export function tallyArchive(tally: ArchiveTally, state: string, sessionId: number, outcome: ArchiveOutcome): void {
  if (outcome === 'saved' || outcome === 'already-saved') tally.saved++;
  else if (outcome === 'failed') tally.failed.push(`${state} ${sessionId}`);
}

/** The ops.job_run_log metrics for a tally (read by jobHealthRules.archiveRunFrom). */
export const archiveMetrics = (t: ArchiveTally) => ({
  archive_saved: t.saved, archive_failed: t.failed.length, archive_failed_datasets: t.failed,
});

/** Save one dataset ZIP. Never throws. */
export async function archiveDataset(
  state: string,
  ds: { session_id: number; dataset_hash: string },
  zip: Buffer,
  opts: { dryRun?: boolean; upload?: Uploader; compactAbove?: number } = {},
): Promise<ArchiveOutcome> {
  const tag = `[legiscan-archive] ${state} session ${ds.session_id}`;
  if (opts.dryRun) return 'skipped-dry-run';
  const mib = (n: number) => (n / 1_048_576).toFixed(1);
  try {
    const compact = zip.length > (opts.compactAbove ?? COMPACT_ABOVE_BYTES);
    const format: ArchiveFormat = compact ? 'tar.zst' : 'zip';
    const path = archivePath(state, ds.session_id, ds.dataset_hash, format);
    let bytes = zip;
    let note = '';
    if (compact) {
      const c = await compactZip(zip);
      bytes = c.data;
      note = ` (the ${mib(zip.length)} MiB ZIP repacked, ${c.files} files checked)`;
    }
    const { error } = await (opts.upload ?? defaultUploader)(path, bytes, CONTENT_TYPE[format]);
    if (!error) {
      console.info(`${tag}: saved ${mib(bytes.length)} MiB as ${ARCHIVE_BUCKET}/${path}${note}`);
      return 'saved';
    }
    // Same session and hash = same bytes, so an existing object is the copy we wanted.
    if (error.statusCode === '409' || /already exists/i.test(error.message)) {
      console.info(`${tag}: already saved`);
      return 'already-saved';
    }
    console.error(`${tag}: NOT saved (${error.statusCode ?? 'no status'}: ${error.message.slice(0, 200)})`);
    return 'failed';
  } catch (err) {
    console.error(`${tag}: NOT saved (${(err as Error).message.slice(0, 200)})`);
    return 'failed';
  }
}
