/**
 * office-bodies — which council, board or other government each office of a roster belongs to: {office_id: "<government id>"}.
 *
 *   npx tsx --env-file=.env scripts/stage5/office-bodies.ts <roster.tsv> <out.json>
 *
 * For named_beside.py --bodies: a surname in a roll call means our person only when both sit in the same body. Reads only.
 * Exit 1: no office of the roster was found.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { pool } from '../../src/lib/db.js';

const [roster, out] = process.argv.slice(2);
if (!roster || !out) { console.error('usage: office-bodies.ts <roster.tsv> <out.json>'); process.exit(2); }
const [head, ...lines] = readFileSync(roster, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
const at = head.indexOf('office_id');
if (at < 0) { console.error(`${roster} has no column office_id`); process.exit(2); }
const ids = [...new Set(lines.map((l) => l[at]).filter((v) => /^[0-9a-f-]{36}$/.test(v ?? '')))];
const { rows } = await pool.query<{ id: string; body: string }>(
  `SELECT o.id, c.government_id AS body FROM essentials.offices o JOIN essentials.chambers c ON c.id = o.chamber_id
   WHERE o.id = ANY($1::uuid[]) AND c.government_id IS NOT NULL`, [ids]);
writeFileSync(out, JSON.stringify(Object.fromEntries(rows.map((r) => [r.id, r.body]))));
console.log(`${rows.length} of ${ids.length} offices have a body`);
await pool.end();
if (!rows.length) process.exit(1);
