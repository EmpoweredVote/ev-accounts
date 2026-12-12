/**
 * Step lessons: a surprise about a step of the stance-research skills, filed for the periodic review.
 *   npm run lessons -- add --topic <key> --stage <n> [--unit <u>] --what "<text>" --change "<text>"
 *   npm run lessons -- due     (exit 1 when 5 or more lessons wait)
 *   npm run lessons -- list    (grouped by stage)
 * `--lessons-dir <dir>` overrides the default `.claude/skills/season-topic-prep/lessons` (tests use temp dirs).
 * The repo is public: a lesson never names a person.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dump, JSON_SCHEMA, load as yamlLoad } from 'js-yaml';
import { nameHits } from './names.js';
import { flag, repoGitRoot } from './store.js';

export const DUE_AT = 5;

function lessonsDir(args: string[]): string {
  return resolve(flag(args, '--lessons-dir') ?? join(repoGitRoot(), '.claude/skills/season-topic-prep/lessons'));
}

function lessonFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'README.md').sort();
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function add(args: string[]): number {
  const need = (name: string, label: string): string => {
    const v = (flag(args, name) ?? '').trim();
    if (!v) throw new Error(`add needs a non-empty ${label} (${name})`);
    return v;
  };
  const topic = need('--topic', 'topic');
  const stage = need('--stage', 'stage');
  const what = need('--what', 'what');
  const change = need('--change', 'change');
  const unit = (flag(args, '--unit') ?? '').trim();
  const date = flag(args, '--date') ?? today();
  const safe = /^[a-z0-9][a-z0-9._-]*$/;
  if (!safe.test(topic) || topic.includes('..')) throw new Error(`--topic "${topic}" must match ^[a-z0-9][a-z0-9._-]*$ (it goes in the file name)`);
  if (!safe.test(stage) || stage.includes('..')) throw new Error(`--stage "${stage}" must match ^[a-z0-9][a-z0-9._-]*$ (it goes in the file name)`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`--date "${date}" must be YYYY-MM-DD`);
  for (const [name, v] of [['--what', what], ['--change', change], ['--unit', unit]] as const) {
    const hits = nameHits(v);
    if (hits.length) throw new Error(`${name} looks like it names a person (${hits.join('; ')}); the repo is public, so a lesson never names one. Nothing written.`);
  }
  const dir = lessonsDir(args);
  mkdirSync(dir, { recursive: true });
  const stem = `${date}-${topic}-${stage}`;
  let n = 1;
  while (existsSync(join(dir, `${stem}-${n}.md`))) n++;
  const fm: Record<string, unknown> = { date, topic, stage };
  if (unit) fm.unit = unit;
  fm.what_happened = what;
  fm.suggested_change = change;
  fm.seen_in = [stem];
  const target = join(dir, `${stem}-${n}.md`);
  writeFileSync(target, `---\n${dump(fm, { schema: JSON_SCHEMA, lineWidth: -1 })}---\n`);
  console.log(`wrote ${target}`);
  return 0;
}

function due(args: string[]): number {
  const count = lessonFiles(lessonsDir(args)).length;
  console.log(`${count} step lessons waiting`);
  if (count >= DUE_AT) {
    console.log(`${DUE_AT} or more are waiting: run the lessons review (reference/lessons-and-scorecard.md)`);
    return 1;
  }
  return 0;
}

function list(args: string[]): number {
  const dir = lessonsDir(args);
  const byStage = new Map<string, string[]>();
  for (const f of lessonFiles(dir)) {
    const m = readFileSync(join(dir, f), 'utf8').match(/^---\n([\s\S]*?)\n---/);
    const fm = (m ? yamlLoad(m[1], { schema: JSON_SCHEMA }) : {}) as Record<string, unknown>;
    const stage = String(fm.stage ?? '?');
    byStage.set(stage, [...(byStage.get(stage) ?? []), `  ${f}: ${String(fm.what_happened ?? '')} -> ${String(fm.suggested_change ?? '')}`]);
  }
  for (const stage of [...byStage.keys()].sort()) {
    console.log(`Stage ${stage}`);
    for (const line of byStage.get(stage)!) console.log(line);
  }
  console.log(`${lessonFiles(dir).length} step lessons`);
  return 0;
}

export function runLessons(args: string[]): number {
  const [cmd, ...rest] = args;
  if (cmd === 'add') return add(rest);
  if (cmd === 'due') return due(rest);
  if (cmd === 'list') return list(rest);
  throw new Error('usage: lessons add|due|list [--lessons-dir <dir>]');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(runLessons(process.argv.slice(2)));
  } catch (e) {
    console.error((e as Error).message);
    process.exit(2);
  }
}
