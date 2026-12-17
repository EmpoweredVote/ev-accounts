/**
 * datasetSource.ts — the one way code gets a LegiScan dataset ZIP: our copy first, LegiScan last.
 *
 * 🔴 WHY: LegiScan counts a second getDataset of the same session_id + dataset_hash by our key as a repeat. It paused
 * the key on 2026-11-13 and suspended dataset access on 2026-12-09 for that. Both times the cause was reading "we hold
 * no copy" as "LegiScan never sent it": a dry run, a forced run, a session stored with 0 bills, and the week after a
 * failed import all downloaded a version LegiScan had already sent.
 *
 * Order:
 *   1. the legiscan-datasets bucket, `<ST>/<session_id>/<hash>.zip` (archive.ts);
 *   2. ops.legiscan_archive_hold, a ZIP the bucket refused and a later run will save (CA_0576);
 *   3. LegiScan, through client.ts legiscanDatasetZip, which claims the pair in ops.legiscan_dataset_served and
 *      refuses one it has seen (CA_0753). A pair whose only copy is a `.tar.zst` (a ZIP over 45 MiB) is refused there
 *      too: that copy is read by scripts/legiscan/fetch.py, not here.
 *
 * The caller still saves a ZIP that came from LegiScan (saveOrHold); one read from the bucket or the hold is already ours.
 */
import { ARCHIVE_BUCKET, archivePath, readArchivedZip, type Db } from './archive.js';
import { legiscanDatasetZip, type ClaimDb, type DatasetRef } from './client.js';

export type DatasetFrom = 'bucket' | 'hold' | 'legiscan';

export interface DatasetSourceDeps {
  /** The bucket's `.zip` copy, or null when it has none. */
  readBucket?: (path: string) => Promise<Buffer | null>;
  db?: Db & ClaimDb;
  /** The LegiScan download (client.ts legiscanDatasetZip by default). */
  download?: typeof legiscanDatasetZip;
}

const defaultDb = async (): Promise<Db & ClaimDb> => (await import('../db.js')).pool as unknown as Db & ClaimDb;

/** A ZIP starts with "PK\x03\x04" (or "PK\x05\x06" when empty). Anything else from storage is not a dataset. */
const looksLikeZip = (b: Buffer) => b.length >= 4 && b[0] === 0x50 && b[1] === 0x4b;

export async function getDatasetZip(
  apiKey: string,
  state: string,
  ds: DatasetRef,
  opts: { caller: string; deps?: DatasetSourceDeps },
): Promise<{ zip: Buffer; from: DatasetFrom }> {
  const deps = opts.deps ?? {};
  const tag = `[legiscan-dataset] ${state} session ${ds.session_id}`;
  const path = archivePath(state, ds.session_id, ds.dataset_hash, 'zip');

  const fromBucket = await (deps.readBucket ?? readArchivedZip)(path);
  if (fromBucket && looksLikeZip(fromBucket)) {
    console.info(`${tag}: read our copy ${ARCHIVE_BUCKET}/${path} (no LegiScan query)`);
    return { zip: fromBucket, from: 'bucket' };
  }
  if (fromBucket) console.error(`${tag}: ${ARCHIVE_BUCKET}/${path} is not a ZIP; ignored`);

  const db = deps.db ?? (await defaultDb());
  const held: Buffer | undefined = (await db.query(
    'SELECT zip FROM ops.legiscan_archive_hold WHERE session_id = $1 AND dataset_hash = $2',
    [ds.session_id, ds.dataset_hash],
  )).rows[0]?.zip;
  if (held && looksLikeZip(held)) {
    console.info(`${tag}: read the copy held in ops.legiscan_archive_hold (no LegiScan query)`);
    return { zip: held, from: 'hold' };
  }

  const zip = await (deps.download ?? legiscanDatasetZip)(apiKey, ds, { state, caller: opts.caller, db });
  return { zip, from: 'legiscan' };
}
