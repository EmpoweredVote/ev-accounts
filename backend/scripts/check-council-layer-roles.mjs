#!/usr/bin/env node
/**
 * Fail if an X boundary layer carries LOCAL district rows but nobody has said what that layer is, or if
 * the member city-council resolver names a layer in its own source instead of reading the table.
 *
 * WHY THIS EXISTS. connect.resolve_jurisdiction_at_point fills a member's "City Council" from LOCAL rows
 * and ranks every X layer first, as a city ward map (CA_0473). A layer that is not a ward map has to be
 * told apart, and four times that was done by writing its code into the function: X0062 (Indianapolis,
 * CA_0473), X-CA-SPD and X0024 (special districts, CA_0500), X-IN-TWPB (Marion township boards, CA_0509).
 * Nothing warned the author of a new layer, so each defect shipped and was found later: a water district
 * or a county commission in the member's "City Council" line. Measured 2026-12-05, three more layers were
 * doing it (data/council-layer-role-defects.json).
 *
 * CA_0525 moved that knowledge into connect.council_layer_roles (mtfcc -> council | council_below_city |
 * township_board | not_council), and the resolver reads it. This check holds the table complete.
 *
 * WHAT IS CHECKED.
 *   - Every X layer with LOCAL rows, read the way the resolver joins: through the BOUNDARY's mtfcc
 *     (geofence_boundaries.mtfcc). districts.mtfcc is NULL on some ward rows (X0006-X0012), so reading it
 *     would miss whole layers; CA_0525's first seed did exactly that.
 *   - The live resolver source: it must read connect.council_layer_roles and name no X layer code.
 *
 * 🔴 THE BACKLOG IS WRITTEN DOWN AS DEFECTS, NOT AS ACCEPTANCES, AND KEYED ON A FINGERPRINT. A defect is
 * an unclassified layer whose fix is pending. Each records its mtfcc AND a sha256 of its sorted
 * (geo_id, label) set. The gate fires on:
 *
 *   NEW        a LOCAL X layer with no row in the table and no defect entry: a new load. Classify it by
 *              INSERTing a row in a migration that measures what changes; never write its code into the
 *              function.
 *   CHANGED    a defect layer's rows changed: someone loaded more onto a known-bad layer, so look again.
 *   HARDCODED  the resolver names an X layer, or no longer reads the table.
 *
 * A defect whose layer is now classified (or no longer carries LOCAL rows) is reported as FIXED and does
 * not fail: the migration that fixes it deletes its entry in the same PR. A table row whose layer carries
 * no LOCAL rows is reported as UNUSED and does not fail (a layer can be emptied and reloaded).
 *
 * Needs a live DB, so this does NOT run on pull requests. It rides the `address-search reachability` job
 * in .github/workflows/ci.yml (master pushes and the daily schedule) and skips itself (exit 0) when
 * DATABASE_URL is absent, as forks have no secrets.
 *
 * Usage:
 *   node scripts/check-council-layer-roles.mjs
 *   node scripts/check-council-layer-roles.mjs --verbose        # print every layer and its role
 *   node scripts/check-council-layer-roles.mjs --fingerprint X0066   # print a layer's fingerprint
 *   node scripts/check-council-layer-roles.mjs --selftest       # plant tampers, watch them go red
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

export const ROLES = ['council', 'council_below_city', 'township_board', 'not_council'];

/** An X layer code written as a SQL string literal. 'X%' (a LIKE pattern) is not a layer code. */
const LAYER_LITERAL = /'X[A-Za-z0-9-]+'/g;
const TABLE_NAME = 'connect.council_layer_roles';

/** sha256 of the layer's sorted, de-duplicated (geo_id, label) pairs. */
export function layerFingerprint(rows) {
  const set = [...new Set(rows.map((r) => `${r.geo_id}\t${r.label}`))].sort();
  return createHash('sha256').update(set.join('\n')).digest('hex');
}

/** Group (mtfcc, geo_id, label) rows into Map mtfcc -> rows. */
export function groupByLayer(rows) {
  const byLayer = new Map();
  for (const r of rows) {
    if (!byLayer.has(r.mtfcc)) byLayer.set(r.mtfcc, []);
    byLayer.get(r.mtfcc).push(r);
  }
  return byLayer;
}

/**
 * Compare the layers found against the table and the written-down defects.
 * `layers` Map mtfcc -> rows; `roles` Map mtfcc -> role; `defects` [{ mtfcc, rows_sha256 }].
 */
export function compareLayers(layers, roles, defects) {
  const known = new Map(defects.map((d) => [d.mtfcc, d.rows_sha256]));
  const fresh = [];
  const changed = [];
  const badRole = [];
  for (const [mtfcc, rows] of [...layers].sort(([a], [b]) => a.localeCompare(b))) {
    if (roles.has(mtfcc)) {
      if (!ROLES.includes(roles.get(mtfcc))) badRole.push({ mtfcc, role: roles.get(mtfcc) });
      continue;
    }
    if (!known.has(mtfcc)) fresh.push({ mtfcc, rows });
    else if (known.get(mtfcc) !== layerFingerprint(rows)) changed.push({ mtfcc, rows });
  }
  const fixed = defects.filter((d) => roles.has(d.mtfcc) || !layers.has(d.mtfcc)).map((d) => d.mtfcc);
  const unused = [...roles.keys()].filter((m) => !layers.has(m)).sort();
  return { fresh, changed, badRole, fixed, unused };
}

/** What is wrong with the resolver's source, as a list of sentences (empty = fine). */
export function inspectResolverSource(src) {
  if (typeof src !== 'string' || src.length < 500) {
    return ['the resolver source could not be read (missing or too short to be the function)'];
  }
  const problems = [];
  if (!src.includes(TABLE_NAME)) problems.push(`the resolver does not read ${TABLE_NAME}`);
  const literals = [...new Set(src.match(LAYER_LITERAL) ?? [])];
  if (literals.length) {
    problems.push(
      `the resolver names X layer code(s) ${literals.join(', ')}: classify a layer with a row in ` +
        `${TABLE_NAME}, never in the function`,
    );
  }
  return problems;
}

/** 🔴 An empty read must not compare equal to a clean one. */
export function assertPopulationRead(layerCount, roleCount) {
  if (!Number.isFinite(layerCount) || layerCount <= 0 || !Number.isFinite(roleCount) || roleCount <= 0) {
    throw new Error(
      `BROKEN DETECTOR: examined ${layerCount} X layers and ${roleCount} table rows. A gate that reads ` +
        'nothing reports clean, so this is a failure rather than a pass. Check the connection and the query.',
    );
  }
}

/* ------------------------------------------------------------------ the live half ---- */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFECTS = path.join(HERE, '..', 'data', 'council-layer-role-defects.json');

const argv = process.argv.slice(2);
const VERBOSE = argv.includes('--verbose');
const SELFTEST = argv.includes('--selftest');
const FINGERPRINT = argv.includes('--fingerprint') ? argv[argv.indexOf('--fingerprint') + 1] : null;

// The resolver's own join: boundary mtfcc, district geo_id, LOCAL. Index-only on geofence_boundaries.
const LAYER_ROWS_SQL = `
  SELECT gb.mtfcc, d.geo_id, d.label
    FROM essentials.districts d
    JOIN essentials.geofence_boundaries gb ON gb.geo_id = d.geo_id
   WHERE d.district_type = 'LOCAL' AND gb.mtfcc LIKE 'X%'
`;
const ROLES_SQL = `SELECT mtfcc, role FROM connect.council_layer_roles`;
const RESOLVER_SQL = `
  SELECT prosrc FROM pg_proc
   WHERE oid = 'connect.resolve_jurisdiction_at_point(double precision,double precision)'::regprocedure
`;

export function loadDefects() {
  return JSON.parse(readFileSync(DEFECTS, 'utf8')).defects;
}

export async function detect(client) {
  if ((await client.query(`SELECT to_regclass('${TABLE_NAME}') AS t`)).rows[0].t === null) {
    throw new Error(`${TABLE_NAME} does not exist. Apply CA_0525 (it creates and seeds the table).`);
  }
  const layers = groupByLayer((await client.query(LAYER_ROWS_SQL)).rows);
  const roles = new Map((await client.query(ROLES_SQL)).rows.map((r) => [r.mtfcc, r.role]));
  const src = (await client.query(RESOLVER_SQL)).rows[0]?.prosrc;
  assertPopulationRead(layers.size, roles.size);
  return { layers, roles, src };
}

/**
 * 🔴 THE POSITIVE CONTROLS, WATCHED FAILING BEFORE THEY ARE TRUSTED. Each database tamper is planted in its
 * own transaction, asserted present, fed to the same detector, then rolled back and the rollback verified.
 * Planted rows go into essentials.districts only (no triggers there), on an existing X boundary whose layer
 * carries no LOCAL rows and no table row (a county or school-board layer), so geofence_boundaries and its
 * change-log triggers are never written.
 *
 *   1. NEW (new layer)   a LOCAL row on that boundary                          -> NEW for its layer.
 *   2. NEW (table read)  the table row of a classified layer is deleted       -> NEW for that layer, which
 *                        proves the verdict comes from the table, not from a list in this file.
 *   3. CHANGED           one LOCAL row on that boundary, fingerprinted as a stand-in defect, then a second
 *                        label on it                                            -> CHANGED, which proves the
 *                        fingerprint, not just the layer code, is what the list accepts.
 *   4. HARDCODED         the live source with a layer literal added            -> fires (source tamper);
 *   5. HARDCODED         the live source with the table name removed           -> fires (source tamper).
 *
 * `open` returns { client, begin, rollback, release }. By default each tamper gets its own pooled connection
 * and BEGIN/ROLLBACK. A harness that has applied CA_0525 inside an open transaction (to test this before the
 * migration is applied) passes one client with SAVEPOINT / ROLLBACK TO SAVEPOINT instead.
 */
export async function selftest(open, defects = loadDefects()) {
  const results = [];
  const PLANT = 'SELFTEST council layer';

  const pickBoundary = async (client) =>
    (
      await client.query(
        `SELECT gb.mtfcc, gb.geo_id, coalesce(gb.state, 'XX') AS state
           FROM essentials.geofence_boundaries gb
          WHERE gb.mtfcc LIKE 'X%' AND gb.geo_id IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM essentials.geofence_boundaries g2
                              JOIN essentials.districts d ON d.geo_id = g2.geo_id AND d.district_type = 'LOCAL'
                             WHERE g2.mtfcc = gb.mtfcc)
            AND NOT EXISTS (SELECT 1 FROM connect.council_layer_roles r WHERE r.mtfcc = gb.mtfcc)
          ORDER BY gb.mtfcc, gb.geo_id LIMIT 1`,
      )
    ).rows[0];

  const plant = async (client, b, label) => {
    const ins = await client.query(
      `INSERT INTO essentials.districts (label, district_type, state, geo_id) VALUES ($1, 'LOCAL', left($2, 2), $3) RETURNING id`,
      [`${PLANT} ${label}`, b.state.trim(), b.geo_id],
    );
    const ok = await client.query(`SELECT 1 FROM essentials.districts WHERE id = $1 AND district_type = 'LOCAL'`, [ins.rows[0]?.id]);
    if (ok.rowCount !== 1) throw new Error(`SELFTEST: the planted row on ${b.geo_id} is not visible; the tamper did not apply.`);
  };

  const view = async (client, list) => {
    const { layers, roles } = await detect(client);
    return compareLayers(layers, roles, list);
  };

  const dbTampers = [
    {
      name: 'NEW (new layer)',
      run: async (client) => {
        const b = await pickBoundary(client);
        if (!b) throw new Error('no X boundary on a layer without LOCAL rows to plant on');
        if ((await view(client, defects)).fresh.some((f) => f.mtfcc === b.mtfcc)) throw new Error(`${b.mtfcc} already fires`);
        await plant(client, b, 'District 1');
        return { target: b.mtfcc, red: (await view(client, defects)).fresh.some((f) => f.mtfcc === b.mtfcc) };
      },
    },
    {
      name: 'NEW (table read)',
      run: async (client) => {
        const victim = (
          await client.query(`SELECT mtfcc FROM connect.council_layer_roles WHERE role = 'council' ORDER BY mtfcc LIMIT 1`)
        ).rows[0]?.mtfcc;
        if (!victim) throw new Error('no classified council layer to tamper');
        if ((await view(client, defects)).fresh.some((f) => f.mtfcc === victim)) throw new Error(`${victim} already fires`);
        const del = await client.query(`DELETE FROM connect.council_layer_roles WHERE mtfcc = $1`, [victim]);
        if (del.rowCount !== 1) throw new Error('SELFTEST: the table-row delete did not apply.');
        return { target: victim, red: (await view(client, defects)).fresh.some((f) => f.mtfcc === victim) };
      },
    },
    {
      name: 'CHANGED',
      run: async (client) => {
        const b = await pickBoundary(client);
        if (!b) throw new Error('no X boundary on a layer without LOCAL rows to plant on');
        await plant(client, b, 'District 1');
        const { layers } = await detect(client);
        const standIn = [{ mtfcc: b.mtfcc, rows_sha256: layerFingerprint(layers.get(b.mtfcc)) }];
        const before = await view(client, standIn);
        if (before.fresh.some((f) => f.mtfcc === b.mtfcc)) throw new Error('SELFTEST: the stand-in defect was not accepted.');
        if (before.changed.some((f) => f.mtfcc === b.mtfcc)) throw new Error('SELFTEST: the stand-in already fires CHANGED.');
        await plant(client, b, 'District 2');
        return { target: `${b.mtfcc} (stand-in defect)`, red: (await view(client, standIn)).changed.some((f) => f.mtfcc === b.mtfcc) };
      },
    },
  ];

  for (const t of dbTampers) {
    const s = await open();
    try {
      await s.begin();
      const r = await t.run(s.client);
      results.push({ name: t.name, ...r });
      await s.rollback();
      const left = await s.client.query(`SELECT count(*) AS n FROM essentials.districts WHERE label LIKE $1`, [`${PLANT} %`]);
      if (Number(left.rows[0].n) !== 0) throw new Error('SELFTEST: the rollback did not remove the planted row(s).');
      if (t.name === 'NEW (table read)') {
        const back = await s.client.query(`SELECT count(*) AS n FROM connect.council_layer_roles WHERE mtfcc = $1`, [r.target]);
        if (Number(back.rows[0].n) !== 1) throw new Error('SELFTEST: the rollback did not restore the deleted table row.');
      }
    } finally {
      s.release();
    }
  }

  // Source tampers: the live text, changed in memory. Assert the change is present before judging it.
  const s = await open();
  let src;
  try {
    src = (await detect(s.client)).src;
  } finally {
    s.release();
  }
  if (inspectResolverSource(src).length) throw new Error('SELFTEST: the live resolver already fails; fix that first.');
  const withLiteral = src.replace("r.role IS DISTINCT FROM 'not_council'", "r.role IS DISTINCT FROM 'not_council' AND gb.mtfcc <> 'X0099'");
  const withoutTable = src.split(TABLE_NAME).join('connect.some_other_table');
  for (const [name, text, planted] of [
    ['HARDCODED (layer literal)', withLiteral, withLiteral.includes("'X0099'")],
    ['HARDCODED (table not read)', withoutTable, !withoutTable.includes(TABLE_NAME)],
  ]) {
    if (!planted) throw new Error(`SELFTEST ${name}: the tamper did not apply to the source text.`);
    results.push({ name, target: 'resolver source', red: inspectResolverSource(text).length > 0 });
  }

  console.log('SELFTEST — each tamper planted and asserted present; database tampers rolled back:\n');
  for (const r of results) console.log(`  ${r.red ? 'RED (correct)  ' : 'GREEN (BROKEN) '} ${r.name}: ${r.target}`);
  if (results.some((r) => !r.red)) {
    console.error('\nFAIL: a tamper stayed green. The gate is not watching what it claims to watch.');
    return 1;
  }
  console.log(`\nAll ${results.length} tampers went red and the rollbacks removed them.`);
  return 0;
}

/** Print the verdict for what was found; returns the exit code. */
export function report(found, defects, verbose = false) {
  const { fresh, changed, badRole, fixed, unused } = compareLayers(found.layers, found.roles, defects);
  const srcProblems = inspectResolverSource(found.src);

  console.log(
    `X layers with LOCAL rows: ${found.layers.size} examined, ${found.roles.size} classified in ${TABLE_NAME}, ` +
      `${defects.length} written down as known defects.\n`,
  );
  if (verbose) {
    for (const [m, rows] of [...found.layers].sort(([a], [b]) => a.localeCompare(b))) {
      console.log(`    ${m.padEnd(12)} ${String(rows.length).padStart(4)} rows  ${found.roles.get(m) ?? '(unclassified)'}`);
    }
    console.log('');
  }
  for (const m of fixed) {
    console.log(`  FIXED     ${m}: now classified or empty. Delete its entry from data/council-layer-role-defects.json.`);
  }
  for (const m of unused) console.log(`  UNUSED    ${m}: classified, but its boundaries carry no LOCAL rows now.`);
  for (const f of fresh) console.log(`  NEW       ${f.mtfcc}: ${f.rows.length} LOCAL row(s), e.g. ${f.rows[0].geo_id}`);
  for (const f of changed) console.log(`  CHANGED   ${f.mtfcc}: ${f.rows.length} LOCAL row(s); the defect's rows changed`);
  for (const b of badRole) console.log(`  BADROLE   ${b.mtfcc}: role '${b.role}' is not one of ${ROLES.join(', ')}`);
  for (const p of srcProblems) console.log(`  HARDCODED ${p}`);

  if (fresh.length || changed.length || badRole.length || srcProblems.length) {
    console.error(
      '\nFAIL: the member city-council resolver cannot tell what every X layer is.\n' +
        'For a NEW layer, add a row to connect.council_layer_roles in a migration that measures what\n' +
        'changes: council (a ward map), council_below_city, township_board, or not_council (a water,\n' +
        "park or county body that must never be a member's \"City Council\"). A county body usually belongs\n" +
        'on district_type COUNTY instead, like every other county commission map. Never write the layer\n' +
        'code into the function, and do not add an entry to the defects file to make this pass.',
    );
    return 1;
  }
  console.log('\nPASS');
  return 0;
}

async function main() {
  if (!process.env.DATABASE_URL) {
    console.log('check:council-layer-roles: no DATABASE_URL, skipping (forks get no secrets).');
    return 0;
  }
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    if (SELFTEST) {
      return await selftest(async () => {
        const client = await pool.connect();
        return {
          client,
          begin: () => client.query('BEGIN'),
          rollback: () => client.query('ROLLBACK'),
          release: () => client.release(),
        };
      });
    }

    const client = await pool.connect();
    let found;
    try {
      found = await detect(client);
    } finally {
      client.release();
    }

    if (FINGERPRINT) {
      const rows = found.layers.get(FINGERPRINT);
      if (!rows) throw new Error(`${FINGERPRINT} carries no LOCAL rows`);
      console.log(JSON.stringify({ mtfcc: FINGERPRINT, rows_sha256: layerFingerprint(rows), local_rows: rows.length }));
      return 0;
    }
    return report(found, loadDefects(), VERBOSE);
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
