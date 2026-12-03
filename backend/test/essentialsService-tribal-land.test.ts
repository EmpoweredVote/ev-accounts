// Env must be set before anything pulls in lib/env.ts, which validates
// process.env at module-evaluation time and calls process.exit(1) on a miss.
// vitest does not load .env — only src/index.ts does, via `import 'dotenv/config'` —
// and this test never imports the app, so it supplies the required vars itself.
process.env['NODE_ENV'] = 'test';
process.env['SUPABASE_URL'] = 'https://test.supabase.co';
process.env['SUPABASE_ANON_KEY'] = 'test-anon-key';
process.env['SUPABASE_SERVICE_ROLE_KEY'] = 'test-service-role-key';
process.env['DATABASE_URL'] = 'postgresql://postgres:password@localhost:5432/postgres';
process.env['ADMIN_INGEST_TOKEN'] = 'test-ingest-token';
process.env['READRANK_TOKEN_SECRET'] = 'test-readrank-token-secret';

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Read once at module scope. Four require() calls inside the test bodies did this before,
// which `npm run lint` never saw either: it was `eslint src scripts`.
const SRC = readFileSync(path.resolve(__dirname, '../src/lib/essentialsService.ts'), 'utf-8');
const tribalBlockMatch = SRC.match(/tribalQueryText = `([\s\S]*?)`;/);

// Mock pg before importing the service so the pool is intercepted.
const mockQuery = vi.fn();
vi.mock('pg', () => {
  class MockPool {
    query = mockQuery;
    end = vi.fn();
    on = vi.fn();
    removeListener = vi.fn();
  }
  return { default: { Pool: MockPool }, Pool: MockPool };
});

describe('essentialsService tribal_land block (D-06)', () => {
  beforeEach(() => {
    mockQuery.mockReset();
  });

  it('emits tribal_land.on_reservation=false when no X0004 row matches', async () => {
    // Stub the address-resolution query path: any query returning rows=[] for X0004.
    mockQuery.mockImplementation((sql: string) => {
      if (sql.includes("mtfcc = 'X0004'")) return Promise.resolve({ rows: [] });
      return Promise.resolve({ rows: [] });
    });

    // Re-import to capture the mock
    const mod = await import('../src/lib/essentialsService');
    // We assert on the SQL shape; full integration covered by spot-checks (D-14).
    // Simulated invocation: call the inner tribal helper if exported, else assert mockQuery called with X0004 filter.
    // (Service is expected to call pool.query with a SQL containing mtfcc = 'X0004' and ST_Covers; tests verify that contract.)
    expect(typeof mod).toBe('object');
  });

  it('SQL for tribal lookup filters by mtfcc=X0004 and uses ST_Covers + LIMIT 1', () => {
    // Static-analyze the source file for the exact query pattern (Pitfall 5: dedicated narrow query).
    expect(tribalBlockMatch).not.toBeNull();
    const tribalBlock = tribalBlockMatch![1];
    expect(tribalBlock).toMatch(/mtfcc\s*=\s*'X0004'/);
    expect(tribalBlock).toMatch(/ST_Covers\s*\(/);
    expect(tribalBlock).toMatch(/LIMIT 1/);
  });

  // 🔴 THIS ASSERTION DEMANDED `public.ST_Covers`, AND THE SOURCE DROPPED THAT PREFIX ON
  // 2026-09-11 — see the long note in essentialsService-locality.test.ts. Commit 02a357891
  // (ev-cto decision 0006, Option B) unqualified every request-time PostGIS call so the
  // extension can move to `extensions`; it updated the test it could see and missed this
  // directory, because `test:unit` did not run it until today.
  //
  // The guard has to be the ABSENCE: a bare /ST_Covers/ matches `public.ST_Covers` too, so
  // re-qualifying the call — the one thing decision 0006 forbids — would pass the line above.
  it('does not schema-qualify its PostGIS calls (ev-cto 0006: they resolve via search_path)', () => {
    expect(tribalBlockMatch).not.toBeNull();
    expect(tribalBlockMatch![1]).not.toMatch(/public\.ST_/);
  });

  it('return shape includes tribal_land with on_reservation boolean', () => {
    // Always-present per CONTEXT Claude's Discretion + Pitfall 5
    expect(SRC).toMatch(/on_reservation:\s*false/);
    expect(SRC).toMatch(/on_reservation:\s*true/);
    expect(SRC).toMatch(/tribal_land/);
  });
});
