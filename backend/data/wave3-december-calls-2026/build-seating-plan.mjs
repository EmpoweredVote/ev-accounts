#!/usr/bin/env node
// Build the two migrations' pinned blocks from the certified read and the booklet pass, so that
// no id, name, vote or date is typed by hand.
//
// 🔴 EVERY RESULT MIGRATION HAS TO TRANSCRIBE SOMETHING, BECAUSE THE COUNT IS NOT IN THE DATABASE.
//    What it must never do is transcribe it BY HAND. This emits the VALUES blocks from
//    `certified-2026-11-27.json` and `seats-up-2026-11-30.json`, prints the counts and the digests
//    the migrations pin, and refuses on any join it cannot make exactly once.
//
// Usage, from backend/:  node data/wave3-december-calls-2026/build-seating-plan.mjs [--write]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import 'dotenv/config';
import pg from 'pg';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const WRITE = process.argv.includes('--write');
const certified = require(path.join(HERE, 'certified-2026-11-27.json'));
const seatsUp = require(path.join(HERE, 'seats-up-2026-11-30.json'));
const analysis = require(path.join(HERE, 'analysis-2026-11-30.json'));

const SUFFIX = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);
const TITLE = new Set(['mr', 'mrs', 'ms', 'dr', 'miss']);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,'’"]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
function nameKey(s) {
  const t = norm(String(s ?? '').replace(/["“”][^"“”]*["“”]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/-/g, ' ')).split(' ').filter((x) => x && !TITLE.has(x));
  if (!t.length) return null;
  const sfx = []; while (t.length > 1 && SUFFIX.has(t[t.length - 1])) sfx.unshift(t.pop());
  if (t.length < 2) return `?|${t[0]}${sfx.length ? ` ${sfx.join(' ')}` : ''}`;
  return `${t[0][0]}|${t[t.length - 1]}${sfx.length ? ` ${sfx.join(' ')}` : ''}`;
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
const die = (m) => { console.error(`REFUSING: ${m}`); process.exit(1); };

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
await client.connect();

// ─── the offices this pass is for: a December handover with nobody seated into it ───────────
// 🔴 SCOPE IT TO THE SIXTY THE CERTIFIED COUNT SETTLES, AND NAME WHAT IS LEFT OUT. Eleven of the
//    71 unseated December offices are held back on purpose and each for its own reason: five are
//    shared with Kern, Ventura, Orange or San Bernardino and we hold only Los Angeles's slice of
//    the count; five had their election cancelled for insufficiency and belong to `CC_0557` and
//    the Norwalk chain; one is Lynwood Unified's two-vote margin. A pass that swept in "every
//    unseated office" would seat all eleven on a count that does not cover them.
const DECIDED = new Set(analysis.report.filter((r) => !r.already_seated && r.verdict === 'DECIDED').map((r) => r.race_id));
console.log(`scope: ${DECIDED.size} races the certified count settles (of ${new Set(analysis.report.filter((r) => !r.already_seated).map((r) => r.race_id)).size} unseated)`);

const { rows: unseatedAll } = await client.query(`
  SELECT sw.office_id, sw.swearing_in_date AS seat_date, o.title, d.label AS district, o.is_vacant,
         r.id AS race_id, r.seats
    FROM essentials.office_swearing_in sw
    JOIN essentials.offices o ON o.id = sw.office_id
    JOIN essentials.districts d ON d.id = o.district_id
    LEFT JOIN essentials.races r ON r.office_id = sw.office_id
    LEFT JOIN essentials.elections e ON e.id = r.election_id AND e.election_date = DATE '2026-11-03'
   WHERE sw.basis = 'statute'
     AND sw.swearing_in_date BETWEEN DATE '2026-12-01' AND DATE '2026-12-31'
     AND NOT EXISTS (SELECT 1 FROM essentials.office_terms t
                      WHERE t.office_id = sw.office_id AND t.term_start = sw.swearing_in_date)
     AND e.id IS NOT NULL
   ORDER BY d.label, o.title`);
const unseated = unseatedAll.filter((u) => DECIDED.has(u.race_id));

// the chairs the booklet pass says are up and not yet filled, per body
const atLargeBoards = new Map();
for (const b of seatsUp.boards) {
  const open = b.seats.filter((s) => !/already seated/.test(s.cycle_check));
  if (open.length) atLargeBoards.set(b.board, open);
}
const atLargeBoardsOpen = (district) => atLargeBoards.has(district);
console.log(`unseated December offices carrying a 2026-11-03 race: ${unseatedAll.length}; in scope: ${unseated.length}`);

// 🔴🔴 "THE OFFICE HAS NOBODY SEATED INTO IT" OVER-REPORTS AT AN AT-LARGE BOARD, AND IT IS NOT A
//    SMALL EFFECT. A multi-seat race hangs off ONE office row of the body, and that row need not
//    be one of the chairs the election fills. Mountain View Elementary is the proof: `CC_0456`
//    seated all three of its chairs on 2026-12-11, and the office its race hangs off
//    (`00df3089…`) is NOT one of them, so the office still looks unseated and always will.
//    ▶ For an at-large body the question is whether its CHAIRS are seated, never whether the
//    race-carrying office is. Boards with no open chair left are dropped here, by name.
const closedBoards = [];
const inScope = unseated.filter((u) => {
  if (u.seats === 1) return true;
  if (atLargeBoardsOpen(u.district)) return true;
  closedBoards.push(u.district);
  return false;
});
if (closedBoards.length) console.log(`at-large boards already fully seated, dropped: ${[...new Set(closedBoards)].join('; ')}`);

const { rows: cands } = await client.query(`
  SELECT rc.id AS rc_id, rc.race_id, rc.politician_id, rc.full_name, rc.result
    FROM essentials.race_candidates rc
   WHERE rc.race_id = ANY($1::uuid[])`, [inScope.map((u) => u.race_id)]);
const withResult = cands.filter((c) => c.result);
if (withResult.length) die(`${withResult.length} candidacies in this set already carry a result — this pass is for races with none`);

// contest id per race, from the ranked table's anchors
const contestOf = new Map();
for (const r of analysis.report) if (r.anchor?.contest_id) contestOf.set(r.race_id, String(r.anchor.contest_id));

// ─── 1. the certified result rows ───────────────────────────────────────────────────────────
const resultRows = [];
const byRace = new Map();
for (const c of cands) { if (!byRace.has(c.race_id)) byRace.set(c.race_id, []); byRace.get(c.race_id).push(c); }
for (const u of inScope) {
  if (resultRows.some((x) => x.race_id === u.race_id)) continue;   // one race can carry several offices
  const cid = contestOf.get(u.race_id);
  if (!cid) die(`${u.district} / ${u.title}: no contest id for race ${u.race_id}`);
  const cert = certified.certified[cid];
  if (!cert) die(`${u.district}: contest cc${cid} is not in the certified read`);
  const ours = byRace.get(u.race_id) ?? [];
  if (!ours.length) die(`${u.district}: race ${u.race_id} has no candidacies`);
  // join our candidacies to the certified sheet, exactly once each, in both directions
  const used = new Set();
  const paired = ours.map((o) => {
    const hits = cert.candidates.filter((x) => nameKey(x.name) === nameKey(o.full_name));
    if (hits.length !== 1) die(`${u.district}: "${o.full_name}" matches ${hits.length} certified rows (${cert.candidates.map((x) => x.name).join(', ')})`);
    if (used.has(hits[0].name)) die(`${u.district}: certified row "${hits[0].name}" matched twice`);
    used.add(hits[0].name);
    return { ...o, ballot_name: hits[0].name, votes: hits[0].votes };
  });
  if (used.size !== cert.candidates.length) {
    die(`${u.district}: the certified sheet has ${cert.candidates.length} candidates and we matched ${used.size} — ${cert.candidates.filter((x) => !used.has(x.name)).map((x) => x.name).join(', ')} is not in our data`);
  }
  paired.sort((a, b) => b.votes - a.votes);
  const seats = u.seats;
  if (paired.length <= seats) die(`${u.district}: ${paired.length} candidates for ${seats} seat(s) — an uncontested race does not belong in this pass`);
  if (paired[seats - 1].votes === paired[seats].votes) die(`${u.district}: seats ${seats} and ${seats + 1} are TIED on ${paired[seats].votes} — a tie is resolved by lot, not by this file`);
  paired.forEach((p, i) => resultRows.push({ district: u.district, office_title: u.title, contest: cid, race_id: u.race_id,
    rc_id: p.rc_id, politician_id: p.politician_id, ballot_name: p.ballot_name, votes: p.votes, rank: i + 1,
    outcome: i < seats ? 'won' : 'lost', seats, margin: paired[seats - 1].votes - paired[seats].votes }));
}
const races = new Set(resultRows.map((r) => r.race_id));
console.log(`certified result rows: ${resultRows.length} candidacies across ${races.size} races; ${resultRows.filter((r) => r.outcome === 'won').length} won`);

// ─── 2. the seating plan ────────────────────────────────────────────────────────────────────
// Rule 1: a re-elected sitting member keeps the chair they already hold.
// Rule 2: a lone newcomer takes the one free chair left.
// Rule 3: two or more newcomers are paired with the free chairs by name ascending against
//         office id ascending. Deterministic, and NOT a claim. (NOTES.md, ruling 2026-11-30.)
const seatings = [];
const multiDistricts = new Set();
for (const u of inScope) {
  const won = resultRows.filter((r) => r.race_id === u.race_id && r.outcome === 'won');
  if (u.seats === 1) {
    if (won.length !== 1) die(`${u.district}: ${won.length} winners for a single seat`);
    seatings.push({ office_id: u.office_id, politician_id: won[0].politician_id, seat_date: u.seat_date,
                    kind: 'single', district: u.district, who: won[0].ballot_name, chair_was: null });
    continue;
  }
  if (multiDistricts.has(u.district)) continue;
  multiDistricts.add(u.district);
  const chairs = atLargeBoards.get(u.district);
  if (!chairs) die(`${u.district}: a ${u.seats}-seat race with no chair assignment in seats-up-2026-11-30.json`);
  if (chairs.length !== u.seats) die(`${u.district}: the booklet says ${chairs.length} chairs are up, the race elects ${u.seats}`);
  const sitting = new Map(chairs.map((c) => [c.politician_id, c]));
  const free = chairs.filter((c) => !won.some((w) => w.politician_id === c.politician_id))
                     .sort((a, b) => (a.office_id < b.office_id ? -1 : 1));
  const newcomers = won.filter((w) => !sitting.has(w.politician_id))
                       .sort((a, b) => (nameKey(a.ballot_name) < nameKey(b.ballot_name) ? -1 : 1));
  if (free.length !== newcomers.length) die(`${u.district}: ${newcomers.length} newcomers and ${free.length} free chairs`);
  for (const w of won) {
    const own = sitting.get(w.politician_id);
    if (own) seatings.push({ office_id: own.office_id, politician_id: w.politician_id, seat_date: u.seat_date,
                             kind: 'at-large-keeps', district: u.district, who: w.ballot_name, chair_was: own.holder,
                             expect_holder: own.politician_id, chair_vacant: !!own.chair_now_vacant });
  }
  newcomers.forEach((w, i) => seatings.push({ office_id: free[i].office_id, politician_id: w.politician_id, seat_date: u.seat_date,
                                              kind: newcomers.length > 1 ? 'at-large-new-paired' : 'at-large-new',
                                              district: u.district, who: w.ballot_name, chair_was: free[i].holder,
                                              expect_holder: free[i].politician_id, chair_vacant: !!free[i].chair_now_vacant }));
}
const byOffice = new Set();
for (const s of seatings) { if (byOffice.has(s.office_id)) die(`office ${s.office_id} seated twice`); byOffice.add(s.office_id); }
const kinds = {};
for (const s of seatings) kinds[s.kind] = (kinds[s.kind] ?? 0) + 1;
const dates = {};
for (const s of seatings) { const d = s.seat_date.toISOString().slice(0, 10); dates[d] = (dates[d] ?? 0) + 1; }
console.log(`seatings: ${seatings.length} — ${JSON.stringify(kinds)}`);
console.log(`by handover date: ${JSON.stringify(dates)}`);

// chairs flagged vacant that this pass fills
const { rows: vac } = await client.query(
  `SELECT o.id, d.label, o.title FROM essentials.offices o JOIN essentials.districts d ON d.id = o.district_id
    WHERE o.is_vacant AND o.id = ANY($1::uuid[])`, [seatings.map((s) => s.office_id)]);
console.log(`offices in this plan still flagged is_vacant: ${vac.length}${vac.length ? ` — ${vac.map((v) => `${v.label} / ${v.title}`).join('; ')}` : ''}`);
await client.end();

// ─── digests the migrations pin ─────────────────────────────────────────────────────────────
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const resultDigest = md5(resultRows.map((r) => `${r.rc_id}|${r.outcome}|${r.votes}`).sort().join('\n'));
const seatDigest = md5(seatings.map((s) => `${s.office_id}|${s.politician_id}|${s.seat_date.toISOString().slice(0, 10)}`)
  .sort().join('\n'));
console.log(`\nCC_0558 results digest: ${resultDigest}  (${resultRows.length} rows)`);
console.log(`CC_0559 seating digest: ${seatDigest}  (${seatings.length} rows)`);

if (!WRITE) { console.log('\n(dry — pass --write to emit the SQL blocks)'); process.exit(0); }

// ─── emit ───────────────────────────────────────────────────────────────────────────────────
let a = '';
let lastRace = null;
for (const r of resultRows) {
  if (r.race_id !== lastRace) {
    a += `  -- ${r.district} — ${r.office_title}, ${r.seats} seat(s), cc${r.contest}; margin ${r.margin}\n`;
    lastRace = r.race_id;
  }
  a += `  (${q(r.district)}, '${r.race_id}'::uuid, '${r.rc_id}'::uuid, ${q(r.ballot_name)}, ${r.votes}, ${r.rank}, '${r.outcome}'),\n`;
}
writeFileSync(path.join(HERE, 'plan-CC_0558-results.sql'), `${a.replace(/,\n$/, ';\n')}`);

// Only the at-large chairs are emitted: the 45 single-seat offices are DERIVED in the migration
// from the certified winner, because one office with one seat and one winner leaves nothing to
// choose. What cannot be derived is which chair of an at-large body each winner takes — that is
// the booklet's answer, so it is pinned, together with the holder production must still show in
// that chair for the pin to be believed.
let b = '';
let lastDistrict = null;
const atLarge = seatings.filter((s) => s.kind !== 'single')
  .sort((x, y) => (x.district < y.district ? -1 : x.district > y.district ? 1 : x.office_id < y.office_id ? -1 : 1));
for (const s of atLarge) {
  if (s.district !== lastDistrict) { b += `  -- ${s.district}\n`; lastDistrict = s.district; }
  b += `  ('${s.office_id}'::uuid, '${s.politician_id}'::uuid, DATE '${s.seat_date.toISOString().slice(0, 10)}', `
     + `'${s.kind}', ${s.expect_holder ? `'${s.expect_holder}'::uuid` : 'NULL'}, ${s.chair_vacant ? 'true' : 'false'}),`
     + `  -- ${s.who}${s.chair_was && s.chair_was !== s.who ? ` ← ${s.chair_was}` : ''}${s.chair_vacant ? ' (chair vacant)' : ''}\n`;
}
writeFileSync(path.join(HERE, 'plan-CC_0559-seatings.sql'), `${b.replace(/,(  --[^\n]*)\n$/, ' $1\n')}`);
console.log(`at-large rows emitted: ${atLarge.length}`);
console.log('\nwrote plan-CC_0558-results.sql and plan-CC_0559-seatings.sql');
