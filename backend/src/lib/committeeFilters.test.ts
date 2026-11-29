import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * CA_0442: a committee row that is the whole legislative body (Bloomington's "Common Council",
 * LA County's "Board of Supervisors") must never be listed as one of a member's committees.
 */
const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }));
vi.mock('./db.js', () => ({ pool: { query: mockQuery } }));

import { NOT_FULL_BODY_SQL } from './committeeFilters.js';
import { getCommitteesByPolitician } from './essentialsLegislativeService.js';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === 'node_modules' ? [] : sourceFiles(p);
    return p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

describe('full-body committee filter', () => {
  beforeEach(() => mockQuery.mockReset());

  it('getCommitteesByPolitician excludes a full-body row in its JOIN', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getCommitteesByPolitician('11111111-1111-4111-8111-111111111111');
    const sql = mockQuery.mock.calls[0][0] as string;
    expect(sql).toMatch(/JOIN essentials\.legislative_committees c ON c\.id = m\.committee_id AND c\.is_full_body IS NOT TRUE/);
  });

  it('treats a NULL flag as "not the full body", so an unflagged row still shows', () => {
    expect(NOT_FULL_BODY_SQL).toBe('c.is_full_body IS NOT TRUE');
  });

  it('every API read that joins memberships to committees applies the filter', () => {
    const offenders: string[] = [];
    let readers = 0;
    for (const file of sourceFiles(SRC)) {
      const text = readFileSync(file, 'utf8');
      // A read joins memberships to committees; the LegiScan importer only writes the tables.
      const joins = text.match(/JOIN essentials\.legislative_committees c ON c\.id = m\.committee_id[^\n]*/g) ?? [];
      for (const j of joins) {
        readers += 1;
        if (!j.includes('${NOT_FULL_BODY_SQL}')) offenders.push(`${file}: ${j.trim()}`);
      }
    }
    // Positive control on the scan itself: it must have seen the four known readers.
    expect(readers).toBeGreaterThanOrEqual(4);
    expect(offenders).toEqual([]);
  });
});
