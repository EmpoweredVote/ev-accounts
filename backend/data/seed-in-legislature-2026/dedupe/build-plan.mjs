/**
 * build-plan.mjs — the duplicate person rows left behind by the September Indiana repair, paired with
 * the sitting legislator each one duplicates, and the evidence for each pair. Read-only. Run from backend/.
 *   node data/seed-in-legislature-2026/dedupe/build-plan.mjs
 *
 * CANDIDATES come from two detectors, because each is known to miss pairs the other sees:
 *   (a) scripts/lib/person-key.mjs name keys (nicknames, initials, suffixes folded), and
 *   (b) a 3-letter first-name prefix + surname (catches Randy/Randall, Zach/Zachary, Doug/Douglas,
 *       Mitch/Mitchell, Robb/Robert, which (a) has no group for).
 * Candidates are inactive `indiana_discovery` rows only; the seated side is the current holder of an
 * Indiana STATE_LOWER/STATE_UPPER seat.
 *
 * NO PAIR IS DECIDED BY EITHER DETECTOR. A pair enters the plan only with evidence of identity:
 *   REVIEWED   the pair is in CC_0102's hand-reviewed list (Cantrell, 2026-09-12: 55 same, 13 different,
 *              1 unsure), which moved each one's candidate-committee link to the seated row; the
 *              committee's own name, read from that link's notes, is quoted as corroboration.
 *   COMMITTEE  the duplicate still holds a candidate-committee link (transparent_motivations.politician_sources,
 *              source_system 'indiana') whose committee name names the seated member; that link moves.
 * Anything else is printed as UNEVIDENCED and left alone.
 * Writes plan.json.
 */
import 'dotenv/config';
import pg from 'pg';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { personKeys } from '../../../scripts/lib/person-key.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const c = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await c.connect();
const q = async (s, p = []) => (await c.query(s, p)).rows;

// CC_0102's reviewed pairs, read from the migration file itself (the review's only durable record).
const cc0102 = readFileSync(join(HERE, '../../../migrations/CC_0102_repoint_indiana_committee_sources.sql'), 'utf8');
const reviewed = new Map([...cc0102.matchAll(/^\s*\('([^']+)',\s*'([^']+)'\)[,;]/gm)].map((m) => [m[1], m[2]]));
if (reviewed.size !== 55) throw new Error(`read ${reviewed.size} reviewed pairs from CC_0102, expected 55`);

const seated = await q(`
  SELECT DISTINCT ON (p.id) p.id, p.full_name, p.first_name, p.last_name, p.preferred_name, p.alternate_names,
         d.district_type, d.geo_id
    FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    JOIN essentials.office_current_holder och ON och.office_id = o.id
    JOIN essentials.politicians p ON p.id = och.politician_id
   WHERE lower(d.state) = 'in' AND d.district_type IN ('STATE_LOWER', 'STATE_UPPER')
   ORDER BY p.id`);
if (seated.length !== 150) throw new Error(`${seated.length} seated legislators, expected 150`);
const dups = await q(`SELECT id, full_name, first_name, last_name, preferred_name, alternate_names, is_active
                        FROM essentials.politicians WHERE source = 'indiana_discovery' AND NOT is_active`);

const byKey = new Map();
for (const d of dups) for (const k of personKeys(d)) byKey.set(k, [...(byKey.get(k) ?? []), d]);
const lc = (s) => String(s ?? '').toLowerCase();
const cand = new Map();
for (const s of seated) {
  for (const k of personKeys(s)) for (const d of byKey.get(k) ?? []) cand.set(`${s.id}|${d.id}`, [s, d, 'person-key']);
  for (const d of dups) if (lc(d.last_name) === lc(s.last_name) && lc(d.first_name).slice(0, 3) === lc(s.first_name).slice(0, 3) && !cand.has(`${s.id}|${d.id}`)) cand.set(`${s.id}|${d.id}`, [s, d, 'prefix']);
}

// (c) the reviewed list itself, so a pair neither name detector can see (J.D./John, Jake/Jacob,
//     Mike/Miguel, a double surname) still enters when its seated member still sits.
for (const [orphan, seatedName] of reviewed) {
  const s = seated.find((x) => x.full_name === seatedName);
  const ds = dups.filter((x) => x.full_name === orphan);
  if (s && ds.length === 1 && !cand.has(`${s.id}|${ds[0].id}`)) cand.set(`${s.id}|${ds[0].id}`, [s, ds[0], 'reviewed-list']);
  if (s && ds.length > 1) throw new Error(`reviewed orphan "${orphan}" matches ${ds.length} inactive rows`);
}

const plan = [], left = [];
for (const [s, d, how] of cand.values()) {
  const seat = `${s.district_type === 'STATE_UPPER' ? 'SD' : 'HD'}-${Number(s.geo_id.slice(2))}`;
  const srcOnDup = await q(`SELECT id, source_system, external_id, notes FROM transparent_motivations.politician_sources WHERE essentials_politician_id = $1`, [d.id]);
  const srcOnSeat = await q(`SELECT source_system, external_id, notes FROM transparent_motivations.politician_sources WHERE essentials_politician_id = $1`, [s.id]);
  const committee = (n) => (/Committee: ([^\n.]+(?:\.[^\n]*?)?)\. Office type/.exec(n ?? '') ?? /Committee: ([^\n]+)/.exec(n ?? ''))?.[1]?.trim();
  let basis = null, evidence = null;
  if (reviewed.get(d.full_name) === s.full_name) {
    basis = 'REVIEWED';
    const moved = srcOnSeat.find((x) => (x.notes ?? '').includes(`"${d.full_name}"`));
    evidence = `CC_0102's hand review of the 69 Indiana candidate pairs (Cantrell, 2026-09-12) ruled "${d.full_name}" and "${s.full_name}" one person and moved the candidate-committee link to the seated row`
      + (moved ? `; that committee is "${committee(moved.notes)}" (indiana ${moved.external_id}).` : '.')
      + ` ${s.full_name} holds Indiana ${seat === seat ? (s.district_type === 'STATE_UPPER' ? 'Senate' : 'House') : ''} District ${Number(s.geo_id.slice(2))}.`;
  } else if (srcOnDup.length === 1 && srcOnDup[0].source_system === 'indiana') {
    basis = 'COMMITTEE';
    evidence = `The duplicate's only link is the Indiana candidate committee "${committee(srcOnDup[0].notes)}" (indiana ${srcOnDup[0].external_id}), auto-discovered from 2025 contribution data; it names the member who holds Indiana ${s.district_type === 'STATE_UPPER' ? 'Senate' : 'House'} District ${Number(s.geo_id.slice(2))}, ${s.full_name}. The matcher behind CC_0102's review never proposed this pair, so it was not reviewed then.`;
  }
  const refs = {};
  for (const [t, col] of [['essentials.office_terms', 'politician_id'], ['essentials.race_candidates', 'politician_id'], ['essentials.politician_images', 'politician_id'],
    ['essentials.politician_contacts', 'politician_id'], ['essentials.politician_name_aliases', 'politician_id'], ['inform.politician_answers', 'politician_id'],
    ['inform.evidence_items', 'politician_id'], ['inform.politician_context', 'politician_id'], ['transparent_motivations.politician_sources', 'essentials_politician_id']]) {
    refs[t] = (await q(`SELECT count(*)::int n FROM ${t} WHERE ${col} = $1`, [d.id]))[0].n;
  }
  const row = { seat, canonical_id: s.id, canonical_name: s.full_name, canonical_alternate_names: s.alternate_names ?? [], retired_id: d.id, retired_name: d.full_name,
                detector: how, basis, evidence, refs, source_ids_to_move: srcOnDup.map((x) => x.id) };
  (basis ? plan : left).push(row);
}
plan.sort((a, b) => a.seat.localeCompare(b.seat, undefined, { numeric: true }));
for (const r of plan) console.log(`${r.basis.padEnd(9)} ${r.seat.padEnd(6)} ${r.canonical_name.padEnd(22)} <- ${r.retired_name.padEnd(22)} refs:${Object.entries(r.refs).filter(([, n]) => n).map(([t, n]) => `${t.split('.')[1]}=${n}`).join(',') || 'none'}`);
for (const r of left) console.log(`UNEVIDENCED ${r.seat} ${r.canonical_name} <- ${r.retired_name} (${r.detector}) — left alone`);
console.log(`${plan.length} in plan, ${left.length} unevidenced`);
writeFileSync(join(HERE, 'plan.json'), JSON.stringify({ built_at: new Date().toISOString(), plan, unevidenced: left }, null, 1));
await c.end();
