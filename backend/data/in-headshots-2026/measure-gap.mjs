/**
 * measure-gap.mjs — write the LIVE list of Indiana officeholders who render NO FACE, from production.
 *
 * 🔴 WHY THIS EXISTS. Batches 1 and 2 worked from `local-live-gap-2026-12-04.json`, a file produced by
 *    an ad-hoc query that was NEVER COMMITTED — so the roster every tool measures against could not be
 *    re-run, re-checked, or corrected. Three consequences, all of them live on 2026-12-05:
 *      1. It is STALE BY CONSTRUCTION. It still listed all 48 people batches 1 and 2 had already given
 *         faces, so "how many of OUR people does this page name" was being scored against people who
 *         are no longer the work.
 *      2. It holds the LOCAL tier only (284 rows). The COUNTY, JUDICIAL and SCHOOL tiers — 1,378
 *         people — are invisible to every tool that reads it, and nothing says so.
 *      3. Its `place` is blank for all 47 township officers, so a township cannot be harvested by name.
 *    find-roster.mjs, harvest-cities.mjs and test-candidates.mjs all read that file. Point them at a
 *    fresh one.
 *
 * WHAT "NO FACE" MEANS — all THREE places, because writing one without the others renders a correct
 *    API response and a blank face:
 *      politicians.photo_custom_url   (the profile and address search read COALESCE(custom, origin))
 *      politicians.photo_origin_url
 *      politician_images              (the grid reads images[])
 *
 * 🔴 READ `office_current_holder`, NEVER a date test. Most seated Indiana terms have no `term_start`
 *    (8,039 of 12,442 on 2026-12-03), so `term_start <= CURRENT_DATE` answers NULL and those rows drop
 *    out silently. The view resolves occupancy for us.
 * 🔴 `districts.state` IS MIXED CASE — always `lower(d.state)`.
 * 🔴 The view LEFT JOINs from offices, so a vacancy is a row with a NULL politician_id and `count(*)`
 *    would count it. This joins politicians, which drops vacancies by construction.
 * ⚠ DISTINCT on the politician: a politician-rooted read fans out one row per seat held.
 *
 *   Run from backend/ (reads .env from the CWD):
 *     node data/in-headshots-2026/measure-gap.mjs            # writes local-live-gap-<today>.json
 *     node data/in-headshots-2026/measure-gap.mjs --out x.json
 */
import 'dotenv/config';
import pg from 'pg';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL not set — run from backend/'); process.exit(2); }

const today = new Date().toISOString().slice(0, 10);
const argOut = process.argv.includes('--out') ? process.argv[process.argv.indexOf('--out') + 1] : null;
const OUT = join(HERE, argOut ?? `local-live-gap-${today}.json`);

const SQL = `
SELECT DISTINCT ON (p.id)
       p.id                                   AS politician_id,
       p.full_name,
       o.title,
       d.district_type,
       d.geo_id,
       g.name                                 AS government,
       -- "place" is the bare city/town name the harvest tools key on: "City of Warsaw, Indiana, US"
       -- becomes "Warsaw". A township or county keeps its own name.
       regexp_replace(regexp_replace(g.name, '^(City|Town) of ', ''), ', Indiana, US$', '') AS place,
       d.official_web_url
  FROM essentials.office_current_holder och
  JOIN essentials.offices     o ON o.id = och.office_id
  JOIN essentials.politicians p ON p.id = och.politician_id
  LEFT JOIN essentials.districts   d ON d.id = o.district_id
  LEFT JOIN essentials.chambers    c ON c.id = o.chamber_id
  LEFT JOIN essentials.governments g ON g.id = c.government_id
 WHERE lower(d.state) = 'in'
   AND p.photo_custom_url IS NULL
   AND p.photo_origin_url IS NULL
   AND NOT EXISTS (SELECT 1 FROM essentials.politician_images i WHERE i.politician_id = p.id)
 ORDER BY p.id, o.title`;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const { rows } = await pool.query(SQL);
await pool.end();

// A control on the measurement itself: a filter that matched nothing, or everything, is a broken
// measurement and not an empty gap.
if (!rows.length) { console.error('🔴 0 rows — the filter matched nothing. Do not treat this as "Indiana is finished".'); process.exit(1); }

const byTier = {}, byPlace = {};
for (const r of rows) {
  byTier[r.district_type ?? '(none)'] = (byTier[r.district_type ?? '(none)'] ?? 0) + 1;
  if (r.district_type === 'LOCAL') byPlace[r.place ?? '(none)'] = (byPlace[r.place ?? '(none)'] ?? 0) + 1;
}
writeFileSync(OUT, JSON.stringify(rows, null, 1));
console.log(`${OUT}\n${rows.length} Indiana officeholder(s) rendering no face, ${today}\n`);
console.log('by tier:');
for (const [k, v] of Object.entries(byTier).sort((a, b) => b[1] - a[1])) console.log(`  ${String(v).padStart(5)}  ${k}`);
console.log('\nLOCAL, by place (top 25):');
for (const [k, v] of Object.entries(byPlace).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${String(v).padStart(3)}  ${k}`);
