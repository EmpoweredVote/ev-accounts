#!/usr/bin/env node
/**
 * Fail if a LOCAL district geo_id carries more than one label, unless that exact case is
 * already written down as a known defect.
 *
 * WHY THIS EXISTS. connect.resolve_jurisdiction_at_point picks a member's city council with
 *
 *     SELECT d.geo_id, d.label ... WHERE d.district_type = 'LOCAL' ... ORDER BY ..., d.geo_id LIMIT 1
 *
 * It orders by geo_id only. When one geo_id carries several LOCAL rows with different labels,
 * LIMIT 1 returns whichever row the plan reaches first, so the "City Council" line a member sees
 * on their profile can change from run to run, and it is usually wrong as well: the rows sit on
 * a whole-area boundary (a city or a township), so nothing says which district the member is in.
 * Found 2026-12-04 when the CA_0466 dry run failed on city_council_name alone, with that part of
 * the function unchanged.
 *
 * Measured 2026-12-04: 23 geo_ids, in four shapes. Each is listed with its fix in
 * data/council-label-defects.json.
 *
 *   - California cities whose council "District N" rows were also loaded against the whole city
 *     boundary (Bellflower, El Monte, Inglewood, Palmdale, West Covina also have real ward maps;
 *     Pasadena and Downey do not).
 *   - Monroe County IN townships loaded twice as whole governments ("Van Buren Township" and
 *     "Monroe County: Van Buren Township Board").
 *   - Non-council offices filed as LOCAL beside the council (Bloomington City Clerk, Ellettsville
 *     Clerk/Treasurer, Marion County small-claims constables). Mayors and trustees already sit in
 *     LOCAL_EXEC; these belong there too.
 *   - Cambridge MA, one row carrying state '25' (FIPS) and an empty 'At-Large' row.
 *
 * WHAT IS CHECKED. Every LOCAL geo_id with count(DISTINCT label) > 1. The rule is the resolver's
 * own failure condition, so it does not filter by boundary type: a ward layer with two labels
 * breaks the resolver just as a city boundary does.
 *
 * 🔴 THE BACKLOG IS WRITTEN DOWN AS DEFECTS, NOT AS ACCEPTANCES, AND KEYED ON A FINGERPRINT.
 * Each known case records its geo_id AND a sha256 of its sorted label set. So the gate fires on:
 *
 *   NEW       a geo_id not in the list carries several labels — a new load made the same mistake;
 *   CHANGED   a listed geo_id's label set changed — a "fix" that added a row instead of removing
 *             one, or a new office filed beside an old defect, is not hidden behind the old entry.
 *
 * A listed case that is now clean is reported as FIXED, and does not fail: the data migration
 * that fixes it should delete its entry in the same PR. It is not a failure because a migration
 * is applied before its PR merges, and a gate that goes red in that window names an innocent
 * author (CLAUDE.md, "a master-only gate cannot vet the merge that trips it").
 *
 * Needs a live DB, so this does NOT run on pull requests. It rides the `address-search
 * reachability` job in .github/workflows/ci.yml (master pushes and the daily schedule) and skips
 * itself (exit 0) when DATABASE_URL is absent, as forks have no secrets.
 *
 * Usage:
 *   node scripts/check-council-label-ambiguity.mjs
 *   node scripts/check-council-label-ambiguity.mjs --verbose    # print every ambiguous geo_id
 *   node scripts/check-council-label-ambiguity.mjs --selftest   # plant two tampers, watch them go red
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

/** sha256 of the sorted, de-duplicated label set. Exact strings: 'District 1' and
 *  'District 1 ' are two labels to the resolver, so they are two labels here. */
export function labelFingerprint(labels) {
  const set = [...new Set(labels)].sort();
  return createHash('sha256').update(set.join('\n')).digest('hex');
}

/**
 * Group (geo_id, label) rows and keep the geo_ids that carry more than one distinct label.
 * Returns a Map geo_id -> sorted label array.
 */
export function findAmbiguous(rows) {
  const byGeo = new Map();
  for (const { geo_id: geo, label } of rows) {
    if (!byGeo.has(geo)) byGeo.set(geo, new Set());
    byGeo.get(geo).add(label);
  }
  const ambiguous = new Map();
  for (const [geo, labels] of byGeo) {
    if (labels.size > 1) ambiguous.set(geo, [...labels].sort());
  }
  return ambiguous;
}

/**
 * Compare what was found against the written-down defects.
 * `defects` is an array of { geo_id, labels_sha256 }.
 */
export function compareToDefects(found, defects) {
  const known = new Map(defects.map((d) => [d.geo_id, d.labels_sha256]));
  const fresh = [];
  const changed = [];
  for (const [geo, labels] of [...found].sort(([a], [b]) => a.localeCompare(b))) {
    if (!known.has(geo)) {
      fresh.push({ geo_id: geo, labels });
    } else if (known.get(geo) !== labelFingerprint(labels)) {
      changed.push({ geo_id: geo, labels });
    }
  }
  const fixed = defects.filter((d) => !found.has(d.geo_id)).map((d) => d.geo_id);
  return { fresh, changed, fixed };
}

/**
 * 🔴 AN EMPTY READ MUST NOT COMPARE EQUAL TO A CLEAN ONE. A renamed column or the wrong database
 * returns no rows, and "no ambiguous geo_ids" would then mean "nothing was examined".
 */
export function assertPopulationRead(count) {
  if (!Number.isFinite(count) || count <= 0) {
    throw new Error(
      'BROKEN DETECTOR: examined 0 LOCAL geo_ids. A gate that reads nothing reports clean, so ' +
        'this is a failure rather than a pass. Check the connection and the query.',
    );
  }
}

/* ------------------------------------------------------------------ the live half ---- */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFECTS = path.join(HERE, '..', 'data', 'council-label-defects.json');

const argv = process.argv.slice(2);
const VERBOSE = argv.includes('--verbose');
const SELFTEST = argv.includes('--selftest');

const LOCAL_ROWS_SQL = `
  SELECT d.geo_id, d.label
    FROM essentials.districts d
   WHERE d.district_type = 'LOCAL' AND d.geo_id IS NOT NULL
`;

function loadDefects() {
  return JSON.parse(readFileSync(DEFECTS, 'utf8')).defects;
}

async function detect(client) {
  const rows = (await client.query(LOCAL_ROWS_SQL)).rows;
  const population = new Set(rows.map((r) => r.geo_id)).size;
  assertPopulationRead(population);
  return { ambiguous: findAmbiguous(rows), population };
}

/**
 * 🔴 THE POSITIVE CONTROL, WATCHED FAILING BEFORE IT IS TRUSTED. Each tamper is planted in a
 * transaction, asserted present, fed to the same detector, then rolled back and the rollback
 * verified. One tamper per transaction, one property per tamper:
 *
 *   1. NEW      a clean single-label geo_id gets a second label  -> must report it as NEW.
 *   2. CHANGED  a listed defect gets one more label              -> must report it as CHANGED,
 *               which proves the fingerprint, not just the geo_id, is what the list accepts.
 *               With the list empty (CA_0509 fixed the last entry) there is no listed defect to
 *               tamper, so the control makes one inside its transaction: a clean geo_id gets a first
 *               extra label, that label set becomes a one-entry stand-in list, then the second extra
 *               label must fire CHANGED against it.
 */
async function selftest(pool) {
  const defects = loadDefects();
  const results = [];

  const cleanVictim = async (client) =>
    (
      await client.query(
        `SELECT geo_id, min(state) AS state FROM essentials.districts
          WHERE district_type = 'LOCAL' AND geo_id IS NOT NULL AND NOT (geo_id = ANY($1))
          GROUP BY geo_id HAVING count(DISTINCT label) = 1
          ORDER BY geo_id LIMIT 1`,
        [defects.map((d) => d.geo_id)],
      )
    ).rows[0];

  const tampers = [
    {
      name: 'NEW',
      pickVictim: cleanVictim,
      fired: (cmp, geo) => cmp.fresh.some((f) => f.geo_id === geo),
    },
    {
      name: 'CHANGED',
      pickVictim: async (client) =>
        defects.length === 0
          ? cleanVictim(client)
          : (
              await client.query(
                `SELECT geo_id, min(state) AS state FROM essentials.districts
                  WHERE district_type = 'LOCAL' AND geo_id = $1 GROUP BY geo_id`,
                [defects[0].geo_id],
              )
            ).rows[0],
      // The list this tamper is judged against. Empty file: plant a first extra label and write the
      // resulting label set down as a stand-in defect, so the second label is a CHANGE, not NEW.
      listFor: async (client, victim) => {
        if (defects.length > 0) return defects;
        await client.query(
          `INSERT INTO essentials.districts (label, district_type, state, geo_id)
           VALUES ('SELFTEST first label', 'LOCAL', $2, $1)`,
          [victim.geo_id, victim.state],
        );
        const labels = (await detect(client)).ambiguous.get(victim.geo_id);
        if (!labels) throw new Error('SELFTEST CHANGED: the stand-in defect did not register as ambiguous.');
        return [{ geo_id: victim.geo_id, labels_sha256: labelFingerprint(labels) }];
      },
      fired: (cmp, geo) => cmp.changed.some((f) => f.geo_id === geo),
    },
  ];

  for (const t of tampers) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const victim = await t.pickVictim(client);
      if (!victim) throw new Error(`SELFTEST ${t.name}: no victim geo_id found.`);

      const list = t.listFor ? await t.listFor(client, victim) : defects;
      const before = compareToDefects((await detect(client)).ambiguous, list);
      if (t.fired(before, victim.geo_id)) {
        throw new Error(`SELFTEST ${t.name}: ${victim.geo_id} already fires, so this tamper would prove nothing.`);
      }

      const planted = (
        await client.query(
          `INSERT INTO essentials.districts (label, district_type, state, geo_id)
           VALUES ('SELFTEST second label', 'LOCAL', $2, $1) RETURNING id`,
          [victim.geo_id, victim.state],
        )
      ).rows[0];
      const present = await client.query('SELECT 1 FROM essentials.districts WHERE id = $1', [planted?.id]);
      if (present.rowCount !== 1) throw new Error(`SELFTEST ${t.name}: the tamper did not apply.`);

      const after = compareToDefects((await detect(client)).ambiguous, list);
      results.push({ name: t.name, geo: victim.geo_id, red: t.fired(after, victim.geo_id), standIn: list !== defects });

      await client.query('ROLLBACK');
      const survivor = await client.query(
        `SELECT 1 FROM essentials.districts WHERE id = $1 OR (geo_id = $2 AND label LIKE 'SELFTEST %')`,
        [planted.id, victim.geo_id],
      );
      if (survivor.rowCount !== 0) throw new Error('SELFTEST: ROLLBACK did not remove the planted row(s).');
    } finally {
      client.release();
    }
  }

  console.log('SELFTEST — each tamper planted, asserted present, then rolled back:\n');
  for (const r of results) {
    console.log(
      `  ${r.red ? 'RED (correct)  ' : 'GREEN (BROKEN) '} ${r.name}: second label planted on geo_id ${r.geo}` +
        (r.standIn ? ' (against a stand-in defect: the list is empty)' : ''),
    );
  }
  if (results.some((r) => !r.red)) {
    console.error('\nFAIL: a tamper stayed green. The gate is not watching what it claims to watch.');
    return 1;
  }
  console.log('\nBoth tampers went red and the rollback removed them.');
  return 0;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log('check:council-labels: no DATABASE_URL, skipping (forks get no secrets).');
    return 0;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    if (SELFTEST) return await selftest(pool);

    const client = await pool.connect();
    let found;
    try {
      found = await detect(client);
    } finally {
      client.release();
    }
    const defects = loadDefects();
    const { fresh, changed, fixed } = compareToDefects(found.ambiguous, defects);

    console.log(
      `LOCAL geo_ids: ${found.population} examined, ${found.ambiguous.size} carry several labels, ` +
        `${defects.length} written down as known defects.\n`,
    );
    if (VERBOSE) {
      for (const [geo, labels] of found.ambiguous) console.log(`    ${geo}: ${labels.join(' | ')}`);
      console.log('');
    }
    for (const geo of fixed) {
      console.log(`  FIXED ${geo}: now carries one label. Delete its entry from data/council-label-defects.json.`);
    }
    for (const f of fresh) console.log(`  NEW     ${f.geo_id}: ${f.labels.join(' | ')}`);
    for (const f of changed) console.log(`  CHANGED ${f.geo_id}: ${f.labels.join(' | ')}`);

    if (fresh.length || changed.length) {
      console.error(
        '\nFAIL: a LOCAL geo_id carries several labels that are not written down as a known defect.\n' +
          'The member city-council resolver picks one of them at random. Fix the load: give each\n' +
          'council district its own geo_id, file non-council offices as LOCAL_EXEC, and remove\n' +
          'duplicate rows. Do not add an entry to the defects file to make this pass.',
      );
      return 1;
    }
    console.log('\nPASS');
    return 0;
  } finally {
    await pool.end();
  }
}

const invokedDirectly =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  main()
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
