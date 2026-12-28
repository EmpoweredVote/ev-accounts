/**
 * overlap-check.ts — compare what the Open States importer WOULD write for a session with the LegiScan rows we
 * already hold for it (Task 3.2, ADR 0010 § 3). Read-only: reads files and runs SELECTs; writes nothing.
 *
 *   npx tsx scripts/bill-history/openstates-import.ts --state WA --extract <dir> --sessions 2023-2024 \
 *     --include-held --emit <emit dir>
 *   npx tsx scripts/bill-history/overlap-check.ts --state WA --identifier 2023-2024 --emit <emit dir> \
 *     [--legiscan-dataset <LegiScan dataset folder>] [--votes <file.votes.jsonl>] [--out <report.json>]
 *     [--legiscan-emit <dir>]
 *
 *   --emit              the folder openstates-import.ts --emit wrote (<identifier>.bills.jsonl, .votes.jsonl).
 *   --votes             read the Open States votes from this file instead (the positive control's tampered copy).
 *   --legiscan-dataset  a LegiScan dataset folder on disk (…/vote/<roll_call_id>.json): the chamber of each LegiScan
 *                       roll call. Without it, or for a roll call not in it, the chamber is read from the question's
 *                       first word (House / Senate).
 *   --legiscan-emit     read the LegiScan side from the folder legiscan-disk-import.ts --emit wrote
 *                       (<legiscan session id>.bills.jsonl, .votes.jsonl) instead of the database: for a session not yet
 *                       loaded (task 4.IN-b). Then the database is not read at all.
 *   --zero-os-totals    control for the supplement's --stored-totals-unknown rule (rollCallPairing.ts pairUnknownTotals):
 *                       after the usual pairing, set every Open States roll call's totals to 0-0, pair again on members,
 *                       and print how many of the exact pairs it reproduces, pairs differently, adds, or refuses (by reason).
 *                       With --legiscan-dataset, the members each LegiScan roll call lists are read from its vote file.
 *                       Exit 1 on any pair the exact pass did not make (paired differently, or paired where it made
 *                       none) or on no pair at all; an exact pair refused (ambiguous) is counted, not a failure. Watch it
 *                       fail with a tampered --votes file.
 *   --no-chamber        pair without the chamber (bill, date and totals only), for sessions where Open States records
 *                       no chamber on its roll calls (IN 2017 and 2018). Measured, not assumed: the run prints how many
 *                       Open States roll calls lack a chamber, and key collisions are reported as usual.
 *
 * Roll calls are paired by bill number + date + chamber + yea and nay totals, never by order (in ACTION_TEXT_STATES, VA, by the
 * legislature's action text first: rollCallPairing.ts). A key shared by several
 * roll calls on one side (two amendments on one day with the same tally) is paired by fewest member disagreements and
 * reported as a collision. Roll calls left over go through two looser passes, each reported by name: same bill,
 * chamber and totals within 3 days ("date differs"), then same bill, chamber and date ("totals differ").
 *
 * Member votes are compared by politician id, for members both sides hold on a paired roll call. Open States says
 * `other` where LegiScan says absent or not voting, so a vote is compared as yea / nay / did-not-vote; exact-label
 * differences inside did-not-vote are counted apart and are not disagreements.
 *
 * Database reads: the LegiScan session's bills (idx_leg_bills_session) and votes (idx_leg_votes_session). Both were
 * EXPLAINed before this ran (2026-12-05): index scans, ~3k and ~174k rows. Never an unfiltered aggregate.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { legiscanSessionExternalId, loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import { billKey as sharedBillKey } from '../../src/lib/legiscanSeatCheck.js';
import { aliasNumber } from '../../src/lib/openstates/mergeHeld.js';
import type { BillPlan, VotePlan } from '../../src/lib/openstates/billHistory.js';
import { ACTION_TEXT_STATES, actionText, coarse, coreText, groupRollCalls as group, pairRollCalls, pairUnknownTotals, type Chamber, type PairPass, type RollCall } from '../../src/lib/openstates/rollCallPairing.js';

const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const state = arg('--state')?.toUpperCase();
const identifier = arg('--identifier');
const emitDir = arg('--emit');
if (!state || !identifier || !emitDir) {
  console.error('usage: --state XX --identifier <openstates session> --emit <dir> [--votes <file>] [--legiscan-dataset <dir>] [--out <file>]');
  process.exit(2);
}
const cw = loadCrosswalk().find((r) => r.state === state && r.identifier === identifier);
if (!cw || cw.legiscanSessionId === null) {
  console.error(`${state} ${identifier}: the crosswalk names no LegiScan session for it; nothing to compare`);
  process.exit(2);
}

const readJsonl = <T>(f: string): T[] => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as T);
const osBills = readJsonl<BillPlan>(path.join(emitDir, `${identifier}.bills.jsonl`));
const osVotesFile = arg('--votes') ?? path.join(emitDir, `${identifier}.votes.jsonl`);
const osVotes = readJsonl<VotePlan>(osVotesFile);

// --- LegiScan rows we hold.
interface LsVote { politician_id: string; external_vote_id: string; position: string; vote_date: string | null; yea_count: string; nay_count: string; vote_question: string; number: string }
interface LsBill { external_id: string; number: string; sponsor_id: string | null; cosponsors: string[] }
let sessionUuid: string;
let lsVotes: LsVote[];
let lsBills: LsBill[];
const lsEmit = arg('--legiscan-emit');
if (lsEmit) {
  // The planned LegiScan rows (same shapes as the Open States emit), mapped to the rows this check reads from the database.
  sessionUuid = `planned ${cw.legiscanSessionId}`;
  const lb = readJsonl<BillPlan>(path.join(lsEmit, `${cw.legiscanSessionId}.bills.jsonl`));
  const numberOf = new Map(lb.map((b) => [b.externalId, b.number]));
  lsBills = lb.map((b) => ({ external_id: b.externalId, number: b.number, sponsor_id: b.sponsorId, cosponsors: b.cosponsorIds }));
  lsVotes = readJsonl<VotePlan>(path.join(lsEmit, `${cw.legiscanSessionId}.votes.jsonl`)).map((v) => ({
    politician_id: v.politicianId, external_vote_id: v.externalVoteId, position: v.position, vote_date: v.voteDate,
    yea_count: String(v.yeaCount), nay_count: String(v.nayCount), vote_question: v.voteQuestion, number: numberOf.get(v.billExternalId) ?? v.billNumber,
  }));
  await pool.end();
} else try {
  const s = await pool.query(
    "SELECT id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 AND source = 'legiscan'",
    [jurisdictionFor(state), legiscanSessionExternalId(cw)],
  );
  if (s.rows.length !== 1) throw new Error(`LegiScan session ${cw.legiscanSessionId}: ${s.rows.length} rows in legislative_sessions`);
  sessionUuid = s.rows[0].id;
  lsVotes = (await pool.query(
    `SELECT v.politician_id, v.external_vote_id, v.position, to_char(v.vote_date, 'YYYY-MM-DD') AS vote_date,
            v.yea_count, v.nay_count, v.vote_question, b.number
       FROM essentials.legislative_votes v JOIN essentials.legislative_bills b ON b.id = v.bill_id
      WHERE v.session_id = $1`, [sessionUuid])).rows;
  lsBills = (await pool.query(
    `SELECT b.external_id, b.number, b.sponsor_id,
            ARRAY(SELECT c.politician_id::text FROM essentials.legislative_bill_cosponsors c WHERE c.bill_id = b.id) AS cosponsors
       FROM essentials.legislative_bills b WHERE b.session_id = $1`, [sessionUuid])).rows;
} finally {
  await pool.end();
}

// --- Roll calls on each side.
// Shared key: drops spaces and punctuation and a number's leading zeros (LegiScan writes IN Senate bills "SB0465",
// Open States "SB 465"; measured on IN 2025, where the old space-only key left 781 bills unpaired).
// Then the state's alias (mergeHeld.aliasNumber): CO's Open States numbers carry the year ("HB 25-1031" = "HB1031").
const billKey = (n: string) => sharedBillKey(aliasNumber(state!, n));
const lsDataset = arg('--legiscan-dataset');
// Without this a session that is not on this computer would only lose its chambers (`<datasets>/<ST>-<id>/<ST>/<session folder>`).
if (lsDataset && !fs.existsSync(lsDataset)) { console.error(`${lsDataset}: not here. Bring the session back first: npm run session -- session <ST>-<id>`); process.exit(2); }
function lsChamber(externalVoteId: string, question: string): { chamber: Chamber; from: 'dataset' | 'question' | 'none' } {
  const id = externalVoteId.replace(/^legiscan-/, '');
  if (lsDataset) {
    const f = path.join(lsDataset, 'vote', `${id}.json`);
    if (fs.existsSync(f)) {
      const c = JSON.parse(fs.readFileSync(f, 'utf8')).roll_call?.chamber;
      if (c === 'H' || c === 'A') return { chamber: 'lower', from: 'dataset' };
      if (c === 'S') return { chamber: 'upper', from: 'dataset' };
    }
  }
  if (/^House\b/.test(question)) return { chamber: 'lower', from: 'question' };
  if (/^Senate\b/.test(question)) return { chamber: 'upper', from: 'question' };
  return { chamber: null, from: 'none' };
}

const chamberFrom = { dataset: 0, question: 0, none: 0 };
const lsRc = group(lsVotes, (r) => r.external_vote_id, (r) => {
  const c = lsChamber(r.external_vote_id, r.vote_question);
  return { id: r.external_vote_id, bill: billKey(r.number), date: r.vote_date, chamber: c.chamber, yea: Number(r.yea_count), nay: Number(r.nay_count), question: r.vote_question };
}, (r) => r.politician_id, (r) => r.position);
for (const rc of lsRc.values()) chamberFrom[lsChamber(rc.id, rc.question).from]++;
const noChamber = argv.includes('--no-chamber');
const osRc = group(osVotes, (r) => r.externalVoteId, (r) => ({
  id: r.externalVoteId, bill: billKey(r.billNumber), date: r.voteDate, chamber: r.chamber as Chamber, yea: r.yeaCount, nay: r.nayCount, question: r.voteQuestion,
}), (r) => r.politicianId, (r) => r.position);

const osNoChamber = [...osRc.values()].filter((r) => r.chamber === null).length;
console.log(`Open States roll calls with no chamber: ${osNoChamber} of ${osRc.size}${noChamber ? ' (--no-chamber: pairing ignores the chamber)' : ''}`);

// --- Pairing (src/lib/openstates/rollCallPairing.ts; the legislature loader's gate pairs the same way).
interface Pair { os: RollCall; ls: RollCall; pass: PairPass; collision: boolean }
// ACTION_TEXT_STATES (VA): both sides carry LIS's action text with its tally; it pairs first, and two differing texts never
// pair (Open States' House floor totals leave out the Speaker, so totals alone pair the wrong roll call; rollCallPairing.ts).
const byText = ACTION_TEXT_STATES.has(state);
if (byText) console.log(`${state}: pairing on the legislature's action text first (ACTION_TEXT_STATES)`);
const pairing = pairRollCalls(osRc, lsRc, { ignoreChamber: noChamber, text: byText ? (r) => actionText(r.question) : undefined, core: byText ? (r) => coreText(r.question) : undefined });
const pairs: Pair[] = pairing.pairs.map((p) => ({ os: p.a, ls: p.b, pass: p.pass, collision: p.collision }));
const freeOs = pairing.freeA;
const freeLs = pairing.freeB;
const collisionGroups = pairing.collisionGroups;

// --- Control for the supplement's --stored-totals-unknown rule: the exact pairs must come back from members alone.
let zeroControlFailed = false;
if (argv.includes('--zero-os-totals')) {
  const exact = new Map(pairing.pairs.filter((p) => p.pass === 'exact').map((p) => [p.a.id, p.b.id]));
  const zeroed = new Map([...osRc].map(([id, r]) => [id, { ...r, yea: 0, nay: 0 }]));
  const listed = new Map<string, number>();
  if (lsDataset) for (const id of lsRc.keys()) {
    const f = path.join(lsDataset, 'vote', `${id.replace(/^legiscan-/, '')}.json`);
    if (fs.existsSync(f)) { const v = JSON.parse(fs.readFileSync(f, 'utf8')).roll_call?.votes; if (Array.isArray(v)) listed.set(id, v.length); }
  }
  const u = pairUnknownTotals(zeroed, lsRc, { ignoreChamber: noChamber, listed });
  const got = new Map(u.pairs.map((p) => [p.a.id, p.b.id]));
  const reproduced = [...exact].filter(([a, b]) => got.get(a) === b).length;
  const differently = [...exact].filter(([a, b]) => got.has(a) && got.get(a) !== b);
  const extra = [...got.keys()].filter((a) => !exact.has(a));
  const reasons: Record<string, number> = {};
  for (const [a, r] of u.refused) if (exact.has(a)) reasons[r] = (reasons[r] ?? 0) + 1;
  // A refusal only delays a gain (same-day roll calls whose members cannot tell them apart); a pair the exact pass did
  // not make is a wrong write. So: fails on any pair made differently or where the exact pass made none, or on no pair at all.
  zeroControlFailed = reproduced === 0 || differently.length > 0 || extra.length > 0;
  console.log(`ZERO-TOTALS CONTROL: Open States totals set to 0-0 (${zeroed.size} roll calls; LegiScan listed counts from the dataset ${listed.size} of ${lsRc.size})`);
  console.log(`  exact pairs ${exact.size} · paired again on members ${u.pairs.length} · reproduced ${reproduced} · paired differently ${differently.length} · paired where the exact pass did not ${extra.length} · exact pairs refused ${JSON.stringify(reasons)}`);
  for (const [a, b] of differently.slice(0, 10)) console.log(`    differently ${a}: exact ${b}, members ${got.get(a)}`);
  for (const a of extra.slice(0, 10)) console.log(`    extra ${a} = ${got.get(a)}`);
  console.log(`  ZERO-TOTALS CONTROL ${zeroControlFailed ? 'FAILED' : 'PASSED'}`);
}

// --- Member votes on paired roll calls.
interface Disagreement { politicianId: string; bill: string; date: string | null; chamber: Chamber; osVote: string; lsVote: string; osRollCall: string; lsRollCall: string; pass: Pair['pass'] }
const disagreeList: Disagreement[] = [];
let compared = 0, labelOnly = 0, osOnlyMembers = 0, lsOnlyMembers = 0;
const osOnlyByPid = new Map<string, number>(), lsOnlyByPid = new Map<string, number>();
for (const p of pairs) {
  for (const [pid, o] of p.os.votes) {
    const l = p.ls.votes.get(pid);
    if (l === undefined) { osOnlyMembers++; osOnlyByPid.set(pid, (osOnlyByPid.get(pid) ?? 0) + 1); continue; }
    compared++;
    if (coarse(o) !== coarse(l)) disagreeList.push({ politicianId: pid, bill: p.os.bill, date: p.os.date, chamber: p.os.chamber, osVote: o, lsVote: l, osRollCall: p.os.id, lsRollCall: p.ls.id, pass: p.pass });
    else if (o !== l) labelOnly++;
  }
  for (const pid of p.ls.votes.keys()) if (!p.os.votes.has(pid)) { lsOnlyMembers++; lsOnlyByPid.set(pid, (lsOnlyByPid.get(pid) ?? 0) + 1); }
}

// --- Why each leftover roll call has no partner.
const osBillSet = new Set(osBills.map((b) => billKey(b.number)));
const lsBillSet = new Set(lsBills.map((b) => billKey(b.number)));
const lsBillsWithRc = new Set([...lsRc.values()].map((r) => r.bill));
const osBillsWithRc = new Set([...osRc.values()].map((r) => r.bill));
function whyLs(r: RollCall): string {
  if (/\bCommittee\b/i.test(r.question)) return 'committee vote (Open States holds few committee votes)';
  if (!osBillSet.has(r.bill)) return 'bill not in Open States';
  if (!osBillsWithRc.has(r.bill)) return 'bill in Open States, but none of its roll calls has a held voter';
  if (r.chamber === null) return 'chamber unknown';
  return 'floor vote with no Open States roll call on that bill, chamber and date';
}
function whyOs(r: RollCall): string {
  if (!lsBillSet.has(r.bill)) return 'bill not in our LegiScan rows';
  if (!lsBillsWithRc.has(r.bill)) return 'bill in our LegiScan rows, but no roll call of it';
  return 'no LegiScan roll call on that bill, chamber and date';
}
const tally = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]);
const lsLeft = [...freeLs].map((id) => lsRc.get(id)!);
const osLeft = [...freeOs].map((id) => osRc.get(id)!);

// --- Bills and sponsors.
const osByNum = new Map(osBills.map((b) => [billKey(b.number), b]));
const lsByNum = new Map(lsBills.map((b) => [billKey(b.number), b]));
const both = [...osByNum.keys()].filter((k) => lsByNum.has(k));
const heldBoth = new Set([...new Set(osVotes.map((v) => v.politicianId))].filter((p) => new Set(lsVotes.map((v) => v.politician_id)).has(p)));
let sponsorSame = 0, sponsorDiff = 0, sponsorOsOnly = 0, sponsorLsOnly = 0;
let coSame = 0, coOsOnly = 0, coLsOnly = 0;
const sponsorDiffs: Array<{ bill: string; os: string | null; ls: string | null }> = [];
for (const k of both) {
  const o = osByNum.get(k)!, l = lsByNum.get(k)!;
  if (o.sponsorId && l.sponsor_id) { if (o.sponsorId === l.sponsor_id) sponsorSame++; else { sponsorDiff++; sponsorDiffs.push({ bill: k, os: o.sponsorId, ls: l.sponsor_id }); } }
  else if (o.sponsorId) sponsorOsOnly++;
  else if (l.sponsor_id) sponsorLsOnly++;
  // Everyone named on the bill, sponsor or cosponsor, restricted to people both sides hold.
  const os = new Set([o.sponsorId, ...o.cosponsorIds].filter((x): x is string => !!x && heldBoth.has(x)));
  const ls = new Set([l.sponsor_id, ...l.cosponsors].filter((x): x is string => !!x && heldBoth.has(x)));
  for (const x of os) { if (ls.has(x)) coSame++; else coOsOnly++; }
  for (const x of ls) if (!os.has(x)) coLsOnly++;
}

// --- Report.
const n = (x: number) => x.toLocaleString('en-US');
const byPass = (p: Pair['pass']) => pairs.filter((x) => x.pass === p).length;
console.log(`Overlap check ${state} ${identifier}: Open States (emitted, ${path.basename(osVotesFile)}) vs LegiScan session ${cw.legiscanSessionId} (${sessionUuid})`);
console.log(`\nRoll calls: Open States ${n(osRc.size)} · LegiScan ${n(lsRc.size)} (chamber from dataset ${n(chamberFrom.dataset)}, from question ${n(chamberFrom.question)}, unknown ${n(chamberFrom.none)})`);
console.log(`  paired ${n(pairs.length)}: ${byText ? `action text ${n(byPass('text'))} · core text ${n(byPass('core'))} · ` : ''}exact ${n(byPass('exact'))} · date differs ≤3 days ${n(byPass('date_differs'))} · totals differ ${n(byPass('totals_differ'))} · in a key collision ${n(pairs.filter((p) => p.collision).length)} (${n(collisionGroups)} groups)`);
console.log(`  unpaired LegiScan ${n(lsLeft.length)}:`);
for (const [why, c] of tally(lsLeft.map(whyLs))) console.log(`    ${n(c).padStart(6)}  ${why}`);
console.log(`  unpaired Open States ${n(osLeft.length)}:`);
for (const [why, c] of tally(osLeft.map(whyOs))) console.log(`    ${n(c).padStart(6)}  ${why}`);
console.log(`\nMember votes compared (paired roll calls, member held on both sides): ${n(compared)}`);
console.log(`  disagreements (yea / nay / did-not-vote): ${n(disagreeList.length)}`);
console.log(`  label-only differences inside did-not-vote (Open States "other" vs LegiScan absent / not voting): ${n(labelOnly)}`);
console.log(`  on a paired roll call, held by one side only: Open States ${n(osOnlyMembers)} (${osOnlyByPid.size} people) · LegiScan ${n(lsOnlyMembers)} (${lsOnlyByPid.size} people)`);
for (const d of disagreeList.slice(0, 25)) console.log(`    ${d.politicianId} ${d.bill} ${d.date} ${d.chamber} [${d.pass}]: Open States ${d.osVote}, LegiScan ${d.lsVote} (${d.osRollCall} / ${d.lsRollCall})`);
if (disagreeList.length > 25) console.log(`    … ${n(disagreeList.length - 25)} more (see --out)`);
console.log(`\nBills: Open States ${n(osBills.length)} · LegiScan ${n(lsBills.length)} · both ${n(both.length)} · Open States only ${n(osBills.length - both.length)} · LegiScan only ${n(lsBills.length - both.length)}`);
console.log(`  primary sponsor (bills on both sides): same ${n(sponsorSame)} · different ${n(sponsorDiff)} · Open States only ${n(sponsorOsOnly)} · LegiScan only ${n(sponsorLsOnly)}`);
console.log(`  sponsors + cosponsors, people both sides hold (${heldBoth.size}): same ${n(coSame)} · Open States only ${n(coOsOnly)} · LegiScan only ${n(coLsOnly)}`);

const out = arg('--out');
if (out) {
  fs.writeFileSync(out, JSON.stringify({
    state, identifier, legiscanSession: cw.legiscanSessionId, votesFile: osVotesFile,
    rollCalls: { os: osRc.size, ls: lsRc.size, paired: pairs.length, text: byPass('text'), exact: byPass('exact'), dateDiffers: byPass('date_differs'), totalsDiffer: byPass('totals_differ'), collisionGroups },
    unpairedLs: lsLeft.map((r) => ({ id: r.id, bill: r.bill, date: r.date, chamber: r.chamber, yea: r.yea, nay: r.nay, question: r.question, why: whyLs(r) })),
    unpairedOs: osLeft.map((r) => ({ id: r.id, bill: r.bill, date: r.date, chamber: r.chamber, yea: r.yea, nay: r.nay, question: r.question, why: whyOs(r) })),
    looserPairs: pairs.filter((p) => p.pass !== 'exact' && p.pass !== 'text' && p.pass !== 'core').map((p) => ({ pass: p.pass, os: { id: p.os.id, date: p.os.date, yea: p.os.yea, nay: p.os.nay, q: p.os.question }, ls: { id: p.ls.id, date: p.ls.date, yea: p.ls.yea, nay: p.ls.nay, q: p.ls.question }, bill: p.os.bill })),
    memberVotes: { compared, disagreements: disagreeList, labelOnly, osOnlyMembers, lsOnlyMembers, osOnlyByPid: Object.fromEntries(osOnlyByPid), lsOnlyByPid: Object.fromEntries(lsOnlyByPid) },
    bills: { os: osBills.length, ls: lsBills.length, both: both.length, osOnly: [...osByNum.keys()].filter((k) => !lsByNum.has(k)), lsOnly: [...lsByNum.keys()].filter((k) => !osByNum.has(k)) },
    sponsors: { same: sponsorSame, different: sponsorDiff, osOnly: sponsorOsOnly, lsOnly: sponsorLsOnly, diffs: sponsorDiffs, peopleCompared: heldBoth.size, coSame, coOsOnly, coLsOnly },
  }, null, 1));
  console.log(`\nwrote ${out}`);
}
if (zeroControlFailed) process.exitCode = 1;
