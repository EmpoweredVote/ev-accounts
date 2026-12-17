/**
 * No code reaches the LegiScan API except through the two counted gates (CA_0459):
 * src/lib/legiscan/client.ts (TypeScript) and scripts/lib/legiscan_counted.py (Python).
 *
 * Why: in November 2026 research scripts called api.legiscan.com directly, never counted, and the shared key
 * ran out (LegiScan 10,015 vs our counter 8,137); the weekly job then failed for two weeks. A script that needs
 * LegiScan imports legiscanQuery (TS) or legiscan_counted.query (Python) instead.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const BACKEND = join(__dirname, '..', '..', '..');

/** The API host in any spelling seen so far: plain, split across string pieces, or any letter case. */
const API_HOST = /api\s*["'`]?\s*\+?\s*["'`]?\s*\.\s*["'`]?\s*\+?\s*["'`]?\s*legiscan|api\.legiscan\.com|legiscan\.com\/\?/i;

const ALLOWED = new Set([
  'src/lib/legiscan/client.ts',
  'scripts/lib/legiscan_counted.py',
  // A fixture: asserts an API URL is NOT accepted as a citation. Makes no call.
  'src/lib/legiscanEvidence.test.ts',
  'src/lib/legiscan/noDirectCalls.test.ts',
]);

const EXT = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs', 'py', 'sh'];

function scan(): { examined: number; hits: string[] } {
  const globs = ['src', 'scripts', 'data'].flatMap((d) => EXT.map((e) => `:(glob)${d}/**/*.${e}`));
  const files = execFileSync('git', ['ls-files', '-z', '--', ...globs], { cwd: BACKEND, encoding: 'utf8', maxBuffer: 64 << 20 })
    .split('\0').filter(Boolean);
  const hits = files.filter((f) => {
    try { return API_HOST.test(readFileSync(join(BACKEND, f), 'utf8')); } catch { return false; }
  });
  return { examined: files.length, hits };
}

describe('LegiScan calls go through the counted gates', () => {
  it('the pattern catches the spellings that leaked (control)', () => {
    for (const s of [
      "curl -s 'https://api.legiscan.com/?key=$K&op=getBillText'",
      "u='https://api.legiscan.com/?'+urllib.parse.urlencode(q)",
      "'https://' + 'api.' + 'LegiScan.com/?op=getSessionList'",
      'const h = "api" + ".legiscan.com"',
      'https://API.LEGISCAN.COM/',
    ]) expect(API_HOST.test(s), s).toBe(true);
    for (const s of ['https://legiscan.com/TX/bill/HB5337/2025', 'import { legiscanQuery } from "./client.js"']) {
      expect(API_HOST.test(s), s).toBe(false);
    }
  });

  it('no other file names the API host', () => {
    const { examined, hits } = scan();
    // The scan reads real files: thousands examined, and the allowed client itself is found (control).
    expect(examined).toBeGreaterThan(1000);
    expect(hits).toContain('src/lib/legiscan/client.ts');
    expect(hits).toContain('scripts/lib/legiscan_counted.py');
    expect(hits.filter((f) => !ALLOWED.has(f))).toEqual([]);
  });
});

/**
 * CA_0753: a dataset download goes only through the claimed gates, client.ts legiscanDatasetZip (reached through
 * datasetSource.ts getDatasetZip) and legiscan_counted.py dataset(). Either refuses a version LegiScan already sent us.
 * A new caller of the raw download, or a Python script naming the getDataset op, fails here.
 */
const RAW_TS = /\blegiscanDatasetZip\s*\(/;
const RAW_PY = /["']getDataset["']/;
const DATASET_ALLOWED = new Set(['src/lib/legiscan/client.ts', 'src/lib/legiscan/datasetSource.ts', 'scripts/lib/legiscan_counted.py']);

function scanDatasetCalls(): { examined: number; hits: string[] } {
  const globs = ['src', 'scripts'].flatMap((d) => ['ts', 'mts', 'py'].map((e) => `:(glob)${d}/**/*.${e}`));
  const files = execFileSync('git', ['ls-files', '-z', '--', ...globs], { cwd: BACKEND, encoding: 'utf8', maxBuffer: 64 << 20 })
    .split('\0').filter(Boolean)
    .filter((f) => !/\.test\.ts$|(^|\/)test_[^/]*\.py$/.test(f));
  const hits = files.filter((f) => {
    try {
      const text = readFileSync(join(BACKEND, f), 'utf8');
      return f.endsWith('.py') ? RAW_PY.test(text) : RAW_TS.test(text);
    } catch { return false; }
  });
  return { examined: files.length, hits };
}

describe('dataset downloads go through the claimed gates (CA_0753)', () => {
  it('the patterns catch a raw call and leave the gated ones alone (control)', () => {
    expect(RAW_TS.test('await legiscanDatasetZip(apiKey, ds, opts)')).toBe(true);
    expect(RAW_TS.test("await getDatasetZip(apiKey, 'US', ds, { caller })")).toBe(false);
    expect(RAW_PY.test("body = api('getDataset', id=sid)")).toBe(true);
    expect(RAW_PY.test("api(key, op='getDataset', id=sid)")).toBe(true);
    expect(RAW_PY.test("dataset(sid, h, ak, state='US', caller='x')")).toBe(false);
  });

  it('no other file makes a raw dataset download', () => {
    const { examined, hits } = scanDatasetCalls();
    expect(examined).toBeGreaterThan(1000);
    // The gates themselves are found (control): the scan reads real files.
    expect(hits).toContain('src/lib/legiscan/client.ts');
    expect(hits).toContain('scripts/lib/legiscan_counted.py');
    expect(hits.filter((f) => !DATASET_ALLOWED.has(f))).toEqual([]);
  });

  it("the Python gate's own tests pass (scripts/lib/test_legiscan_counted.py; CI runs no Python tests otherwise)", () => {
    const out = execFileSync('python3', ['-m', 'unittest', 'discover', '-s', 'scripts/lib', '-p', 'test_legiscan_counted.py'],
      { cwd: BACKEND, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    expect(out).toBe('');
  });
});

