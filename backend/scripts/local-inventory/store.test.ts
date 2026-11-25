import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { storeFile, storeReader } from './store.js';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'local-store-'));
  mkdirSync(join(root, 'store-staging', 'items'), { recursive: true });
  writeFileSync(join(root, 'store-staging', 'items', 'a.txt'), 'the text');
  writeFileSync(join(root, 'outside.txt'), 'not in the store');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('storeReader', () => {
  it('reads a file under the store root', () => {
    expect(storeReader(join(root, 'store-staging'))('items/a.txt')).toMatchObject({ text: 'the text' });
  });
  it('a missing file is an error', () => {
    const r = storeReader(join(root, 'store-staging'))('items/does-not-exist.txt');
    expect('error' in r && r.error).toMatch(/missing/);
  });
  it('a path that climbs out of the store root is an error, even when the file exists', () => {
    const r = storeReader(join(root, 'store-staging'))('../outside.txt');
    expect('error' in r && r.error).toMatch(/escapes the store root/);
  });
  it('an absolute path is an error', () => {
    const r = storeReader(join(root, 'store-staging'))(join(root, 'outside.txt'));
    expect('error' in r && r.error).toMatch(/escapes the store root|absolute/);
  });
  it('a directory is an error', () => {
    const r = storeReader(join(root, 'store-staging'))('items');
    expect('error' in r && r.error).toMatch(/not a file/);
  });
  it('a symlink inside the store that leads out of it is an error (fix wave 2)', () => {
    symlinkSync(join(root, 'outside.txt'), join(root, 'store-staging', 'items', 'link.txt'));
    const r = storeReader(join(root, 'store-staging'))('items/link.txt');
    expect('error' in r && r.error).toMatch(/leaves the store/);
  });
  it('a symlink that stays inside the store is read, and reports the real path', () => {
    symlinkSync(join(root, 'store-staging', 'items', 'a.txt'), join(root, 'store-staging', 'items', 'same.txt'));
    const r = storeReader(join(root, 'store-staging'))('items/same.txt');
    expect('text' in r && r.text).toBe('the text');
    expect('real' in r && r.real).toMatch(/items\/a\.txt$/);
  });
  it('storeFile gives the path relative to the city folder, for hashing', () => {
    expect(storeFile('items/a.txt')).toBe('store-staging/items/a.txt');
  });
});
