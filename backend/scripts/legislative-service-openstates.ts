/**
 * legislative-service-openstates.ts — PROPOSES essentials.legislative_service rows (CA_0296) from the
 * OpenStates `people` dataset, for the people stance research covers in one state: its seated state
 * legislators AND the current candidates for its state-legislature seats (ruling 2026-09-27, Chris
 * Andrews: "only for people we're researching so candidates and current politicians"). Read-only: it
 * writes a proposal file for a person to review; the write is a separate, reviewed migration.
 *
 *   npx tsx scripts/legislative-service-openstates.ts --openstates <openstates/people checkout> \
 *     --state <USPS> --out <proposal.json> [--commit <sha>]   (default: the checkout's own HEAD)
 *
 * Any state: the seats are read by district_type (STATE_UPPER / STATE_LOWER), and which of our chamber
 * names is upper or lower is learned from the YAML (scripts/lib/legislativeServiceMatch.ts). The rules
 * (fail closed — an unmatched person gets no rows, never a guessed person's) are in that module:
 *   1. the Open States person id held in essentials.legislative_politician_id_map (seat / id_crosswalk /
 *      manual rows only), refused if the record's surname disagrees;
 *   2. the member holding the same chamber + district now, whose surname agrees;
 *   3. a UNIQUE person of the state whose family name AND first given name both agree with ours.
 * A candidate who never served matches no one — that is the expected answer, not an error.
 * Every upper/lower role in the state becomes one span, dates exactly as the source gives them ("Don't
 * invent dates"); a span that ends before it starts, or a closed span that overlaps another, is dropped
 * and flagged.
 */
import 'dotenv/config';
import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { load as yamlLoad } from 'js-yaml';
import { pool } from '../src/lib/db.js';
import { execFileSync } from 'node:child_process';
import { learnChamberTypes, matchPerson, spansOf, type Entry, type OsPerson } from './lib/legislativeServiceMatch.js';

const arg = (n: string) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : undefined; };
const osDir = arg('--openstates'); const state = arg('--state')?.toUpperCase(); const out = arg('--out');
if (!osDir || !state || !/^[A-Z]{2}$/.test(state) || !out) { console.error('usage: --openstates <dir> --state <USPS> --out <file> [--commit <sha>]'); process.exit(2); }
const OS_COMMIT = arg('--commit') ?? execFileSync('git', ['-C', osDir, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim();

const people: OsPerson[] = [];
for (const sub of ['legislature', 'retired']) {
  const d = join(osDir, 'data', state.toLowerCase(), sub);
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d).filter((x) => x.endsWith('.yml'))) people.push(yamlLoad(readFileSync(join(d, f), 'utf8')) as OsPerson);
}
if (people.length === 0) { console.error(`no Open States people for ${state} under ${osDir}/data/${state.toLowerCase()}`); process.exit(1); }
const jurisdiction = `ocd-jurisdiction/country:us/state:${state.toLowerCase()}/government`;

const { rows } = await pool.query(
  `WITH seat AS (
     SELECT o.id AS office_id, ch.name AS chamber,
            -- Idaho keeps the House seat letter in the office title ("Representative, Seat A"), not in the district
            -- label; Open States writes the district as "8A". Append it so the seat check can see the seat.
            d.label || coalesce(substring(o.title from ',\\s*Seat\\s+([A-Z])$'), '') AS district_label
       FROM essentials.offices o JOIN essentials.chambers ch ON ch.id = o.chamber_id JOIN essentials.districts d ON d.id = o.district_id
      WHERE d.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND upper(d.state) = $1),
   seated AS (
     SELECT och.politician_id, p.full_name, s.chamber, s.district_label, 'seated' AS kind
       FROM essentials.office_current_holder och JOIN seat s ON s.office_id = och.office_id
       JOIN essentials.politicians p ON p.id = och.politician_id),
   cand AS (
     SELECT DISTINCT rc.politician_id, p.full_name, s.chamber, s.district_label, 'candidate' AS kind
       FROM essentials.race_candidates rc
       JOIN essentials.races r ON r.id = rc.race_id JOIN essentials.elections e ON e.id = r.election_id
       JOIN seat s ON s.office_id = r.office_id JOIN essentials.politicians p ON p.id = rc.politician_id
      WHERE rc.politician_id IS NOT NULL AND e.election_date >= DATE '2026-01-01')
   SELECT x.*, (SELECT array_agg(m.id_value ORDER BY m.id_value) FROM essentials.legislative_politician_id_map m
                 WHERE m.politician_id = x.politician_id AND m.id_type = 'openstates'
                   AND m.match_method IN ('seat', 'id_crosswalk', 'manual')) AS os_ids
     FROM (SELECT * FROM seated UNION ALL SELECT * FROM cand) x`, [state]);
await pool.end();

// Our district label -> the district as the YAML writes it: a number with any letter ("State House District 12A",
// "State Legislative Subdistrict 1A"), or, for a named district (MA), the name without " District".
// districtKey() then folds case and punctuation on both sides.
const seatDistrict = (label: string): string | null => {
  const m = /district\s+0*(\d+[a-z]?)\b/i.exec(label);  // "State House District 8A" (ID: label + the title's seat letter)
  if (m) return m[1].toUpperCase();
  // Alaska's Senate districts are letters ("State Senate District A"); Open States writes "A". Without this the name
  // fallback kept the whole label, and the seat check was blind for all 20 AK senators (2026-12-05, batch 6).
  const letter = /district\s+([a-z])$/i.exec(label);
  if (letter) return letter[1].toUpperCase();
  const name = label.replace(/\s+district$/i, '').trim();
  return name || null;
};

// One entry per person: a seated legislator who is also a candidate is matched by the seat first.
const byPerson = new Map<string, Entry & { osIds: string[] }>();
for (const r of rows) {
  const e = byPerson.get(r.politician_id) ?? { politician_id: r.politician_id, full_name: r.full_name, kinds: new Set<string>(), seats: [], osIds: r.os_ids ?? [] };
  e.kinds.add(r.kind);
  if (r.kind === 'seated') e.seats.push({ chamber: r.chamber, district: seatDistrict(r.district_label ?? '') });
  byPerson.set(r.politician_id, e);
}

// Our chamber names → upper/lower, from the YAML of the seated members whose id resolves to a unique person.
const byId = new Map(people.map((p) => [p.id, p]));
const learned = learnChamberTypes([...byPerson.values()].flatMap((e) => (e.osIds.length === 1 && byId.has(e.osIds[0]) ? e.seats.map((s) => ({ ...s, person: byId.get(e.osIds[0])! })) : [])));
if (learned.conflicts.length) { console.error(`chamber types disagree in the YAML; refusing to guess:\n  ${learned.conflicts.join('\n  ')}`); process.exit(1); }
console.log(`chambers (from the YAML): ${Object.entries(learned.map).map(([k, v]) => `${k} = ${v}`).join('; ')}`);
for (const o of learned.outliers) console.log(`  chamber outlier: ${o}`);

const proposals = [...byPerson.values()].map((e) => {
  const m = matchPerson(e, people, e.osIds, learned.map);
  const sp = m.os ? spansOf(m.os, jurisdiction) : { spans: [], flags: [] };
  const flags = [...m.flags, ...sp.flags];
  return { politician_id: e.politician_id, full_name: e.full_name, kinds: [...e.kinds].sort(), openstates_id: m.os?.id ?? null, openstates_name: m.os?.name ?? null,
    match: m.method || null, flags, spans: sp.spans, source: m.os ? `OpenStates people @${OS_COMMIT} ${m.os.id} (${m.method})` : null };
});

writeFileSync(out, JSON.stringify({ state, openstates_commit: OS_COMMIT, generated_at: new Date().toISOString(), proposals }, null, 2));
const matched = proposals.filter((p) => p.openstates_id);
const spans = matched.flatMap((p) => p.spans);
const closed = spans.filter((s) => s.service_end);
console.log(`${state}: ${proposals.length} people (${proposals.filter((p) => p.kinds.includes('seated')).length} seated, ${proposals.filter((p) => !p.kinds.includes('seated')).length} candidates only)`);
console.log(`  matched ${matched.length}; spans ${spans.length} (closed ${closed.length}, closed with unknown start ${closed.filter((s) => s.start_precision === 'unknown').length})`);
console.log(`  people with a closed span in the OTHER chamber from a current seat: ${matched.filter((p) => { const cur = p.spans.filter((s) => !s.service_end).map((s) => s.chamber); return p.spans.some((s) => s.service_end && cur.length && !cur.includes(s.chamber)); }).length}`);
const flagCounts = new Map<string, number>(); for (const p of proposals) for (const f of p.flags) flagCounts.set(f, (flagCounts.get(f) ?? 0) + 1);
console.log(`  flags: ${[...flagCounts].map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
const seatedProps = proposals.filter((p) => p.kinds.includes('seated'));
const methodOf = (p: (typeof proposals)[number]) => (!p.match ? 'unmatched' : p.match.startsWith('openstates id') ? 'id' : p.match.startsWith('seat') ? 'seat' : 'name');
for (const [label, set] of [['seated', seatedProps], ['candidates only', proposals.filter((p) => !p.kinds.includes('seated'))]] as const) {
  const c = { id: 0, seat: 0, name: 0, unmatched: 0 }; for (const p of set) c[methodOf(p)]++;
  console.log(`  ${label}: by id ${c.id}, by seat ${c.seat}, by name ${c.name}, unmatched ${c.unmatched}`);
}
const starts = seatedProps.flatMap((p) => p.spans.map((s) => s.service_start).filter((d): d is string => !!d)).sort();
console.log(`  seated: spans with unknown start ${seatedProps.flatMap((p) => p.spans).filter((s) => s.start_precision === 'unknown').length}; earliest known start ${starts[0] ?? 'none'}`);
