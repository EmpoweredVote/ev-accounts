import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockDownload, mockUpload, mockCopy, mockSign } = vi.hoisted(() => ({
  mockDownload: vi.fn(),
  mockUpload: vi.fn(),
  mockCopy: vi.fn(),
  mockSign: vi.fn(),
}));

vi.mock('../supabase.js', () => ({
  supabaseAdmin: {
    storage: {
      from: (bucket: string) => {
        expect(bucket).toBe('meeting-review');
        return { download: mockDownload, upload: mockUpload, copy: mockCopy, createSignedUrl: mockSign };
      },
    },
  },
}));

import { readReviewJson, writeReviewJson, signedAudioUrl } from './reviewFiles.js';

const ID = '11111111-1111-1111-1111-111111111111';

beforeEach(() => vi.resetAllMocks());

describe('readReviewJson', () => {
  it('returns null on not-found', async () => {
    mockDownload.mockResolvedValueOnce({ data: null, error: { message: 'Object not found', statusCode: '404' } });
    expect(await readReviewJson(ID, 'diarization.json')).toBeNull();
    expect(mockDownload).toHaveBeenCalledWith(`${ID}/diarization.json`);
  });

  it('parses the stored JSON', async () => {
    mockDownload.mockResolvedValueOnce({ data: new Blob([JSON.stringify({ a: 1 })]), error: null });
    expect(await readReviewJson(ID, 'quality.json')).toEqual({ a: 1 });
  });

  it('parses embeddings.json containing bare NaN/Infinity as null', async () => {
    mockDownload.mockResolvedValueOnce({ data: new Blob(['{"A": [NaN, 0.5], "B": [-Infinity, Infinity, -1.5]}']), error: null });
    expect(await readReviewJson(ID, 'embeddings.json')).toEqual({ A: [null, 0.5], B: [null, null, -1.5] });
  });

  it('throws on other storage errors', async () => {
    mockDownload.mockResolvedValueOnce({ data: null, error: { message: 'boom', statusCode: '500' } });
    await expect(readReviewJson(ID, 'quality.json')).rejects.toThrow('boom');
  });
});

describe('writeReviewJson', () => {
  it('copies existing object to a timestamped name before upload', async () => {
    const order: string[] = [];
    mockCopy.mockImplementation(async () => { order.push('copy'); return { error: null }; });
    mockUpload.mockImplementation(async () => { order.push('upload'); return { error: null }; });
    await writeReviewJson(ID, 'embeddings.json', { x: 1 });
    expect(order).toEqual(['copy', 'upload']);
    const [from, to] = mockCopy.mock.calls[0];
    expect(from).toBe(`${ID}/embeddings.json`);
    expect(to).toMatch(new RegExp(`^${ID}/embeddings\\.\\d{4}-\\d{2}-\\d{2}T[\\d:.\\-]+Z?\\.json$`));
    expect(mockUpload).toHaveBeenCalledWith(`${ID}/embeddings.json`, expect.anything(), {
      contentType: 'application/json',
      upsert: true,
    });
  });

  it('still uploads when there is nothing to copy', async () => {
    mockCopy.mockResolvedValueOnce({ error: { message: 'Object not found', statusCode: '404' } });
    mockUpload.mockResolvedValueOnce({ error: null });
    await writeReviewJson(ID, 'quality.json', {});
    expect(mockUpload).toHaveBeenCalled();
  });
});

describe('signedAudioUrl', () => {
  it('returns a one-hour signed URL', async () => {
    mockSign.mockResolvedValueOnce({ data: { signedUrl: 'https://x/a.opus?t=1' }, error: null });
    expect(await signedAudioUrl(ID)).toBe('https://x/a.opus?t=1');
    expect(mockSign).toHaveBeenCalledWith(`${ID}/audio.opus`, 3600);
  });
  it('returns null when absent', async () => {
    mockSign.mockResolvedValueOnce({ data: null, error: { message: 'Object not found', statusCode: '404' } });
    expect(await signedAudioUrl(ID)).toBeNull();
  });
});
