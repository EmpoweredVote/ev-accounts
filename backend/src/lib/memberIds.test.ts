import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TRUSTED_BIOGUIDE_ROWS_SQL, TRUSTED_MATCH_METHODS, trustedBioguideSql } from './memberIds.js';

const backend = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * The federal Python loaders run under `python3 -I` (no sibling imports) and congress-sponsorship-leads.mjs runs under
 * plain node (no TypeScript), so each carries its own copy of the trusted-bioguide query. Every copy must say what
 * TRUSTED_BIOGUIDE_ROWS_SQL says, or one loader would attach votes through rows the others refuse (ADR 0009 § 4).
 */
function copies(): Array<{ file: string; sql: string }> {
  const out: Array<{ file: string; sql: string }> = [];
  const pyDir = join(backend, 'scripts', 'federal-bills');
  for (const f of readdirSync(pyDir).filter((n) => n.endsWith('.py'))) {
    const text = readFileSync(join(pyDir, f), 'utf8');
    // 🔴 \r?\n, NEVER a bare \n: these .py files check out CRLF on Windows, so a bare \n matches
    // NONE of the seven and the test fails claiming every loader has lost its copy — a false
    // alarm that looks exactly like the real defect this guard exists to catch. Measured
    // 2026-12-05: 7 of 7 CRLF, 0 matches before this change, 7 after. CI on Linux never saw it.
    const m = text.match(/TRUSTED_BIOGUIDE_SQL = \(\r?\n((?:\s+"[^"]*"\r?\n)+)\)/);
    if (m) out.push({ file: f, sql: [...m[1].matchAll(/"([^"]*)"/g)].map((x) => x[1]).join('') });
  }
  const mjs = readFileSync(join(backend, 'scripts', 'congress-sponsorship-leads.mjs'), 'utf8');
  const m = mjs.match(/const TRUSTED_BIOGUIDE_ROWS_SQL = `([^`]*)`/);
  if (m) out.push({ file: 'congress-sponsorship-leads.mjs', sql: m[1] });
  return out;
}

describe('trusted bioguide SQL', () => {
  it('leaves out name rows and reads only the bioguide id type', () => {
    expect(TRUSTED_MATCH_METHODS).not.toContain('name');
    for (const sql of [TRUSTED_BIOGUIDE_ROWS_SQL, trustedBioguideSql('p.id')]) {
      expect(sql).toContain("id_type = 'bioguide'");
      expect(sql).toContain("match_method IN ('seat', 'id_crosswalk', 'manual')");
    }
    expect(trustedBioguideSql('pol.id')).toContain('bm.politician_id = pol.id');
  });

  it('every hand copy matches TRUSTED_BIOGUIDE_ROWS_SQL', () => {
    const found = copies();
    // Every Python loader that reads bioguide ids plus the leads script: if one loses its copy, this count drops.
    expect(found.map((c) => c.file).sort()).toEqual([
      'congress-sponsorship-leads.mjs', 'federal_bills_apply.py', 'federal_bills_dryrun.py', 'federal_bills_enrich_old.py',
      'federal_link_gaps.py', 'federal_votes_house_clerk.py', 'federal_votes_legiscan.py', 'federal_votes_voteview_senate.py',
    ]);
    for (const c of found) expect([c.file, norm(c.sql)]).toEqual([c.file, norm(TRUSTED_BIOGUIDE_ROWS_SQL)]);
  });
});
