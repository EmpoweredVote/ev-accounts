import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase.js', () => ({ supabaseAdmin: { storage: { from: vi.fn() } } }));

import AdmZip from 'adm-zip';
import { zstdDecompressSync } from 'node:zlib';
import { archiveDataset, archivePath } from './archive.js';

const ds = { session_id: 2037, dataset_hash: 'abdf16b3215a9c' };
const zip = Buffer.from('PK\u0003\u0004 test');

describe('archivePath', () => {
  it('names the object by state, session and hash', () => {
    expect(archivePath('WA', 2037, 'abdf16b3215a9c')).toBe('WA/2037/abdf16b3215a9c.zip');
    expect(archivePath('US', 2199, 'abdf16b3215a9c', 'tar.zst')).toBe('US/2199/abdf16b3215a9c.tar.zst');
  });
  it('refuses a malformed state or hash rather than writing a stray path', () => {
    expect(() => archivePath('wa', 1, 'abcdef')).toThrow();
    expect(() => archivePath('WA', 1, '../x')).toThrow();
  });
});

describe('archiveDataset', () => {
  it('uploads the ZIP under its path', async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    expect(await archiveDataset('WA', ds, zip, { upload })).toBe('saved');
    expect(upload).toHaveBeenCalledWith('WA/2037/abdf16b3215a9c.zip', zip, 'application/zip');
  });

  it('repacks a ZIP over the size limit as tar.zst and uploads that instead', async () => {
    const z = new AdmZip();
    z.addFile('US/s/vote/1.json', Buffer.from('{"roll_call":{"roll_call_id":1}}'));
    const big = z.toBuffer();
    const upload = vi.fn().mockResolvedValue({ error: null });
    expect(await archiveDataset('US', ds, big, { upload, compactAbove: big.length - 1 })).toBe('saved');
    const [path, bytes, type] = upload.mock.calls[0];
    expect(path).toBe('US/2037/abdf16b3215a9c.tar.zst');
    expect(type).toBe('application/zstd');
    expect(zstdDecompressSync(bytes).includes('{"roll_call":{"roll_call_id":1}}')).toBe(true);
    // At the limit exactly, the ZIP itself is kept.
    const upload2 = vi.fn().mockResolvedValue({ error: null });
    await archiveDataset('US', ds, big, { upload: upload2, compactAbove: big.length });
    expect(upload2).toHaveBeenCalledWith('US/2037/abdf16b3215a9c.zip', big, 'application/zip');
  });

  it('saves nothing and does not throw when a ZIP over the limit cannot be repacked', async () => {
    const upload = vi.fn();
    expect(await archiveDataset('US', ds, zip, { upload, compactAbove: 0 })).toBe('failed'); // not a real ZIP
    expect(upload).not.toHaveBeenCalled();
  });

  it('treats an existing object as already saved (same hash = same bytes)', async () => {
    const upload = vi.fn().mockResolvedValue({ error: { statusCode: '409', message: 'The resource already exists' } });
    expect(await archiveDataset('WA', ds, zip, { upload })).toBe('already-saved');
  });

  it('never throws when the upload is refused or crashes, so the import carries on', async () => {
    const refused = vi.fn().mockResolvedValue({ error: { statusCode: '413', message: 'Payload too large' } });
    expect(await archiveDataset('WA', ds, zip, { upload: refused })).toBe('failed');
    const crashed = vi.fn().mockRejectedValue(new Error('network down'));
    expect(await archiveDataset('WA', ds, zip, { upload: crashed })).toBe('failed');
    const badHash = vi.fn();
    expect(await archiveDataset('WA', { session_id: 1, dataset_hash: 'nope!' }, zip, { upload: badHash })).toBe('failed');
    expect(badHash).not.toHaveBeenCalled();
  });

  it('writes nothing on a dry run', async () => {
    const upload = vi.fn();
    expect(await archiveDataset('WA', ds, zip, { dryRun: true, upload })).toBe('skipped-dry-run');
    expect(upload).not.toHaveBeenCalled();
  });
});
