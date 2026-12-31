import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { requiredLogEntries } from '../lib/autoYesTestkit.js';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newerApproved, ownTopicRows, parseApproveArgs } from './approve-batch.js';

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
  it('--hand-quote gives the words for a hand-checked name, and is refused without one or without words', () => {
    expect(parseApproveArgs([ED, 'a', '--hand-checked', 'Bo B', '--hand-quote', 'Bo B', 'It was fair.'])).toMatchObject({ ok: true, args: { handChecked: ['Bo B'], handQuotes: { 'Bo B': 'It was fair.' } } });
    for (const a of [['--hand-quote', 'Bo B', 'It was fair.'], ['--hand-checked', 'Bo B', '--hand-quote', 'Bo B'], ['--hand-checked', 'Bo B', '--hand-quote', 'Bo B', '--topic'],
      ['--hand-checked', 'Bo B', '--hand-quote', 'Bo B', 'one', '--hand-quote', 'Bo B', 'two']]) expect(parseApproveArgs([ED, 'a', ...a])).toMatchObject({ ok: false });
  });
  it('a good log and the automatic editor id: allowed, and the recorded text is auto: batch-approve <sha>', () => {
    const r = parseApproveArgs([AE, 'xx-01', '--auto', L, '--skip', 'Bo B']);
    expect(r).toEqual({ ok: true, args: { editor: AE, batches: ['xx-01'], skip: ['Bo B'], unverifiable: [], handChecked: [], auto: { recorded: `auto: batch-approve ${sha(L)}`, log: L } } });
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

// 2026-12-23: two topics both had a batch called ut-01. The library-books --auto run also approved the one
// fossil-fuels row its own desk had left pending on purpose, because rows were picked by batch name alone.
describe('approve-batch: a batch name is shared by topics', () => {
  const rows = [{ full_name_raw: 'Bo B', topic_key: 'library-books' }, { full_name_raw: 'Cy O\'Neil', topic_key: 'fossil-fuels' }];
  const csv = (...topics: string[]) => 'full_name,topic_key,value,reasoning\n' + topics.map((t) => `Bo B,${t},4,"Said ""no"", then\nvoted Yes"\n`).join('');
  it('--auto approves only the topic of the batch\'s own research.csv and names what it left', () => {
    expect(ownTopicRows(rows, { researchCsv: csv('library-books', 'library-books') })).toEqual({ ok: true, rows: [rows[0]], left: [rows[1]] });
  });
  it('--auto refuses a research.csv with no topic or with two', () => {
    expect(ownTopicRows(rows, { researchCsv: csv() })).toMatchObject({ ok: false });
    expect(ownTopicRows(rows, { researchCsv: csv('library-books', 'fossil-fuels') })).toMatchObject({ ok: false });
  });
  it('without --auto, pending rows of two topics need --topic; one topic is as before', () => {
    expect(ownTopicRows(rows, {})).toMatchObject({ ok: false, problem: expect.stringMatching(/fossil-fuels, library-books.*--topic/) });
    expect(ownTopicRows(rows, { topic: 'fossil-fuels' })).toEqual({ ok: true, rows: [rows[1]], left: [rows[0]] });
    expect(ownTopicRows([rows[0]], {})).toEqual({ ok: true, rows: [rows[0]], left: [] });
    expect(parseApproveArgs([ED, 'a', '--topic', 'fossil-fuels'])).toMatchObject({ ok: true, args: { topic: 'fossil-fuels' } });
    expect(parseApproveArgs([ED, 'a', '--topic'])).toMatchObject({ ok: false });
  });
});

describe('newerApproved: an old row that waited never replaces a newer approved answer (2026-12-31, three people)', () => {
  const row = (o: object) => ({ id: 'a', politician_id: 'p', topic_key: 't', season_id: 's', batch_id: 'ow-us', proposed_value: 4, created_at: new Date('2026-12-30T10:00:00Z'), ...o });
  const later = row({ id: 'b', batch_id: 'ow-f5', proposed_value: 5, created_at: new Date('2026-12-31T02:58:00Z') });
  it('finds the later approved row, the newest first', () => {
    const newest = row({ id: 'c', batch_id: 'ow-r1', proposed_value: 5, created_at: new Date('2026-12-31T03:20:00Z') });
    expect(newerApproved(row({}), [later, newest])?.batch_id).toBe('ow-r1');
  });
  it('lets the newer row through when only an older one is approved', () => expect(newerApproved(later, [row({})])).toBeNull());
  it('looks at the same person, topic and season only', () => {
    for (const o of [{ politician_id: 'q' }, { topic_key: 'u' }, { season_id: 'z' }]) expect(newerApproved(row({}), [{ ...later, ...o }])).toBeNull();
  });
});
