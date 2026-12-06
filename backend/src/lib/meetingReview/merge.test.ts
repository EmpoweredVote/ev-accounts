import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockRead, mockWrite } = vi.hoisted(() => ({ mockRead: vi.fn(), mockWrite: vi.fn() }));
vi.mock('./reviewFiles.js', () => ({ readReviewJson: mockRead, writeReviewJson: mockWrite }));

import { applyMerge, combineEmbeddings, mergeVerdict, voiceSimilarity } from './merge.js';

describe('voiceSimilarity', () => {
  it('computes cosine similarity', () => {
    expect(voiceSimilarity({ a: [1, 0], b: [1, 0] }, 'a', 'b')).toBeCloseTo(1);
    expect(voiceSimilarity({ a: [1, 0], b: [0, 1] }, 'a', 'b')).toBeCloseTo(0);
  });
  it('similarity null on missing label', () => {
    expect(voiceSimilarity({ a: [1, 0] }, 'a', 'b')).toBeNull();
  });
  it('similarity null on NaN vector', () => {
    expect(voiceSimilarity({ a: [NaN, 1], b: [1, 1] }, 'a', 'b')).toBeNull();
  });
  it('similarity null on null element (NaN stored as null)', () => {
    expect(voiceSimilarity({ a: [null, 1], b: [1, 1] }, 'a', 'b')).toBeNull();
  });
  it('similarity null on zero vector', () => {
    expect(voiceSimilarity({ a: [0, 0], b: [1, 1] }, 'a', 'b')).toBeNull();
  });
  it('similarity null on shape mismatch', () => {
    expect(voiceSimilarity({ a: [1, 0, 0], b: [1, 1] }, 'a', 'b')).toBeNull();
  });
});

describe('mergeVerdict', () => {
  it('verdict bands at 0.42 → mismatch, 0.5 → uncertain, 0.6 → match, null → unknown', () => {
    expect(mergeVerdict(0.42)).toBe('mismatch');
    expect(mergeVerdict(0.1)).toBe('mismatch');
    expect(mergeVerdict(0.5)).toBe('uncertain');
    expect(mergeVerdict(0.6)).toBe('match');
    expect(mergeVerdict(0.9)).toBe('match');
    expect(mergeVerdict(null)).toBe('unknown');
  });
});

describe('combineEmbeddings', () => {
  it('combine weights by speech time', () => {
    const out = combineEmbeddings({ t: [1, 0], s: [0, 1] }, { t: 30, s: 10 }, 's', 't');
    expect(out.t[0]).toBeCloseTo(0.75);
    expect(out.t[1]).toBeCloseTo(0.25);
    expect(out.s).toBeUndefined();
  });
  it('uses the mean when total speech is 0', () => {
    const out = combineEmbeddings({ t: [1, 0], s: [0, 1] }, {}, 's', 't');
    expect(out.t).toEqual([0.5, 0.5]);
  });
  it('combine carries source when target missing', () => {
    const out = combineEmbeddings({ s: [0, 1] }, { s: 5 }, 's', 't');
    expect(out.t).toEqual([0, 1]);
    expect(out.s).toBeUndefined();
  });
  it('length mismatch or null element keeps the target unchanged', () => {
    expect(combineEmbeddings({ t: [1, 0], s: [0, 1, 1] }, { t: 1, s: 1 }, 's', 't')).toEqual({ t: [1, 0] });
    expect(combineEmbeddings({ t: [1, 0], s: [null, 1] }, { t: 1, s: 1 }, 's', 't')).toEqual({ t: [1, 0] });
  });
  it('drops source when only target exists, and does not mutate input', () => {
    const input = { t: [1, 0] };
    const out = combineEmbeddings(input, {}, 's', 't');
    expect(out).toEqual({ t: [1, 0] });
    const inp2 = { t: [1, 0], s: [0, 1] };
    combineEmbeddings(inp2, { t: 1, s: 1 }, 's', 't');
    expect(inp2).toEqual({ t: [1, 0], s: [0, 1] });
  });
});

describe('applyMerge', () => {
  const calls: Array<{ sql: string; params: unknown[] }> = [];
  let speakerRows: any[];
  const client: any = {
    query: vi.fn(async (sql: string, params: unknown[]) => {
      calls.push({ sql, params });
      if (/FROM meetings\.speakers/.test(sql)) return { rows: speakerRows };
      if (/SUM\(/.test(sql)) return { rows: [{ label: 'T', seconds: '30' }, { label: 'S', seconds: '10' }] };
      if (/UPDATE meetings\.segments SET speaker_id/.test(sql)) return { rows: [], rowCount: 4 };
      return { rows: [], rowCount: 0 };
    }),
  };
  beforeEach(() => {
    calls.length = 0;
    mockRead.mockReset();
    mockWrite.mockReset();
    speakerRows = [
      { id: 'tid', label: 'T', display_name: null, confidence: 0.2, id_method: null, politician_id: null, politician_slug: null, local_slug: null },
      { id: 'sid', label: 'S', display_name: 'Jane', confidence: 0.9, id_method: 'roster', politician_id: 'pol-1', politician_slug: 'jane-doe', local_slug: null },
    ];
    mockRead.mockImplementation(async (_m: string, name: string) =>
      name === 'embeddings.json' ? { T: [1, 0], S: [0, 1] } : [{ speaker_label: 'S' }, { speaker_label: 'T' }]);
  });

  it('moves segments, adopts source name, deletes source rows, rewrites both files', async () => {
    const r = await applyMerge(client, 'm1', 'S', 'T');
    expect(r).toEqual({ movedSegments: 4 });
    const sqls = calls.map((c) => c.sql).join('\n');
    expect(sqls).toMatch(/UPDATE meetings\.speakers\s+SET display_name/);
    expect(sqls).toMatch(/DELETE FROM meetings\.speaker_reviews/);
    expect(sqls).toMatch(/DELETE FROM meetings\.speakers/);
    expect(sqls).toMatch(/UPDATE meetings\.pending_merges SET applied_at/);
    const nameUpdate = calls.find((c) => /SET speaker_name/.test(c.sql))!;
    expect(nameUpdate.params[0]).toBe('Jane');
    const emb = mockWrite.mock.calls.find((c) => c[1] === 'embeddings.json')![2];
    expect(emb.T[0]).toBeCloseTo(0.75);
    expect(emb.S).toBeUndefined();
    expect(mockWrite.mock.calls.map((c) => c[1])).toEqual(['diarization.json', 'embeddings.json']);
    expect(mockWrite.mock.calls.find((c) => c[1] === 'diarization.json')![2]).toEqual([
      { speaker_label: 'T' }, { speaker_label: 'T' },
    ]);
  });

  it('an unnamed target adopts the source name together with its politician and local links', async () => {
    speakerRows[1].local_slug = 'jane-local';
    await applyMerge(client, 'm1', 'S', 'T');
    const spUpdate = calls.find((c) => /UPDATE meetings\.speakers/.test(c.sql))!;
    expect(spUpdate.sql).toMatch(/politician_id = \$4, politician_slug = \$5, local_slug = \$6/);
    expect(spUpdate.params).toEqual(['Jane', 0.9, 'roster', 'pol-1', 'jane-doe', 'jane-local', 'tid']);
    const segUpdate = calls.find((c) => /SET speaker_name/.test(c.sql))!;
    expect(segUpdate.sql).toMatch(/politician_slug = \$2/);
    expect(segUpdate.params).toEqual(['Jane', 'jane-doe', 'm1', 'tid']);
  });

  it('a named target keeps its own name and links', async () => {
    speakerRows[0] = { ...speakerRows[0], display_name: 'Tom', politician_slug: 'tom-x', politician_id: 'pol-2' };
    await applyMerge(client, 'm1', 'S', 'T');
    expect(calls.some((c) => /UPDATE meetings\.speakers/.test(c.sql))).toBe(false);
    expect(calls.find((c) => /SET speaker_name/.test(c.sql))!.params).toEqual(['Tom', 'tom-x', 'm1', 'tid']);
  });

  it('skips storage writes when the files are absent', async () => {
    mockRead.mockResolvedValue(null);
    await applyMerge(client, 'm1', 'S', 'T');
    expect(mockWrite).not.toHaveBeenCalled();
  });

  it('rejects an unknown label before writing anything', async () => {
    speakerRows = [speakerRows[0]];
    await expect(applyMerge(client, 'm1', 'S', 'T')).rejects.toThrow(/Unknown speaker/);
    expect(calls.some((c) => /^\s*(UPDATE|DELETE)/.test(c.sql))).toBe(false);
  });
});
