/**
 * archive.ts — keep a copy of every LegiScan dataset ZIP the jobs download.
 *
 * 🔴 WHY: on 2026-11-13 LegiScan paused our API key for repeat downloads of datasets that had
 * not changed. The weekly job downloaded each dataset, loaded what the app needs, and threw the
 * ZIP away, so research scripts (Stage 5 vote evidence) had to download the same unchanged
 * dataset again with the same key. LegiScan sees one customer, so those count as repeats.
 *
 * Saving the ZIP here lets research read OUR copy instead of asking LegiScan again
 * (`scripts/legiscan/fetch.py` checks this bucket first).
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
 *
 * 🔴 A save is never retried by downloading the dataset again: that is the repeat download that got the key paused.
 * Instead (CA_0576):
 *   1. archiveDataset retries a brief failure (network error, 5xx, 429) up to 3 tries within the run.
 *   2. saveOrHold keeps a ZIP that is still refused in ops.legiscan_archive_hold, in our own database.
 *   3. drainHeld, at the start of every legiscan run, saves each held ZIP and deletes the hold once saved.
 *   4. job-health rule (k) reads ops.legiscan_archive_gaps(): every imported dataset with no copy in the bucket.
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

/** The database calls this module makes; pool from ../db.js by default, a fake in tests. */
export interface Db {
  query: (text: string, params?: unknown[]) => Promise<{ rows: any[] }>; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const defaultDb = async (): Promise<Db> => (await import('../db.js')).pool as unknown as Db;

/** Waits between tries of one upload: 3 tries in all. */
export const RETRY_WAITS_MS = [2_000, 10_000];

/**
 * ops.legiscan_archive_hold never grows past this. A ZIP that would pass it is not held (it reads 'failed' and
 * job-health names it). Held ZIPs are rare and short-lived; the largest dataset we load is the US ZIP, ~64 MiB.
 */
export const HOLD_CAP_BYTES = 256 * 1_048_576;

const sleepMs = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** A refusal that a second try a few seconds later can fix: no status (network), 429, or a 5xx. */
function isBrief(error: { statusCode?: string }): boolean {
  const code = Number(error.statusCode);
  return !error.statusCode || code === 429 || code >= 500;
}

// Loaded on first use, not at import: supabase.ts validates the whole API env on import, which
// would make every test that imports the importer exit.
const defaultUploader: Uploader = async (path, bytes, contentType) => {
  const { supabaseAdmin } = await import('../supabase.js');
  return supabaseAdmin.storage.from(ARCHIVE_BUCKET).upload(path, bytes, { contentType, upsert: false });
};

/**
 * Read one object of the bucket (datasetSource.ts reads a `.zip` copy before asking LegiScan). Null when the bucket has
 * none. Any other error is logged and also returns null: the caller's next step, the CA_0753 claim, refuses a version
 * LegiScan already sent, so a missed read can never become a repeat download.
 */
export async function readArchivedZip(path: string): Promise<Buffer | null> {
  const { supabaseAdmin } = await import('../supabase.js');
  const { data, error } = await supabaseAdmin.storage.from(ARCHIVE_BUCKET).download(path);
  if (error || !data) {
    const e = error as { message?: string; statusCode?: string; status?: number } | null;
    const status = String(e?.statusCode ?? e?.status ?? '');
    if (e && status !== '404' && status !== '400' && !/not found|does not exist/i.test(e.message ?? '')) {
      console.error(`[legiscan-archive] could not read ${ARCHIVE_BUCKET}/${path}: ${(e.message ?? '').slice(0, 200)}`);
    }
    return null;
  }
  return Buffer.from(await data.arrayBuffer());
}

export type ArchiveOutcome = 'saved' | 'already-saved' | 'held' | 'failed' | 'skipped-dry-run';

/**
 * What one run's saves came to, for its ops.job_run_log row. job-health rule (k) names each entry of `failed`
 * (`<ST> <session_id>`): a refused save left only a console line Render labels "info", so the 2026-12-06 US refusal
 * went unseen. A later run does not retry it (the hash is then unchanged), so the alert is the only signal.
 */
export interface ArchiveTally {
  /** Saved now, or already in the bucket. */
  saved: number;
  /** Refused, and kept in ops.legiscan_archive_hold for the next run to save. */
  held?: string[];
  /** Refused and NOT held (the hold failed or was full): the copy is lost until LegiScan's next version. */
  failed: string[];
}

export const newArchiveTally = (): ArchiveTally => ({ saved: 0, held: [], failed: [] });

export function tallyArchive(tally: ArchiveTally, state: string, sessionId: number, outcome: ArchiveOutcome): void {
  if (outcome === 'saved' || outcome === 'already-saved') tally.saved++;
  else if (outcome === 'held') (tally.held ??= []).push(`${state} ${sessionId}`);
  else if (outcome === 'failed') tally.failed.push(`${state} ${sessionId}`);
}

/** The ops.job_run_log metrics for a tally (read by jobHealthRules.archiveRunFrom). */
export const archiveMetrics = (t: ArchiveTally) => ({
  archive_saved: t.saved, archive_held: t.held ?? [], archive_failed: t.failed.length, archive_failed_datasets: t.failed,
});

type SaveOpts = {
  dryRun?: boolean;
  upload?: Uploader;
  compactAbove?: number;
  sleep?: (ms: number) => Promise<void>;
};

/** Save one dataset ZIP. Never throws. */
export async function archiveDataset(
  state: string,
  ds: { session_id: number; dataset_hash: string },
  zip: Buffer,
  opts: SaveOpts = {},
): Promise<ArchiveOutcome> {
  return (await saveDetailed(state, ds, zip, opts)).outcome;
}

async function saveDetailed(
  state: string,
  ds: { session_id: number; dataset_hash: string },
  zip: Buffer,
  opts: SaveOpts,
): Promise<{ outcome: ArchiveOutcome; reason?: string }> {
  const tag = `[legiscan-archive] ${state} session ${ds.session_id}`;
  if (opts.dryRun) return { outcome: 'skipped-dry-run' };
  const mib = (n: number) => (n / 1_048_576).toFixed(1);
  const sleep = opts.sleep ?? sleepMs;
  let path: string;
  let bytes = zip;
  let format: ArchiveFormat;
  let note = '';
  try {
    const compact = zip.length > (opts.compactAbove ?? COMPACT_ABOVE_BYTES);
    format = compact ? 'tar.zst' : 'zip';
    path = archivePath(state, ds.session_id, ds.dataset_hash, format);
    if (compact) {
      const c = await compactZip(zip);
      bytes = c.data;
      note = ` (the ${mib(zip.length)} MiB ZIP repacked, ${c.files} files checked)`;
    }
  } catch (err) {
    const reason = (err as Error).message.slice(0, 200);
    console.error(`${tag}: NOT saved (${reason})`);
    return { outcome: 'failed', reason };
  }
  let reason: string;
  for (let attempt = 0; ; attempt++) {
    let error: { message: string; statusCode?: string } | null;
    try {
      ({ error } = await (opts.upload ?? defaultUploader)(path, bytes, CONTENT_TYPE[format]));
    } catch (err) {
      error = { message: (err as Error).message };
    }
    if (!error) {
      console.info(`${tag}: saved ${mib(bytes.length)} MiB as ${ARCHIVE_BUCKET}/${path}${note}`);
      return { outcome: 'saved' };
    }
    // Same session and hash = same bytes, so an existing object is the copy we wanted.
    if (error.statusCode === '409' || /already exists/i.test(error.message)) {
      console.info(`${tag}: already saved`);
      return { outcome: 'already-saved' };
    }
    reason = `${error.statusCode ?? 'no status'}: ${error.message.slice(0, 200)}`;
    if (!isBrief(error) || attempt >= RETRY_WAITS_MS.length) break;
    console.warn(`${tag}: save refused (${reason}); trying again`);
    await sleep(RETRY_WAITS_MS[attempt]);
  }
  console.error(`${tag}: NOT saved (${reason})`);
  return { outcome: 'failed', reason };
}

/**
 * Save one dataset ZIP; if the bucket still refuses it, keep it in ops.legiscan_archive_hold for drainHeld to save on
 * a later run. Returns 'held' when kept, 'failed' only when it could not be kept either. Never throws.
 */
export async function saveOrHold(
  state: string,
  ds: { session_id: number; dataset_hash: string },
  zip: Buffer,
  opts: SaveOpts & { db?: Db } = {},
): Promise<ArchiveOutcome> {
  const { outcome, reason } = await saveDetailed(state, ds, zip, opts);
  if (outcome !== 'failed') return outcome;
  const tag = `[legiscan-archive] ${state} session ${ds.session_id}`;
  try {
    const db = opts.db ?? (await defaultDb());
    const held = Number((await db.query(`SELECT coalesce(sum(zip_bytes), 0)::bigint AS bytes FROM ops.legiscan_archive_hold`)).rows[0]?.bytes ?? 0);
    if (held + zip.length > HOLD_CAP_BYTES) {
      console.error(`${tag}: NOT held either: the hold already has ${(held / 1_048_576).toFixed(1)} MiB (cap ${HOLD_CAP_BYTES / 1_048_576} MiB)`);
      return 'failed';
    }
    await db.query(
      `INSERT INTO ops.legiscan_archive_hold (session_id, dataset_hash, state, zip, zip_bytes, last_error)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (session_id, dataset_hash) DO UPDATE SET last_error = EXCLUDED.last_error`,
      [ds.session_id, ds.dataset_hash, state, zip, zip.length, reason ?? null],
    );
    console.error(`${tag}: held in ops.legiscan_archive_hold; the next legiscan run saves it (no LegiScan download)`);
    return 'held';
  } catch (err) {
    console.error(`${tag}: NOT held either (${(err as Error).message.slice(0, 200)})`);
    return 'failed';
  }
}

/**
 * Save every held ZIP to the bucket, oldest first, one at a time (a held ZIP can be ~64 MiB). A saved one, or one the
 * bucket already has, is deleted from the hold; a refused one stays, with its retry counted. Never throws; never asks
 * LegiScan for anything.
 */
export async function drainHeld(opts: Omit<SaveOpts, 'dryRun'> & { db?: Db } = {}): Promise<{ saved: string[]; stillHeld: string[] }> {
  const out = { saved: [] as string[], stillHeld: [] as string[] };
  try {
    const db = opts.db ?? (await defaultDb());
    const { rows } = await db.query(`SELECT state, session_id, dataset_hash FROM ops.legiscan_archive_hold ORDER BY held_at`);
    for (const r of rows as { state: string; session_id: number; dataset_hash: string }[]) {
      const key = `${r.state} ${r.session_id}`;
      const zip: Buffer | undefined = (await db.query(
        `SELECT zip FROM ops.legiscan_archive_hold WHERE session_id = $1 AND dataset_hash = $2`, [r.session_id, r.dataset_hash],
      )).rows[0]?.zip;
      if (!zip) continue;
      const { outcome, reason } = await saveDetailed(r.state, r, zip, opts);
      if (outcome === 'saved' || outcome === 'already-saved') {
        await db.query(`DELETE FROM ops.legiscan_archive_hold WHERE session_id = $1 AND dataset_hash = $2`, [r.session_id, r.dataset_hash]);
        out.saved.push(key);
      } else {
        await db.query(
          `UPDATE ops.legiscan_archive_hold SET attempts = attempts + 1, last_attempt_at = now(), last_error = $3
            WHERE session_id = $1 AND dataset_hash = $2`,
          [r.session_id, r.dataset_hash, reason ?? null],
        );
        out.stillHeld.push(key);
      }
    }
  } catch (err) {
    console.error(`[legiscan-archive] could not save held datasets: ${(err as Error).message.slice(0, 200)}`);
  }
  if (out.saved.length || out.stillHeld.length) {
    console.info(`[legiscan-archive] held datasets: saved ${out.saved.join(' ') || 'none'}; still held ${out.stillHeld.join(' ') || 'none'}`);
  }
  return out;
}
