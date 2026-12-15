/**
 * Tests only: the entries a hand-built auto_yes log needs so verifyAutoLog accepts it (AUTO_REQUIRED). Each required
 * file missing from `dir` is created with a placeholder line; `maybe` files are hashed when present, else "absent";
 * each required pattern lists its current matches. Spread the result under the test's own files and globs.
 */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { AUTO_REQUIRED, type AutoSet } from './autoYes.js';

const sha = (p: string) => createHash('sha256').update(readFileSync(p)).digest('hex');

export function requiredLogEntries(set: AutoSet, dir: string): { files: Record<string, string>; globs: Record<string, string[]> } {
  const req = AUTO_REQUIRED[set];
  const files: Record<string, string> = {};
  for (const f of req.files) {
    const p = join(dir, f);
    if (!existsSync(p)) writeFileSync(p, 'x\n');
    files[f] = sha(p);
  }
  for (const f of req.maybe) files[f] = existsSync(join(dir, f)) ? sha(join(dir, f)) : 'absent';
  const globs: Record<string, string[]> = {};
  for (const g of req.globs) {
    const sub = dirname(g); const re = new RegExp(`^${g.slice(sub === '.' ? 0 : sub.length + 1).replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*')}$`);
    const abs = sub === '.' ? dir : join(dir, sub);
    globs[g] = existsSync(abs) ? readdirSync(abs).filter((n) => re.test(n)).map((n) => (sub === '.' ? n : `${sub}/${n}`)).sort() : [];
  }
  return { files, globs };
}
