/**
 * validate.ts — check local-inventory files against the schema, the topic list and their window.
 *
 *   npx tsx scripts/local-inventory/validate.ts --topics <abs topics.json> <abs file>...
 *
 * Exit 0 when every file passes; exit 1 naming each error; exit 2 on bad usage.
 */
import { readFileSync } from 'node:fs';
import { validateInventory } from './schema.js';

function main(argv: string[]): number {
  const i = argv.indexOf('--topics');
  if (i === -1 || !argv[i + 1]) {
    console.error('usage: validate.ts --topics <topics.json> <file>...');
    return 2;
  }
  const files = argv.filter((_, n) => n !== i && n !== i + 1);
  if (files.length === 0) {
    console.error('no inventory files given');
    return 2;
  }
  const topics: unknown = JSON.parse(readFileSync(argv[i + 1], 'utf8'));
  if (!Array.isArray(topics) || topics.length === 0 || !topics.every((t) => typeof t === 'string')) {
    console.error(`${argv[i + 1]}: expected a non-empty JSON array of topic keys`);
    return 2;
  }
  let bad = 0;
  for (const path of files) {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'));
    const r = validateInventory(data, topics as string[]);
    const n = (data as { items?: unknown[] }).items?.length ?? 0;
    if (r.ok) {
      console.log(`OK    ${path} (${n} items, ${topics.length} topic keys checked)`);
    } else {
      bad += 1;
      console.log(`FAIL  ${path}`);
      for (const e of r.errors) console.log(`      ${e}`);
    }
  }
  return bad === 0 ? 0 : 1;
}

process.exit(main(process.argv.slice(2)));
