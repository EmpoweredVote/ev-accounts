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

  it('gives no verdict when nothing was read', () => {
    const r = run([], ['MO-HB-95-2025']);
    expect(r.status).toBe(2);
    expect(r.stderr).toContain('no passages');
  });
});
