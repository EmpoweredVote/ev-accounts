import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findStale, staleReport } from './stale-codes.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const prov = (at: string) => ({ fetched_by: 't', fetched_at: at, method: 'api' as const });
const rec = (id: string, at: string, kind: 'record' | 'own-words' = 'record') => ({
  id, kind, url: 'https://x.gov', date: '2024', date_precision: 'year', note: 'n', subjects: ['s'], topic_keys: ['gun-policy'],
  provenance: prov(at), ...(kind === 'record' ? { act: 'sponsor', instrument_id: 'XX-HB-1-2024' } : { passage: 'p' }),
});
const code = (pid: string, extra: Record<string, unknown> = {}) => ({
  politician_id: pid, topic_key: 'gun-policy', season: 3, season_id: 'S', revision_id: 'R', outcome: 'doesnt-fit', reasoning: 'r',
  codebook: '0.6', coded_by: 'c', coded_at: '2026-11-19T22:00:00Z', ...extra,
});

describe('stale-codes', () => {
  it('lists a code missing a later finding (by seen list, or by fetch date for an older code) and skips a current one', () => {
    const root = mkdtempSync(join(tmpdir(), 'stale-'));
    const stage5 = join(root, 'stage5'); const store = join(root, 'store');
    mkdirSync(join(stage5, 'codes'), { recursive: true }); mkdirSync(join(store, 'findings'), { recursive: true });
    writeFileSync(join(stage5, 'roster.tsv'), `politician_id\tname\n${A}\tAnn Able\n`);
    const old = rec('o'.repeat(64), '2026-11-01T00:00:00Z');
    const late = rec('l'.repeat(64), '2026-11-19T22:30:00Z');
    const words = rec('w'.repeat(64), '2026-11-01T00:00:00Z', 'own-words');
    writeFileSync(join(store, 'findings', `${A}.json`), JSON.stringify({ politician_id: A, findings: [old, late, words], searches: [] }));
    writeFileSync(join(store, 'findings', `${B}.json`), JSON.stringify({ politician_id: B, findings: [old, words], searches: [] }));
    writeFileSync(join(stage5, 'codes', `${A}.json`), JSON.stringify(code(A)));
    writeFileSync(join(stage5, 'codes', `${B}.json`), JSON.stringify(code(B, { seen_finding_ids: [old.id] })));
    const all = findStale({ stage5, topicKey: 'gun-policy', store });
    expect(all.scanned).toBe(2);
    expect(all.rows.map((r) => [r.name, r.method, r.findings.map((f) => f.id[0])])).toEqual([
      ['Ann Able', 'fetched-after', ['l']], [B, 'seen-list', ['w']]]);
    expect(findStale({ stage5, topicKey: 'gun-policy', store, recordsOnly: true }).rows.map((r) => r.politician_id)).toEqual([A]);
    expect(staleReport(all, 'gun-policy')).toMatch(/2 of 2 codes[\s\S]*Ann Able[\s\S]*check: fetched-after/);
  });
});
