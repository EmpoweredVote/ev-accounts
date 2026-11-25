/**
 * known.ts — G3: compare a few votes held from a separate source against the inventory, name for name.
 *
 *   npx tsx scripts/local-inventory/known.ts --known <abs known.json> <abs inventory file>...
 *
 * Each known vote must be found by item id, list the same members (matched through normName) and give
 * each the same vote. The gate passes only with at least 2 known votes, at least 1 of them split (its
 * own member list holds a No), and no errors. It prints the count it examined, not only its verdict.
 * Pure compare function: no db.js import, no network.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { normName } from './roster.js';
import type { InventoryFile, InventoryItem } from './schema.js';

const VoteSchema = z.enum(['yes', 'no', 'abstain', 'absent', 'recused']);

export const KnownVotesSchema = z.object({
  votes: z.array(
    z.object({
      item_id: z.string().min(1),
      source: z.string().min(1),
      source_url: z.string().min(1),
      members: z.array(z.object({ name: z.string().min(1), vote: VoteSchema })),
    }),
  ),
});

export type KnownVotes = z.infer<typeof KnownVotesSchema>;

export const MIN_KNOWN = 2;
export const MIN_SPLIT = 1;

function byName(members: { name: string; vote: string }[], label: string, errors: string[], id: string): Map<string, { name: string; vote: string }> {
  const map = new Map<string, { name: string; vote: string }>();
  for (const m of members) {
    const key = normName(m.name);
    if (map.has(key)) errors.push(`${id}: ${label} lists "${m.name}" more than once`);
    else map.set(key, m);
  }
  return map;
}

export function compareKnownVotes(
  files: InventoryFile[],
  known: KnownVotes,
): { ok: boolean; examined: number; split: number; errors: string[] } {
  const errors: string[] = [];
  const items = new Map<string, InventoryItem>();
  for (const f of files) for (const it of f.items) if (!items.has(it.id)) items.set(it.id, it);

  let split = 0;
  for (const k of known.votes) {
    if (k.members.some((m) => m.vote === 'no')) split++;
    const it = items.get(k.item_id);
    if (!it) {
      errors.push(`${k.item_id}: item not found in the inventory file(s)`);
      continue;
    }
    const want = byName(k.members, 'the known vote', errors, k.item_id);
    const have = byName(it.members, 'the inventory', errors, k.item_id);
    for (const [key, w] of want) {
      const h = have.get(key);
      if (!h) errors.push(`${k.item_id}: ${w.name} (${w.vote}) is in the known vote but missing from the inventory`);
      else if (h.vote !== w.vote) errors.push(`${k.item_id}: ${w.name} is ${w.vote} in the known vote but ${h.vote} in the inventory`);
    }
    for (const [key, h] of have) {
      if (!want.has(key)) errors.push(`${k.item_id}: ${h.name} (${h.vote}) is in the inventory but missing from the known vote`);
    }
  }

  const examined = known.votes.length;
  if (examined < MIN_KNOWN) errors.push(`only ${examined} known vote(s) examined; need at least ${MIN_KNOWN}`);
  if (split < MIN_SPLIT) errors.push('no split vote among the known votes');
  return { ok: errors.length === 0, examined, split, errors };
}

function main(argv: string[]): number {
  const i = argv.indexOf('--known');
  const knownPath = i === -1 ? undefined : argv[i + 1];
  if (i !== -1) argv.splice(i, 2);
  if (!knownPath || argv.length === 0) {
    console.error('usage: known.ts --known <abs known.json> <abs inventory file>...');
    return 2;
  }
  let known: KnownVotes;
  const files: InventoryFile[] = [];
  try {
    const parsed = KnownVotesSchema.safeParse(JSON.parse(readFileSync(knownPath, 'utf8')));
    if (!parsed.success) {
      for (const is of parsed.error.issues) console.error(`${knownPath}: ${is.path.join('.') || '(root)'}: ${is.message}`);
      return 2;
    }
    known = parsed.data;
    for (const p of argv) files.push(JSON.parse(readFileSync(p, 'utf8')) as InventoryFile);
  } catch (e) {
    console.error(`cannot read input: ${(e as Error).message}`);
    return 2;
  }
  const r = compareKnownVotes(files, known);
  console.log(`G3 ${r.ok ? 'PASS' : 'FAIL'} — examined ${r.examined}, split ${r.split}`);
  for (const e of r.errors) console.log(`      ${e}`);
  return r.ok ? 0 : 1;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
