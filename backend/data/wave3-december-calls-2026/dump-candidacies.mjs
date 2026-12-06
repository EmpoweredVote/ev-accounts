#!/usr/bin/env node
// Dump every candidacy in the three December 2026 California handover dates, so the
// analyser and the report are reproducible from committed files.
//
// 🔴 IT DUMPS ALL THREE DATES, NOT ONLY THE UNRESOLVED SEATS. The 72 seats CC_0456 already
//    dated were called on the 2026-11-07 count; re-ranking them against the FINAL count is a
//    free regression check on work already in production, and a flip there is a far more
//    serious finding than an uncalled seat. Filtering to the unresolved ones would hide it.
//
// Run from backend/ so dotenv finds .env in the working directory.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const out = process.argv[2];
if (!out) { console.error('usage: dump-candidacies.mjs <output.json>'); process.exit(2); }
const DATES = ['2026-12-04', '2026-12-11', '2026-12-14'];

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query(`
  SELECT d.label AS district_label, o.title AS office_title, r.seats,
         g.name AS government,
         r.id AS race_id, o.id AS office_id, o.is_vacant, o.vacant_since,
         rc.id AS rc_id, rc.full_name, rc.politician_id,
         rc.is_incumbent, rc.candidate_status, rc.result, rc.result_certainty, rc.result_source,
         s.swearing_in_date, s.basis, s.rule_id,
         -- the seat is already written when a term starts on the handover day
         EXISTS (SELECT 1 FROM essentials.office_terms t
                  WHERE t.office_id = o.id AND t.term_start = s.swearing_in_date) AS already_seated
    FROM essentials.races r
    JOIN essentials.elections e ON e.id = r.election_id
    JOIN essentials.offices o ON o.id = r.office_id
    JOIN essentials.districts d ON d.id = o.district_id
    LEFT JOIN essentials.chambers ch ON ch.id = o.chamber_id
    LEFT JOIN essentials.governments g ON g.id = ch.government_id
    JOIN essentials.office_swearing_in s ON s.office_id = r.office_id AND s.election_date = e.election_date
    JOIN essentials.race_candidates rc ON rc.race_id = r.id
   WHERE e.election_date = DATE '2026-11-03' AND s.swearing_in_date = ANY($1::date[])
   ORDER BY s.swearing_in_date, d.label, o.title, rc.full_name`, [DATES]);
await client.end();

if (!rows.length) throw new Error('no candidacies came back — the join is wrong, not the election');
const races = new Set(rows.map((r) => r.race_id));
const byDate = {};
for (const r of rows) {
  const k = r.swearing_in_date.toISOString().slice(0, 10);
  (byDate[k] ??= { races: new Set(), rows: 0, seated: new Set(), unseated: new Set() });
  byDate[k].races.add(r.race_id); byDate[k].rows += 1;
  byDate[k][r.already_seated ? 'seated' : 'unseated'].add(r.office_id);
}
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(rows, null, 1));
console.log(`wrote ${out}: ${rows.length} candidacies across ${races.size} races`);
for (const [k, v] of Object.entries(byDate).sort()) {
  console.log(`  ${k}  races ${String(v.races.size).padStart(3)}  candidacies ${String(v.rows).padStart(4)}`
    + `  offices already seated ${String(v.seated.size).padStart(3)}  not yet ${String(v.unseated.size).padStart(3)}`);
}
