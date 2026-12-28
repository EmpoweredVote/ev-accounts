import { beforeEach, describe, expect, it, vi } from 'vitest';
import AdmZip from 'adm-zip';

const legiscanQuery = vi.fn();
const saveOrHold = vi.fn();
vi.mock('../db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('./client.js', () => ({ legiscanQuery: (...a: unknown[]) => legiscanQuery(...a) }));
const getDatasetZip = vi.fn();
vi.mock('./datasetSource.js', () => ({ getDatasetZip: (...a: unknown[]) => getDatasetZip(...a) }));
vi.mock('./archive.js', async (orig) => ({
  ...(await orig<typeof import('./archive.js')>()),
  saveOrHold: (...a: unknown[]) => saveOrHold(...a),
}));

const { openDataset } = await import('./importer.js');

const ds = { session_id: 2171, dataset_hash: 'abdf16b3215a9c', access_key: 'k' } as never;
const zipB64 = () => {
  const z = new AdmZip();
  z.addFile('CA/2025-2026_Regular_Session/bill/AB1.json', Buffer.from(JSON.stringify({ bill: { bill_id: 1 } })));
  return z.toBuffer().toString('base64');
};

describe('openDataset records whether the dataset was saved (job-health rule (k))', () => {
  beforeEach(() => {
    getDatasetZip.mockReset().mockResolvedValue({ zip: Buffer.from(zipB64(), 'base64'), from: 'legiscan' });
    saveOrHold.mockReset();
  });

  it.each([
    ['failed', 0, [], ['CA 2171']],
    ['held', 0, ['CA 2171'], []],
    ['saved', 1, [], []],
    ['already-saved', 1, [], []],
    ['skipped-dry-run', 0, [], []],
  ])('a %s save is tallied as saved=%i, held=%j, failed=%j, and the dataset is still read', async (outcome, saved, held, failed) => {
    saveOrHold.mockResolvedValue(outcome);
    const tally = { saved: 0, held: [] as string[], failed: [] as string[] };
    const reader = await openDataset('key', ds, { state: 'CA', dryRun: false, tally });
    expect(reader.billIds).toEqual([1]);
    expect(tally).toEqual({ saved, held, failed });
  });

  it('asks datasetSource for the dataset as the weekly job, with the state', async () => {
    saveOrHold.mockResolvedValue('saved');
    await openDataset('key', ds, { state: 'CA', dryRun: false });
    expect(getDatasetZip).toHaveBeenCalledWith('key', 'CA', ds, { caller: 'legiscan-job' });
  });

  it('a dataset read from our bucket copy is not saved again, and counts as saved', async () => {
    getDatasetZip.mockResolvedValue({ zip: Buffer.from(zipB64(), 'base64'), from: 'bucket' });
    const tally = { saved: 0, held: [] as string[], failed: [] as string[] };
    const reader = await openDataset('key', ds, { state: 'CA', dryRun: false, tally });
    expect(reader.billIds).toEqual([1]);
    expect(saveOrHold).not.toHaveBeenCalled();
    expect(tally).toEqual({ saved: 1, held: [], failed: [] });
  });
});
