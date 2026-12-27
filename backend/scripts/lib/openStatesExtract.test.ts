import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { missingExtract } from './openStatesExtract.js';

it('names the restore command only for a folder that is away and stored', () => {
  const root = mkdtempSync(join(tmpdir(), 'ext-')); const d = join(root, 'extracts/2026-11/ks'); const list = 'name\tfiles\nextracts-2026-11-ks\t18\n';
  expect(missingExtract(d, list)).toMatch(/restore extracts-2026-11-ks$/);
  expect(missingExtract(join(root, 'extracts/2026-11/ny'), list)).toBeNull(); // never made: the caller's own rule applies
  mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'extract.json'), '{}');
  expect(missingExtract(d, list)).toBeNull();
});
