/**
 * known.ts — G3: compare a few votes held from a separate source against the inventory, name for name.
 *
 *   npx tsx scripts/local-inventory/known.ts --known <abs known.json> --roster <abs roster.json> --store <abs store dir> <abs inventory file>...
 *
 * Each known vote must be found by item id, list the same PEOPLE and give each the same vote. Both sides'
 * printed names are turned into roster persons by resolveMember on the item's date, so "Pat Smith" in the
 * minutes and "Smith" in the feed are one person, and "A. Smith" and "B. Smith" are two. The gate passes only
 * with at least 2 distinct known item ids, at least 1 of them split (its own member list holds a No), and no
 * errors. It prints the count it examined, not only its verdict.
 *
 * Each known vote names the saved text it was copied from (`store_path`, under the city's store root) and the
 * verbatim line(s) showing the result or roll call (`quote`). With a store (`--store`, and always inside
 * `local:trust`), that text must meet the real-text rule (schema.ts realTextProblems): it holds the quote, it is more
 * than a caption, and it holds the surname of every member the known vote lists.
 * Pure compare function: no db.js import, no network.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { checkArgs } from './cliFlags.js';
import { personKey, resolveMember, RosterFileSchema, type RosterFile } from './roster.js';
import { realTextProblems, type InventoryFile, type InventoryItem, type StoreReader } from './schema.js';
import { storeReader } from './store.js';

const VoteSchema = z.enum(['yes', 'no', 'abstain', 'absent', 'recused']);

export const KnownVotesSchema = z.object({
  votes: z.array(
    z.object({
      item_id: z.string().min(1),
      source: z.string().min(1),
      source_url: z.string().min(1),
      /** The saved text the vote was copied from, relative to the store root. */
      store_path: z.string().min(1),
      /** The verbatim line(s) of that text showing the result or roll call. */
      quote: z.string().min(1),
      members: z.array(z.object({ name: z.string().min(1), vote: VoteSchema })),
    }),
  ),
});

export type KnownVotes = z.infer<typeof KnownVotesSchema>;

export const MIN_KNOWN = 2;
export const MIN_SPLIT = 1;

/** Roster person -> { roster name, vote }. A name that resolves to nobody, or a person listed twice, is an error. */
function byPerson(
  roster: RosterFile,
  date: string,
  members: { name: string; vote: string }[],
  label: string,
  errors: string[],
  id: string,
): Map<string, { name: string; vote: string }> {
  const map = new Map<string, { name: string; vote: string }>();
  for (const m of members) {
    const r = resolveMember(roster, m.name, date);
    if ('error' in r) {
      errors.push(`${id}: ${label}: ${r.error}`);
      continue;
    }
    const key = personKey(r.member);
    if (map.has(key)) errors.push(`${id}: ${label} lists ${r.member.name} more than once ("${m.name}")`);
    else map.set(key, { name: r.member.name, vote: m.vote });
  }
  return map;
}

export function compareKnownVotes(
  files: InventoryFile[],
  known: KnownVotes,
  roster: RosterFile,
  readStore?: StoreReader,
): { ok: boolean; examined: number; split: number; errors: string[] } {
  const errors: string[] = [];
  const items = new Map<string, InventoryItem>();
  for (const f of files) for (const it of f.items) if (!items.has(it.id)) items.set(it.id, it);

  // Count distinct item ids: the same vote listed twice is one known vote, not two.
  const ids = new Set<string>();
  const splitIds = new Set<string>();
  for (const k of known.votes) {
    ids.add(k.item_id);
    if (k.members.some((m) => m.vote === 'no')) splitIds.add(k.item_id);
    const it = items.get(k.item_id);
    if (!it) {
      errors.push(`${k.item_id}: item not found in the inventory file(s)`);
      continue;
    }
    if (readStore) {
      const got = readStore(k.store_path);
      if ('error' in got) errors.push(`${k.item_id}: known vote store_path ${k.store_path}: ${got.error}`);
      else for (const p of realTextProblems(got.text, { quote: k.quote, title: it.title, names: k.members.map((m) => m.name) })) errors.push(`${k.item_id}: known vote store_path ${k.store_path}: ${p}`);
    }
    const want = byPerson(roster, it.date, k.members, 'the known vote', errors, k.item_id);
    const have = byPerson(roster, it.date, it.members, 'the inventory', errors, k.item_id);
    for (const [key, w] of want) {
      const h = have.get(key);
      if (!h) errors.push(`${k.item_id}: ${w.name} (${w.vote}) is in the known vote but missing from the inventory`);
      else if (h.vote !== w.vote) errors.push(`${k.item_id}: ${w.name} is ${w.vote} in the known vote but ${h.vote} in the inventory`);
    }
    for (const [key, h] of have) {
      if (!want.has(key)) errors.push(`${k.item_id}: ${h.name} (${h.vote}) is in the inventory but missing from the known vote`);
    }
  }

  const examined = ids.size;
  const split = splitIds.size;
  if (examined < MIN_KNOWN) errors.push(`only ${examined} known vote(s) examined; need at least ${MIN_KNOWN}`);
  if (split < MIN_SPLIT) errors.push('no split vote among the known votes');
  return { ok: errors.length === 0, examined, split, errors };
}

function main(argv: string[]): number {
  const checked = checkArgs('local:known', argv);
  if (checked.errors.length > 0) {
    console.error(`${checked.errors.join('; ')}\nusage: known.ts --known <abs known.json> --roster <abs roster.json> --store <abs store dir> <abs inventory file>...`);
    return 2;
  }
  const take = (flag: string): string | undefined => {
    const i = argv.indexOf(flag);
    if (i === -1) return undefined;
    return argv.splice(i, 2)[1];
  };
  const knownPath = take('--known');
  const rosterPath = take('--roster');
  const storePath = take('--store');
  if (!knownPath || !rosterPath || !storePath || argv.length === 0) {
    console.error('usage: known.ts --known <abs known.json> --roster <abs roster.json> --store <abs store dir> <abs inventory file>...');
    return 2;
  }
  let known: KnownVotes;
  let roster: RosterFile;
  const files: InventoryFile[] = [];
  try {
    const parsed = KnownVotesSchema.safeParse(JSON.parse(readFileSync(knownPath, 'utf8')));
    if (!parsed.success) {
      for (const is of parsed.error.issues) console.error(`${knownPath}: ${is.path.join('.') || '(root)'}: ${is.message}`);
      return 2;
    }
    known = parsed.data;
    roster = RosterFileSchema.parse(JSON.parse(readFileSync(rosterPath, 'utf8')));
    for (const p of argv) files.push(JSON.parse(readFileSync(p, 'utf8')) as InventoryFile);
  } catch (e) {
    console.error(`cannot read input: ${(e as Error).message}`);
    return 2;
  }
  const r = compareKnownVotes(files, known, roster, storeReader(storePath));
  console.log(`G3 ${r.ok ? 'PASS' : 'FAIL'} — examined ${r.examined}, split ${r.split}`);
  for (const e of r.errors) console.log(`      ${e}`);
  return r.ok ? 0 : 1;
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(main(process.argv.slice(2)));
