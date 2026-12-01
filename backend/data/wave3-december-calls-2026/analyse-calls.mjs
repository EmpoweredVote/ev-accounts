#!/usr/bin/env node
// Rank every December 2026 California handover contest against the FINAL county count, and
// say which are decided.
//
// DERIVED FROM `../ca-special-districts-2026-results/analyse-results.mjs` (CC_0377), which is
// left untouched because it is the record of what that migration actually ran. The join, the
// name matching, the title gate, the seat-number gate and the text-results second reading are
// that file's and are unchanged. Three things are different:
//
//  1. 🔴 THE OUTSTANDING-BALLOT FIGURE IS NO LONGER A CONSTANT IN THE SOURCE. It is read from
//     `count-basis-<stamp>.json`, which carries the figure, the publisher, the date, how it was
//     read and the positive control that proves the column discriminates. A number that decides
//     every call in the file should not be a literal somebody has to remember to edit.
//
//  2. 🔴🔴 BOTH COUNTIES NOW PUBLISH ZERO REMAINING, SO THE BOUND IS ZERO — AND THAT IS EXACTLY
//     WHEN THIS FILE MUST NOT CALL ANYTHING. A zero bound makes a one-vote lead "safe" by
//     arithmetic, which is true about uncounted ballots and says nothing about a canvass
//     correction or a tie resolved by lot. Every one of these handovers falls AFTER the county
//     certifies, so the certified count is available before any term begins and is strictly
//     better evidence than a call. This file therefore produces the EXPECTED result and pins
//     it; the recording migration is written against the certified numbers.
//
//  3. 🟢 SAN BERNARDINO CAN BE BOUNDED FOR THE FIRST TIME. CC_0377 could not call Wrightwood CSD
//     at all, because that county published no outstanding estimate and the district straddles
//     the county line. The state's report now carries one for every county. ⚠ The county's own
//     page still says "Final Unofficial Election Night Results", so the two publishers do not
//     agree about San Bernardino and Wrightwood is held on that disagreement, not on arithmetic.
//
// Usage: node analyse-calls.mjs [dir] [stamp]
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2] || '.';
const stamp = process.argv[3] || '2026-11-30';
const SAFETY = Number(process.env.SAFETY || 3);
// A declared judgement, not a measurement: with a zero bound the arithmetic calls a one-vote
// lead, and this file refuses to. Anything under it is reported THIN and goes to a person.
const MIN_MARGIN = Number(process.env.MIN_MARGIN || 10);

const basis = JSON.parse(fs.readFileSync(path.join(dir, `count-basis-${stamp}.json`), 'utf8'));
const COUNTY = basis.counties;
for (const [name, c] of Object.entries(COUNTY)) {
  if (typeof c.cumulative_processed_ballots !== 'number' || typeof c.estimated_total_ballots_remaining !== 'number') {
    throw new Error(`count basis for ${name} is missing a number — the bound cannot be computed`);
  }
}

const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toUpperCase().replace(/["'.,]/g, '').replace(/\s+/g, ' ').trim();
const nameKeys = (s) => {
  const full = norm(s);
  const t = full.split(' ');
  return t.length > 2 ? [full, `${t[0]} ${t[t.length - 1]}`] : [full];
};
const sameName = (a, b) => nameKeys(a).some((k) => nameKeys(b).includes(k));
const unent = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
  .replace(/&#39;/g, "'").replace(/&rsquo;/g, "'").replace(/&quot;/g, '"');

// ── LA: the ballot (GetElectionData) joined to the counts (GetCounterData) ──
const raw = path.join(dir, 'raw');
const ed = JSON.parse(fs.readFileSync(path.join(raw, `la-election-data-${stamp}.json`), 'utf8'));
const cd = JSON.parse(fs.readFileSync(path.join(raw, `la-counter-data-${stamp}.json`), 'utf8'));
const votes = new Map(); const ctr = new Map();
for (const r of cd.Data) {
  if (r.ReferenceType === 'CAND') votes.set(r.ReferenceID, r.Value);
  else { if (!ctr.has(r.ReferenceID)) ctr.set(r.ReferenceID, {}); ctr.get(r.ReferenceID)[r.ReferenceType] = r.Value; }
}
const laContests = ed.Data.ContestGroups.flatMap((g) => g.Contests.map((c) => ({
  county: 'Los Angeles', group: g.Name, id: String(c.ID), title: c.Title, voteFor: c.VoteFor,
  note: c.AdditionalText || '', ballots: (ctr.get(c.ID) || {}).CBLT ?? null,
  candidates: (c.Candidates || []).map((k) => ({ name: k.Name, votes: votes.get(k.ID) ?? null })),
})));
const laTotal = laContests.flatMap((c) => c.candidates).reduce((a, b) => a + (b.votes || 0), 0);
if (laTotal < 1e6) throw new Error(`the LA join produced only ${laTotal} votes in all — GetCounterData did not attach`);

// ── LA second reading: the server-rendered text-results page, parsed independently ──
const txt = fs.readFileSync(path.join(raw, `la-text-results-${stamp}.html`), 'utf8');
const plain = unent(txt.replace(/<[^>]+>/g, '\n')).split('\n').map((s) => s.trim()).filter(Boolean);
const titleSet = new Set(laContests.map((c) => norm(c.title)));
const textVotes = new Map();
{
  let contest = null;
  for (let i = 0; i < plain.length; i++) {
    const line = plain[i];
    if (titleSet.has(norm(line))) { contest = norm(line); continue; }
    const m = /^(.*?)\s*\(([A-Z]{1,3})\)$/.exec(line);
    if (contest && m && /^[\d,]+$/.test(plain[i + 1] || '')) {
      textVotes.set(`${contest} :: ${norm(m[1])}`, Number(plain[i + 1].replace(/,/g, '')));
    }
  }
}
if (textVotes.size < 500) throw new Error(`the text-results second reading found only ${textVotes.size} candidate lines`);
for (const probe of ['LA CAÑADA IRRIGATION DISTRICT MEMBER BOARD OF DIRECTORS DIVISION 4 :: HELEN GRACE AVILA OLIVARES',
  'VALLEY COUNTY WATER DISTRICT MEMBER BOARD OF DIRECTORS :: ERIK PEÑA']) {
  const [a, b] = probe.split(' :: ');
  if (!textVotes.has(`${norm(a)} :: ${norm(b)}`)) {
    throw new Error(`the text-results index cannot see a line known to exist (${probe}) — every "absent" below would be vacuous`);
  }
}

// ── San Bernardino: one server-rendered page ──
const sbHtml = fs.readFileSync(path.join(raw, `sb-results-${stamp}.html`), 'utf8');
const sbPlain = unent(sbHtml.replace(/<[^>]+>/g, '\n')).split('\n').map((s) => s.trim()).filter(Boolean);
const sbContests = [];
for (let i = 0; i < sbPlain.length; i++) {
  const m = /^(.*?)\s*\(Vote for\s+(\d+)\)$/.exec(sbPlain[i]);
  if (!m) continue;
  const c = { county: 'San Bernardino', group: 'San Bernardino', id: `SB:${norm(m[1])}`, title: m[1],
    voteFor: `Vote for no more than ${['', 'one', 'two', 'three', 'four', 'five'][Number(m[2])] || m[2]}`,
    note: '', ballots: null, candidates: [] };
  for (let j = i + 1; j < sbPlain.length && j < i + 120; j++) {
    const cast = /^([\d,]+)\s*\/\s*([\d,]+)$/.exec(sbPlain[j]);
    if (cast && c.ballots === null) c.ballots = Number(cast[1].replace(/,/g, ''));
    if (/^Total Votes$/i.test(sbPlain[j])) break;
    if (/^[A-ZÀ-Þ][A-Za-zÀ-ÿ'".\- ]+$/.test(sbPlain[j])
      && /^[\d,]+$/.test(sbPlain[j + 1] || '') && /^[\d.]+%$/.test(sbPlain[j + 2] || '')) {
      c.candidates.push({ name: sbPlain[j], votes: Number(sbPlain[j + 1].replace(/,/g, '')) });
    }
  }
  if (c.candidates.length) sbContests.push(c);
}
if (sbContests.length < 10) throw new Error(`the San Bernardino parser found only ${sbContests.length} contests`);
// ⚠ The state says San Bernardino is COMPLETED; the county's own page still says otherwise.
const SB_SELF_DECLARES_FINAL = /Final\s+Unofficial\s+Election\s+Night\s+Results/i.test(sbHtml);

const allContests = [...laContests, ...sbContests];

// ── anchor each of our races on its candidate set ──
const ours = JSON.parse(fs.readFileSync(path.join(dir, `our-candidacies-${stamp}.json`), 'utf8'));
const byRace = new Map();
for (const r of ours) {
  if (!byRace.has(r.race_id)) byRace.set(r.race_id, { ...r, cands: [] });
  byRace.get(r.race_id).cands.push(r);
}

const report = [];
for (const race of byRace.values()) {
  const want = race.cands.map((c) => c.full_name);
  const hits = allContests.filter((c) => c.candidates.length > 0
    && c.candidates.every((k) => want.some((n) => sameName(n, k.name))));
  const handover = String(race.swearing_in_date).slice(0, 10);
  const row = { handover, already_seated: race.already_seated,
    district: race.district_label, office_title: race.office_title, office_id: race.office_id,
    race_id: race.race_id, seats: race.seats, is_vacant: race.is_vacant,
    recorded_result: race.cands.filter((c) => c.result === 'won').map((c) => c.full_name),
    anchor: null, count: null, ranked: null, problems: [], warnings: [], verdict: 'PROBLEM' };
  if (hits.length === 0) { row.problems.push('NO county contest has exactly this candidate set'); report.push(row); continue; }
  const counties = [...new Set(hits.map((h) => h.county))];
  if (hits.length > 1 && counties.length !== hits.length) {
    row.problems.push(`${hits.length} contests in ${counties.length} counties share this candidate set — two of them are in the same county`);
    report.push(row); continue;
  }
  const c = hits.length === 1 ? hits[0] : {
    county: counties.join(' + '), group: hits.map((h) => h.group).join(' + '),
    id: hits.map((h) => h.id).join(' + '), title: hits.map((h) => h.title).join(' + '),
    voteFor: hits[0].voteFor, note: `combined across ${counties.length} counties`,
    ballots: hits.every((h) => h.ballots !== null) ? hits.reduce((a, h) => a + h.ballots, 0) : null,
    candidates: hits[0].candidates.map((k) => ({ name: k.name,
      votes: hits.reduce((a, h) => a + (h.candidates.find((x) => sameName(x.name, k.name))?.votes ?? 0), 0),
      per_county: Object.fromEntries(hits.map((h) => [h.county, h.candidates.find((x) => sameName(x.name, k.name))?.votes ?? null])) })),
  };
  row.anchor = { county: c.county, contest_id: c.id, title: c.title, voteFor: c.voteFor, note: c.note,
    ballots: c.ballots, counties, per_county_ballots: Object.fromEntries(hits.map((h) => [h.county, h.ballots])) };
  if (hits.length === 1 && /shared with/i.test(c.note || '')) {
    row.problems.push(`the county flags this contest as shared ("${c.note}") and only one county's slice was found`);
  }

  const GENERIC = /^(SCHOOL|DISTRICT|UNIFIED|ELEMENTARY|UNION|HIGH|BOARD|GOVERNING|MEMBER|MEMBERS|TRUSTEE|TRUSTEES|AREA|EDUCATION|COMMUNITY|COLLEGE|CITY|MUNICIPAL|WATER|LIBRARY|AGENCY|SERVICES|IRRIGATION|DIVISION|DIRECTOR|DIRECTORS|GENERAL|ELECTION|SPECIAL|THE|AND|OF|NO|FOR)$/;
  const labelWords = norm(race.district_label).replace(/ - (DIVISION|TRUSTEE AREA) \d+$/, '')
    .split(' ').filter((w) => w.length > 2 && !GENERIC.test(w));
  const distinctive = labelWords.length ? labelWords
    : norm((race.government || '').split(',')[0]).split(' ').filter((w) => w.length > 2 && !GENERIC.test(w));
  const title = norm(c.title);
  const missing = distinctive.filter((w) => !title.includes(w));
  if (distinctive.length === 0) row.problems.push(`"${race.district_label}" has no distinctive word to check the title against`);
  else if (missing.length) row.problems.push(`title "${c.title}" does not name ${missing.join(', ')} from "${race.district_label}"`);

  const SEAT_OURS = /(?:DIVISION|TRUSTEE AREA|DISTRICT|SEAT)\s+(\d+)/;
  const SEAT_THEIRS = /(\d+)(?:ST|ND|RD|TH)\s+DISTRICT|(?:DIVISION|TRUSTEE AREA|DISTRICT|SEAT)(?:\s+NO)?\s+(\d+)/;
  const ourSeatNo = SEAT_OURS.exec(`${norm(race.district_label)} ${norm(race.office_title)}`)?.[1];
  const tm = SEAT_THEIRS.exec(title);
  const theirSeatNo = tm ? (tm[1] ?? tm[2]) : undefined;
  if (ourSeatNo && theirSeatNo && ourSeatNo !== theirSeatNo) row.problems.push(`we hold seat number ${ourSeatNo}, the county contest is number ${theirSeatNo}`);
  else if (ourSeatNo && !theirSeatNo) row.problems.push(`we hold seat number ${ourSeatNo} but "${c.title}" names no division or area`);

  for (const k of c.candidates) {
    const n = want.filter((x) => sameName(x, k.name));
    if (n.length > 1) row.problems.push(`"${k.name}" matches ${n.length} of our rows (${n.join(', ')})`);
  }
  const notOnBallot = want.filter((n) => !c.candidates.some((k) => sameName(n, k.name)));
  if (notOnBallot.length) row.warnings.push(`NOT ON THE COUNTY BALLOT: ${notOnBallot.join(', ')} — our rows came from the September nomination list; this candidacy needs its own disposition`);

  for (const h of hits.filter((x) => x.county === 'Los Angeles')) {
    for (const k of h.candidates) {
      const t = textVotes.get(`${norm(h.title)} :: ${norm(k.name)}`);
      if (t === undefined) row.problems.push(`${k.name}: absent from the text-results page`);
      else if (t !== k.votes) row.problems.push(`${k.name}: the API says ${k.votes}, the text page says ${t}`);
    }
  }

  const WORD = { one: 1, two: 2, three: 3, four: 4, five: 5 };
  const vf = /no more than (one|two|three|four|five)/i.exec(c.voteFor || '');
  const countySeats = vf ? WORD[vf[1].toLowerCase()] : 1;
  if (countySeats !== race.seats) row.problems.push(`we hold seats=${race.seats}, the county ballot says "${c.voteFor || 'vote for 1'}"`);

  const ranked = [...c.candidates].sort((a, b) => b.votes - a.votes)
    .map((k) => ({ ...k, rc: race.cands.find((x) => sameName(x.full_name, k.name)) }));
  const lead = ranked[race.seats - 1];
  const chase = ranked[race.seats];
  const margin = chase ? lead.votes - chase.votes : lead.votes;

  // ── the bound, per county, from the published remaining figures ──
  // Each county's remaining pile is apportioned by this contest's share of that county's
  // counted ballots and multiplied by SAFETY, then capped at the county's whole pile.
  let bound = 0; let bounded = true; const perCounty = {};
  for (const h of hits) {
    const b = COUNTY[h.county];
    if (!b || h.ballots === null) { bounded = false; perCounty[h.county] = null; continue; }
    const share = Math.ceil((h.ballots / b.cumulative_processed_ballots) * b.estimated_total_ballots_remaining);
    const add = Math.min(share * SAFETY, b.estimated_total_ballots_remaining);
    perCounty[h.county] = add; bound += add;
  }
  if (!bounded) row.problems.push('no published remaining-ballot figure for one of this contest’s counties — the margin cannot be bounded');
  if (counties.includes('San Bernardino') && SB_SELF_DECLARES_FINAL) {
    row.problems.push('San Bernardino’s own results page still reads "Final Unofficial Election Night Results" while the state reports the county COMPLETED — two publishers disagree about whether this count is final');
  }
  row.count = { ballots: c.ballots, bound: bounded ? bound : null, per_county_bound: perCounty,
    safety: SAFETY, min_margin: MIN_MARGIN, margin, unopposed: !chase };
  row.ranked = ranked.map((k, i) => ({ rank: i + 1, name: k.name, votes: k.votes, rc_id: k.rc?.rc_id,
    politician_id: k.rc?.politician_id, incumbent: k.rc?.is_incumbent, outcome: i < race.seats ? 'won' : 'lost' }));

  if (row.problems.length) row.verdict = 'PROBLEM';
  else if (!chase) row.verdict = 'UNOPPOSED';
  else if (margin === 0) row.verdict = 'TIE';
  else if (margin <= bound) row.verdict = 'WITHIN BOUND';
  else if (margin < MIN_MARGIN) row.verdict = 'THIN';
  else row.verdict = 'DECIDED';
  report.push(row);
}

const V = (v) => report.filter((r) => r.verdict === v);
const unseated = report.filter((r) => !r.already_seated);
const seated = report.filter((r) => r.already_seated);
console.log(`count basis ${stamp}: ` + Object.entries(COUNTY)
  .map(([n, c]) => `${n} ${c.cumulative_processed_ballots.toLocaleString()} counted / ${c.estimated_total_ballots_remaining.toLocaleString()} remaining`).join(' · ')
  + `  safety x${SAFETY}, min margin ${MIN_MARGIN}`);
console.log(`races ${report.length} — ${seated.length} already seated (regression check), ${unseated.length} not yet`);
for (const v of ['DECIDED', 'UNOPPOSED', 'THIN', 'TIE', 'WITHIN BOUND', 'PROBLEM']) {
  console.log(`  ${v.padEnd(13)} ${String(V(v).length).padStart(3)}   (of those, not yet seated: ${V(v).filter((r) => !r.already_seated).length})`);
}
fs.writeFileSync(path.join(dir, `analysis-${stamp}.json`),
  JSON.stringify({ generated: stamp, safety: SAFETY, min_margin: MIN_MARGIN, basis, report }, null, 1));
console.log(`\nwrote analysis-${stamp}.json`);
