// cited_bills.py: a bill a saved page names beside the topic's words, and no bill table holds, must be listed.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const TOOL = join(dirname(fileURLToPath(import.meta.url)), 'cited_bills.py');

function run(wins: [string, string, string, string][], table: string[]) {
  const dir = mkdtempSync(join(tmpdir(), 'cited-'));
  mkdirSync(join(dir, 'u1'));
  writeFileSync(join(dir, 'u1', 'windows.json'), JSON.stringify(wins.map(([pid, state, url, t]) => ({ pid, state, url, win: [t] }))));
  writeFileSync(join(dir, 'bill-table-xx.json'), JSON.stringify({ topic_key: 't', bills: Object.fromEntries(table.map((b) => [b, {}])) }));
  const out = join(dir, 'o.tsv');
  const r = spawnSync('python3', ['-I', TOOL, '--windows', join(dir, 'u*', 'windows.json'), '--tables', join(dir, 'bill-table-*.json'),
    '--near', 'librar|\\bbooks?\\b', '--out', out], { encoding: 'utf8' });
  const rows = existsSync(out) ? readFileSync(out, 'utf8').trim().split('\n').slice(1).map((l) => l.split('\t').slice(0, 4)) : [];
  return { status: r.status, stderr: r.stderr, rows };
}

describe('cited_bills.py', () => {
  it('lists only the bill no table holds, and only beside the words of the topic', () => {
    const r = run([
      ['p1', 'MO', 'https://a.org/x', 'an amendment to Senate Bill 775 on explicit books in school libraries'],
      ['p2', 'MO', 'https://b.org/y', 'Library books: S.B. 775 passed'],
      ['p3', 'MO', 'https://a.org/z', 'House Bill 95 on library books'],
      ['p4', 'MO', 'https://a.org/w', `House Bill 12 on road tolls and ${'x '.repeat(200)}a library`],
    ], ['MO-HB-95-2025']);
    expect(r.status).toBe(0);
    expect(r.rows).toEqual([['MO', 'SB 775', '2', '2']]);
  });

  it('reads a number with its year in front', () => {
    const r = run([
      ['p1', 'CO', 'https://a.org', 'SB25-063 protects library books'],
      ['p2', 'CO', 'https://b.org', 'SB24-216 on public library books'],
    ], ['CO-SB-63-2025']);
    expect(r.rows.map((x) => x[1])).toEqual(['SB 216']);
  });

  it('names a state with many lawmakers on the roster and no bill table', () => {
    const dir = mkdtempSync(join(tmpdir(), 'cited-roster-'));
    writeFileSync(join(dir, 'w.json'), JSON.stringify([{ pid: 'p1', state: 'MO', url: 'https://a.org', win: ['House Bill 95 on library books'] }, { pid: 'k1', state: 'KS', url: 'https://b.org', win: ['Senate Bill 58 on library books'] }]));
    writeFileSync(join(dir, 'bill-table-mo.json'), JSON.stringify({ topic_key: 't', bills: { 'MO-HB-95-2025': {} } }));
    const lines = ['politician_id\tfull_name\tlevel\tstate', ...Array.from({ length: 12 }, (_, i) => `k${i}\tA\tstate\tKS`),
      ...Array.from({ length: 12 }, (_, i) => `m${i}\tB\tstate\tMO`), ...Array.from({ length: 12 }, (_, i) => `l${i}\tC\tlocal\tNM`), 'v1\tD\tstate\tVT'];
    writeFileSync(join(dir, 'roster.tsv'), lines.join('\n') + '\n');
    const r = spawnSync('python3', ['-I', TOOL, '--windows', join(dir, 'w.json'), '--tables', join(dir, 'bill-table-*.json'), '--near', 'librar',
      '--out', join(dir, 'o.tsv'), '--roster', join(dir, 'roster.tsv')], { encoding: 'utf8' });
    expect(r.status).toBe(3);
    expect(r.stdout).toContain('NO BILL TABLE: KS 12');
    expect(r.stdout).not.toMatch(/NO BILL TABLE:.*(MO|NM|VT)/);
  });

  it('gives no verdict when nothing was read', () => {
    const r = run([], ['MO-HB-95-2025']);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('no passages');
  });
});
