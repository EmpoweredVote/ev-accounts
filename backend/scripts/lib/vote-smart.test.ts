import { readFileSync } from 'node:fs';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findingId, upsertFindings, validateStore, type PersonFindings } from './sourceStore.js';
import { VOTE_SMART_PATTERN, isVoteSmart } from './vote-smart.mjs';

const PAGE = 'https://justfacts.votesmart.org/public-statement/1460836/issue-position-quality-healthcare-for-all';

describe('a Vote Smart address', () => {
  it.each([
    [PAGE, true], ['https://votesmart.org/candidate/1', true], ['http://www.votesmart.org', true], ['HTTPS://VoteSmart.org/x', true],
    ['votesmart.org/candidate/1', true], [`https://web.archive.org/web/20220101000000/${PAGE}`, true],
    ['https://notvotesmart.org/x', false], ['https://votesmart.org.example.com/x', false], ['https://example.org/votesmart', false],
    ['https://web.archive.org/web/20220729200157/https://www.sandovalforaz.com/healthcare', false], ['', false],
  ])('%s -> %s', (url, want) => expect(isVoteSmart(url)).toBe(want));
});

describe('the two gates', () => {
  const store = (url: string, at: string, method: 'curl' | 'hand-saved') => {
    const root = mkdtempSync(join(tmpdir(), 'vote-smart-'));
    try {
      const f = { kind: 'own-words' as const, url, date: '2024-01-02', date_precision: 'day' as const, passage: 'I will protect Medicaid.', note: 'n', subjects: ['health'], topic_keys: ['healthcare'], provenance: { fetched_by: 'tester', fetched_at: at, method } };
      upsertFindings(root, { politician_id: '3f2b8c1e-5d4a-4e6b-9a7c-1b2d3e4f5a6b', findings: [{ id: findingId(f), ...f }], searches: [] } as unknown as PersonFindings);
      return validateStore(root).map((p) => p.error);
    } finally { rmSync(root, { recursive: true, force: true }); }
  };
  it('the store refuses a new finding, also one a person saved, and leaves older ones and other sites alone', () => {
    for (const how of ['curl', 'hand-saved'] as const) {
      const bad = store(PAGE, '2027-01-02T00:00:00.000Z', how);
      expect(bad).toHaveLength(1);
      expect(bad[0]).toMatch(/Vote Smart.*Source:/);
    }
    expect(store(PAGE, '2026-12-31T00:00:00.000Z', 'curl')).toEqual([]);
    expect(store('https://www.sandovalforaz.com/issues', '2027-01-02T00:00:00.000Z', 'curl')).toEqual([]);
  });
  it('check-stance-sources reads every stored row with the shared pattern, whatever the answer is', () => {
    const src = readFileSync(join(__dirname, '..', 'check-stance-sources.mjs'), 'utf8');
    const branch = src.slice(src.indexOf("'VOTE_SMART_CITED' AS chk"), src.indexOf("'VOTE_SMART_CITED' AS chk") + 700);
    expect(branch).toContain('FROM inform.politician_context pc');
    expect(branch).toContain('${VOTE_SMART_PATTERN}');
    expect(branch).not.toMatch(/politician_answers|value/);
    expect(VOTE_SMART_PATTERN).not.toContain('\\'); // it stands inside a JS template literal
  });
});
