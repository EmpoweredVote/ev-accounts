/**
 * Turn a state's chosen banners into the registry comment lines the essentials generator reads.
 *
 *     npm run banners:credits --prefix backend -- <rows.json> [--check <existing.md>]
 *
 * `rows.json` is an array of BannerRow (see creditLine.ts). It is deliberately a FILE rather
 * than a database query: this script holds no credentials and reaches no network, so it can be
 * run and re-run against a saved snapshot and give the same answer every time.
 *
 * 🔴 IT REFUSES RATHER THAN SKIPS. A row that cannot make a parseable credit line stops the
 * run and is named. The failure this guards against is the opposite — `gen-banners-json.mjs`
 * SKIPS silently, putting the asset in `uncredited` while reporting `unparsed 0` and exiting 0.
 * An asset with no credit is a licence problem, not a cosmetic one.
 *
 * ▶ Every line it prints is parsed back with `explainCreditLine` before it is printed, so the
 *   output is checked against the reading rules rather than against the function that wrote it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { creditLine, explainCreditLine, countyKey, UnshippableCredit, type BannerRow } from './creditLine';

function main(argv: string[]): number {
  const path = argv[0];
  if (!path) {
    console.error('usage: banners:credits <rows.json>');
    return 2;
  }
  let rows: BannerRow[];
  try {
    rows = JSON.parse(fs.readFileSync(path, 'utf8')) as BannerRow[];
  } catch (e) {
    console.error(`cannot read ${path}: ${(e as Error).message}`);
    return 2;
  }
  if (!Array.isArray(rows) || rows.length === 0) {
    console.error('rows.json must be a non-empty array');
    return 2;
  }

  const lines: string[] = [];
  const refused: string[] = [];
  const keys = new Set<string>();
  for (const row of rows) {
    let line: string;
    try {
      line = creditLine(row);
    } catch (e) {
      if (e instanceof UnshippableCredit) { refused.push(e.message); continue; }
      throw e;
    }
    // read it back the way the generator will
    const parsed = explainCreditLine(line);
    if (!parsed.ok) { refused.push(`${countyKey(row.countyName, row.stateUsps)}: written but unreadable — ${parsed.why}`); continue; }
    // 🔴 a duplicate key silently overwrites an earlier banner in the registry
    if (keys.has(parsed.value.key)) { refused.push(`${parsed.value.key}: duplicate key`); continue; }
    keys.add(parsed.value.key);
    lines.push(line);
  }

  for (const l of lines) console.log(l);
  console.error(`\n${lines.length} credit line(s) from ${rows.length} row(s)`);
  if (refused.length) {
    console.error(`\n${refused.length} REFUSED — these would ship with no credit at all:`);
    for (const r of refused) console.error(`  XX ${r}`);
    return 1;
  }
  return 0;
}

// Run only when this file IS the entry point; the tests import `main` instead.
// ⚠ `fileURLToPath`, never a hand-rolled `url.slice(8)` — c520efce0 retired 13 copies of that,
// because the hand-rolled one is wrong on Windows drive letters.
const isEntry = Boolean(process.argv[1])
  && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isEntry) process.exit(main(process.argv.slice(2)));

export { main };
