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
    const env: NodeJS.ProcessEnv = { ...process.env, LEGISCAN_API_KEY: 'none', DATABASE_URL: 'postgresql://x:x@127.0.0.1:1/x' };
    delete env.LEGISCAN_DATASETS;
    const r = spawnSync('npx', ['tsx', 'scripts/stage5/legiscan-rollcalls.ts', 'NJ', path.join(d, 'in.json'), path.join(d, 'out.json')],
      { env, encoding: 'utf8', timeout: 50_000 });
    expect(r.stderr).not.toMatch(/ECONNREFUSED/);
    expect(r.status).toBe(0);
    expect(JSON.parse(readFileSync(path.join(d, 'out.json'), 'utf8'))).toEqual([]);
  }, 60_000);
});
