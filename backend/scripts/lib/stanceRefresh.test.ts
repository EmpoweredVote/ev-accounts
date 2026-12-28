import { describe, it, expect, vi, beforeEach } from 'vitest';
import { mkdtempSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';

const accumulate = vi.fn(async (rows: unknown[]) => rows.length);
vi.mock('../../src/lib/researchEvidenceService.js', () => ({ accumulateEvidence: (rows: unknown[]) => accumulate(rows) }));
const { applyRefresh, planRefresh, isWrittenSummary } = await import('./stanceRefresh.js');

const PAIR = { politicianId: 'p1', topicId: 't1', seasonId: 's3' };
const stored = {
  reasoning: 'old words', sources: ['https://a', 'https://b'], summary_sha256: null,
  evidence: [{ id: 'e1', source_url: 'https://a', snippet_index: 1, snippet: 'span a', batch_id: 'mn-01' },
    { id: 'e2', source_url: 'https://b', snippet_index: 2, snippet: 'span b', batch_id: 'mn-01' }],
};
const plan = planRefresh(stored, {
  reasoning: 'new words', sources: ['https://a', 'https://c'],
  evidence: [{ source_url: 'https://a', snippet_index: 1, snippet: 'span a2' }, { source_url: 'https://c', snippet_index: 1, snippet: 'span c' }],
});

function fakeClient(over: { value?: string; reasoning?: string; summary?: string | null } = {}) {
  const sql: string[] = [];
  let undoLinesAtUpdate = -1;
  let undoPath = '';
  const c = {
    sql,
    setUndo: (p: string) => { undoPath = p; },
    undoLinesAtUpdate: () => undoLinesAtUpdate,
    query: vi.fn(async (q: string) => {
      sql.push(q.replace(/\s+/g, ' ').trim());
      if (q.includes('FROM inform.politician_answers')) return { rows: [{ value: over.value ?? '2.0' }] };
      if (q.includes('SELECT reasoning, sources, summary_sha256')) {
        return { rows: [{ reasoning: over.reasoning ?? 'old words', sources: stored.sources, summary_sha256: over.summary ?? null }] };
      }
      if (/UPDATE inform\.politician_context\s/.test(q)) {
        undoLinesAtUpdate = existsSync(undoPath) ? readFileSync(undoPath, 'utf8').trim().split('\n').length : 0;
        return { rows: [], rowCount: 1 };
      }
      if (q.includes('DELETE FROM inform.politician_context_evidence')) return { rows: [], rowCount: 1 };
      if (q.includes('UPDATE inform.politician_context_evidence')) return { rows: [], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    }),
  };
  return c;
}

const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex');

describe('isWrittenSummary', () => {
  it('is true only when the hash is the hash of the stored reasoning', () => {
    expect(isWrittenSummary({ reasoning: 'Über “rules”', summary_sha256: sha('Über “rules”') })).toBe(true);
    expect(isWrittenSummary({ reasoning: 'a seat approved over the blank', summary_sha256: sha('the blank summary') })).toBe(false);
    expect(isWrittenSummary({ reasoning: 'old words', summary_sha256: null })).toBe(false);
    expect(isWrittenSummary({ reasoning: null, summary_sha256: sha('') })).toBe(false);
  });
});

describe('applyRefresh', () => {
  let undoPath: string;
  beforeEach(() => { undoPath = join(mkdtempSync(join(tmpdir(), 'refresh-')), 'refresh-undo.jsonl'); accumulate.mockClear(); });
  const args = () => ({ ...PAIR, value: 2, plan, editorId: 'ed', batchId: 'mn-03-stale', undoPath, runId: 'run-1' });

  it('writes the undo line BEFORE the update, then context, evidence, COMMIT and a committed line', async () => {
    const c = fakeClient(); c.setUndo(undoPath);
    const r = await applyRefresh(c as never, args());
    expect(r).toEqual({ inserted: 1, attempted: 1 });
    expect(c.undoLinesAtUpdate()).toBe(1);
    const lines = readFileSync(undoPath, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    expect(lines[0]).toMatchObject({ run_id: 'run-1', old: { reasoning: 'old words', sources: ['https://a', 'https://b'] }, value: 2 });
    expect(lines[0].removed_evidence.map((e: { id: string }) => e.id)).toEqual(['e2']);
    expect(lines[0].rewritten_evidence).toEqual([{ id: 'e1', source_url: 'https://a', snippet_index: 1, snippet: 'span a' }]);
    expect(lines[1]).toMatchObject({ run_id: 'run-1', committed: true });
    expect(c.sql[0]).toBe('BEGIN');
    expect(c.sql.at(-1)).toBe('COMMIT');
    expect(c.sql.some((s) => /summary_sha256 IS NOT DISTINCT FROM \$8/.test(s) && s.startsWith('UPDATE inform.politician_context SET'))).toBe(true);
  });
  it('refreshes a row that still carries the hash of an older text, and clears that hash (fossil-fuels, 2026-12-24)', async () => {
    const c = fakeClient({ summary: sha('the blank summary that stood here before the seat') }); c.setUndo(undoPath);
    await applyRefresh(c as never, args());
    expect(c.sql.at(-1)).toBe('COMMIT');
    expect(c.sql.some((s) => /^UPDATE inform\.politician_context SET .*summary_sha256 = NULL/.test(s))).toBe(true);
    expect(JSON.parse(readFileSync(undoPath, 'utf8').split('\n')[0]).old.summary_sha256).toBe(sha('the blank summary that stood here before the seat'));
  });
  it('🔴 never writes the answer row (only reads it FOR UPDATE)', async () => {
    const c = fakeClient(); c.setUndo(undoPath);
    await applyRefresh(c as never, args());
    const touching = c.sql.filter((s) => s.includes('politician_answers'));
    expect(touching).toHaveLength(1);
    expect(touching[0]).toMatch(/^SELECT value FROM inform\.politician_answers .* FOR UPDATE$/);
  });
  it.each([
    ['the value moved', { value: '3.0' }, /never changes a value/],
    ['a summary was written since', { summary: createHash('sha256').update('old words', 'utf8').digest('hex') }, /position summary/],
    ['the reasoning changed since the dry run', { reasoning: 'someone else' }, /changed since the dry run/],
  ])('refuses and rolls back when %s, writing no undo line', async (_n, over, msg) => {
    const c = fakeClient(over); c.setUndo(undoPath);
    await expect(applyRefresh(c as never, args())).rejects.toThrow(msg);
    expect(c.sql.at(-1)).toBe('ROLLBACK');
    expect(existsSync(undoPath)).toBe(false);
    expect(c.sql.some((s) => s.startsWith('UPDATE') || s.startsWith('DELETE'))).toBe(false);
  });
});
