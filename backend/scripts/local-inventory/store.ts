/**
 * store.ts — read a saved text from a city's staging source store, `<city>/store-staging`.
 *
 * Every `text_store_path` (a record's saved text) and every `hidden.json` `store_path` is relative to that
 * root. A path that is absolute or climbs out of the root is an error, never a read: a verdict may rest only
 * on a file the trust file can hash. Filesystem only; no network, no database.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import type { StoreReader } from './schema.js';

/** The store root's name inside a city folder. */
export const STORE_DIR = 'store-staging';

/** The city-relative path of a store file, as trust.json hashes it. */
export const storeFile = (rel: string): string => `${STORE_DIR}/${rel}`;

/** Is `rel` a plain path inside the store root? */
export function insideStore(rel: string): boolean {
  if (rel.trim() === '' || isAbsolute(rel)) return false;
  const r = relative('/root', resolve('/root', rel));
  return r !== '' && !r.startsWith('..') && !isAbsolute(r);
}

export function storeReader(root: string): StoreReader {
  return (rel) => {
    if (!insideStore(rel)) return { error: `"${rel}" escapes the store root (absolute, empty or climbing out)` };
    const p = resolve(root, rel);
    if (!existsSync(p)) return { error: `the saved text is missing from the store (${p})` };
    if (!statSync(p).isFile()) return { error: `${p} is not a file` };
    return { text: readFileSync(p, 'utf8') };
  };
}
