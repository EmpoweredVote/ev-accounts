/**
 * Look a question up in the rulings store. Plain word overlap, no embeddings: a ruling is found when it shares
 * words with the question, and a word in the ruling's own question counts most.
 *
 *   npm run rulings -- find "<question>" [--topic k] [--stage s] [--kind k] [--limit 5]
 */
import { join, resolve } from 'node:path';
import { defaultLocalRoot, flag, KINDS, loadStore, repoGitRoot, REPO_ROOT, type Kind, type Ruling } from './store.js';

const STOP = new Set(
  'a an and are as at be but by can could do does for from has have how if in is it its of on or should so that the their then there these this to was were what when which who will with would not'.split(
    ' ',
  ),
);

/** Same tokeniser for the query and for every ruling field: lowercase, split on non-alphanumerics, drop stop words. */
function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w));
}

export type FindQuery = { text: string; topic?: string; stage?: string; kind?: Kind; limit?: number };
export type Hit = { id: string; title: string; question: string; score: number };

function admits(r: Ruling, q: FindQuery): boolean {
  if (r.status !== 'active') return false;
  if (q.kind && r.kind !== q.kind) return false;
  const topics = r.scope?.topics;
  if (q.topic && topics !== 'all' && !(Array.isArray(topics) && topics.includes(q.topic))) return false;
  const stages = r.scope?.stages;
  if (q.stage && stages && !stages.includes(q.stage)) return false;
  return true;
}

/**
 * Score = (3 x question matches + 2 x title matches + 1 x body matches) / number of distinct query words.
 * A "match" is a distinct query word that appears at least once in the field (presence, not frequency), so a long
 * body that repeats one word does not outrank a ruling that covers more of the question.
 */
export function find(rulings: Ruling[], q: FindQuery): Hit[] {
  const query = [...new Set(tokens(q.text))];
  if (!query.length) return [];
  const hits: Hit[] = [];
  for (const r of rulings) {
    if (!admits(r, q)) continue;
    const inQ = new Set(tokens(r.question));
    const inT = new Set(tokens(r.title));
    const inB = new Set(tokens(r.body));
    let raw = 0;
    for (const w of query) raw += (inQ.has(w) ? 3 : 0) + (inT.has(w) ? 2 : 0) + (inB.has(w) ? 1 : 0);
    if (raw > 0) hits.push({ id: r.id, title: r.title, question: r.question, score: raw / query.length });
  }
  hits.sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return hits.slice(0, q.limit ?? 5);
}

export function runFind(args: string[]): number {
  const VALUE_FLAGS = ['--topic', '--stage', '--kind', '--limit', '--repo-root', '--local-root'];
  const text = args.filter((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1])).join(' ');
  if (!text.trim()) throw new Error('usage: rulings find "<question>" [--topic k] [--stage s] [--kind k] [--limit n]');
  const repoRoot = resolve(flag(args, '--repo-root') ?? join(repoGitRoot(), REPO_ROOT));
  const localRoot = resolve(flag(args, '--local-root') ?? defaultLocalRoot());
  const topic = flag(args, '--topic');
  const stage = flag(args, '--stage');
  const limitRaw = flag(args, '--limit');
  const kind = flag(args, '--kind');
  if (limitRaw !== undefined && !/^[1-9]\d*$/.test(limitRaw)) {
    throw new Error(`--limit must be a positive whole number, got "${limitRaw}"`);
  }
  if (kind !== undefined && !(KINDS as readonly string[]).includes(kind)) {
    throw new Error(`--kind "${kind}" is not one of ${KINDS.join(', ')}`);
  }
  const { rulings } = loadStore({ repoRoot, localRoot });
  const hits = find(rulings, { text, topic, stage, kind: kind as Kind | undefined, limit: limitRaw ? Number(limitRaw) : undefined });
  for (const h of hits) console.log(`${h.id}  ${h.score.toFixed(2)}  ${h.question}`);
  console.log(`searched: "${text}" topic=${topic ?? 'any'} stage=${stage ?? 'any'}`);
  return 0;
}
