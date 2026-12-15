/**
 * What waits on Chris: one list, read from the files that already hold each kind of item (stance-skills project 2,
 * spec docs/superpowers/specs/2026-12-12-stance-skills-running-without-chris-design.md §6). It answers nothing.
 *
 *   npm run waiting --prefix backend -- [--topic k] [--research-root <dir>] [--json] [--repo-root d] [--local-root d]
 *
 * Sources, under the research root (default ~/Documents/GitHub/.planning/research):
 *   - every s3-prep-*\/waiting.jsonl (scripts/stage5/waiting.py: batch-held, row-held, bill-split, fault, question,
 *     decision), the last line per id, open while `closed` is null; and the research root's own waiting.jsonl, which
 *     holds the season's grouped keep decision (topic "all");
 *   - the open rulings proposals (proposals.ts openProposalRulings; local root <research root>/rulings-local unless
 *     --local-root): a ladder proposal blocks its topic, any other kind blocks only what it names;
 *   - the one-person groups in every s3-prep-*\/stage5/one-person-cases.md (one_person.py group): they block nothing.
 * Prints the items grouped by topic ("all" first), blocking items first (topic, leg, step, batch, then none), oldest
 * first within each; each line gives the id, the age in days, what it blocks and the one command that answers it.
 * --json prints the same items for the s3 tracker. People are politician ids; a proposal that names a person is listed
 * by id, never by its question. A list line or ruling file that does not read is reported in the output, never
 * dropped silently. Exit 0 (2 on a bad argument).
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openProposalRulings } from './proposals.js';
import { flag, repoGitRoot, REPO_ROOT } from './store.js';

export type Blocks = 'topic' | 'batch' | 'leg' | 'step' | 'none';
export type Item = {
  id: string;
  kind: string;
  topic: string;
  unit: string | null;
  blocks: Blocks;
  what: string;
  answer_with: string;
  people: string[];
  bills: string[];
  at: string | null;
  age_days: number | null;
  source: string;
};
export type Collected = { researchRoot: string; items: Item[]; problems: string[] };

export const defaultResearchRoot = () => join(homedir(), 'Documents/GitHub/.planning/research');
const RANK: Record<string, number> = { topic: 0, leg: 1, step: 2, batch: 3, none: 4 };
const DAY = 86_400_000;
const age = (at: string | null, now: Date) => {
  const t = at ? Date.parse(at) : NaN;
  return Number.isNaN(t) ? null : Math.floor((now.getTime() - t) / DAY);
};
const strs = (v: unknown) => (Array.isArray(v) ? v.map(String) : []);

function prepDirs(root: string): string[] {
  if (!existsSync(root)) return [];
  return readdirSync(root).filter((d) => d.startsWith('s3-prep-') && statSync(join(root, d)).isDirectory()).sort().map((d) => join(root, d));
}

/** The open items of one waiting.jsonl: the last line per id, `closed` null. A line that does not read is a problem. */
function listItems(path: string, now: Date, problems: string[]): Item[] {
  const last = new Map<string, Record<string, unknown>>();
  readFileSync(path, 'utf8').split('\n').forEach((l, i) => {
    if (!l.trim()) return;
    let it: unknown;
    try { it = JSON.parse(l); } catch { problems.push(`${path} line ${i + 1} is not JSON`); return; }
    if (!it || typeof it !== 'object' || Array.isArray(it) || !(it as { id?: unknown }).id) { problems.push(`${path} line ${i + 1} has no id`); return; }
    last.set(String((it as { id: unknown }).id), it as Record<string, unknown>);
  });
  return [...last.values()].filter((it) => it.closed === null || it.closed === undefined).map((it) => {
    const at = typeof it.at === 'string' ? it.at : null;
    return {
      id: String(it.id), kind: String(it.kind ?? ''), topic: String(it.topic ?? ''), unit: it.unit == null ? null : String(it.unit),
      blocks: (String(it.blocks ?? 'none') as Blocks), what: String(it.what ?? ''), answer_with: String(it.answer_with ?? ''),
      people: strs(it.people), bills: strs(it.bills), at, age_days: age(at, now), source: path,
    };
  });
}

/** One item per `## <cause> (N people)` group of a one-person-cases.md, with the person ids of its table rows. */
function onePersonItems(dir: string, now: Date): Item[] {
  const stage5 = join(dir, 'stage5');
  const path = join(stage5, 'one-person-cases.md');
  if (!existsSync(path)) return [];
  const topic = dir.split('/').pop()!.replace(/^s3-prep-/, '');
  const out: Item[] = [];
  let cur: { cause: string; people: string[]; dates: string[] } | null = null;
  const flush = () => {
    if (!cur) return;
    const first = cur.dates.sort()[0] ?? null;
    const at = first ? `${first}T00:00:00Z` : null;
    out.push({
      id: `one-person-group.${topic}.${cur.cause}`, kind: 'one-person', topic, unit: null, blocks: 'none',
      what: `${cur.cause}: ${cur.people.length} person(s) with a one-person case; their spokes stay blank until a ruling settles the group: ${cur.people.join(', ')}`,
      answer_with: `python3 -I scripts/stage5/one_person.py group --stage5 ${stage5} (it names the next step: propose, wait, or recode)`,
      people: cur.people, bills: [], at, age_days: age(at, now), source: path,
    });
  };
  for (const l of readFileSync(path, 'utf8').split('\n')) {
    const h = /^## (\S+) \(\d+ people\)\s*$/.exec(l);
    if (h) { flush(); cur = { cause: h[1], people: [], dates: [] }; continue; }
    const c = l.split('|').map((x) => x.trim());
    if (cur && c.length > 3 && /^\d{4}-\d\d-\d\d$/.test(c[1])) {
      if (!cur.people.includes(c[2])) cur.people.push(c[2]);
      cur.dates.push(c[1]);
    }
  }
  flush();
  return out;
}

function proposalItems(roots: { repoRoot: string; localRoot: string }, now: Date, problems: string[]): Item[] {
  let open;
  try { open = openProposalRulings(roots); } catch (e) { problems.push(`rulings store: ${(e as Error).message}`); return []; }
  return open.flatMap((r) => {
    const t = r.scope?.topics;
    const topics = !t || t === 'all' ? ['all'] : t;
    const at = existsSync(r.path) ? statSync(r.path).mtime.toISOString() : null;
    return topics.map((topic): Item => ({
      id: r.id, kind: 'proposal', topic, unit: null, blocks: r.kind === 'ladder' ? 'topic' : 'none',
      what: r.names_people ? `${r.kind} proposal that names a person: read ${r.path}` : `${r.kind} proposal: ${r.question}`,
      answer_with: `npm run rulings --prefix backend -- answer ${r.id} --accept|--refuse|--already <id> --by "Chris Andrews" --words "<his words>"`,
      people: [], bills: [], at, age_days: age(at, now), source: r.path,
    }));
  });
}

export function collect(o: { researchRoot: string; repoRoot?: string; localRoot?: string; topic?: string; now?: Date }): Collected {
  const now = o.now ?? new Date();
  const researchRoot = resolve(o.researchRoot);
  const problems: string[] = [];
  const items: Item[] = [];
  // the research root's own list: the season's grouped keep `decision` item (topic "all"; stage0a-audit.md)
  if (existsSync(join(researchRoot, 'waiting.jsonl'))) items.push(...listItems(join(researchRoot, 'waiting.jsonl'), now, problems));
  for (const dir of prepDirs(researchRoot)) {
    const list = join(dir, 'waiting.jsonl');
    if (existsSync(list)) items.push(...listItems(list, now, problems));
    items.push(...onePersonItems(dir, now));
  }
  items.push(...proposalItems({ repoRoot: resolve(o.repoRoot ?? join(repoGitRoot(), REPO_ROOT)), localRoot: resolve(o.localRoot ?? join(researchRoot, 'rulings-local')) }, now, problems));
  const kept = o.topic ? items.filter((i) => i.topic === o.topic || i.topic === 'all') : items;
  kept.sort((a, b) => (RANK[a.blocks] ?? 2) - (RANK[b.blocks] ?? 2) || (b.age_days ?? -1) - (a.age_days ?? -1) || a.id.localeCompare(b.id));
  return { researchRoot, items: kept, problems };
}

/** The open items under a research root, every source (season:ready reads the list through this). */
export function readWaiting(root: string, o: { repoRoot?: string; localRoot?: string } = {}): Item[] {
  return collect({ researchRoot: root, ...o }).items;
}

export function grouped(c: Collected) {
  const topics = [...new Set(c.items.map((i) => i.topic))].sort((a, b) => (a === 'all' ? -1 : b === 'all' ? 1 : a.localeCompare(b)));
  // one item can sit under several topics (a proposal scoped to two): the totals count distinct ids, not lines
  const ids = (xs: Item[]) => new Set(xs.map((i) => i.id)).size;
  const blocking = (xs: Item[]) => ids(xs.filter((i) => i.blocks !== 'none'));
  return {
    research_root: c.researchRoot,
    open: ids(c.items),
    blocking: blocking(c.items),
    problems: c.problems,
    topics: topics.map((topic) => {
      const items = c.items.filter((i) => i.topic === topic);
      return { topic, open: ids(items), blocking: blocking(items), items };
    }),
  };
}

export function render(c: Collected): string {
  const g = grouped(c);
  const L = [`# What waits on Chris: ${g.open} open, ${g.blocking} blocking (${g.research_root})`, ''];
  for (const p of g.problems) L.push(`🔴 cannot read ${p}`);
  if (g.problems.length) L.push('');
  if (!g.open) L.push('Nothing waits.', '');
  for (const t of g.topics) {
    L.push(`## ${t.topic}: ${t.open} open, ${t.blocking} blocking`, '');
    for (const i of t.items) {
      L.push(`- ${i.id} · ${i.age_days ?? '?'} d · blocks ${i.blocks} · answer: ${i.answer_with}`);
      L.push(`  ${i.what.length > 300 ? i.what.slice(0, 300) + ' …' : i.what}`);
    }
    L.push('');
  }
  return L.join('\n');
}

export function runWaiting(args: string[], write: (s: string) => void = (s) => process.stdout.write(s), now = new Date()): number {
  const c = collect({
    researchRoot: flag(args, '--research-root') ?? defaultResearchRoot(),
    repoRoot: flag(args, '--repo-root'),
    localRoot: flag(args, '--local-root'),
    topic: flag(args, '--topic'),
    now,
  });
  write(args.includes('--json') ? JSON.stringify(grouped(c), null, 2) + '\n' : render(c));
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(runWaiting(process.argv.slice(2)));
  } catch (e) {
    console.error(`${(e as Error).message}\nusage: npm run waiting --prefix backend -- [--topic k] [--research-root <dir>] [--json] [--repo-root d] [--local-root d]`);
    process.exit(2);
  }
}
