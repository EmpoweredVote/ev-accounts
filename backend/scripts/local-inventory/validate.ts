/**
 * validate.ts — check local-inventory files against the schema, the topic list and their window.
 *
 *   npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> [--strict --roster <abs roster.json>] <abs file>...
 *
 * --strict adds the trust gates, including a check of every printed voter against the council seated on the
 * meeting date, so it needs --roster; --roster is only meaningful with --strict.
 * Exit 0 when every file passes; exit 1 naming each error; exit 2 on bad usage.
 */
import { readFileSync } from 'node:fs';
import { isRecord, validateInventory, type InventoryItem } from './schema.js';
import { RosterFileSchema, validateRoster, type RosterFile } from './roster.js';

function flagValue(argv: string[], flag: string): { value?: string; used: number[]; bad: boolean } {
  const i = argv.indexOf(flag);
  if (i === -1) return { used: [], bad: false };
  if (!argv[i + 1] || argv[i + 1].startsWith('--')) return { used: [i], bad: true };
  return { value: argv[i + 1], used: [i, i + 1], bad: false };
}

function main(argv: string[]): number {
  const t = flagValue(argv, '--topics');
  const r = flagValue(argv, '--roster');
  const strict = argv.includes('--strict');
  if (t.value === undefined || t.bad || r.bad) {
    console.error('usage: validate.ts --topics <topics.json> [--strict --roster <roster.json>] <file>...');
    return 2;
  }
  if (strict && r.value === undefined) {
    console.error('--strict needs --roster <roster.json>');
    return 2;
  }
  if (r.value !== undefined && !strict) {
    console.error('--roster is only used with --strict; add --strict, or drop --roster');
    return 2;
  }
  const skip = new Set([...t.used, ...r.used, ...(strict ? [argv.indexOf('--strict')] : [])]);
  const files = argv.filter((_, n) => !skip.has(n));
  if (files.length === 0) {
    console.error('no inventory files given');
    return 2;
  }
  const topics: unknown = JSON.parse(readFileSync(t.value, 'utf8'));
  if (!Array.isArray(topics) || topics.length === 0 || !topics.every((x) => typeof x === 'string')) {
    console.error(`${t.value}: expected a non-empty JSON array of topic keys`);
    return 2;
  }
  let roster: RosterFile | undefined;
  if (r.value !== undefined) {
    const raw: unknown = JSON.parse(readFileSync(r.value, 'utf8'));
    const rv = validateRoster(raw);
    if (!rv.ok) {
      console.error(`${r.value}: not a valid roster`);
      for (const e of rv.errors) console.error(`      ${e}`);
      return 2;
    }
    roster = RosterFileSchema.parse(raw);
  }
  let bad = 0;
  for (const path of files) {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const res = validateInventory(data, topics as string[], { roster, strict });
    const items = ((data as { items?: InventoryItem[] }).items ?? []) as InventoryItem[];
    if (res.ok) {
      const records = items.filter(isRecord).length;
      const voters = items
        .filter((it) => it.record_type === 'ACTION_ITEM_NAMED')
        .reduce((sum, it) => sum + it.members.length, 0);
      const tail = roster && strict ? `, ${records} records, ${voters} voters checked against the roster` : '';
      console.log(`OK    ${path} (${items.length} items${tail}, ${topics.length} topic keys checked)`);
    } else {
      bad += 1;
      console.log(`FAIL  ${path}`);
      for (const e of res.errors) console.log(`      ${e}`);
    }
  }
  return bad === 0 ? 0 : 1;
}

process.exit(main(process.argv.slice(2)));
