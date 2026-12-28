import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// 2026-12-23: a batch with no vote page to look up still asked LegiScan for the state's session list, one live call
// on a day when no call was allowed. Nothing to look up must mean nothing asked. The database address and key here lead
// nowhere, so any attempt to count or send a call fails the run.
describe('legiscan-rollcalls with no vote pages', () => {
  it('writes an empty list and asks nobody', () => {
    const d = mkdtempSync(path.join(tmpdir(), 'rollcalls-'));
    writeFileSync(path.join(d, 'in.json'), '[]');
    const env: NodeJS.ProcessEnv = { ...process.env, LEGISCAN_API_KEY: 'none', DATABASE_URL: 'postgresql://x:x@127.0.0.1:1/x',
      SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_ANON_KEY: 'x'.repeat(40), SUPABASE_SERVICE_ROLE_KEY: 'x'.repeat(40), READRANK_TOKEN_SECRET: 'x'.repeat(40),
      ADMIN_INGEST_TOKEN: 'placeholder' };
    delete env.LEGISCAN_DATASETS;
    const r = spawnSync('npx', ['tsx', 'scripts/stage5/legiscan-rollcalls.ts', 'NJ', path.join(d, 'in.json'), path.join(d, 'out.json')],
      { env, encoding: 'utf8', timeout: 50_000 });
    expect(r.stderr).not.toMatch(/Missing or invalid environment/);   // the run got past start-up, so the next line tests the call
    expect({ status: r.status, stderr: r.stderr.slice(0, 400) }).toEqual({ status: 0, stderr: '' });
    expect(JSON.parse(readFileSync(path.join(d, 'out.json'), 'utf8'))).toEqual([]);
  }, 60_000);
});
