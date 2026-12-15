import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { requiredLogEntries } from '../lib/autoYesTestkit.js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseApproveArgs } from './approve-batch.js';

const AE = '99999999-8888-7777-6666-555555555555';
const ED = '11111111-2222-3333-4444-555555555555';
const BACKEND = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');
let root: string; let B: string; let L: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'approve-'));
  B = join(root, 'xx-01'); mkdirSync(B);
  writeFileSync(join(B, 'readback-1.txt'), 'review [{"status":"pending","count":2}]\n');
  const sw = join(root, 'switch.md'); writeFileSync(sw, '---\nstatus: active\n---\n');
  const own = join(root, 'own.md'); writeFileSync(own, '---\nstatus: active\n---\n');
  process.env.STAGE5_SWITCH_FILE = sw; process.env.EV_AUTO_EDITOR_ID = AE;
  L = join(B, 'auto-yes-batch-approve.json');
  writeFileSync(L, JSON.stringify({
    set: 'batch-approve', version: 1, ruling: 'process.draft-writes-free',
    conditions: ['switch', 'write-and-readback', 'draft-season', 'own-words-skipped-unless-blind-check-passed'].map((name) => ({ name, held: true, examined: 2, detail: 'ok' })),
    files: { ...requiredLogEntries('batch-approve', B).files, 'readback-1.txt': sha(join(B, 'readback-1.txt')), 'approve-skip.txt': 'absent' }, globs: { 'readback-*.txt': ['readback-1.txt'] },
    rulings: { switch: sw, own_words: own }, ok: true,
  }));
});
afterEach(() => { delete process.env.STAGE5_SWITCH_FILE; delete process.env.EV_AUTO_EDITOR_ID; rmSync(root, { recursive: true, force: true }); });

describe('approve-batch --auto (stance-skills project 2)', () => {
  it('without --auto the arguments are as before', () => {
    expect(parseApproveArgs([ED, 'a,b', '--skip', 'Bo B'])).toEqual({ ok: true, args: { editor: ED, batches: ['a', 'b'], skip: ['Bo B'], unverifiable: [], handChecked: [] } });
    expect(parseApproveArgs([ED])).toMatchObject({ ok: false });
  });
  it('a good log and the automatic editor id: allowed, and the recorded text is auto: batch-approve <sha>', () => {
    const r = parseApproveArgs([AE, 'xx-01', '--auto', L, '--skip', 'Bo B']);
    expect(r).toEqual({ ok: true, args: { editor: AE, batches: ['xx-01'], skip: ['Bo B'], unverifiable: [], handChecked: [], auto: { recorded: `auto: batch-approve ${sha(L)}` } } });
  });
  it('refuses a person\'s editor id', () => {
    expect(parseApproveArgs([ED, 'xx-01', '--auto', L])).toMatchObject({ ok: false, problems: [expect.stringMatching(/EV_AUTO_EDITOR_ID/)] });
  });
  it('refuses two batches, a log in another batch\'s folder, and a hand-checked or unverifiable name', () => {
    const p = (...a: string[]) => { const r = parseApproveArgs(a); return r.ok ? '' : r.problems.join('\n'); };
    expect(p(AE, 'xx-01,xx-02', '--auto', L)).toMatch(/one batch/);
    expect(p(AE, 'xx-02', '--auto', L)).toMatch(/not in the folder of batch xx-02/);
    expect(p(AE, 'xx-01', '--auto', L, '--hand-checked', 'Bo B')).toMatch(/person's statement/);
    expect(p(AE, 'xx-01', '--auto', L, '--unverifiable-blank', 'Bo B')).toMatch(/person's statement/);
    expect(p(AE, 'xx-01', '--auto')).toMatch(/one path/);
  });
  it('refuses a stale log and the switch off', () => {
    writeFileSync(join(B, 'approve-skip.txt'), 'Bo B\n');
    expect(parseApproveArgs([AE, 'xx-01', '--auto', L])).toMatchObject({ ok: false, problems: expect.arrayContaining(['approve-skip.txt appeared since the check']) });
    rmSync(join(B, 'approve-skip.txt'));
    writeFileSync(process.env.STAGE5_SWITCH_FILE!, '---\nstatus: replaced\n---\n');
    expect(parseApproveArgs([AE, 'xx-01', '--auto', L])).toMatchObject({ ok: false, problems: [expect.stringMatching(/switch is off/)] });
  });
  it('under --auto every own-words name in approve-skip.txt (which the log hashed) must be passed as --skip', () => {
    writeFileSync(join(B, 'approve-skip.txt'), 'Bo B\n\n  Cy O\'Neil  \n');
    const log = JSON.parse(readFileSync(L, 'utf8')); log.files['approve-skip.txt'] = sha(join(B, 'approve-skip.txt')); writeFileSync(L, JSON.stringify(log));
    const p = (...a: string[]) => { const r = parseApproveArgs(a); return r.ok ? 'OK' : r.problems.join('\n'); };
    expect(p(AE, 'xx-01', '--auto', L)).toMatch(/approve-skip\.txt names Bo B; Cy O'Neil: pass each as --skip/);
    expect(p(AE, 'xx-01', '--auto', L, '--skip', 'Bo B')).toMatch(/names Cy O'Neil: pass/);
    expect(p(AE, 'xx-01', '--auto', L, '--skip', 'Bo B', '--skip', "Cy O'Neil")).toBe('OK');
  });
  it('the script refuses --auto before it touches the database (a dead DATABASE_URL is never reached)', () => {
    let out = ''; let code = 0;
    try {
      // Never the local backend/.env: placeholders for every variable src/lib/env.ts requires, a cwd with no .env.
      execFileSync(join(BACKEND, 'node_modules', '.bin', 'tsx'), [join(BACKEND, 'scripts', 'stage5', 'approve-batch.ts'), ED, 'xx-01', '--auto', L], {
        cwd: mkdtempSync(join(tmpdir(), 'approve-cwd-')), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
        env: {
          PATH: process.env.PATH ?? '', HOME: tmpdir(), NODE_ENV: 'test',
          DATABASE_URL: 'postgres://nobody:nothing@127.0.0.1:1/none', SUPABASE_URL: 'http://127.0.0.1:1', SUPABASE_ANON_KEY: 'x',
          SUPABASE_SERVICE_ROLE_KEY: 'x', READRANK_TOKEN_SECRET: 'x', ADMIN_INGEST_TOKEN: 'x',
          EV_AUTO_EDITOR_ID: AE, STAGE5_TEST: '1', STAGE5_SWITCH_FILE: process.env.STAGE5_SWITCH_FILE ?? '',
        },
      });
    } catch (e) { const x = e as { status: number; stderr: string; stdout: string }; code = x.status; out = x.stderr + x.stdout; }
    expect(code).toBe(2);
    expect(out).toMatch(/--auto refused; nothing approved/);
    expect(out).toMatch(/EV_AUTO_EDITOR_ID/);
    expect(out).not.toMatch(/ECONNREFUSED|connect/i);
  }, 60_000);
});
