/** The CLI of the source store, run as a person runs it: an empty folder is not a pass, and a merge keeps removals. */
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findingId } from './lib/sourceStore.js';

const backend = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');
const P1 = '11111111-1111-4111-8111-111111111111';
const P2 = '22222222-2222-4222-8222-222222222222';
let dir: string; let root: string; let staging: string;
const cli = (...a: string[]) => {
  const r = spawnSync(join(backend, 'node_modules/.bin/tsx'), ['scripts/source-store.ts', ...a], { cwd: backend, encoding: 'utf8' });
  return { code: r.status, out: r.stdout + r.stderr };
};
const finding = (passage: string) => {
  const f = { kind: 'own-words' as const, url: 'https://x.example/a', date: '2026-09-01', passage };
  return { id: findingId(f), ...f, date_precision: 'day', note: 'n', subjects: ['s'], topic_keys: ['t'],
    provenance: { fetched_by: 't', fetched_at: '2026-10-22T00:00:00Z', method: 'webfetch' } };
};
const put = (store: string, pid: string, ...words: string[]) => {
  mkdirSync(join(store, 'findings'), { recursive: true });
  writeFileSync(join(store, 'findings', `${pid}.json`), `${JSON.stringify({ politician_id: pid, findings: words.map(finding), searches: [] }, null, 2)}\n`);
};
const held = (pid: string) => (JSON.parse(readFileSync(join(root, 'findings', `${pid}.json`), 'utf8')) as { findings: { passage: string }[] }).findings.map((f) => f.passage).sort();
const git = (...a: string[]) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd: dir, stdio: 'ignore' });

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'store-cli-')); root = join(dir, 'store'); staging = join(dir, 'staging'); });
afterEach(() => { rmSync(dir, { recursive: true, force: true }); });

describe('source-store validate', () => {
  it('fails on a folder that does not exist and on one with no files (it said OK, 2026-12-24)', () => {
    const gone = cli('validate', '--root', root);
    expect(gone.code).toBe(1); expect(gone.out).toMatch(/does not exist/);
    mkdirSync(root);
    const empty = cli('validate', '--root', root);
    expect(empty.code).toBe(1); expect(empty.out).toMatch(/no files/);
  }, 30_000);
  it('prints how many files it read', () => {
    put(root, P1, 'one');
    const r = cli('validate', '--root', root);
    expect(r.code).toBe(0); expect(r.out).toMatch(/1 file\(s\) read/);
  }, 30_000);
});

describe('source-store merge', () => {
  it('does not bring back a finding that was removed on purpose, and still adds a new one', () => {
    put(root, P1, 'kept', 'removed on purpose');
    git('init', '-q'); git('add', 'store'); git('commit', '-qm', 'a');
    put(root, P1, 'kept');
    git('add', 'store'); git('commit', '-qm', 'b');
    put(staging, P1, 'kept', 'removed on purpose', 'new'); // copied from the store before the removal
    const r = cli('merge', '--from', staging, '--root', root);
    expect(r.code).toBe(0); expect(r.out).toMatch(/1 finding\(s\) stay removed/);
    expect(held(P1)).toEqual(['kept', 'new']);
  }, 30_000);
  it('a removal not committed yet counts too', () => {
    put(root, P1, 'kept', 'removed on purpose');
    git('init', '-q'); git('add', 'store'); git('commit', '-qm', 'a');
    put(root, P1, 'kept');
    put(staging, P1, 'removed on purpose');
    cli('merge', '--from', staging, '--root', root);
    expect(held(P1)).toEqual(['kept']);
  }, 30_000);
  it('with --people, leaves everybody else\'s file alone', () => {
    put(root, P1, 'a'); put(root, P2, 'b');
    put(staging, P1, 'a2'); put(staging, P2, 'b2');
    writeFileSync(join(dir, 'ids.txt'), `${P1}\n`);
    const r = cli('merge', '--from', staging, '--root', root, '--people', join(dir, 'ids.txt'));
    expect(r.code).toBe(0); expect(r.out).toMatch(/1 other person's findings file left alone/);
    expect(held(P1)).toEqual(['a', 'a2']); expect(held(P2)).toEqual(['b']);
  }, 30_000);
  it('refuses an empty --people list', () => {
    put(root, P1, 'a'); put(staging, P1, 'a2'); writeFileSync(join(dir, 'ids.txt'), '\n');
    expect(cli('merge', '--from', staging, '--root', root, '--people', join(dir, 'ids.txt')).code).toBe(2);
    expect(held(P1)).toEqual(['a']);
  }, 30_000);
});
