import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { majorOf, parseCodebook } from './codebook.js';

const REAL = join(dirname(fileURLToPath(import.meta.url)), '../../../docs/codebook/local-inventory-tagging.md');

describe('parseCodebook (the tagging codebook pins the pre-registration)', () => {
  it('reads the version and the worked-case ids from the real file', () => {
    const c = parseCodebook(readFileSync(REAL, 'utf8'));
    expect(c.version).toBe('1.7');
    expect(c.workedIds).toHaveLength(40);
    expect(c.workedIds).toContain('place:1805860:2026-07-22:Ord 2026-12 (veto override)');
    expect(c.workedIds).toContain('place:1805860:2026-09-16:Ord 2026-20 (amendment 3)');
    expect(c.workedIds.every((id) => /^place:\d{7}:\d{4}-\d{2}-\d{2}:\S/.test(id))).toBe(true);
  });
  it('fails loudly when the title has no version', () => {
    expect(() => parseCodebook('# Something else\n\n## 8. Worked-case ids\n\n```\nplace:1:2\n```\n')).toThrow(/version/);
  });
  it('fails loudly when the worked-case list is missing or empty', () => {
    expect(() => parseCodebook('# Local inventory tagging codebook — version 1.0\n')).toThrow(/Worked-case ids/);
    expect(() => parseCodebook('# Local inventory tagging codebook — version 1.0\n\n## 8. Worked-case ids\n\n```\n```\n')).toThrow(/Worked-case ids/);
  });
  it('majorOf reads the major version', () => {
    expect(majorOf('1.0')).toBe('1');
    expect(majorOf('1.3')).toBe('1');
    expect(majorOf('2.0')).toBe('2');
  });
});
