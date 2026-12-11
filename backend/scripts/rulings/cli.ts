/**
 * Rulings store CLI. `check` validates the store; later tasks add render, find, proposals, sheets.
 *   npm run check:rulings -- [--repo-root <dir>] [--local-root <dir>]
 */
import { execFileSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultLocalRoot, loadStore, REPO_ROOT, validate } from './store.js';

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

export function runCheck(args: string[]): number {
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const localRoot = resolve(flag(args, '--local-root') ?? defaultLocalRoot());
  const { rulings, localPresent } = loadStore({ repoRoot, localRoot });
  const problems = validate(rulings, { localPresent });
  for (const p of problems) console.log(`${p.warning ? 'warning: ' : ''}${p.path}: ${p.message}`);
  const bad = problems.filter((p) => !p.warning).length;
  console.log(`checked ${rulings.length} rulings (local root: ${localPresent ? 'present' : 'absent'})`);
  return bad ? 1 : 0;
}

function main(): void {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === 'check') process.exit(runCheck(rest));
    console.error('usage: rulings check [--repo-root <dir>] [--local-root <dir>]');
    process.exit(2);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
