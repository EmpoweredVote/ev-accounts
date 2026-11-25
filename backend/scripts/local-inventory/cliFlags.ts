/**
 * cliFlags.ts — the flags each `npm run local:<name>` command accepts and requires, in one machine-readable list.
 *
 * Each CLI's parser checks its argv against its entry here before it reads anything (an unknown flag, a missing
 * required flag, a value-less flag or a repeated one-off flag exits 2), and
 * backend/scripts/lib/topicPrepSkill.test.ts reads every `npm run local:<name>` line in LOCAL.md, SKILL.md and the
 * local briefs against the same list. So a document can no longer show a flag the CLI does not take, or leave
 * out one it needs, without a test failing. Pure: no filesystem.
 */

export interface FlagSpec {
  /** Flags that must appear (each takes a value). */
  required: string[];
  /** Flags that may appear (each takes a value). */
  optional: string[];
  /** Flags that may appear more than once. */
  repeatable?: string[];
  /** Flags that take no value. */
  boolean?: string[];
  /** 'files': one or more bare arguments (file paths) are required. Otherwise none is allowed. */
  positional?: 'files';
}

/**
 * Keyed by npm script name, then by subcommand: '' for a CLI with none, the first bare word (`draw`,
 * `worklist2`, `prereg`, `write`), or a mode flag (`--check`).
 */
export const CLI_FLAGS: Record<string, Record<string, FlagSpec>> = {
  'local:validate': { '': { required: ['--topics'], optional: ['--roster', '--store'], boolean: ['--strict'], positional: 'files' } },
  'local:known': { '': { required: ['--known', '--roster', '--store'], optional: [], positional: 'files' } },
  'local:plant': { '': { required: ['--file', '--roster', '--known', '--topics', '--store'], optional: ['--with'] } },
  'local:sample': {
    prereg: { required: ['--city', '--seed', '--codebook', '--out'], optional: [] },
    draw: { required: ['--prereg', '--prereg-sha', '--full', '--out'], optional: ['--deep'] },
    worklist2: { required: ['--draw', '--full', '--hidden', '--out'], optional: ['--deep'] },
  },
  'local:agreement': {
    '': { required: ['--first', '--draw', '--pass1', '--pass2', '--hidden', '--out'], optional: ['--resolved', '--hidden-rulings', '--disagreements'], repeatable: ['--first'] },
  },
  'local:trust': {
    write: { required: ['--city', '--topics', '--codebook', '--transcript-pass1', '--transcript-pass2'], optional: ['--rulings', '--date'] },
    '--check': { required: ['--city', '--topics', '--codebook'], optional: [] },
  },
  'local:census': { '': { required: ['--topic', '--city', '--duties', '--topics', '--codebook', '--out'], optional: [], repeatable: ['--city'] } },
  'local:rollup': { '': { required: ['--topics', '--out'], optional: ['--roster', '--confirmations'], repeatable: ['--roster', '--confirmations'], positional: 'files' } },
};

/** Which subcommand an argv names, by the CLI's own entries: a first bare word, or a mode flag. */
export function subcommandOf(cli: string, argv: readonly string[]): string | null {
  const subs = CLI_FLAGS[cli];
  if (!subs) return null;
  if ('' in subs) return '';
  if (argv[0] !== undefined && !argv[0].startsWith('--') && argv[0] in subs) return argv[0];
  const mode = Object.keys(subs).find((k) => k.startsWith('--') && argv.includes(k));
  return mode ?? null;
}

/**
 * Check argv against the CLI's flag list. Returns the subcommand and every problem (empty when fine). The mode
 * flag (`--check`) and the first-word subcommand are not counted as unknown.
 */
export function checkArgs(cli: string, argv: readonly string[]): { sub: string | null; errors: string[] } {
  const sub = subcommandOf(cli, argv);
  if (sub === null) return { sub, errors: [`no subcommand: expected one of ${Object.keys(CLI_FLAGS[cli] ?? {}).join(', ')}`] };
  const spec = CLI_FLAGS[cli][sub];
  const errors: string[] = [];
  const valued = new Set([...spec.required, ...spec.optional]);
  const bool = new Set(spec.boolean ?? []);
  const seen = new Map<string, number>();
  let positional = 0;
  const start = sub !== '' && !sub.startsWith('--') ? 1 : 0;
  for (let i = start; i < argv.length; i++) {
    const a = argv[i];
    if (a === sub) continue;
    if (a.startsWith('--')) {
      seen.set(a, (seen.get(a) ?? 0) + 1);
      if (bool.has(a)) continue;
      if (!valued.has(a)) {
        errors.push(`unknown flag ${a}`);
        // Its value, if it has one, is not a file argument: skip it so one mistake is reported once.
        if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--') && spec.positional !== 'files') i++;
        continue;
      }
      if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) errors.push(`${a} needs a value`);
      else i++;
    } else positional++;
  }
  for (const f of spec.required) if (!seen.has(f)) errors.push(`missing ${f}`);
  for (const [f, n] of seen) if (n > 1 && !(spec.repeatable ?? []).includes(f)) errors.push(`${f} given ${n} times`);
  if (spec.positional === 'files' && positional === 0) errors.push('no file given');
  if (spec.positional !== 'files' && positional > 0) errors.push(`${positional} unexpected argument(s)`);
  return { sub, errors };
}

/** The flags a documented command line uses, and those it shows outside [optional] brackets. */
export function documentedFlags(commandTail: string): { used: string[]; unbracketed: string[] } {
  const flags = (s: string) => [...s.matchAll(/(?<![\w-])--[a-z][a-z0-9-]*/g)].map((m) => m[0]);
  let outside = commandTail;
  for (let prev = ''; prev !== outside; ) {
    prev = outside;
    outside = outside.replace(/\[[^[\]]*\]/g, ' ');
  }
  return { used: flags(commandTail), unbracketed: flags(outside) };
}
