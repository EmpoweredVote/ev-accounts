#!/usr/bin/env node
/**
 * namesakes.mjs <migration.sql> — list every ACTIVE politician outside the migration whose name matches one of the
 * people it seats (full name, or first + last name, the same test as the migration's precondition), with that row's
 * seats and races, so each can be judged: a DIFFERENT person (record it in the county file's "namesakes") or the
 * SAME person (set "existing_id" on the seat). Read-only.
 *
 * Usage (from backend/): node data/in-county-deep-dive/namesakes.mjs migrations/CC_NNNN_....sql
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import pg from 'pg';

const sql = readFileSync(process.argv[2], 'utf8');
const i = sql.indexOf('-- ─── 2. People ───');
const j = sql.indexOf(') AS v(id, fullname', i);
const rows = [...sql.slice(i, j).matchAll(/^  \('([0-9a-f-]{36})'::uuid, '((?:[^']|'')*)', '((?:[^']|'')*)', '((?:[^']|'')*)'/gm)]
  .map((m) => ({ id: m[1], full: m[2].replace(/''/g, "'"), first: m[3].replace(/''/g, "'"), last: m[4].replace(/''/g, "'") }));
const county = (id) => {
  const k = sql.indexOf(`('${id}'::uuid`, i);
  return /\(CC_\d+, ([^)]+) County IN\)/.exec(sql.slice(k, sql.indexOf('\n', k)))?.[1] ?? '?';
};
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const { rows: hits } = await pool.query(
  `WITH mine AS (SELECT * FROM unnest($1::uuid[], $2::text[], $3::text[], $4::text[]) AS m(id, full_name, first_name, last_name))
   SELECT m.full_name AS ours, m.id AS our_id, p.id, p.full_name,
          (SELECT string_agg(o.title || ' @ ' || g.name, '; ') FROM essentials.office_terms t JOIN essentials.offices o ON o.id = t.office_id
             JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.governments g ON g.id = ch.government_id
            WHERE t.politician_id = p.id) AS seats,
          (SELECT string_agg(r.position_name || ' (' || e.election_date || ')', '; ') FROM essentials.race_candidates rc
             JOIN essentials.races r ON r.id = rc.race_id JOIN essentials.elections e ON e.id = r.election_id
            WHERE rc.politician_id = p.id) AS races
     FROM mine m JOIN essentials.politicians p
       ON p.is_active AND p.id <> m.id
      AND (lower(p.full_name) = lower(m.full_name) OR (lower(p.first_name) = lower(m.first_name) AND lower(p.last_name) = lower(m.last_name)))`,
  [rows.map((r) => r.id), rows.map((r) => r.full), rows.map((r) => r.first), rows.map((r) => r.last)]);
for (const h of hits) {
  console.log(`${h.ours} (${county(h.our_id)}) ~ ${h.full_name} ${h.id}\n    seats: ${h.seats ?? '-'}\n    races: ${h.races ?? '-'}`);
}
console.log(`${hits.length} match(es) among ${rows.length} people`);
await pool.end();
