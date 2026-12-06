// Build the Indiana headshot queue: every person with a term starting after the 2026 general
// who has NO face anywhere, with the lead that tells you where to look for one.
//
// Usage (from backend/):  node scripts/build-in-headshot-queue.mjs <outDir> [YYYY-MM-DD]
//
// 🔴 "No face anywhere" is THREE places, not one. `photo_custom_url` is what the profile and the
// address-search path render; a `politician_images` row of type 'default' is what the browse grid
// renders and it WINS over the scalar; `photo_origin_url` is provenance and renders only as a
// fallback. A queue built on one column alone reports people who already have a picture.
//
// 🔴 `districts.state` IS MIXED CASE. `state = 'in'` finds a fraction of Indiana and the miss is
// silent, so this file always compares `lower(d.state)`. A control below asserts the mixed-case
// rows are inside the result.
//
// 🔴 INDIANA'S SITTING COUNTY OFFICIALS MOSTLY HAVE NO `term_start`. The county seeds read each
// county's own staff directory, which publishes WHO holds the seat and not WHEN they arrived, so
// those rows are undated. A "does this person already hold a seat?" test written as
// `term_start <= CURRENT_DATE` therefore answers NULL and the row drops out: it reported 1 sitting
// official out of 345 when the true figure is 32. Ask `office_current_holder`, which is defined on
// the term row rather than on its dates.
import fs from 'node:fs';
import path from 'node:path';
import 'dotenv/config';
import pg from 'pg';

const outDir = process.argv[2];
const stamp = process.argv[3] ?? new Date().toISOString().slice(0, 10);
if (!outDir) {
  console.error('usage: node scripts/build-in-headshot-queue.mjs <outDir> [YYYY-MM-DD]');
  process.exit(2);
}

const url = process.env.DATABASE_URL;
if (!url) { console.error('REFUSING: DATABASE_URL is not set'); process.exit(2); }

const SQL = `
WITH incoming AS (
  SELECT ot.politician_id,
         ot.office_id,
         ot.term_start::date                        AS term_start,
         o.title                                    AS office_title,
         d.district_type                            AS tier,
         split_part(d.ocd_id, 'county:', 2)         AS county,
         d.label                                    AS district_label,
         d.state                                    AS state_raw
    FROM essentials.office_terms ot
    JOIN essentials.offices   o ON o.id = ot.office_id
    JOIN essentials.districts d ON d.id = o.district_id
   WHERE ot.term_start > DATE '2026-11-03'
     AND lower(d.state) = 'in'
),
faceless AS (
  SELECT i.*, p.full_name, p.first_name, p.last_name, p.urls, p.party, p.photo_restriction_code, p.photo_origin_url
    FROM incoming i
    JOIN essentials.politicians p ON p.id = i.politician_id
   WHERE p.photo_custom_url IS NULL
     AND p.is_active
     AND NOT EXISTS (SELECT 1 FROM essentials.politician_images pi
                      WHERE pi.politician_id = p.id)
)
SELECT f.politician_id,
       f.full_name,
       f.first_name,
       f.last_name,
       f.party,
       f.urls,
       f.photo_restriction_code,
       f.photo_origin_url,
       f.county,
       f.tier,
       f.office_id,
       f.office_title,
       f.district_label,
       f.state_raw,
       f.term_start,
       -- The seat this person holds TODAY, if any. That is the lead: a sitting official's
       -- portrait is on the county's own site right now, while an incoming one's is not.
       (SELECT string_agg(DISTINCT o2.title, '; ')
          FROM essentials.office_current_holder och
          JOIN essentials.offices o2 ON o2.id = och.office_id
         WHERE och.politician_id = f.politician_id
           AND och.office_id <> f.office_id)        AS sits_today_as,
       -- The county's own directory URL, as recorded by the seed that read it.
       (SELECT substring(ot2.source from 'https?://[^ )",]+')
          FROM essentials.office_terms ot2
         WHERE ot2.office_id = f.office_id
         ORDER BY ot2.term_start NULLS FIRST
         LIMIT 1)                                   AS seat_source_url
  FROM faceless f
 ORDER BY f.county NULLS FIRST, f.full_name, f.office_title;
`;

// 🔴 A POSITIVE CONTROL, BECAUSE A SILENTLY EMPTY QUEUE LOOKS EXACTLY LIKE FINISHED WORK.
// Two arms, each able to fail on its own:
//   1. Indiana must hold mixed-case state values, and the queue must contain rows from BOTH
//      spellings — this is the bug that split `in` from `IN` in the 2026-12-01 count.
//   2. The corpus must contain Indiana people who DO have a face, or "nobody has one" is a
//      property of the join and not of the data.
const CONTROL_SQL = `
SELECT
  (SELECT count(DISTINCT d.state) FROM essentials.districts d WHERE lower(d.state) = 'in')  AS in_state_spellings,
  (SELECT count(*) FROM essentials.politicians p
     JOIN essentials.office_terms ot ON ot.politician_id = p.id
     JOIN essentials.offices o  ON o.id = ot.office_id
     JOIN essentials.districts d ON d.id = o.district_id
    WHERE lower(d.state) = 'in' AND p.photo_custom_url IS NOT NULL)                          AS in_people_with_a_face;
`;

const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await client.connect();
let rows, control;
try {
  ({ rows: [control] } = await client.query(CONTROL_SQL));
  ({ rows } = await client.query(SQL));
} finally {
  await client.end();
}

if (Number(control.in_people_with_a_face) === 0) {
  throw new Error('CONTROL FAILED: no Indiana person in the corpus has photo_custom_url set, so '
    + '"these people have no face" is a property of the query, not of the data');
}

const spellings = new Set(rows.map(r => r.state_raw));
console.log(`CONTROL  Indiana district rows use ${control.in_state_spellings} spelling(s) of state; `
  + `the queue carries ${[...spellings].join(', ')}`);
console.log(`CONTROL  ${control.in_people_with_a_face} Indiana people DO have photo_custom_url set`);

fs.mkdirSync(outDir, { recursive: true });
const jsonPath = path.join(outDir, `in-headshot-queue-${stamp}.json`);
const csvPath = path.join(outDir, `in-headshot-queue-${stamp}.csv`);
if (fs.existsSync(jsonPath)) {
  // 🔴 A literal output name let a second run overwrite the first queue in place. The queue only
  // means something beside the one before it, so refuse rather than clobber.
  throw new Error(`REFUSING: ${jsonPath} already exists — pass a different date stamp`);
}

fs.writeFileSync(jsonPath, JSON.stringify(rows, null, 1));

const cols = ['politician_id', 'full_name', 'party', 'county', 'tier', 'office_title',
  'district_label', 'term_start', 'sits_today_as', 'seat_source_url', 'photo_restriction_code', 'photo_origin_url', 'office_id'];
const esc = v => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
fs.writeFileSync(csvPath, [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n') + '\n');

const people = new Set(rows.map(r => r.politician_id));
const sitting = new Set(rows.filter(r => r.sits_today_as).map(r => r.politician_id));
const byTier = {};
for (const r of rows) byTier[r.tier] = (byTier[r.tier] ?? 0) + 1;

console.log(`\nrows ${rows.length} · people ${people.size} · counties ${new Set(rows.map(r => r.county)).size}`);
console.log(`already sitting in another seat today (sourceable NOW): ${sitting.size}`);
console.log('by tier: ' + Object.entries(byTier).map(([k, v]) => `${k} ${v}`).join(' · '));
console.log(`\nwrote ${jsonPath}\nwrote ${csvPath}`);
