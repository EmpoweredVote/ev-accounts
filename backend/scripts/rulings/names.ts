/**
 * The name guard for the public repo (ev-accounts is public): a ruling or a step lesson in the repo never names a
 * person. A mechanical scan, run by `check:rulings` over the repo `rulings/` and `lessons/` folders and by
 * `lessons add` on its text. It refuses
 *   - a UUID (a politician id is one; a ruling never needs one), and
 *   - an office title followed by a capitalised word ("Sen. Smith", "Representative Jones").
 * It cannot see a bare name ("Smith said…"): `names_people` stays the author's own declaration.
 *
 * Exceptions live in `rulings/_names-allowed.tsv`, one per line: `<file name>\t<exact text>`. A hit is allowed when
 * the line, from the hit on, starts with an allowed text listed for that file. Keep the list short; every entry is a
 * name that is already public in the repo.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Problem, Ruling } from './store.js';

export const UUID = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;
export const TITLED_NAME = /\b(Sen|Rep|Gov|Del|Senator|Representative|Delegate|Governor)\.? [A-Z][a-z]+/g;
export const ALLOW_FILE = '_names-allowed.tsv';

export type Allow = { file: string; text: string }[];

export function readAllow(path: string): Allow {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.startsWith('#'))
    .map((l) => {
      const i = l.indexOf('\t');
      if (i < 1) throw new Error(`${path}: line "${l}" must be <file name><tab><exact text>`);
      return { file: l.slice(0, i).trim(), text: l.slice(i + 1) };
    });
}

/** Every hit of the two patterns in `text`, as a message, minus the allowed ones for `file`. */
export function nameHits(text: string, file = '', allow: Allow = []): string[] {
  const out: string[] = [];
  text.split(/\r?\n/).forEach((line, n) => {
    for (const [re, what] of [[UUID, 'a UUID (a person id?)'], [TITLED_NAME, 'a title and a name']] as const) {
      for (const m of line.matchAll(re)) {
        const rest = line.slice(m.index);
        if (allow.some((a) => a.file === file && rest.startsWith(a.text))) continue;
        out.push(`line ${n + 1}: ${what} "${m[0]}"`);
      }
    }
  });
  return out;
}

function mdUnder(dir: string): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  const out: string[] = [];
  for (const n of readdirSync(dir).sort()) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...mdUnder(p));
    else if (n.endsWith('.md')) out.push(p);
  }
  return out;
}

/**
 * The scan `check` runs: every `.md` under the repo rulings root (proposals and `_frame.md` included) and under the
 * lessons folder beside it. `rulings` is unused except to keep the call shape with validate().
 */
export function scanNames(repoRoot: string, _rulings: Ruling[] = [], lessonsDir = join(repoRoot, '..', 'lessons')): Problem[] {
  const allow = readAllow(join(repoRoot, ALLOW_FILE));
  const out: Problem[] = [];
  for (const p of [...mdUnder(repoRoot), ...mdUnder(lessonsDir)]) {
    for (const h of nameHits(readFileSync(p, 'utf8'), basename(p), allow)) {
      out.push({ path: p, message: `name guard: ${h}; the repo is public. Move a ruling that names a person to the local root (names_people: true), or add an already-public name to rulings/${ALLOW_FILE}` });
    }
  }
  return out;
}
