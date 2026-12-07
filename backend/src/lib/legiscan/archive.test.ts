import { describe, expect, it, vi } from 'vitest';

vi.mock('../supabase.js', () => ({ supabaseAdmin: { storage: { from: vi.fn() } } }));

import AdmZip from 'adm-zip';
import { zstdDecompressSync } from 'node:zlib';
import { archiveDataset, archivePath, drainHeld, HOLD_CAP_BYTES, saveOrHold } from './archive.js';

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
    expect(await archiveDataset('WA', ds, zip, { upload: crashed, sleep: async () => {} })).toBe('failed');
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

const noWait = { sleep: async () => {} };

describe('archiveDataset retries a brief failure within the run (CA_0576)', () => {
  it('a network error, then success: saved on the second try, after one wait', async () => {
    const sleep = vi.fn(async () => {});
    const upload = vi.fn().mockRejectedValueOnce(new Error('fetch failed')).mockResolvedValueOnce({ error: null });
    expect(await archiveDataset('WA', ds, zip, { upload, sleep })).toBe('saved');
    expect(upload).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledTimes(1);
  });

  it.each([['500'], ['502'], ['503'], ['429'], [undefined]])('status %s is retried up to 3 tries in all', async (statusCode) => {
    const upload = vi.fn().mockResolvedValue({ error: { statusCode, message: 'upstream' } });
    expect(await archiveDataset('WA', ds, zip, { upload, ...noWait })).toBe('failed');
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it.each([['413'], ['400'], ['403']])('status %s is a lasting refusal and is not retried', async (statusCode) => {
    const upload = vi.fn().mockResolvedValue({ error: { statusCode, message: 'no' } });
    expect(await archiveDataset('WA', ds, zip, { upload, ...noWait })).toBe('failed');
    expect(upload).toHaveBeenCalledTimes(1);
  });
});

/** A fake ops.legiscan_archive_hold: rows keyed by session|hash, plus every SQL text seen. */
function fakeDb(opts: { heldBytes?: number; failInsert?: boolean } = {}) {
  const rows = new Map<string, { state: string; session_id: number; dataset_hash: string; zip: Buffer; attempts: number; last_error: string | null }>();
  const sql: string[] = [];
  const query = vi.fn(async (text: string, params: unknown[] = []) => {
    sql.push(text);
    if (/sum\(zip_bytes\)/i.test(text)) return { rows: [{ bytes: opts.heldBytes ?? 0 }] };
    if (/^\s*INSERT INTO ops\.legiscan_archive_hold/i.test(text)) {
      if (opts.failInsert) throw new Error('db down');
      const [session_id, dataset_hash, state, zipBytes, , err] = params as [number, string, string, Buffer, number, string];
      rows.set(`${session_id}|${dataset_hash}`, { state, session_id, dataset_hash, zip: zipBytes, attempts: 0, last_error: err });
      return { rows: [] };
    }
    if (/^\s*SELECT state, session_id, dataset_hash FROM ops\.legiscan_archive_hold/i.test(text)) {
      return { rows: [...rows.values()].map(({ state, session_id, dataset_hash }) => ({ state, session_id, dataset_hash })) };
    }
    if (/^\s*SELECT zip FROM ops\.legiscan_archive_hold/i.test(text)) {
      const r = rows.get(`${params[0]}|${params[1]}`);
      return { rows: r ? [{ zip: r.zip }] : [] };
    }
    if (/^\s*DELETE FROM ops\.legiscan_archive_hold/i.test(text)) { rows.delete(`${params[0]}|${params[1]}`); return { rows: [] }; }
    if (/^\s*UPDATE ops\.legiscan_archive_hold/i.test(text)) {
      const r = rows.get(`${params[0]}|${params[1]}`);
      if (r) { r.attempts++; r.last_error = params[2] as string; }
      return { rows: [] };
    }
    throw new Error(`fakeDb: unexpected SQL ${text.slice(0, 80)}`);
  });
  return { db: { query }, rows, sql };
}

describe('saveOrHold keeps a refused ZIP in ops.legiscan_archive_hold (CA_0576)', () => {
  it('a refused save is held, with its bytes and the reason, and reads as held', async () => {
    const { db, rows } = fakeDb();
    const upload = vi.fn().mockResolvedValue({ error: { statusCode: '413', message: 'Payload too large' } });
    expect(await saveOrHold('US', { session_id: 2199, dataset_hash: '3c8e5cb2cd0a' }, zip, { upload, db, ...noWait })).toBe('held');
    const r = rows.get('2199|3c8e5cb2cd0a');
    expect(r?.zip.equals(zip)).toBe(true);
    expect(r?.state).toBe('US');
    expect(r?.last_error).toMatch(/413/);
  });

  it('a save that works holds nothing', async () => {
    const { db, rows, sql } = fakeDb();
    expect(await saveOrHold('WA', ds, zip, { upload: vi.fn().mockResolvedValue({ error: null }), db })).toBe('saved');
    expect(rows.size).toBe(0);
    expect(sql).toEqual([]);
  });

  it('refuses to hold past the cap, and reads as failed', async () => {
    const { db, rows } = fakeDb({ heldBytes: HOLD_CAP_BYTES - zip.length + 1 });
    const upload = vi.fn().mockResolvedValue({ error: { statusCode: '413', message: 'too large' } });
    expect(await saveOrHold('WA', ds, zip, { upload, db, ...noWait })).toBe('failed');
    expect(rows.size).toBe(0);
  });

  it('a hold that cannot be written reads as failed and never throws', async () => {
    const { db } = fakeDb({ failInsert: true });
    const upload = vi.fn().mockResolvedValue({ error: { statusCode: '413', message: 'too large' } });
    expect(await saveOrHold('WA', ds, zip, { upload, db, ...noWait })).toBe('failed');
  });

  it('a dry run neither saves nor holds', async () => {
    const { db, sql } = fakeDb();
    const upload = vi.fn();
    expect(await saveOrHold('WA', ds, zip, { dryRun: true, upload, db })).toBe('skipped-dry-run');
    expect(upload).not.toHaveBeenCalled();
    expect(sql).toEqual([]);
  });
});

describe('drainHeld saves every held ZIP from the database, never from LegiScan (CA_0576)', () => {
  it('saves a held ZIP and deletes the hold; a still-refused one stays with its retry counted', async () => {
    const { db, rows } = fakeDb();
    const refuse = vi.fn().mockResolvedValue({ error: { statusCode: '413', message: 'too large' } });
    await saveOrHold('US', { session_id: 2199, dataset_hash: '3c8e5cb2cd0a' }, zip, { upload: refuse, db, ...noWait });
    await saveOrHold('WA', ds, zip, { upload: refuse, db, ...noWait });
    expect(rows.size).toBe(2);

    const upload = vi.fn(async (path: string) => (path.startsWith('US/') ? { error: null } : { error: { statusCode: '413', message: 'still too large' } }));
    const r = await drainHeld({ upload, db, ...noWait });
    expect(r).toEqual({ saved: ['US 2199'], stillHeld: ['WA 2037'] });
    expect(upload).toHaveBeenCalledWith('US/2199/3c8e5cb2cd0a.zip', zip, 'application/zip');
    expect([...rows.keys()]).toEqual(['2037|abdf16b3215a9c']);
    expect(rows.get('2037|abdf16b3215a9c')).toMatchObject({ attempts: 1, last_error: expect.stringMatching(/still too large/) });
  });

  it('an object already in the bucket counts as saved and clears the hold', async () => {
    const { db, rows } = fakeDb();
    await saveOrHold('WA', ds, zip, { upload: vi.fn().mockResolvedValue({ error: { statusCode: '413', message: 'x' } }), db, ...noWait });
    const upload = vi.fn().mockResolvedValue({ error: { statusCode: '409', message: 'The resource already exists' } });
    expect(await drainHeld({ upload, db, ...noWait })).toEqual({ saved: ['WA 2037'], stillHeld: [] });
    expect(rows.size).toBe(0);
  });

  it('never throws when the hold table cannot be read', async () => {
    const db = { query: vi.fn().mockRejectedValue(new Error('db down')) };
    expect(await drainHeld({ upload: vi.fn(), db })).toEqual({ saved: [], stillHeld: [] });
  });
});
