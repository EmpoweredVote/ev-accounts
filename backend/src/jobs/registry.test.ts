import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const SRC = strip(readFileSync(new URL('./registry.ts', import.meta.url), 'utf8'));

// A Render job has ~256 MB of heap. Loading every job's code cost ~100 MB of it before the job began, and
// ev-jobs-pac-career-nightly stopped finishing on 2026-12-17. One static import brings its whole graph back.
// The names and functions of the dynamic imports are checked by tsc.
describe('job registry', () => {
  it('imports each job when it runs, never at load', () => {
    expect(SRC.match(/\bawait import\(/g)?.length ?? 0).toBeGreaterThan(20); // the pattern below reads the real file
    expect(SRC.match(/^\s*(import\s+(?!type\b)|export\s.*\sfrom\s).*$/gm) ?? []).toEqual([]);
  });
});
