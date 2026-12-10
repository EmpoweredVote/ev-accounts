/**
 * cliArgs.ts — read a `--flag value` from a script's arguments, refusing a flag given twice.
 *
 * `argv.indexOf` reads only the first of a repeated flag and drops the rest without a word: a dry run of
 * openstates-merge.ts with `--prior-rollback a.jsonl --prior-rollback b.jsonl` planned against `a.jsonl` alone
 * (ND 1848, 2026-12-07; nothing was written). A list goes comma-separated in one flag.
 */
export function flagValue(argv: string[], name: string): string | undefined {
  const at = argv.flatMap((a, i) => (a === name ? [i] : []));
  if (!at.length) return undefined;
  if (at.length > 1) throw new Error(`${name} given twice: give it once (a list goes comma-separated in one flag)`);
  const v = argv[at[0] + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`${name} has no value`);
  return v;
}
