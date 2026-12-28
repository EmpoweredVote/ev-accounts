/**
 * The Open States extracts (one folder per state) are kept in private storage since 2026-12-27, not on the Mac. A reader that
 * finds no folder must say how to bring it back: a silent fallback would match people by a weaker method, or rebuild from an 11 GB dump.
 */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const LIST = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'legiscan', 'cache-copies.tsv');

/** What to run when `<...>/extracts/<YYYY-MM>/<st>` is not on this computer but a stored copy exists; null when it is here or was never made. */
export function missingExtract(dir: string, list = readFileSync(LIST, 'utf8')): string | null {
  const d = resolve(dir);
  if (existsSync(join(d, 'extract.json'))) return null;
  const name = `extracts-${basename(dirname(d))}-${basename(d)}`;
  return list.split('\n').some((l) => l.split('\t')[0] === name)
    ? `${d} is not on this computer; our private copy is. Bring it back (from backend/): python3 scripts/legiscan/cache_copies.py restore ${name}`
    : null;
}
