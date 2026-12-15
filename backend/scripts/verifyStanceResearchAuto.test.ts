// verify-stance-research.ts --apply on a draft season needs --yes or --auto (stance-skills project 2, spec 2026-12-12
// §5.2), and the refusal comes before any database connection. Each run gets a dead DATABASE_URL: a run that reached
// the database would fail on the connection, not with the refusal. The batch folder is empty, so a run the gate lets
// through stops at the first file check ("gate-findings.json ... not found"), also before the database.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { requiredLogEntries } from './lib/autoYesTestkit.js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AE = '99999999-8888-7777-6666-555555555555';
const ED = '11111111-2222-3333-4444-555555555555';
const BACKEND = join(dirname(fileURLToPath(import.meta.url)), '..');
let B: string; let L: string; let sw: string;

beforeAll(() => {
  B = mkdtempSync(join(tmpdir(), 'vsr-auto-'));
  writeFileSync(join(B, 'stances.csv'), 'full_name\n');
  sw = join(B, '..', `switch-${Date.now()}.md`); writeFileSync(sw, '---\nstatus: active\n---\n');
  L = join(B, 'auto-yes-source-batch.json');
  writeFileSync(L, JSON.stringify({
    set: 'source-batch', version: 1, ruling: 'process.draft-writes-free',
    conditions: ['switch', 'verifier-dry-run', 'stance-gate', 'audit-chair-evidence', 'draft-season'].map((name) => ({ name, held: true, examined: 1, detail: 'ok' })),
    files: { ...requiredLogEntries('source-batch', B).files, 'stances.csv': createHash('sha256').update(readFileSync(join(B, 'stances.csv'))).digest('hex') }, globs: {},
    rulings: { switch: sw, own_words: null }, ok: true,
  }));
});
afterAll(() => { rmSync(B, { recursive: true, force: true }); rmSync(sw, { force: true }); });

// Never the local backend/.env: an explicit env with placeholders for every variable src/lib/env.ts requires, and a
// cwd with no .env in it (the verifier loads dotenv/config from the cwd), as requiredRoutes.test.ts does.
const ENV = {
  PATH: process.env.PATH ?? '', HOME: tmpdir(), NODE_ENV: 'test',
  DATABASE_URL: 'postgres://nobody:nothing@127.0.0.1:1/none', SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_ANON_KEY: 'x',
  SUPABASE_SERVICE_ROLE_KEY: 'x', READRANK_TOKEN_SECRET: 'x', ADMIN_INGEST_TOKEN: 'x',
};
const TSX = join(BACKEND, 'node_modules', '.bin', 'tsx');

function verify(...args: string[]): { code: number; out: string } {
  try {
    const out = execFileSync(TSX, [join(BACKEND, 'scripts', 'verify-stance-research.ts'), '--dir', B, ...args], {
      cwd: mkdtempSync(join(tmpdir(), 'vsr-cwd-')), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...ENV, EV_AUTO_EDITOR_ID: AE, STAGE5_TEST: '1', STAGE5_SWITCH_FILE: sw },
    });
    return { code: 0, out };
  } catch (e) { const x = e as { status: number; stderr: string; stdout: string }; return { code: x.status, out: x.stdout + x.stderr }; }
}
const NOT_DB = /gate-findings\.json not found/;

describe('verify-stance-research --apply: what allows a draft-season write', () => {
  it('a draft --apply with neither --yes nor --auto is refused before the database', () => {
    const r = verify('--season', 'draft', '--apply', '--editor-id', ED);
    expect(r.code).toBe(2); expect(r.out).toMatch(/needs the runner's --yes "<words>" or --auto/); expect(r.out).not.toMatch(NOT_DB);
  }, 60_000);
  it('--yes lets it on, and the words are printed as what allowed it', () => {
    const r = verify('--season', 'draft', '--apply', '--editor-id', ED, '--yes', 'A: write');
    expect(r.out).toContain('ALLOWED BY: yes "A: write"'); expect(r.out).toMatch(NOT_DB);
  }, 60_000);
  it('--auto with a good log and the automatic editor id lets it on, recording auto: source-batch <sha>', () => {
    const sha = createHash('sha256').update(readFileSync(L)).digest('hex');
    const r = verify('--season', 'draft', '--apply', '--editor-id', AE, '--auto', L);
    expect(r.out).toContain(`ALLOWED BY: auto: source-batch ${sha}`); expect(r.out).toMatch(NOT_DB);
  }, 60_000);
  it('--auto with a person\'s editor id, or with --auto-push, is refused before the database', () => {
    let r = verify('--season', 'draft', '--apply', '--editor-id', ED, '--auto', L);
    expect(r.code).toBe(2); expect(r.out).toMatch(/EV_AUTO_EDITOR_ID/); expect(r.out).not.toMatch(NOT_DB);
    r = verify('--season', 'draft', '--apply', '--editor-id', AE, '--auto', L, '--auto-push');
    expect(r.code).toBe(2); expect(r.out).toMatch(/--auto-push is refused/);
  }, 60_000);
  it('the open season keeps its behaviour: --apply needs no --yes', () => {
    const r = verify('--season', 'open', '--apply', '--editor-id', ED);
    expect(r.out).not.toMatch(/ALLOWED BY|refused/); expect(r.out).toMatch(NOT_DB);
  }, 60_000);
});
