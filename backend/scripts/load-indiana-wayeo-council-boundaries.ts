#!/usr/bin/env -S npx tsx
/**
 * load-indiana-wayeo-council-boundaries.ts
 *
 * Loads county council district boundaries for eight Indiana counties from the Indiana GIO statewide
 * county-council layer (the one behind the Secretary of State "Who Are Your Elected Officials" lookup,
 * WAYEO — the same layer load-lake-county-council-boundaries.ts took Lake's seven from, X0051):
 *
 *   essentials.geofence_boundaries   mtfcc='X0062', state='in', one row per seat that EXISTS today
 *
 * Writes ONLY to essentials.geofence_boundaries. The follow-up migration (CA_0217) points the districts at
 * these boundaries and refuses to run if they are absent.
 *
 * STATEWIDE (2026-11-28) — EVERY COUNTY IN THE LAYER, NOT ONLY THE SEATS THAT EXIST
 * -------------------------------------------------------------------------------
 *   The Indiana county deep dive loads the map BEFORE the seats, so this loader now takes every county the
 *   layer holds (92, keyed '<fips3>-District N', fips3 = the county's FIPS code) except the three it must not:
 *     Monroe, Allen  — GATE 6's controls; their districts come from the counties' own maps (X0001, X0049).
 *     Lake           — already loaded from this same layer as X0051 by load-lake-county-council-boundaries.ts.
 *   A boundary with no district row is harmless: address search reaches a person through a district, so it
 *   shows nothing until a seeding migration puts that county's council districts on these geo_ids.
 *   The geo_id form is unchanged: <state fips><county fips><5-digit seat>, '1800100001' .. '1818300004'.
 *
 *   EXPECTED DISTRICTS are NOT read from the layer (a count derived from the data under test moves with the
 *   defect). Under Indiana Code 36-2-3 a county council has seven members, four elected from single-member
 *   districts and three at large; Indianapolis-Marion's City-County Council has 25 districts (General
 *   Ordinance 18, 2022). St. Joseph County is the exception the layer shows, with 9 districts. ⚠ That 9 is
 *   NOT yet confirmed against the county's own council page — confirm it before seeding St. Joseph's seats.
 *   Any county whose feature count differs from its expected number is set aside and reported, not loaded.
 *
 *   ONE BAD COUNTY NO LONGER STOPS THE RUN. GATES 1-5 now REJECT a new county (reported with its reason, and
 *   not written) instead of exiting. Two things stay fatal, because they speak for the whole layer rather than
 *   one county: a failure in the eight counties loaded before 2026-11-28 (a layer that changed under seats we
 *   already serve), and any GATE 6 / 6b control. The run prints a per-county verdict table either way.
 *   The cross-check GATE 1b compares the layer's county name with the name on production's G4020 polygon
 *   for that FIPS code, so a mis-keyed county cannot be tiled against its neighbour's outline.
 *
 * WHY (measured 2026-09-24)
 * -------------------------
 *   15 council seats have a district with NO geofence, so no address reaches them (reachability
 *   baseline UNREACHABLE in|COUNTY 15): Greene 1-4, Lawrence 1-4, Jackson 1, Morgan 4, and five
 *   Indianapolis City-County Council seats (8, 12, 13, 14, 18).
 *   12 more district seats — Brown, Martin and Owen Districts 1-4 — sit on the WHOLE-COUNTY district
 *   (geo_id = the county FIPS), so every resident is shown all four district members.
 *
 * WHY ONE X-CODE FOR EIGHT COUNTIES
 * ---------------------------------
 *   There is no central X-code registry; each loader takes the next free code (X0061 was the highest
 *   in production and on every remote ref, 2026-09-24). This loader reads ONE layer, so it takes ONE
 *   code: X0062 = "Indiana county council districts, statewide WAYEO layer". geo_ids stay unique per
 *   seat, so (geo_id, mtfcc) cannot collide across counties.
 *
 * GEO_IDS
 * -------
 *   (2026-09-24, second run for CA_0232: Jackson 2-4 and Morgan 1-3 added — the seats CA_0232 creates. Jackson's
 *   numbering was checked against the county council page's own precinct list per district: exact.)
 *   The eleven Greene / Lawrence / Jackson / Morgan and five Indianapolis districts already carry a
 *   geo_id of the legacy Indiana form <state fips><county fips><5-digit seat> ('1805500001'), the form
 *   Monroe's council districts use ('1810500001', loaded from the county's own layer). This loader keeps
 *   those. Brown / Martin / Owen get new ids in the same form ('1801300001'); their district rows are
 *   repointed by CA_0217.
 *
 * GATES — the Lake loader's, generalised
 * --------------------------------------
 *   1  statewide feature count ~398 (a layer that changed size may be a different map); per county the
 *      expected number of districts (4; Marion 25), keyed '<fips3>-District N', one polygon each
 *   2  valid multipolygons
 *   3  no district overlaps another in the same county
 *   4  CLOSURE: the county's districts tile the county's own G4020 polygon (uncovered / outside tiny)
 *   5  VINTAGE: every precinct of the county in the Indiana GIO Voting_District_Boundaries_2024 layer
 *      sits wholly (>= 99%) inside exactly one district, and the precincts use every district.
 *      Indiana county council districts follow precinct lines; a stale map splits precincts of its own
 *      era (this is what caught Gary's 2014 layer in IN-9).
 *      🔴 WHY 2024 AND NOT 2026. The seats this loads are held by members elected in 2022 (district
 *      seats, terms 2022-2026 — e.g. browncounty-in.gov/182 lists Districts 1-4 "Jan 1, 2022 - Dec 31,
 *      2026") and, for Indianapolis, in 2023 under General Ordinance 18, 2022 (adopted 2022-05-02,
 *      indy.gov "Council District Map"). The geography they REPRESENT is the 2022 map, and 2024 is the
 *      latest precinct vintage of that era. Measured 2026-09-24: Brown County merged 11 precincts into 10
 *      for 2026 and the new JACKSON 2 lies 65% / 35% across Districts 1 and 2, while all 11 of its 2023 AND
 *      2024 precincts nest perfectly in this layer — so the 2026 precincts either split a council line or
 *      come with a new council map for the 2026 election. Either way that is the NEXT term's geography.
 *      The 2026 nesting is therefore REPORTED per county, not gated: a split there is a flag for whoever
 *      seeds the 2026 races, not a reason to withhold the current map from today's residents.
 *      SLIVER allowance: a precinct also nests if >= 95% of it is in one district and the rest totals
 *      <= 0.03 sq mi. Marion's 6 of 621 need it (strips 0.006-0.022 sq mi, 13-27 m wide) and need it
 *      identically against Indianapolis's own council layer (6b) — precinct-layer digitisation, not map.
 *   6  CONTROLS — the same layer, for two counties whose districts we ALREADY hold from an independent
 *      county source, must agree with them: Monroe (county election-map layer, 2022) and Allen (county
 *      Election Board). Per district, the symmetric difference must be under 1% of its area. If the
 *      state layer drifted from the counties' own maps, this is where it shows. Measured 2026-09-24:
 *      Monroe 0.000% in all four, Allen <= 0.005%.
 *   6b Marion's 25 against gis.indy.gov's own City Council layer (MapIndy sde_Voting/21, General
 *      Ordinance 18, 2022): 0.000% in all 25 — the state layer IS the city's.
 *   Detached fragments under 0.5 sq mi are REPORTED (not gated): a real unincorporated pocket and a
 *   digitising artefact look the same to a threshold.
 *
 * Usage (DATABASE_URL from backend/.env, or in the environment):
 *   npx tsx scripts/load-indiana-wayeo-council-boundaries.ts --dry-run      (from backend/; prints a per-county VERDICT)
 *   npx tsx scripts/load-indiana-wayeo-council-boundaries.ts
 */
import 'dotenv/config';
import { Pool } from 'pg';

const WAYEO =
  'https://services6.arcgis.com/3BIBAkkTYicFwv1e/arcgis/rest/services/WAYEO_WebMap_WFL1/FeatureServer/8';
/** GATE 5 runs against the 2024 precincts (hard) and REPORTS against the 2026 precincts. See the header. */
interface PrecinctLayer { vintage: string; url: string; field: string; order: string }
const PRECINCTS_2024: PrecinctLayer = { vintage: '2024', field: 'p24', order: 'fid',
  url: 'https://gisdata.in.gov/server/rest/services/Hosted/Voting_District_Boundaries_2024/FeatureServer/1' };
const PRECINCTS_2026: PrecinctLayer = { vintage: '2026', field: 'p26', order: 'objectid',
  url: 'https://gisdata.in.gov/server/rest/services/Hosted/Voting_District_Boundaries_2026/FeatureServer/0' };

const MTFCC = 'X0062';
/** state = 'in', not FIPS '18' — the private-MTFCC convention (X0048..X0051 are 'in'). */
const STATE_CODE = 'in';
const SOURCE =
  'wayeo-WAYEO_WebMap_WFL1-layer8-County_Council_Districts-2026-09-24 (layer lastEditDate 2025-03-18); ' +
  'the Indiana GIO statewide county-council layer behind the Secretary of State "Who Are Your Elected ' +
  'Officials" lookup (same layer as X0051 Lake); vintage-gated by nesting every Indiana GIO ' +
  'Voting_District_Boundaries_2024 precinct of the county in one district (2022-map terms); controls ' +
  'Monroe (county election-map layer 2022) 0.000%, Allen (county Election Board) <=0.005%, Marion vs ' +
  'gis.indy.gov City Council (General Ordinance 18, 2022) 0.000%';

interface Target {
  legacy?: boolean;          // loaded before 2026-11-28: a gate failure here is fatal, not a rejection
  county: string;            // WAYEO `County` value
  fips3: string;             // WAYEO councildistrictid prefix and precinct-layer `county`
  countyGeoId: string;       // G4020 geo_id in production
  expected: number;          // districts in the layer for this county
  load: Record<string, string>; // district number -> geo_id to insert (only seats that exist)
  body: string;              // for the boundary name
  ocd: string;               // ocd county slug
}

const range = (fips5: string, ns: number[]) =>
  Object.fromEntries(ns.map((n) => [String(n), `${fips5}${String(n).padStart(5, '0')}`]));

const LEGACY_TARGETS: Target[] = [
  { county: 'Greene',   fips3: '055', countyGeoId: '18055', expected: 4,  load: range('18055', [1, 2, 3, 4]), body: 'Greene County Council',   ocd: 'greene' },
  { county: 'Lawrence', fips3: '093', countyGeoId: '18093', expected: 4,  load: range('18093', [1, 2, 3, 4]), body: 'Lawrence County Council', ocd: 'lawrence' },
  { county: 'Jackson',  fips3: '071', countyGeoId: '18071', expected: 4,  load: range('18071', [1, 2, 3, 4]), body: 'Jackson County Council',  ocd: 'jackson' },
  { county: 'Morgan',   fips3: '109', countyGeoId: '18109', expected: 4,  load: range('18109', [1, 2, 3, 4]), body: 'Morgan County Council',   ocd: 'morgan' },
  { county: 'Brown',    fips3: '013', countyGeoId: '18013', expected: 4,  load: range('18013', [1, 2, 3, 4]), body: 'Brown County Council',    ocd: 'brown' },
  { county: 'Martin',   fips3: '101', countyGeoId: '18101', expected: 4,  load: range('18101', [1, 2, 3, 4]), body: 'Martin County Council',   ocd: 'martin' },
  { county: 'Owen',     fips3: '119', countyGeoId: '18119', expected: 4,  load: range('18119', [1, 2, 3, 4]), body: 'Owen County Council',     ocd: 'owen' },
  // 🔴 MARION LOADS ALL 25 SINCE 2026-09-30, and the reason is the rule this whole file exists for.
  // It used to read `[8, 12, 13, 14, 18]` — the five seats that existed on 2026-09-24, when a seat with no
  // geofence was the thing being fixed. CC_0185 then consolidated Indianapolis and Marion County and seated
  // the other TWENTY councillors, and nothing re-ran this loader. The result was 20 seated officials whom no
  // address could reach, which `check:reachability` caught on master (UNREACHABLE in|COUNTY 7 -> 27) while
  // every PR stayed green, because that job does not run on PRs.
  // ▶ THE LESSON: "only seats that exist" is a snapshot, and a seat list frozen in a loader goes stale the
  //   moment a wave seats someone. The layer always held all 25 — GATE 1 expects 25 and GATE 6b has always
  //   compared all 25 against Indianapolis's own City Council layer at 0.000%. Only the write list was short.
  { county: 'Marion',   fips3: '097', countyGeoId: '18097', expected: 25, load: range('18097', Array.from({ length: 25 }, (_, i) => i + 1)), body: 'Indianapolis City-County Council', ocd: 'marion' },
].map((t) => ({ ...t, legacy: true }));

/** Counties in the layer this loader must not write. See the header, STATEWIDE. */
const EXCLUDED = new Set(['Monroe', 'Allen', 'Lake']);
/** Districts per council where it is not four. See the header — NOT read from the layer. */
const EXPECTED_OVERRIDES: Record<string, number> = { 'St. Joseph': 9, Marion: 25 };
/** WAYEO spells three counties differently from TIGER's G4020 names; GATE 1b compares the normalised forms. */
const normName = (s: string) => s.toLowerCase().replace(/ county$/, '').replace(/[^a-z]/g, '');
/** OCD county slugs: lower case, spaces to '_', the period kept ('st._joseph'); DeKalb/LaGrange/LaPorte run together. */
/** The county's own spelling (and TIGER's) where WAYEO's differs, for the boundary name. */
const DISPLAY_NAME: Record<string, string> = { 'De Kalb': 'DeKalb', Lagrange: 'LaGrange' };
const ocdSlug = (county: string) => county.toLowerCase().replace(/^de kalb$/, 'dekalb').replace(/ /g, '_');

class GateError extends Error {}

/** Every county the layer holds, keyed by the fips3 prefix of its councildistrictid — the statewide target list. */
async function statewideTargets(): Promise<Target[]> {
  const j = await fetchJson(`${WAYEO}/query?where=1%3D1&outFields=OBJECTID,County,councildistrictid&returnGeometry=false&f=json`,
                            'statewide county list');
  if (j.exceededTransferLimit) fail('GATE 1: the statewide county list was truncated.');
  const fipsByCounty = new Map<string, Set<string>>();
  const blank: number[] = [];
  for (const f of j.features ?? []) {
    const a = f.attributes ?? {};
    if (!a.County || !a.councildistrictid) { blank.push(a.OBJECTID); continue; }
    const m = /^(\d{3})-District \d+$/.exec(String(a.councildistrictid));
    if (!m) fail(`GATE 1: ${a.County} carries councildistrictid ${JSON.stringify(a.councildistrictid)}.`);
    if (!fipsByCounty.has(a.County)) fipsByCounty.set(a.County, new Set());
    fipsByCounty.get(a.County)!.add(m[1]);
  }
  if (blank.length) console.log(`  · ${blank.length} feature(s) with no County or district id, ignored: OBJECTID ${blank.join(', ')}`);
  const legacy = new Set(LEGACY_TARGETS.map((t) => t.county));
  const out: Target[] = [...LEGACY_TARGETS];
  for (const [county, prefixes] of [...fipsByCounty].sort()) {
    if (legacy.has(county) || EXCLUDED.has(county)) continue;
    if (prefixes.size !== 1) fail(`GATE 1: ${county} carries ${prefixes.size} FIPS prefixes: ${[...prefixes].join(', ')}.`);
    const fips3 = [...prefixes][0];
    const expected = EXPECTED_OVERRIDES[county] ?? 4;
    out.push({ county, fips3, countyGeoId: `18${fips3}`, expected,
               load: range(`18${fips3}`, Array.from({ length: expected }, (_, i) => i + 1)),
               body: `${DISPLAY_NAME[county] ?? county} County Council`, ocd: ocdSlug(county) });
  }
  return out;
}

/** GATE 6 — counties whose districts we already hold from an independent county source. */
interface Control { county: string; fips3: string; countyGeoId: string; expected: number; mtfcc: string; geoId: (n: string) => string; }
const CONTROLS: Control[] = [
  { county: 'Monroe', fips3: '105', countyGeoId: '18105', expected: 4, mtfcc: 'X0001', geoId: (n) => `18105${n.padStart(5, '0')}` },
  { county: 'Allen',  fips3: '003', countyGeoId: '18003', expected: 4, mtfcc: 'X0049', geoId: (n) => `allen-county-in-council-district-${n}` },
];

const EXPECTED_STATEWIDE_FEATURES = 398;
const STATEWIDE_TOLERANCE = 40;
const MAX_PAIR_OVERLAP_SQ_MI = 0.001;
const MAX_UNCOVERED_SQ_MI = 1.0;
const MAX_OUTSIDE_SQ_MI = 1.0;
const INSIDE_FRACTION = 0.99;
const OUTSIDE_FRACTION = 0.01;
const SLIVER_MIN_TOP_FRACTION = 0.95;
const SLIVER_MAX_REST_SQ_MI = 0.03;
/** GATE 6b — Indianapolis's own City-County Council layer (MapIndy sde_Voting, "City Council", 25). */
const INDY_COUNCIL = 'https://gis.indy.gov/server/rest/services/sde_Voting/sde_Voting/MapServer/21';
const CONTROL_MAX_SYMDIFF_PCT = 1.0;
const FRAGMENT_MAX_SQ_MI = 0.5;
const SQM_PER_SQMI = 2589988.110336;
const DRY_RUN = process.argv.includes('--dry-run');

interface Feature { properties?: Record<string, unknown> | null; geometry?: unknown }

function fail(msg: string): never { console.error(`\n❌ ${msg}`); process.exit(1); }

async function fetchJson(url: string, label: string): Promise<any> {
  // gisdata.in.gov returned intermittent HTTP 500s (and 500 error payloads) on 2026-09-24; retry server errors
  // only, a few times with a growing wait. A 4xx, a non-JSON body or a persistent 5xx still fails the run.
  for (let attempt = 1; ; attempt++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'EmpoweredVote-civic-data/1.0', 'Accept-Encoding': 'gzip' } });
    const text = await r.text();
    let j: any = null;
    try { j = JSON.parse(text); } catch { /* handled below */ }
    const serverError = r.status >= 500 || (j && j.error && Number(j.error.code) >= 500);
    if (serverError && attempt < 7) {
      console.log(`    (${label}: server error, retry ${attempt}/6)`);
      await new Promise((res) => setTimeout(res, 5000 * attempt));
      continue;
    }
    // A clean HTTP 200 can carry a truncated or WAF-substituted body. Only a full decode catches it.
    if (!r.ok) fail(`${label}: HTTP ${r.status}`);
    if (j === null) fail(`${label}: HTTP ${r.status} but the body is not JSON (${text.length} bytes).`);
    if (j.error) fail(`${label}: service returned an error payload: ${JSON.stringify(j.error)}`);
    return j;
  }
}

async function fetchCountyDistricts(county: string, fips3: string, expected: number): Promise<Map<string, Feature>> {
  const url = `${WAYEO}/query?where=${encodeURIComponent(`County='${county}'`)}` +
    `&outFields=County,CountyCouncil,councildistrictid&returnGeometry=true&outSR=4326&f=geojson`;
  const j = await fetchJson(url, `WAYEO County='${county}'`);
  const feats: Feature[] = Array.isArray(j.features) ? j.features : [];
  const gate = (msg: string): never => { throw new GateError(msg); };
  if (feats.length !== expected) gate(`GATE 1: County='${county}' returned ${feats.length} features, expected ${expected}.`);
  const byDistrict = new Map<string, Feature>();
  for (const f of feats) {
    const id = String(f.properties?.councildistrictid ?? '').trim();
    const m = new RegExp(`^${fips3}-District (\\d+)$`).exec(id);
    if (!m) gate(`GATE 1: ${county} carries councildistrictid ${JSON.stringify(id)}, expected "${fips3}-District N".`);
    if (!f.geometry) gate(`GATE 1: ${county} ${id} carries no geometry.`);
    if (byDistrict.has(m![1])) gate(`GATE 1: ${county} district ${m![1]} appears twice.`);
    byDistrict.set(m![1], f);
  }
  for (let n = 1; n <= expected; n++) if (!byDistrict.has(String(n))) gate(`GATE 1: ${county} district ${n} is missing.`);
  return byDistrict;
}

async function fetchCountyPrecincts(layer: PrecinctLayer, fips3: string): Promise<Feature[]> {
  // ONE request per county, no paging: every county here has < 1000 precincts (Marion 621). 2026-09-24 the
  // server began returning HTTP 500 for any query carrying orderByFields (which paging needs), so the loader
  // refuses a truncated page and checks the count instead of paging.
  const url = `${layer.url}/query?where=${encodeURIComponent(`county='${fips3}'`)}` +
    `&outFields=${layer.field},county&returnGeometry=true&outSR=4326&f=geojson&resultRecordCount=2000`;
  const j = await fetchJson(url, `precincts ${layer.vintage} county='${fips3}'`);
  const out: Feature[] = Array.isArray(j.features) ? j.features : [];
  if (j.properties?.exceededTransferLimit || j.exceededTransferLimit) {
    throw new GateError(`GATE 5: the ${layer.vintage} precinct query for county '${fips3}' was truncated (${out.length} features).`);
  }
  const counted = await fetchJson(`${layer.url}/query?where=${encodeURIComponent(`county='${fips3}'`)}&returnCountOnly=true&f=json`,
                                  `precinct count ${layer.vintage} county='${fips3}'`);
  if (Number(counted.count) !== out.length) {
    throw new GateError(`GATE 5: county '${fips3}' ${layer.vintage}: ${out.length} precincts returned, ${counted.count} counted.`);
  }
  if (out.length === 0) throw new GateError(`GATE 5: the ${layer.vintage} precinct layer returned no precincts for county '${fips3}'.`);
  return out;
}

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  const q = async (sql: string, params: unknown[] = []) => (await client.query(sql, params)).rows;

  console.log(`Indiana WAYEO county council districts -> ${MTFCC}${DRY_RUN ? '  (DRY RUN)' : ''}`);

  console.log('\nGATE 1 — statewide layer size');
  const total = Number((await fetchJson(`${WAYEO}/query?where=1%3D1&returnCountOnly=true&f=json`, 'statewide count')).count);
  if (Math.abs(total - EXPECTED_STATEWIDE_FEATURES) > STATEWIDE_TOLERANCE) {
    fail(`GATE 1: the statewide layer holds ${total} features, expected ~${EXPECTED_STATEWIDE_FEATURES}.`);
  }
  console.log(`  ✓ ${total} features statewide`);
  const TARGETS = await statewideTargets();
  const nLegacy = TARGETS.filter((t) => t.legacy).length;
  console.log(`  ✓ ${TARGETS.length} target counties (${nLegacy} loaded before 2026-11-28, ${TARGETS.length - nLegacy} new); ` +
              `${CONTROLS.length} controls; excluded ${[...EXCLUDED].join(', ')}`);

  const all = [...TARGETS.map((t) => ({ ...t, control: false as const })), ...CONTROLS.map((c) => ({ ...c, control: true as const }))];
  const byCounty = new Map<string, { control: boolean; legacy?: boolean }>(all.map((c) => [c.county, c]));
  /** A new county that fails a gate is set aside; a legacy county or a control failing is fatal. */
  const rejected = new Map<string, string>();
  const reject = (county: string, msg: string) => {
    const c = byCounty.get(county);
    if (!c || c.control || c.legacy) fail(msg);
    if (!rejected.has(county)) rejected.set(county, msg);
    console.log(`  ✗ ${msg}\n      -> ${county} set aside, not written`);
  };
  const live = () => all.filter((c) => !rejected.has(c.county));

  console.log('\nGATE 1b — every county the layer names is the county production holds under that FIPS code (G4020)');
  const g4020 = new Map<string, string>(
    (await q(`SELECT geo_id, name FROM essentials.geofence_boundaries WHERE mtfcc = 'G4020' AND geo_id = ANY($1)`,
             [all.map((c) => c.countyGeoId)])).map((r: any) => [String(r.geo_id), String(r.name)]));
  let named = 0;
  for (const c of all) {
    const name = g4020.get(c.countyGeoId);
    if (!name) reject(c.county, `GATE 1b: county polygon ${c.countyGeoId}/G4020 is not in production.`);
    else if (normName(name) !== normName(c.county)) reject(c.county, `GATE 1b: WAYEO '${c.county}' is keyed ${c.fips3}, but ${c.countyGeoId}/G4020 is '${name}'.`);
    else named++;
  }
  console.log(`  ✓ ${named} of ${all.length} agree`);

  await q(`CREATE TEMP TABLE w_dist (county text, district text, geom geometry) ON COMMIT PRESERVE ROWS`);
  await q(`CREATE TEMP TABLE w_prec (vintage text, county text, label text, geom geometry) ON COMMIT PRESERVE ROWS`);
  await q(`CREATE INDEX ON w_dist USING gist (geom)`);
  await q(`CREATE INDEX ON w_prec USING gist (geom)`);
  await q(`CREATE INDEX ON w_prec (vintage, county)`);
  const geomSql = `ST_Multi(ST_CollectionExtract(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($GJ), 4326)), 3))`;
  const insertDistrict = async (county: string, key: string, f: Feature) =>
    q(`INSERT INTO w_dist VALUES ($1, $2, ${geomSql.replace('$GJ', '$3')})`, [county, key, JSON.stringify(f.geometry)]);
  // One statement per county and vintage: ~10,000 precincts statewide, so a round trip each would dominate the run.
  const insertPrecincts = async (vintage: string, county: string, rows: { label: string; g: unknown }[]) =>
    q(`INSERT INTO w_prec SELECT $1, $2, x->>'label', ${geomSql.replace('$GJ', "(x->'g')::text")}
         FROM jsonb_array_elements($3::jsonb) x`, [vintage, county, JSON.stringify(rows)]);

  console.log("\nGATE 1 / 5 inputs — each county's districts and its 2024 and 2026 precincts");
  for (const c of live()) {
    try {
      const byDistrict = await fetchCountyDistricts(c.county, c.fips3, c.expected);
      for (const [n, f] of byDistrict) await insertDistrict(c.county, n, f);
      const counts: string[] = [];
      for (const layer of [PRECINCTS_2024, PRECINCTS_2026]) {
        const precincts = await fetchCountyPrecincts(layer, c.fips3);
        const rows = precincts.map((f) => {
          const label = String(f.properties?.[layer.field] ?? '').trim();
          if (!label) throw new GateError(`GATE 5: a ${c.county} ${layer.vintage} precinct carries no ${layer.field} label.`);
          if (!f.geometry) throw new GateError(`GATE 5: ${c.county} ${layer.vintage} precinct ${label} carries no geometry.`);
          return { label, g: f.geometry };
        });
        await insertPrecincts(layer.vintage, c.county, rows);
        counts.push(`${precincts.length} precincts ${layer.vintage}`);
      }
      console.log(`  ✓ ${c.county.padEnd(12)} ${c.expected} districts keyed ${c.fips3}-District 1..${c.expected}; ${counts.join(', ')}${c.control ? '  (control)' : ''}`);
    } catch (e) {
      if (!(e instanceof GateError)) throw e;
      reject(c.county, e.message);
    }
  }

  console.log('\nGATE 2 — valid multipolygons');
  const bad = await q(`SELECT county, district, ST_GeometryType(geom) t, ST_IsValid(geom) v FROM w_dist
                       WHERE ST_GeometryType(geom) <> 'ST_MultiPolygon' OR NOT ST_IsValid(geom) OR ST_IsEmpty(geom)`);
  for (const b of bad as any[]) reject(b.county, `GATE 2: ${b.county} D${b.district} ${b.t} valid=${b.v}`);
  console.log(`  ${bad.length ? '✗' : '✓'} ${bad.length} invalid district geometries`);

  console.log('\nGATE 3 — no overlaps within a county');
  const laps = await q(`SELECT a.county, a.district a, b.district b, ST_Area(ST_Intersection(a.geom, b.geom)::geography)/$1 sq_mi
                        FROM w_dist a JOIN w_dist b ON a.county = b.county AND a.district < b.district
                        WHERE ST_Intersects(a.geom, b.geom) AND ST_Area(ST_Intersection(a.geom, b.geom)::geography)/$1 > $2`,
                       [SQM_PER_SQMI, MAX_PAIR_OVERLAP_SQ_MI]);
  for (const l of laps as any[]) reject(l.county, `GATE 3: ${l.county} D${l.a}/D${l.b} overlap ${Number(l.sq_mi).toFixed(4)} sq mi`);
  console.log(`  ${laps.length ? '✗' : '✓'} ${laps.length} overlapping pair(s)`);

  // NON-VOTING PRECINCTS ARE NOT A HOLE IN THE MAP (measured 2026-11-28, statewide dry run).
  // Indiana's precinct layer labels a precinct with no registered voters "NV" — 'LAKE MICHIGAN NV',
  // 'DICK JOHNSON (NV)', '09-H (NV)'. A council map need not cover one, and Porter's does not cover its
  // 99.15 sq mi of Lake Michigan: the county's G4020 outline includes the water, so before this allowance
  // Porter failed closure by 99.17 sq mi — the lake precinct's own area to two decimals — while every one
  // of its other 123 precincts nested 100% in one district. So the uncovered area is measured AFTER
  // subtracting the county's 2024 NV precincts, and the part they explain is printed beside it. Every
  // other gap still answers to MAX_UNCOVERED_SQ_MI, unchanged.
  const NV_LABEL = `p.label ~ '(^|[ (])NV\\)?$'`;
  console.log('\nGATE 4 — CLOSURE against each county polygon (G4020), non-voting precincts aside');
  for (const c of live()) {
    const [cov] = await q(
      `WITH u AS (SELECT ST_Union(geom) g FROM w_dist WHERE county = $2),
            nv AS (SELECT COALESCE(ST_Union(p.geom), ST_GeomFromText('POLYGON EMPTY', 4326)) g
                     FROM w_prec p WHERE p.vintage = '2024' AND p.county = $2 AND ${NV_LABEL})
       SELECT ST_Area(cb.geometry::geography)/$1 county_sq_mi, ST_Area(u.g::geography)/$1 union_sq_mi,
              ST_Area(ST_Difference(cb.geometry, u.g)::geography)/$1 uncovered_raw,
              ST_Area(ST_Difference(ST_Difference(cb.geometry, u.g), nv.g)::geography)/$1 uncovered,
              ST_Area(ST_Difference(u.g, cb.geometry)::geography)/$1 outside
         FROM essentials.geofence_boundaries cb, u, nv
        WHERE cb.geo_id = $3 AND cb.mtfcc = 'G4020'`, [SQM_PER_SQMI, c.county, c.countyGeoId]);
    if (!cov) { reject(c.county, `GATE 4: county polygon ${c.countyGeoId}/G4020 is not in production.`); continue; }
    const nvPart = Number(cov.uncovered_raw) - Number(cov.uncovered);
    const line = `${c.county.padEnd(12)} county ${Number(cov.county_sq_mi).toFixed(2)} · union ${Number(cov.union_sq_mi).toFixed(2)} · ` +
                 `uncovered ${Number(cov.uncovered).toFixed(4)}` +
                 (nvPart > 0.0001 ? ` (+ ${nvPart.toFixed(4)} in non-voting precincts)` : '') +
                 ` · outside ${Number(cov.outside).toFixed(4)} sq mi`;
    if (Number(cov.uncovered) > MAX_UNCOVERED_SQ_MI || Number(cov.outside) > MAX_OUTSIDE_SQ_MI) { reject(c.county, `GATE 4: ${line}`); continue; }
    console.log(`  ✓ ${line}`);
  }

  // A precinct NESTS if >= 99% of it lies in one district and no other district holds more than 1% —
  // the Lake rule — OR, the SLIVER allowance, if >= 95% lies in one district and everything else
  // totals <= 0.03 sq mi. Measured 2026-09-24 in Marion: 6 of 621 2024 precincts miss the 99% rule by
  // strips 0.007-0.022 sq mi, 13-27 m mean width, along district lines — and they miss it IDENTICALLY
  // against gis.indy.gov's own City Council layer, which is byte-for-byte the state layer (0.000%
  // symmetric difference in all 25 districts). They are the precinct layer's digitisation, not a
  // different map. A real vintage split looks like Brown's 2026 JACKSON 2: 5.38 sq mi, 35%.
  const nesting = async (vintage: string, county: string) => {
    const rows = await q(
      `WITH shares AS (
         SELECT p.label, d.district,
                CASE WHEN ST_Area(p.geom::geography) = 0 THEN 0
                     ELSE ST_Area(ST_Intersection(d.geom, p.geom)::geography) / ST_Area(p.geom::geography) END AS frac,
                ST_Area(ST_Intersection(d.geom, p.geom)::geography) / $4 AS sq_mi,
                ST_Area(p.geom::geography) / $4 AS prec_sq_mi
           FROM w_prec p
           JOIN w_dist d ON d.county = p.county AND ST_Intersects(d.geom, p.geom)
          WHERE p.vintage = $1 AND p.county = $2),
       ranked AS (SELECT *, row_number() OVER (PARTITION BY label ORDER BY frac DESC) AS rk FROM shares)
       SELECT label,
              max(frac) AS top_frac,
              min(district) FILTER (WHERE rk = 1) AS district,
              count(*) FILTER (WHERE rk > 1 AND frac > $3) AS partial,
              max(prec_sq_mi) - sum(sq_mi) FILTER (WHERE rk = 1) AS rest_sq_mi,
              string_agg(district || '=' || round(frac::numeric, 3), ' ' ORDER BY frac DESC) FILTER (WHERE frac > $3) AS shares
         FROM ranked GROUP BY label`, [vintage, county, OUTSIDE_FRACTION, SQM_PER_SQMI]);
    const [{ n }] = await q(`SELECT count(*)::int n FROM w_prec WHERE vintage = $1 AND county = $2`, [vintage, county]);
    const strict = (r: any) => Number(r.top_frac) >= INSIDE_FRACTION && Number(r.partial) === 0;
    const sliver = (r: any) => !strict(r) && Number(r.top_frac) >= SLIVER_MIN_TOP_FRACTION && Number(r.rest_sq_mi) <= SLIVER_MAX_REST_SQ_MI;
    // A HOLE is a precinct that lies in NO district (no share over 1%): a gap in the council map, not a line
    // drawn through a precinct, so it says nothing about vintage. GATE 4 bounds the gaps' area; they are
    // REPORTED here by name, because a hole that is not a non-voting precinct leaves its residents with no
    // district member (measured: Vigo '09-A (PRAIRIETON)', 0.47 sq mi; Clay 'DICK JOHNSON (NV)', 0.10 sq mi).
    const hole = (r: any) => Number(r.top_frac) <= OUTSIDE_FRACTION;
    // Only districts a real (non-hole) precinct resolves to count as used: a hole touches a district by a hair.
    return { n, rows, holes: rows.filter(hole), split: rows.filter((r: any) => !strict(r) && !sliver(r) && !hole(r)),
             slivers: rows.filter(sliver), used: new Set(rows.filter((r: any) => !hole(r)).map((r: any) => String(r.district))) };
  };

  const holesFound: string[] = [];
  console.log('\nGATE 5 — VINTAGE: every 2024 precinct nests in exactly one district (or in none: a hole), and all districts are used');
  for (const c of live()) {
    const { n, rows, holes, split, slivers, used } = await nesting(PRECINCTS_2024.vintage, c.county);
    for (const h of holes as any[]) {
      const nv = /(^|[ (])NV\)?$/.test(String(h.label));
      holesFound.push(`${c.county} '${h.label}' ${Number(h.rest_sq_mi).toFixed(4)} sq mi${nv ? ' (non-voting)' : ' — NOT marked non-voting: residents here get no district member'}`);
    }
    if (rows.length !== n) { reject(c.county, `GATE 5: ${c.county}: ${n} precincts but ${rows.length} intersect a district.`); continue; }
    if (split.length) {
      reject(c.county, `GATE 5: ${c.county}: ${split.length} of ${n} 2024 precinct(s) do not nest in exactly one district: ` +
           split.slice(0, 12).map((r: any) => `${r.label} (${r.shares}; rest ${Number(r.rest_sq_mi).toFixed(4)} sq mi)`).join(', ') +
           `\n    A split precinct of the current terms' era means the district layer is a different vintage.`);
      continue;
    }
    if (used.size !== c.expected) { reject(c.county, `GATE 5: ${c.county}: precincts resolve to ${used.size} of ${c.expected} districts — not discriminating.`); continue; }
    console.log(`  ✓ ${c.county.padEnd(12)} ${n} precincts, each inside one of ${used.size} districts` +
      (slivers.length ? `  (${slivers.length} by the sliver allowance: ` +
        slivers.map((r: any) => `${r.label} ${r.shares} rest ${Number(r.rest_sq_mi).toFixed(4)} sq mi`).join('; ') + ')' : ''));
  }

  console.log('\nREPORT — 2026 precincts that cross a district line (next-election geography; not gated)');
  const crossed2026 = new Set<string>();
  for (const c of live()) {
    const { n, split } = await nesting(PRECINCTS_2026.vintage, c.county);
    if (split.length) crossed2026.add(c.county);
    console.log(split.length
      ? `  ⚠ ${c.county.padEnd(12)} ${split.length} of ${n}: ` + split.map((r: any) => `${r.label} (${r.shares})`).join('; ')
      : `  · ${c.county.padEnd(12)} all ${n} nest`);
  }

  console.log('\nGATE 6 — CONTROLS: the state layer agrees with the county sources we already hold');
  for (const c of CONTROLS) {
    for (let n = 1; n <= c.expected; n++) {
      const [r] = await q(
        `SELECT ST_Area(w.geom::geography)/$1 w_sq_mi,
                ST_Area(ST_SymDifference(w.geom, ST_MakeValid(gb.geometry))::geography)/$1 symdiff_sq_mi
           FROM w_dist w, essentials.geofence_boundaries gb
          WHERE w.county = $2 AND w.district = $3 AND gb.geo_id = $4 AND gb.mtfcc = $5`,
        [SQM_PER_SQMI, c.county, String(n), c.geoId(String(n)), c.mtfcc]);
      if (!r) fail(`GATE 6: control ${c.county} D${n}: no production boundary ${c.geoId(String(n))}/${c.mtfcc}.`);
      const pct = Number(r.symdiff_sq_mi) / Number(r.w_sq_mi) * 100;
      const line = `${c.county} D${n}: ${Number(r.w_sq_mi).toFixed(2)} sq mi, symmetric difference ${Number(r.symdiff_sq_mi).toFixed(4)} sq mi (${pct.toFixed(3)}%)`;
      if (pct > CONTROL_MAX_SYMDIFF_PCT) fail(`GATE 6: ${line} — the state layer disagrees with the county's own map.`);
      console.log(`  ✓ ${line}`);
    }
  }

  console.log("\nGATE 6b — CONTROL: Marion's 25 against Indianapolis's own City Council layer (gis.indy.gov)");
  const indy = await fetchJson(`${INDY_COUNCIL}/query?where=1%3D1&outFields=COUNCIL&returnGeometry=true&outSR=4326&f=geojson`, 'gis.indy.gov City Council');
  const indyFeats: Feature[] = Array.isArray(indy.features) ? indy.features : [];
  if (indyFeats.length !== 25) fail(`GATE 6b: gis.indy.gov City Council returned ${indyFeats.length} features, expected 25.`);
  await q(`CREATE TEMP TABLE w_indy (district text, geom geometry) ON COMMIT PRESERVE ROWS`);
  for (const f of indyFeats) {
    await q(`INSERT INTO w_indy VALUES ($1, ${geomSql.replace('$GJ', '$2')})`, [String(Number(f.properties?.COUNCIL)), JSON.stringify(f.geometry)]);
  }
  const indyCmp = await q(
    `SELECT w.district, 100 * ST_Area(ST_SymDifference(w.geom, i.geom)::geography) / ST_Area(w.geom::geography) AS pct
       FROM w_dist w LEFT JOIN w_indy i ON i.district = w.district WHERE w.county = 'Marion' ORDER BY w.district::int`);
  const indyBad = indyCmp.filter((r: any) => r.pct == null || Number(r.pct) > CONTROL_MAX_SYMDIFF_PCT);
  if (indyCmp.length !== 25 || indyBad.length) {
    fail(`GATE 6b: ${indyBad.length} Marion district(s) disagree with gis.indy.gov: ` +
         indyBad.map((r: any) => `D${r.district} ${r.pct == null ? 'missing' : Number(r.pct).toFixed(3) + '%'}`).join(', '));
  }
  console.log(`  ✓ all 25 agree (max symmetric difference ${Math.max(...indyCmp.map((r: any) => Number(r.pct))).toFixed(3)}%)`);

  console.log('\nREPORT — detached fragments under 0.5 sq mi (not gated)');
  const frags = await q(
    `SELECT county, district, count(*) n, sum(sq_mi) total FROM (
        SELECT w.county, w.district, ST_Area(d.geom::geography)/$1 sq_mi FROM w_dist w, LATERAL ST_Dump(w.geom) d) s
      WHERE sq_mi < $2 GROUP BY county, district ORDER BY county, district`, [SQM_PER_SQMI, FRAGMENT_MAX_SQ_MI]);
  console.log(frags.length ? frags.map((f: any) => `  ${f.county} D${f.district}: ${f.n} fragment(s), ${Number(f.total).toFixed(5)} sq mi`).join('\n') : '  none');

  console.log('\nREPORT — holes: 2024 precincts that lie in no district (not gated; GATE 4 bounds their area)');
  console.log(holesFound.length ? holesFound.map((h) => `  ${h}`).join('\n') : '  none');

  console.log('\nVERDICT — per county');
  for (const t of TARGETS) {
    const why = rejected.get(t.county);
    console.log(`  ${why ? '✗ SET ASIDE' : '✓ load     '} ${t.county.padEnd(12)} ${t.legacy ? 'legacy' : 'new   '} ` +
                (why ? why.split('\n')[0]
                     : `${t.expected} districts${crossed2026.has(t.county) ? '  (2026 precincts cross a line — see REPORT)' : ''}`));
  }
  const loadable = TARGETS.filter((t) => !rejected.has(t.county));
  console.log(`  ${loadable.length} of ${TARGETS.length} counties pass; ${rejected.size} set aside.`);

  console.log('\nTO WRITE');
  const rows: { geo_id: string; ocd: string; name: string; county: string; district: string }[] = [];
  for (const t of loadable) {
    for (const [n, geoId] of Object.entries(t.load)) {
      rows.push({ geo_id: geoId, ocd: `ocd-division/country:us/state:in/county:${t.ocd}/council_district:${n}`,
                  name: `${t.body} District ${n}`, county: t.county, district: n });
    }
  }
  const existing = await q(`SELECT geo_id FROM essentials.geofence_boundaries WHERE mtfcc = $1 AND geo_id = ANY($2)`,
                           [MTFCC, rows.map((r) => r.geo_id)]);
  console.log(`  ${rows.length} boundaries in ${loadable.length} counties; already present: ${existing.length}; new: ${rows.length - existing.length}`);
  for (const t of loadable.filter((t) => !t.legacy).slice(0, 3)) {
    console.log(`  e.g. ${t.load['1']}  ${t.body} District 1  ocd-division/country:us/state:in/county:${t.ocd}/council_district:1`);
  }

  if (DRY_RUN) { console.log('\nDRY RUN — nothing written.'); client.release(); await pool.end(); return; }

  console.log('\nWriting… (one transaction)');
  let inserted = 0;
  await q('BEGIN');
  for (const r of rows) {
    const res = await q(
      `INSERT INTO essentials.geofence_boundaries (geo_id, ocd_id, name, state, mtfcc, geometry, source, imported_at)
       SELECT $1, $2, $3, $4, $5, geom, $6, now() FROM w_dist WHERE county = $7 AND district = $8
       ON CONFLICT (geo_id, mtfcc) DO NOTHING RETURNING geo_id`,
      [r.geo_id, r.ocd, r.name, STATE_CODE, MTFCC, SOURCE, r.county, r.district]);
    inserted += res.length;
  }
  const [present] = await q(`SELECT count(*)::int n FROM essentials.geofence_boundaries WHERE mtfcc = $1 AND geo_id = ANY($2)`,
                            [MTFCC, rows.map((r) => r.geo_id)]);
  if (present.n !== rows.length) { await q('ROLLBACK'); fail(`post-write: ${present.n} of ${rows.length} boundaries present — rolled back.`); }
  if (inserted !== rows.length - existing.length) { await q('ROLLBACK'); fail(`post-write: inserted ${inserted}, expected ${rows.length - existing.length} — rolled back.`); }
  await q('COMMIT');
  console.log(`  inserted ${inserted} boundary row(s)`);
  const [after] = await q(`SELECT count(*)::int n FROM essentials.geofence_boundaries WHERE mtfcc = $1`, [MTFCC]);
  console.log(`  ✓ ${MTFCC} holds ${after.n} boundaries`);
  client.release();
  await pool.end();
}

main().catch((e) => fail(e instanceof Error ? e.message : String(e)));
