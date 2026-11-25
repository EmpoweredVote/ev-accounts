/**
 * store.ts — read a saved text from a city's staging source store, `<city>/store-staging`.
 *
 * Every `text_store_path` (a record's saved text) and every `hidden.json` `store_path` is relative to that
 * root. A path that is absolute, climbs out of the root, or is a symlink whose real file is outside the root is
 * an error, never a read: a verdict may rest only on a file the trust file can hash. Filesystem only; no network, no database.
 */
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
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

/**
 * A reader over one store root. The path is judged twice: as written (no absolute path, no `..`), and by its
 * real path, which must sit under the root's real path, so a symlink inside the store that leads out of it is an
 * error. It returns the real path too, so callers can tell two names for one file apart.
 */
export function storeReader(root: string): StoreReader {
  return (rel) => {
    if (!insideStore(rel)) return { error: `"${rel}" escapes the store root (absolute, empty or climbing out)` };
    const p = resolve(root, rel);
    if (!existsSync(p)) return { error: `the saved text is missing from the store (${p})` };
    let real: string;
    let realRoot: string;
    try {
      real = realpathSync(p);
      realRoot = realpathSync(root);
    } catch (e) {
      return { error: `${p} cannot be resolved (${(e as Error).message})` };
    }
    const r = relative(realRoot, real);
    if (r === '' || r.startsWith('..') || isAbsolute(r)) return { error: `"${rel}" leaves the store: its real path ${real} is not under ${realRoot}` };
    if (!statSync(real).isFile()) return { error: `${p} is not a file` };
    return { text: readFileSync(real, 'utf8'), real };
  };
}
