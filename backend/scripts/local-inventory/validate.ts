/**
 * validate.ts — check local-inventory files against the schema, the topic list and their window.
 *
 *   npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> [--strict --roster <abs roster.json> --store <abs <city>/store-staging>] <abs file>...
 *
 * --strict adds the trust gates, including a check of every printed voter against the council seated on the
 * meeting date, so it needs --roster; and a check that each record's saved text exists under the store root
 * and holds its deciding quote, so it needs --store. --roster and --store are only meaningful with --strict.
 * Given a full and a deep file, --strict also fails an id whose two copies differ in any field a gate, the second
 * reader, the census or a pattern reads (every field but schema.ts COPY_PROVENANCE_FIELDS; members and votes
 * person for person), and
 * a saved text that backs records of both files without holding each title and a distinct quote for each.
 * A record's saved text must sit (by its real path) under the store root, hold the deciding quote, hold at
 * least 200 characters beyond the quote and the title, and the quote must not be the title.
 * Exit 0 when every file passes; exit 1 naming each error; exit 2 on bad usage.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkArgs } from './cliFlags.js';
import { compareCopies, InventoryFileSchema, isRecord, sharedTextErrors, validateInventory, type InventoryFile, type InventoryItem } from './schema.js';
import { storeReader } from './store.js';
import { RosterFileSchema, validateRoster, type RosterFile } from './roster.js';

function flagValue(argv: string[], flag: string): { value?: string; used: number[]; bad: boolean } {
  const i = argv.indexOf(flag);
  if (i === -1) return { used: [], bad: false };
  if (!argv[i + 1] || argv[i + 1].startsWith('--')) return { used: [i], bad: true };
  return { value: argv[i + 1], used: [i, i + 1], bad: false };
}

/** The CLI body: 0 every file passes, 1 an error, 2 bad usage. `log` and `err` stand for stdout and stderr. */
export function main(argv: string[], log: (s: string) => void = console.log, err: (s: string) => void = console.error): number {
  const checked = checkArgs('local:validate', argv);
  if (checked.errors.length > 0) {
    err(`${checked.errors.join('; ')}\nusage: validate.ts --topics <topics.json> [--strict --roster <roster.json> --store <abs store dir>] <file>...`);
    return 2;
  }
  const t = flagValue(argv, '--topics');
  const r = flagValue(argv, '--roster');
  const st = flagValue(argv, '--store');
  const strict = argv.includes('--strict');
  if (t.value === undefined || t.bad || r.bad || st.bad) {
    err('usage: validate.ts --topics <topics.json> [--strict --roster <roster.json> --store <abs store dir>] <file>...');
    return 2;
  }
  if (strict && r.value === undefined) {
    err('--strict needs --roster <roster.json>');
    return 2;
  }
  if (strict && st.value === undefined) {
    err('--strict needs --store <abs dir> (the city\'s store-staging folder of saved texts)');
    return 2;
  }
  if ((r.value !== undefined || st.value !== undefined) && !strict) {
    err('--roster and --store are only used with --strict; add --strict, or drop them');
    return 2;
  }
  const readStore = st.value !== undefined ? storeReader(st.value) : undefined;
  const skip = new Set([...t.used, ...r.used, ...st.used, ...(strict ? [argv.indexOf('--strict')] : [])]);
  const files = argv.filter((_, n) => !skip.has(n));
  if (files.length === 0) {
    err('no inventory files given');
    return 2;
  }
  const topics: unknown = JSON.parse(readFileSync(t.value, 'utf8'));
  if (!Array.isArray(topics) || topics.length === 0 || !topics.every((x) => typeof x === 'string')) {
    err(`${t.value}: expected a non-empty JSON array of topic keys`);
    return 2;
  }
  let roster: RosterFile | undefined;
  if (r.value !== undefined) {
    const raw: unknown = JSON.parse(readFileSync(r.value, 'utf8'));
    const rv = validateRoster(raw);
    if (!rv.ok) {
      err(`${r.value}: not a valid roster`);
      for (const e of rv.errors) err(`      ${e}`);
      return 2;
    }
    roster = RosterFileSchema.parse(raw);
  }
  let bad = 0;
  const parsed: InventoryFile[] = [];
  for (const path of files) {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const res = validateInventory(data, topics as string[], { roster, strict, readStore });
    // The parsed file, as `trust write` compares it: key order and unknown keys never read as a difference.
    if (res.ok) parsed.push(InventoryFileSchema.parse(data));
    const items = ((data as { items?: InventoryItem[] }).items ?? []) as InventoryItem[];
    if (res.ok) {
      const records = items.filter(isRecord).length;
      const voters = items
        .filter((it) => it.record_type === 'ACTION_ITEM_NAMED')
        .reduce((sum, it) => sum + it.members.length, 0);
      const tail = roster && strict ? `, ${records} records, ${voters} voters checked against the roster` : '';
      log(`OK    ${path} (${items.length} items${tail}, ${topics.length} topic keys checked)`);
    } else {
      bad += 1;
      log(`FAIL  ${path}`);
      for (const e of res.errors) log(`      ${e}`);
    }
  }
  if (strict && parsed.length > 1) {
    const diff = compareCopies(parsed, roster);
    // A file backing records of both files is judged across them (each file alone was judged above).
    const perFile = new Set(parsed.flatMap((f) => (readStore ? sharedTextErrors(f.items, readStore) : [])));
    if (readStore) for (const e of sharedTextErrors(parsed.flatMap((f) => f.items), readStore)) if (!perFile.has(e)) diff.push(e);
    const ids = new Set(parsed.flatMap((f) => f.items.map((it) => it.id)));
    log(`${diff.length === 0 ? 'OK   ' : 'FAIL '} full and deep copies compared (${parsed.length} files, ${ids.size} distinct ids)`);
    for (const e of diff) log(`      ${e}`);
    if (diff.length > 0) bad += 1;
  }
  return bad === 0 ? 0 : 1;
}

/** A file that cannot be read or parsed is bad input: one plain line, exit 2, never a Node stack. */
export function guarded(argv: string[], log: (s: string) => void = console.log, err: (s: string) => void = console.error): number {
  try {
    return main(argv, log, err);
  } catch (e) {
    err(`cannot read input: ${(e as Error).message.split('\n')[0]}`);
    return 2;
  }
}

const invoked = process.argv[1] ? realpathSync(process.argv[1]) : '';
if (invoked === realpathSync(fileURLToPath(import.meta.url))) process.exit(guarded(process.argv.slice(2)));
