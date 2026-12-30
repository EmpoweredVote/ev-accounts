import { describe, it, expect, vi } from 'vitest';

// Flipping an answer must follow the topic's own number of rungs, not a fixed five.
const rows: Record<string, unknown[]> = {
  compass_responses_effective: [
    { topic_id: 'four', value: 4 }, { topic_id: 'five', value: 5 }, { topic_id: 'plain', value: 2 },
  ],
};
vi.mock('./supabase.js', () => {
  const from = (table: string) => {
    const b: any = {};
    for (const m of ['select', 'in', 'is', 'eq']) b[m] = () => b;
    b.maybeSingle = () => Promise.resolve({ data: { user_id: 'u' }, error: null });
    b.then = (ok: any, no: any) => Promise.resolve({ data: rows[table] ?? [], error: null }).then(ok, no);
    return b;
  };
  const supabaseAdmin = { schema: () => ({ from }), from };
  return { supabaseAdmin, supabaseAnon: {}, adminRpc: vi.fn(), createUserClient: vi.fn(), requestDb: vi.fn() };
});
vi.mock('./db.js', () => ({ pool: { query: vi.fn().mockResolvedValue({ rows: [{ topic_id: 'four', rungs: 4 }, { topic_id: 'five', rungs: 5 }] }) } }));
vi.mock('./cache.js', () => ({ cache: { get: vi.fn(), set: vi.fn(), del: vi.fn(), clear: vi.fn() } }));

describe('getCandidateAnswers inversion', () => {
  it('turns the last rung into the first on four and on five rungs, and leaves others alone', async () => {
    const { getCandidateAnswers } = await import('./candidateService.js');
    const out = await getCandidateAnswers('slug', ['four', 'five', 'plain'], new Set(['four', 'five']));
    expect(out).toEqual([
      { topic_id: 'four', value: 1 }, { topic_id: 'five', value: 1 }, { topic_id: 'plain', value: 2 },
    ]);
  });
});
