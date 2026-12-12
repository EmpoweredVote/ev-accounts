/**
 * The rulings store: one Markdown file per ruling (front matter + text), read from two roots
 * as one store. Spec: docs/superpowers/specs/2026-12-11-stance-skills-precedents-and-learning-design.md §6.1.
 *
 * - repo root: rulings that name no person; every change is a reviewed diff.
 * - local root: rulings that name a person; never pushed (ev-accounts is public).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSON_SCHEMA, load as yamlLoad } from 'js-yaml';
import { BRIEF_SECTIONS } from '../lib/stage5RulingsParts.js';

export const KINDS = ['ladder', 'record-kind', 'coding', 'census', 'process', 'local', 'source'] as const;
export const ROLES = ['coder', 'census', 'drafter', 'validator', 'desk', 'researcher'] as const;
export const STATUSES = ['active', 'waiting', 'replaced', 'proposed', 'refused'] as const;
export const RULERS = ['Chris Andrews', 'Chris Cantrell'] as const;

export type Kind = (typeof KINDS)[number];
export type Role = (typeof ROLES)[number];
export type Status = (typeof STATUSES)[number];
export type Ruler = (typeof RULERS)[number];

export type Proposal = {
  quote?: string;
  readings: string[];
  recommend: string;
  cost: string;
  searched: string;
  nearest: { id: string; why: string }[];
};
export type Answer = {
  decision: 'accept' | 'refuse' | 'already';
  already_id?: string;
  words: string;
  by: Ruler;
  date: string;
};
export type Ruling = {
  id: string;
  title: string;
  question: string;
  kind: Kind;
  section: string;
  order: number;
  scope: { topics: 'all' | string[]; levels?: string[]; states?: string[]; stages?: string[] };
  roles: Role[];
  names_instruments: boolean;
  names_people: boolean;
  coder_line?: string;
  coder_line_hash?: string;
  status: Status;
  replaced_by?: string;
  takes_effect_with?: string;
  ruled?: { date: string; by: Ruler; source: string };
  proposal?: Proposal;
  answer?: Answer;
  body: string;
  root: 'repo' | 'local';
  path: string;
};
export type Problem = { path: string; message: string; warning?: boolean };

/** From the repo root. */
export const REPO_ROOT = '.claude/skills/season-topic-prep/rulings';
export const defaultLocalRoot = () => join(homedir(), 'Documents/GitHub/.planning/research/rulings-local');

const HERE = dirname(fileURLToPath(import.meta.url));

/** The git repo root, found from this file's folder, never from CWD (CI runs from backend/). */
export function repoGitRoot(): string {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: HERE, encoding: 'utf8' }).trim();
  } catch {
    return resolve(HERE, '../../..');
  }
}

/** The value after `--name`, or undefined when the flag is absent. A flag with no value is an error. */
export function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const v = args[i + 1];
  if (!v || v.startsWith('--')) throw new Error(`${name} needs a value`);
  return v;
}

/** Every value of a repeatable flag, in order. */
export function flagAll(args: string[], name: string): string[] {
  const out: string[] = [];
  args.forEach((a, i) => {
    if (a !== name) return;
    const v = args[i + 1];
    if (!v || v.startsWith('--')) throw new Error(`${name} needs a value`);
    out.push(v);
  });
  return out;
}

export const ID_PATTERN = /^[a-z0-9][a-z0-9.-]*$/;

export function bodyHash(body: string): string {
  return createHash('sha256').update(body.trim()).digest('hex');
}

/** Parse one ruling file. Lenient on values (validate() judges them); strict on the file's shape. */
export function parseRuling(text: string, path: string, root: 'repo' | 'local'): Ruling {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  if (!m) throw new Error(`${path}: no front matter (file must start with "---")`);
  // JSON_SCHEMA keeps dates such as 2026-10-06 as strings, which is what the fields hold.
  const fm = yamlLoad(m[1], { schema: JSON_SCHEMA });
  if (!fm || typeof fm !== 'object' || Array.isArray(fm)) throw new Error(`${path}: front matter is not a mapping`);
  const f = fm as Record<string, unknown>;
  return {
    ...(f as object),
    id: String(f.id ?? ''),
    title: String(f.title ?? ''),
    question: String(f.question ?? ''),
    section: String(f.section ?? ''),
    order: typeof f.order === 'number' ? f.order : Number(f.order ?? 0),
    scope: (f.scope as Ruling['scope']) ?? { topics: 'all' },
    roles: (f.roles as Role[]) ?? [],
    // Raw values: validate() refuses anything that is not a real boolean (never coerce to false).
    names_instruments: f.names_instruments as boolean,
    names_people: f.names_people as boolean,
    body: m[2],
    root,
    path,
  } as Ruling;
}

function mdFiles(dir: string): string[] {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith('.md') && n !== '_frame.md')
    .sort()
    .map((n) => join(dir, n))
    .filter((p) => statSync(p).isFile());
}

function readRoot(dir: string, root: 'repo' | 'local'): Ruling[] {
  return [...mdFiles(dir), ...mdFiles(join(dir, 'proposals'))].map((p) =>
    parseRuling(readFileSync(p, 'utf8'), p, root),
  );
}

export function loadStore(opts: { repoRoot: string; localRoot?: string }): { rulings: Ruling[]; localPresent: boolean } {
  const rulings = readRoot(opts.repoRoot, 'repo');
  const localPresent = !!opts.localRoot && existsSync(opts.localRoot) && statSync(opts.localRoot).isDirectory();
  if (localPresent) rulings.push(...readRoot(opts.localRoot!, 'local'));
  return { rulings, localPresent };
}

/** The store section id of a RULINGS.md `## ` title (the converter's ids are these slugs). */
export const sectionId = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
/** Sections a Stage 5 coder brief reads whole (lib/stage5RulingsParts.ts); "Topic-scoped readings" only in part. */
export const WHOLE_BRIEF_SECTION_IDS = ['Coding rulings', 'Stage 5 rulings'].map(sectionId);
export const BRIEF_SECTION_IDS = BRIEF_SECTIONS.map(sectionId);
const localLevel = (r: Ruling) => Array.isArray(r.scope?.levels) && r.scope.levels.length > 0 && r.scope.levels.every((l) => l === 'local');

const normQuestion = (q: string) =>
  q.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

export function validate(rulings: Ruling[], opts: { localPresent?: boolean } = {}): Problem[] {
  const out: Problem[] = [];
  const add = (r: Ruling, message: string, warning = false) =>
    out.push({ path: r.path, message, ...(warning ? { warning: true } : {}) });

  const byId = new Map<string, Ruling>();
  for (const r of rulings) {
    if (byId.has(r.id)) add(r, `duplicate id "${r.id}" (also in ${byId.get(r.id)!.path})`);
    else byId.set(r.id, r);
  }

  for (const r of rulings) {
    const topics = r.scope?.topics;
    const topicsOk = topics === 'all' || (Array.isArray(topics) && topics.length > 0 && topics.every((t) => typeof t === 'string' && t.trim() !== ''));
    if (!topicsOk) add(r, `scope.topics must be 'all' or a list of topic keys, got ${JSON.stringify(topics)}`);
    const rolesOk = Array.isArray(r.roles) && r.roles.every((x) => typeof x === 'string');
    if (!rolesOk) add(r, `roles must be a list of role names, got ${JSON.stringify(r.roles)}`);
    // A coder reads an all-topic ruling only through the brief's whole sections; anywhere else it reaches no coder (I8).
    if (r.status === 'active' && rolesOk && r.roles.includes('coder') && topics === 'all' && !localLevel(r) && !WHOLE_BRIEF_SECTION_IDS.includes(r.section)) {
      add(r, `an active all-topic coder ruling must sit in a section the coder brief reads (${WHOLE_BRIEF_SECTION_IDS.join(', ')}), not "${r.section}"; elsewhere no coder reads it`);
    }
    // RULINGS.md is rendered from the repo root alone: a local ruling in a brief section would reach no coder (I8).
    if (r.root === 'local' && BRIEF_SECTION_IDS.includes(r.section)) {
      add(r, `a local-root ruling must not sit in a section of the coder brief (${BRIEF_SECTION_IDS.join(', ')}): RULINGS.md never carries local rulings; use stage5-topic-coder-rulings`);
    }
    if (!ID_PATTERN.test(r.id)) add(r, `id "${r.id}" must match ${ID_PATTERN.source}`);
    if (!(STATUSES as readonly string[]).includes(r.status)) add(r, `status "${r.status}" is not one of ${STATUSES.join(', ')}`);
    if (!(KINDS as readonly string[]).includes(r.kind)) add(r, `kind "${r.kind}" is not one of ${KINDS.join(', ')}`);
    for (const role of rolesOk ? r.roles : []) {
      if (!(ROLES as readonly string[]).includes(role)) add(r, `role "${role}" is not one of ${ROLES.join(', ')}`);
    }
    if (r.ruled && !(RULERS as readonly string[]).includes(r.ruled.by)) {
      add(r, `ruled.by "${r.ruled.by}" must be one of: ${RULERS.join(', ')}`);
    }
    if (r.answer && !(RULERS as readonly string[]).includes(r.answer.by)) {
      add(r, `answer.by "${r.answer.by}" must be one of: ${RULERS.join(', ')}`);
    }
    for (const field of ['names_people', 'names_instruments'] as const) {
      if (typeof r[field] !== 'boolean') {
        add(r, `${field} must be a boolean (true or false), got ${JSON.stringify(r[field])}`);
      }
    }
    if (r.names_people && r.root === 'repo') {
      add(r, 'names_people is true but the ruling is in the repo root; move it to the local root');
    }
    if (r.status === 'waiting' && !r.takes_effect_with) add(r, 'waiting ruling has no takes_effect_with');
    if (r.status === 'proposed' && !r.proposal?.searched?.trim()) add(r, 'proposed ruling has no proposal.searched');
    if (r.status === 'replaced' && !r.replaced_by) add(r, 'replaced ruling has no replaced_by');
    if (r.replaced_by && !byId.has(r.replaced_by)) {
      add(
        r,
        `replaced_by "${r.replaced_by}" points nowhere` +
          (opts.localPresent === false ? ' (local root absent; it may live there)' : ''),
        opts.localPresent === false,
      );
    }
    if (rolesOk && r.roles.includes('coder')) {
      if (!r.coder_line?.trim()) add(r, 'coder role without coder_line');
      else if (r.coder_line_hash !== bodyHash(r.body)) {
        add(r, 'coder_line stale: coder_line_hash does not match the ruling text; re-review the line, then update the hash');
      }
    }
    for (const line of r.body.split(/\r?\n/)) {
      if (/^#{2,3} /.test(line)) {
        add(r, `body has a heading line ("${line.slice(0, 40)}"); it would split a section when rendered`);
        break;
      }
    }
  }

  const seen = new Map<string, Ruling>();
  for (const r of rulings) {
    if (r.status !== 'active') continue;
    const k = normQuestion(r.question);
    const other = seen.get(k);
    if (other) add(r, `two active rulings with the same question as ${other.path}`);
    else seen.set(k, r);
  }
  return out;
}
