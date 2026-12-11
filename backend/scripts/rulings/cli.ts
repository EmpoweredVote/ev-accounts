/**
 * Rulings store CLI. `check` validates the store and that RULINGS.md matches its render; `build` writes RULINGS.md.
 *   npm run rulings -- build [--repo-root <dir>]
 *   npm run check:rulings -- [--repo-root <dir>] [--local-root <dir>]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderRulingsMd } from './render.js';
import { defaultLocalRoot, loadStore, REPO_ROOT, validate, type Problem } from './store.js';

const HERE = dirname(fileURLToPath(import.meta.url));

/** The git repo root, found from this file's folder, never from CWD (CI runs from backend/). */
export function repoGitRoot(): string {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: HERE, encoding: 'utf8' }).trim();
  } catch {
    return resolve(HERE, '../../..');
  }
}

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`${name} needs a value`);
  return v;
}

/**
 * RULINGS.md is rendered from the repo root alone (never the local root: ev-accounts is public).
 * Returns null when the root has no `_frame.md` (a store that does not render a page).
 */
function renderFromRoot(repoRoot: string): { page: string; text: string } | null {
  const frame = join(repoRoot, '_frame.md');
  if (!existsSync(frame)) return null;
  const { rulings } = loadStore({ repoRoot });
  return { page: join(repoRoot, '..', 'RULINGS.md'), text: renderRulingsMd(readFileSync(frame, 'utf8'), rulings) };
}

export function runBuild(args: string[]): number {
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const out = renderFromRoot(repoRoot);
  if (!out) throw new Error(`${join(repoRoot, '_frame.md')} not found`);
  writeFileSync(out.page, out.text);
  console.log(`wrote ${out.page}`);
  return 0;
}

export function runCheck(args: string[]): number {
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const localRoot = resolve(flag(args, '--local-root') ?? defaultLocalRoot());
  const { rulings, localPresent } = loadStore({ repoRoot, localRoot });
  const problems: Problem[] = validate(rulings, { localPresent });
  const rendered = renderFromRoot(repoRoot);
  if (rendered) {
    const current = existsSync(rendered.page) ? readFileSync(rendered.page, 'utf8') : null;
    if (current !== rendered.text) {
      problems.push({
        path: rendered.page,
        message: 'RULINGS.md differs from the render of the rulings store; run `npm run rulings -- build` and commit it',
      });
    }
  }
  for (const p of problems) console.log(`${p.warning ? 'warning: ' : ''}${p.path}: ${p.message}`);
  const bad = problems.filter((p) => !p.warning).length;
  console.log(`checked ${rulings.length} rulings (local root: ${localPresent ? 'present' : 'absent'})`);
  return bad ? 1 : 0;
}

function main(): void {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === 'check') process.exit(runCheck(rest));
    if (cmd === 'build') process.exit(runBuild(rest));
    console.error('usage: rulings check|build [--repo-root <dir>] [--local-root <dir>]');
    process.exit(2);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
