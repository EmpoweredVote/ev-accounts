#!/usr/bin/env node
// THE CERTIFIED READ. Los Angeles certified the November 3, 2026 General Election on 2026-11-27
// and published the Statement of Votes Cast the same evening. Everything in this directory before
// now was read from `results.lavote.gov`, which is the live unofficial feed.
//
// 🔴🔴 RE-RUNNING `analyse-calls.mjs` IS NOT A CERTIFIED PASS. It reads the same feed the
//    2026-11-30 table was built from, so it would re-read the unofficial numbers and agree with
//    itself — and the agreement would look like confirmation. The certified numbers are a
//    different document and have to be read as one.
//
// 🟢 WHY THE EXCEL ARCHIVE AND NOT THE PDF. `4348_scv_excelv2.zip` is 409 workbooks, one per
//    contest, and each one NAMES ITS OWN COLUMNS in a header row — so there is no coordinate
//    pairing to get wrong, which is the whole family of defect the PDF reader exists to dodge.
//    Better still, every filename and every workbook carries the county's own CONTEST ID
//    (`cc10541`), which is the key our `analysis-*.json` anchors already hold. The contests are
//    joined on that id and never on a title.
//
// 🔴🔴 THERE IS NO GRAND TOTAL ROW. The file is per precinct, and each precinct prints THREE rows:
//    POLLING PLACE, VBM PORTION and TOTAL. A reader that sums every row double-counts every vote
//    in the county. The contest total is the sum of the TOTAL rows alone, and `--control` below
//    exists to prove that filter is load-bearing rather than decorative.
//
// Usage, from backend/:
//   node data/wave3-december-calls-2026/read-certified-sov.mjs [--json out.json] [--control] [--verbose]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import path from 'node:path';

const require = createRequire(path.join(process.cwd(), 'package.json'));
const AdmZip = require('adm-zip');
const XLSX = require('xlsx');

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const ZIP = path.join(HERE, 'raw', 'sov-4348-excel-2026-11-27.zip');
const UNOFFICIAL = path.join(HERE, 'analysis-2026-11-30.json');
const ji = process.argv.indexOf('--json');
const JSON_OUT = ji === -1 ? null : process.argv[ji + 1];
const CONTROL = process.argv.includes('--control');
const VERBOSE = process.argv.includes('--verbose');

const FIXED = ['LOCATION', 'PRECINCT', 'SERIAL', 'BALLOT GROUP', 'VOTE BY MAIL ONLY', 'REGISTRATION', 'TYPE', 'BALLOTS CAST'];
const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\d[\d,]*$/.test(v.trim()) ? Number(v.replace(/,/g, '')) : null);
const norm = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,'’"]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

// 🔴🔴 THE TWO DOCUMENTS DO NOT SPELL A NAME THE SAME WAY, AND THE FIRST RUN OF THIS FILE REPORTED
//    26 RACES WHOSE WINNERS HAD "MOVED" BECAUSE OF IT. The certified sheet abbreviates given names
//    — our `MARIA D VILLA LATHROP` is its `M D VILLA LATHROP`, our `ROSEMARY T MORRISON` is
//    `R T MORRISON` — and it drops nicknames, accents and one side of a hyphen
//    (`ROGELIO "ROGER" BAÑUELOS`, `REBECCA HAMBURG CAPPY` vs `HAMBURG-CAPPY`). Every one of those
//    26 was a spelling, not a result. ▶ Match on FIRST INITIAL + LAST NAME, treat a hyphen as a
//    space, drop quoted and bracketed nicknames and the honorifics the county prints, and keep a
//    generational suffix with the surname. ⚠ Two candidates in one contest can collide under that
//    key, so the key is ASSERTED UNIQUE per contest and the run stops if it is not.
const SUFFIX = new Set(['jr', 'sr', 'ii', 'iii', 'iv']);
const TITLE = new Set(['mr', 'mrs', 'ms', 'dr', 'miss']);
function nameKey(s) {
  const t = norm(String(s ?? '').replace(/["“”][^"“”]*["“”]/g, ' ').replace(/\([^)]*\)/g, ' ').replace(/-/g, ' '))
    .split(' ').filter((x) => x && !TITLE.has(x));
  if (!t.length) return null;
  const sfx = []; while (t.length > 1 && SUFFIX.has(t[t.length - 1])) sfx.unshift(t.pop());
  if (t.length < 2) return `?|${t[0]}${sfx.length ? ` ${sfx.join(' ')}` : ''}`;
  return `${t[0][0]}|${t[t.length - 1]}${sfx.length ? ` ${sfx.join(' ')}` : ''}`;
}

const zip = new AdmZip(ZIP);
const entries = zip.getEntries();
const byContest = new Map();
for (const e of entries) {
  const m = /-cc(\d+)\.xls$/i.exec(e.entryName);
  if (m) byContest.set(m[1], e);
}
// 🔴 ARCHIVE CONTROL. An empty or wrong archive would make every "contest not found" below
//    vacuous, and a zip that failed to open reads exactly like a county that published nothing.
if (entries.length < 100) throw new Error(`only ${entries.length} files in the archive — it did not open, or it is the wrong one`);
if (byContest.size < 100) throw new Error(`only ${byContest.size} candidate contests (cc*) in ${entries.length} files — the id pattern no longer matches`);
console.log(`archive — ${entries.length} workbooks, ${byContest.size} candidate contests (the rest are ballot measures and judicial retentions)`);

/** Read one contest workbook into { title, contest_id, precincts, ballots_cast, candidates }. */
function readContest(id, { sumEverything = false } = {}) {
  const entry = byContest.get(id);
  if (!entry) return null;
  const wb = XLSX.read(entry.getData(), { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null });

  // 🔴 THE FILE MUST SAY WHICH CONTEST IT IS. Trusting the filename alone would make a renamed or
  //    mis-shipped file read as the contest we asked for — the whole point of keying on the id.
  const idCell = rows.slice(0, 4).flat().map((c) => String(c ?? '').trim()).find((c) => /^cc\d+$/i.test(c));
  if (!idCell) throw new Error(`${entry.entryName}: no cc id inside the workbook`);
  if (idCell.slice(2) !== id) throw new Error(`${entry.entryName}: workbook says ${idCell}, the filename says cc${id}`);
  const title = String(rows[1]?.[0] ?? '').trim();

  const h = rows.findIndex((r) => r && String(r[0]).trim() === 'LOCATION' && r.includes('TYPE'));
  if (h === -1) throw new Error(`${entry.entryName}: no header row`);
  const header = rows[h].map((c) => String(c ?? '').trim());
  for (const f of FIXED) if (!header.includes(f)) throw new Error(`${entry.entryName}: header has no "${f}" column`);
  const iType = header.indexOf('TYPE');
  const iCast = header.indexOf('BALLOTS CAST');
  const iPrecinct = header.indexOf('PRECINCT');
  const cands = header.map((n, i) => ({ name: n, i })).filter((c) => c.name && !FIXED.includes(c.name));
  if (!cands.length) throw new Error(`${entry.entryName}: no candidate columns beyond the fixed ones`);

  const body = rows.slice(h + 1).filter((r) => r && r[iType]);
  const totals = new Map(cands.map((c) => [c.name, 0]));
  let cast = 0; let counted = 0; const precincts = new Set();
  let closureChecked = 0; const closureFailed = [];

  // 🔴 THE DOCUMENT CLOSES ITS OWN ARITHMETIC, SO MAKE IT CLOSE. Each precinct prints
  //    POLLING PLACE + VBM PORTION and then TOTAL. Those must agree, column by column — and
  //    checking it is the only way to know the row filter, the column mapping and the number
  //    parsing are all right at once. A tally has to say how many rows it summed (CLAUDE.md).
  const byPrecinct = new Map();
  for (const r of body) {
    const key = `${r[iPrecinct]}|${r[header.indexOf('SERIAL')]}`;
    if (!byPrecinct.has(key)) byPrecinct.set(key, []);
    byPrecinct.get(key).push(r);
  }
  for (const [key, rs] of byPrecinct) {
    const tot = rs.find((r) => String(r[iType]).trim() === 'TOTAL');
    const parts = rs.filter((r) => String(r[iType]).trim() !== 'TOTAL');
    if (!tot || !parts.length) continue;
    for (const col of [iCast, ...cands.map((c) => c.i)]) {
      const t = num(tot[col]) ?? 0;
      const p = parts.reduce((a, r) => a + (num(r[col]) ?? 0), 0);
      closureChecked++;
      if (t !== p) closureFailed.push(`${key} col ${header[col]}: TOTAL ${t} but parts sum to ${p}`);
    }
  }

  for (const r of body) {
    const type = String(r[iType]).trim();
    if (!sumEverything && type !== 'TOTAL') continue;
    counted++;
    precincts.add(String(r[iPrecinct]));
    cast += num(r[iCast]) ?? 0;
    for (const c of cands) totals.set(c.name, totals.get(c.name) + (num(r[c.i]) ?? 0));
  }
  return { contest_id: id, file: entry.entryName, title, precincts: precincts.size, rows_summed: counted,
           ballots_cast: cast, closure_checked: closureChecked, closure_failed: closureFailed,
           candidates: [...totals].map(([name, votes]) => ({ name, votes })).sort((a, b) => b.votes - a.votes) };
}

// ─── read every contest our table knows about ───────────────────────────────────────────────
const unofficial = require(UNOFFICIAL);
const wanted = [...new Set(unofficial.report.map((r) => r.anchor?.contest_id).filter(Boolean).map(String))];
const certified = {};
const missing = [];
let closureChecked = 0; const closureFailed = [];
for (const id of wanted) {
  if (!/^\d+$/.test(id)) { missing.push(id); continue; }   // the San Bernardino slice carries a label, not an LA id
  const c = readContest(id);
  if (!c) { missing.push(id); continue; }
  certified[id] = c;
  closureChecked += c.closure_checked;
  closureFailed.push(...c.closure_failed.map((f) => `cc${id} ${f}`));
}
console.log(`read ${Object.keys(certified).length} of ${wanted.length} contests our table anchors to${missing.length ? `  (missing: ${missing.join(', ')})` : ''}`);
console.log(`precinct arithmetic: ${closureChecked} column totals checked, ${closureFailed.length} failed`);
if (closureFailed.length) { for (const f of closureFailed.slice(0, 10)) console.error(`  🔴 ${f}`); throw new Error('the document does not close its own arithmetic — the read is wrong'); }

// 🔴 POSITIVE CONTROL ON THE ROW FILTER. "TOTAL only" is the load-bearing decision in this file;
//    if it were quietly wrong, every number would still look like a plausible vote count. Sum the
//    POLLING PLACE and VBM rows as well and the totals must come out DOUBLE. A filter that makes
//    no difference is not a filter, and this run would be summing the county twice.
if (CONTROL) {
  const id = wanted.find((w) => /^\d+$/.test(w) && byContest.has(w));
  const good = readContest(id);
  const bad = readContest(id, { sumEverything: true });
  const g = good.candidates.reduce((a, c) => a + c.votes, 0);
  const b = bad.candidates.reduce((a, c) => a + c.votes, 0);
  console.log(`\ncontrol on cc${id}: TOTAL-only ${g} votes over ${good.rows_summed} rows; every row ${b} over ${bad.rows_summed} rows`);
  if (b !== g * 2) throw new Error(`the control did not double the count (${b} vs ${g}) — the TYPE filter is not doing what this file says it does`);
  console.log('control OK — the TYPE filter is load-bearing: without it every vote is counted twice');
}

// ─── certified against unofficial ───────────────────────────────────────────────────────────
const findings = []; const moved = []; const shrank = [];
let compared = 0; let candidateRows = 0; let votesAdded = 0;
for (const race of unofficial.report) {
  const id = String(race.anchor?.contest_id ?? '');
  const c = certified[id];
  if (!c) continue;
  compared++;
  const seats = race.seats;
  // the key must separate this contest's own candidates before it is used to join anything
  const keys = c.candidates.map((x) => nameKey(x.name));
  if (new Set(keys).size !== keys.length) throw new Error(`cc${id} ${race.district}: two candidates collide on first-initial+surname (${keys.join(', ')}) — the join key cannot tell them apart`);
  const before = race.ranked.filter((r) => r.outcome === 'won').map((r) => nameKey(r.name)).sort();
  const after = c.candidates.slice(0, seats).map((r) => nameKey(r.name)).sort();
  const tie = c.candidates.length > seats && c.candidates[seats - 1].votes === c.candidates[seats].votes;
  let ourVotes = 0; let theirVotes = 0;
  for (const r of race.ranked) {
    const hit = c.candidates.find((x) => nameKey(x.name) === nameKey(r.name));
    if (!hit) { findings.push(`cc${id} ${race.district}: "${r.name}" is in our table and not in the certified sheet`); continue; }
    candidateRows++; votesAdded += hit.votes - r.votes; ourVotes += r.votes; theirVotes += hit.votes;
  }
  // 🔴🔴 THE PRECINCT FILE IS SHORT ON PURPOSE, AND THE COUNTY SAYS SO. Its own results page:
  //    "Records containing voter selection in precincts with 1 ballot cast has been redacted to
  //    protect a voter's right to cast a secret ballot." So a sum over precincts is BELOW the
  //    contest total by one ballot for every redacted precinct — which is why this file does not
  //    treat the precinct sum as the contest's total, and why a vote count is not what it reads
  //    the document for. ▶ But the explanation has to be TESTED, not recited: a ballot can carry
  //    at most `seats` votes in this contest, so the votes missing can never exceed the ballots
  //    missing times the seats. Anything beyond that is a different defect wearing redaction's
  //    clothes, and the run stops.
  const ballotsShort = (race.anchor?.ballots ?? null) === null ? null : race.anchor.ballots - c.ballots_cast;
  const votesShort = ourVotes - theirVotes;
  if (votesShort > 0) {
    shrank.push({ contest: id, district: race.district, ours: ourVotes, certified: theirVotes, delta: -votesShort,
                  ballots_feed: race.anchor?.ballots ?? null, ballots_sov: c.ballots_cast, ballots_short: ballotsShort, seats });
    if (ballotsShort !== null && votesShort > ballotsShort * seats) {
      findings.push(`cc${id} ${race.district}: ${votesShort} votes missing from the precinct sum but only ${ballotsShort} ballots — more than ${seats} seat(s) per ballot allows, so redaction does not explain it`);
    }
  }
  if (ballotsShort !== null && ballotsShort < 0) findings.push(`cc${id} ${race.district}: the certified precinct file holds ${-ballotsShort} MORE ballots than the feed — the feed read was stale or the contest is not the same one`);
  const same = before.length === after.length && before.every((n, i) => n === after[i]);
  if (!same) moved.push({ contest: id, district: race.district, office_id: race.office_id, seats,
                          unofficial: before, certified: after,
                          margin: c.candidates.length > seats ? c.candidates[seats - 1].votes - c.candidates[seats].votes : null });
  if (tie) findings.push(`cc${id} ${race.district}: the ${seats}th and ${seats + 1}th candidates are TIED on the certified count`);
}

console.log(`\ncompared ${compared} race rows, ${candidateRows} candidate totals`);
console.log(`certified minus unofficial, summed over every candidate: ${votesAdded >= 0 ? '+' : ''}${votesAdded} votes`);
console.log(`races whose winner set MOVED between the two reads: ${moved.length}`);
const explained = shrank.filter((x) => x.ballots_short !== null && -x.delta <= x.ballots_short * x.seats).length;
console.log(`contests whose precinct sum is BELOW the feed: ${shrank.length}, of which ${explained} are within what the missing ballots can carry`);
console.log(`  ballots absent from the precinct files, summed over those contests: ${shrank.reduce((a, x) => a + (x.ballots_short ?? 0), 0)}`);
for (const s2 of shrank.slice(0, 6)) console.log(`     cc${s2.contest} ${s2.district}: ${-s2.delta} votes over ${s2.ballots_short} ballot(s), ${s2.seats} seat(s)`);
for (const m of moved) {
  console.log(`  🔴 ${m.district} (cc${m.contest}, ${m.seats} seat(s))`);
  console.log(`       unofficial: ${m.unofficial.join(', ')}`);
  console.log(`       certified : ${m.certified.join(', ')}`);
}
if (findings.length) { console.log(`\n🔴 ${findings.length} finding(s):`); for (const f of findings) console.log(`  ${f}`); }
if (VERBOSE) for (const [id, c] of Object.entries(certified)) console.log(`  cc${id} ${c.title} — ${c.precincts} precincts, ${c.ballots_cast} ballots, ${c.candidates.map((x) => `${x.name} ${x.votes}`).join(' | ')}`);

if (JSON_OUT) {
  writeFileSync(JSON_OUT, `${JSON.stringify({ generated: new Date().toISOString(),
    source: { archive: path.basename(ZIP), published: '2026-11-27T17:43 Pacific (Last-Modified on content.lavote.gov)',
              what: 'Los Angeles County RR/CC certified Statement of Votes Cast, November 3 2026 General Election, Excel format' },
    contests_read: Object.keys(certified).length, missing, closure_checked: closureChecked,
    votes_added_vs_unofficial: votesAdded, winner_sets_moved: moved, findings, certified }, null, 1)}\n`);
  console.log(`\nwrote ${JSON_OUT}`);
}
process.exit(findings.length || moved.length ? 1 : 0);
