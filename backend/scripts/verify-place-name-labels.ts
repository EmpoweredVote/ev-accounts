/**
 * Does every place name a voter can read come out clean?
 *
 * Reads the real rows, runs each through the real `cleanPlaceName()` — never a copy of the
 * rule — and prints EVERY row it scanned, with its before and after. A gate that prints only
 * its hits cannot tell you which rows it failed to look at.
 *
 * Covers the three fixes made on 2026-12-03:
 *   - the `(balance)` strip in cleanPlaceName()  (Indianapolis, Milford, Butte-Silver Bow)
 *   - CC_0584, the five Census rows no rule can name (Louisville, Nashville, Athens, ...)
 *   - CC_0583, the three curated `essentials.governments` rows
 *
 * 🔴 RUN THE POSITIVE CONTROL BEFORE BELIEVING A PASS:  --tamper
 * It injects one row that must FAIL and one that must SURVIVE, asserts both are present in
 * the input, and the run should then exit 1 naming only the fabricated failure.
 *
 * Usage (from backend/):
 *   npx tsx scripts/verify-place-name-labels.ts
 *   npx tsx scripts/verify-place-name-labels.ts --tamper
 *
 * Spec: docs/superpowers/specs/2026-12-03-place-names-and-browse-banners-design.md
 */
import 'dotenv/config';
import { pool } from '../src/lib/db.js';
import { cleanPlaceName } from '../src/lib/locationSearchService.js';

const TAMPER = process.argv.includes('--tamper');

/** The three rows the RULE must resolve. They keep their Census value on purpose. */
const RULE_ROWS: Record<string, string> = {
  '1836003': 'Indianapolis',
  '0947515': 'Milford',
  '3011397': 'Butte-Silver Bow',
};

/** The five CC_0584 wrote by hand, because no rule reaches them. */
const MIGRATED_ROWS: Record<string, string> = {
  '1303440': 'Athens',
  '1304204': 'Augusta',
  '2028412': 'Greeley County',
  '2148006': 'Louisville',
  '4752006': 'Nashville',
};

/**
 * The three CC_0583 wrote, in essentials.governments — with 18097 as CC_0585 left it.
 *
 * 🔴 18097 IS DELIBERATELY "Marion County" AND NOT "Indianapolis". CC_0583 set it to
 * Indianapolis that morning; CC_0585 superseded it the same day, because while the two names
 * collided Indianapolis and Marion County were ONE search entry, so looking up the city
 * returned the whole county — Beech Grove's and Lawrence's councils included. The city is its
 * own row already (Census place 1836003, "Indianapolis city (balance)"), so the county row has
 * to read as the county for the two to separate.
 *
 * Expecting "Indianapolis" here reports the CORRECT production state as a failure, which is
 * what this file did between CC_0585 being applied and 2026-12-03. Do not "fix" a red here by
 * renaming the row back: that re-merges the two search entries. See CC_0585's header.
 *
 * `governments.city` still reads 'Indianapolis' and is asserted separately by CC_0585.
 */
const GOV_ROWS: Record<string, string> = {
  '18097': 'Marion County',
  '47037': 'Nashville',
  '1319000': 'Columbus',
};

interface Row { src: string; geo_id: string; name: string }

function unclean(cleaned: string): string | null {
  const low = cleaned.toLowerCase();
  if (low.includes('(balance)')) return 'still carries (balance)';
  if (low.endsWith(' government')) return 'still reads as a corporate entity';
  if (low.startsWith('consolidated ') || low.startsWith('metropolitan government')) {
    return 'still starts with a legal designator';
  }
  return null;
}

async function main(): Promise<void> {
  const ids = [...Object.keys(RULE_ROWS), ...Object.keys(MIGRATED_ROWS)];
  const { rows: placeRows } = await pool.query<Row>(
    `SELECT 'geofence'  AS src, geo_id, name FROM essentials.geofence_boundaries
      WHERE name LIKE '%(balance)%' OR geo_id = ANY($1)
      UNION ALL
     SELECT 'gazetteer' AS src, geo_id, name FROM essentials.gazetteer_places
      WHERE name LIKE '%(balance)%' OR geo_id = ANY($1)
      ORDER BY 1, 2`,
    [ids],
  );
  const { rows: govRows } = await pool.query<Row>(
    `SELECT 'governments' AS src, geo_id, name FROM essentials.governments
      WHERE geo_id = ANY($1) ORDER BY geo_id`,
    [Object.keys(GOV_ROWS)],
  );

  const scanned: Row[] = [...placeRows, ...govRows];

  if (TAMPER) {
    const bad: Row = { src: 'TAMPER', geo_id: '9999991', name: 'Fakeville (balance) city' };
    const good: Row = { src: 'TAMPER', geo_id: '9999992', name: 'Balance Rock' };
    scanned.push(bad, good);
    // 🔴 A TAMPER THAT DID NOT APPLY IS A CONTROL THAT PROVED NOTHING. Assert it is present.
    const present = scanned.filter((r) => r.src === 'TAMPER').length;
    if (present !== 2) throw new Error(`tamper did not apply: ${present} of 2 rows present`);
    console.log('TAMPER APPLIED: 9999991 must FAIL, 9999992 must SURVIVE\n');
  }

  const failures: string[] = [];

  console.log(`scanned ${scanned.length} rows\n`);
  console.log('src          geo_id     stored -> cleaned');
  console.log('------------------------------------------------------------------');
  for (const r of scanned) {
    const cleaned = cleanPlaceName(r.name);
    const why = unclean(cleaned);
    const flag = why ? '  <== ' + why : '';
    console.log(`${r.src.padEnd(12)} ${r.geo_id.padEnd(10)} ${JSON.stringify(r.name)} -> ${JSON.stringify(cleaned)}${flag}`);
    if (why) failures.push(`${r.src} ${r.geo_id}: ${why} (${JSON.stringify(cleaned)})`);
  }

  console.log('\nexpected values');
  console.log('------------------------------------------------------------------');
  const expect = (label: string, got: string | undefined, want: string): void => {
    const ok = got === want;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(34)} ${JSON.stringify(got)} ${ok ? '==' : '!='} ${JSON.stringify(want)}`);
    if (!ok) failures.push(`${label}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  };

  for (const [geoId, want] of Object.entries(RULE_ROWS)) {
    const row = placeRows.find((r) => r.geo_id === geoId);
    expect(`rule ${geoId} cleans to`, row && cleanPlaceName(row.name), want);
    // 🔴 THE ROW MUST STILL CARRY THE CENSUS VALUE. If a migration ever rewrites it, the
    //    strip loses its only live evidence and this file would pass for the wrong reason.
    const stored = row?.name ?? '';
    const keeps = stored.toLowerCase().includes('(balance)');
    console.log(`${keeps ? 'ok  ' : 'FAIL'} rule ${geoId} still stores (balance)  ${JSON.stringify(stored)}`);
    if (!keeps) failures.push(`rule ${geoId}: stored value no longer carries (balance) — the strip is no longer tested by real data`);
  }
  for (const [geoId, want] of Object.entries(MIGRATED_ROWS)) {
    for (const src of ['geofence', 'gazetteer']) {
      const row = placeRows.find((r) => r.geo_id === geoId && r.src === src);
      expect(`CC_0584 ${src} ${geoId}`, row && cleanPlaceName(row.name), want);
    }
  }
  for (const [geoId, want] of Object.entries(GOV_ROWS)) {
    const row = govRows.find((r) => r.geo_id === geoId);
    expect(`CC_0583 governments ${geoId}`, row && cleanPlaceName(row.name), want);
  }

  console.log('\n------------------------------------------------------------------');
  if (failures.length) {
    console.log(`FAILED — ${failures.length} problem(s) over ${scanned.length} rows scanned:`);
    for (const f of failures) console.log('  - ' + f);
    process.exitCode = 1;
  } else {
    console.log(`PASS — ${scanned.length} rows scanned, every label clean.`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
