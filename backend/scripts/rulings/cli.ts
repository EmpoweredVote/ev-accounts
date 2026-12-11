/**
 * Rulings store CLI. `check` validates the store and that RULINGS.md matches its render; `build` writes RULINGS.md.
 *   npm run rulings -- build [--repo-root <dir>]   (also writes the role sheets)
 *   npm run rulings -- build --coder-sheet <stage5 dir> --topic <key> [--local-root <dir>] [--repo-only]
 *   npm run rulings -- find|propose|answer|activate|open   (see proposals.ts)
 *   npm run rulings -- coder-diff <old coder-rulings.md> <new coder-rulings.md> [--bill-table <json>]…  (coder-diff.ts)
 *   npm run check:rulings -- [--repo-root <dir>] [--local-root <dir>]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCoderDiff } from './coder-diff.js';
import { runFind } from './find.js';
import { scanNames } from './names.js';
import { renderDrafterRulebook, renderRulingsMd } from './render.js';
import { runProposals } from './proposals.js';
import { annexGaps, roleSheet, SHEET_ROLES, writeCoderRulings } from './sheets.js';
import { defaultLocalRoot, flag, loadStore, repoGitRoot, REPO_ROOT, validate, type Problem } from './store.js';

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

/**
 * The role sheets and the drafter rulebook (RULINGS.md without rulings that name an instrument), rendered from the
 * repo root alone. They sit in `sheets/`, beside the rulings folder.
 */
export function renderSheets(repoRoot: string): { path: string; text: string }[] {
  const frame = join(repoRoot, '_frame.md');
  if (!existsSync(frame)) return [];
  const { rulings } = loadStore({ repoRoot });
  return [
    ...SHEET_ROLES.map((role) => ({
      path: join(repoRoot, '..', 'sheets', `${role}.md`),
      text: roleSheet(rulings, role, { full: true }),
    })),
    { path: join(repoRoot, '..', 'sheets', DRAFTER_RULEBOOK), text: renderDrafterRulebook(readFileSync(frame, 'utf8'), rulings) },
  ];
}

/** The generated files a blind drafter may read (templates/drafter-prompt.md "You may read"). */
export const DRAFTER_RULEBOOK = 'drafter-rulebook.md';
export const DRAFTER_READABLE = ['drafter.md', DRAFTER_RULEBOOK];

/** `build --coder-sheet <stage5 dir> --topic <key>`: write the topic's generated coder-rulings.md. */
function runCoderSheet(args: string[], stage5: string): number {
  const topic = flag(args, '--topic');
  if (!topic) throw new Error('--coder-sheet needs --topic <key>');
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const localRoot = resolve(flag(args, '--local-root') ?? defaultLocalRoot());
  const { rulings, localPresent } = loadStore({ repoRoot, localRoot });
  const bad = validate(rulings, { localPresent }).filter((p) => !p.warning);
  if (bad.length) throw new Error(`the store has problems; run check:rulings first (${bad[0].path}: ${bad[0].message})`);
  const standingPath = join(repoRoot, '..', 'templates', 'stage5-coder-rulings-standing.md');
  if (!existsSync(standingPath)) throw new Error(`${standingPath} not found`);
  const repoOnly = args.includes('--repo-only');
  const target = writeCoderRulings(resolve(stage5), topic, rulings, {
    localPresent,
    repoOnly,
    publicRoot: repoGitRoot(),
    standing: readFileSync(standingPath, 'utf8'),
  });
  console.log(`wrote ${target}`);
  if (!localPresent) console.log('warning: --repo-only: the sheet carries repo rulings only');
  return 0;
}

export function runBuild(args: string[]): number {
  const stage5 = flag(args, '--coder-sheet');
  if (stage5) return runCoderSheet(args, stage5);
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const out = renderFromRoot(repoRoot);
  if (!out) throw new Error(`${join(repoRoot, '_frame.md')} not found`);
  writeFileSync(out.page, out.text);
  console.log(`wrote ${out.page}`);
  for (const sh of renderSheets(repoRoot)) {
    mkdirSync(dirname(sh.path), { recursive: true });
    writeFileSync(sh.path, sh.text);
    console.log(`wrote ${sh.path}`);
  }
  return 0;
}

export function runCheck(args: string[]): number {
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const localRoot = resolve(flag(args, '--local-root') ?? defaultLocalRoot());
  const { rulings, localPresent } = loadStore({ repoRoot, localRoot });
  const problems: Problem[] = validate(rulings, { localPresent });
  // A missing root or frame would check nothing and still pass ("checked 0 rulings"): refuse it (D1).
  if (!existsSync(repoRoot)) problems.push({ path: repoRoot, message: 'the repo rulings root does not exist; nothing to check' });
  else if (!existsSync(join(repoRoot, '_frame.md'))) {
    problems.push({ path: join(repoRoot, '_frame.md'), message: 'not found: the repo rulings root has no _frame.md, so RULINGS.md and the sheets cannot be checked' });
  }
  problems.push(...scanNames(repoRoot, rulings));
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
  for (const sh of renderSheets(repoRoot)) {
    const current = existsSync(sh.path) ? readFileSync(sh.path, 'utf8') : null;
    if (current !== sh.text) {
      problems.push({
        path: sh.path,
        message: 'sheet differs from the render of the rulings store; run `npm run rulings -- build` and commit it',
      });
    }
  }
  const annexDir = resolve(flag(args, '--annex-dir') ?? join(repoRoot, '../../../../docs/codebook/annex/season3'));
  if (existsSync(annexDir)) {
    for (const g of annexGaps(rulings, annexDir)) problems.push({ path: annexDir, message: g, warning: true });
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
    if (cmd === 'find') process.exit(runFind(rest));
    if (cmd === 'coder-diff') process.exit(runCoderDiff(rest));
    if (cmd && ['propose', 'answer', 'activate', 'open'].includes(cmd)) process.exit(runProposals(cmd, rest));
    console.error('usage: rulings check|build|find|coder-diff|propose|answer|activate|open [--repo-root <dir>] [--local-root <dir>]');
    process.exit(2);
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
