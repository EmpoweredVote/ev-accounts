/**
 * legislature-import.ts — load roll calls read from a legislature's own site (Task 5.x supplements) into the session
 * another source holds, as `<st>-legislature` votes (Task 5.b; ADR 0010 § 4 and its 2026-12-05 amendment).
 * Dry run by default. Never calls LegiScan.
 *
 *   npx tsx scripts/bill-history/legislature-import.ts --state UT --session 2025S1 --work <openstates work dir> \
 *     [--holder-emit <dir>] [--settled <file>] [--strict-kinds] [--json <out.json>] [--apply]
 *
 *   --work        the folder holding supplements/<ST>/ and name_overrides.json (…/legiscan-cache/openstates).
 *   --holder-emit read the holder's rows from an importer's --emit folder (openstates-import.ts or
 *                 legiscan-disk-import.ts), for a session not loaded yet: the gate runs, nothing can be written.
 *   --settled     the settled file (default data/bill-history/legislature-settled.tsv).
 *   --strict-kinds  refuse every `bridge` label (the 2026-12-05 rule alone). By default a bridge whose person is
 *                 seated and is also the roster rule's own answer is accepted (Chris, 2026-12-06).
 *   --apply       one transaction: write the fill, read it back BEFORE COMMIT (a mismatch rolls back), read it again
 *                 after. Refused when the gate does not pass.
 *   Controls (dry run only): --control-flip "<roll call url>::<label>" turns that member's Yea into Nay (or Nay into
 *   Yea) after the files are read (the tally changes too); --control-swap "<url>::<Yea label>::<Nay label>" trades two
 *   members' votes, so the tally does NOT change and only the member check can see it; --control-refuse-label "<chamber>|<label>" marks that label's link a bridge.
 *   Each asserts that it changed something before the run goes on.
 *
 * The session's holder (crosswalk held_by) must already be loaded: this loader writes no session and no bill.
 * Database reads, all leading with an index: the session by (external_id, jurisdiction); its bills and votes by
 * session_id (idx_leg_bills_session, idx_leg_votes_session); the id map by (id_type, id_value). Never party.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../../src/lib/db.js';
import { legiscanSessionExternalId, loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import { resolveMemberIds } from '../../src/lib/memberIds.js';
import type { BillPlan, VotePlan } from '../../src/lib/openstates/billHistory.js';
import { writeLegislatureVotes } from '../../src/lib/openstates/billHistoryWrite.js';
import type { Chamber } from '../../src/lib/openstates/rollCallPairing.js';
import {
  parseSettled, planLegislatureSession, readSupplementAndLabels, type HolderBill, type HolderVote, type LegislaturePlan,
} from '../../src/lib/openstates/legislatureHistory.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const state = arg('--state')?.toUpperCase();
const identifier = arg('--session');
const work = arg('--work');
const holderEmit = arg('--holder-emit');
const apply = argv.includes('--apply');
const controlFlip = arg('--control-flip');
const controlRefuse = arg('--control-refuse-label');
const controlSwap = arg('--control-swap');
const settledFile = arg('--settled') ?? path.resolve(HERE, '../../data/bill-history/legislature-settled.tsv');
if (!state || !/^[A-Z]{2}$/.test(state) || !identifier || !work) {
  console.error('usage: --state XX --session <openstates identifier> --work <dir> [--holder-emit <dir>] [--settled <file>] [--strict-kinds] [--json <file>] [--apply]');
  process.exit(2);
}
if (apply && (controlFlip || controlRefuse || controlSwap || holderEmit)) {
  console.error('--apply is refused with a control or with --holder-emit');
  process.exit(2);
}
const source = `${state.toLowerCase()}-legislature`;
const jurisdiction = jurisdictionFor(state);
const n = (x: number) => x.toLocaleString('en-US');

/** A LegiScan row stores no chamber: its question begins with the chamber ("House/ passed 3rd reading", "Senate: …"). */
function chamberFromQuestion(q: string): Chamber {
  if (/^(House|Assembly)\b/i.test(q)) return 'lower';
  if (/^Senate\b/i.test(q)) return 'upper';
  return null;
}

async function main(): Promise<number> {
  const cw = loadCrosswalk().find((r) => r.state === state && r.identifier === identifier);
  if (!cw) { console.error(`refused: ${state} ${identifier} has no crosswalk row (data/bill-history/session-crosswalk.tsv)`); return 1; }
  if (cw.heldBy === 'openstates+legiscan') {
    console.error(`refused: ${state} ${identifier} is held by Open States with a LegiScan supplement (ADR 0010 § 3a); this loader knows one holder only`);
    return 1;
  }
  const holderSource = cw.heldBy;
  const holderExternalId = holderSource === 'openstates' ? `openstates:${identifier}` : legiscanSessionExternalId(cw);

  const supFile = path.join(work!, 'supplements', state!, `${identifier}.json`);
  const labFile = path.join(work!, 'supplements', state!, `${identifier}.labels.json`);
  const { supplement, labels } = readSupplementAndLabels(supFile, labFile, path.join(work!, 'name_overrides.json'));

  // --- Controls: change one thing, and prove it changed.
  if (controlFlip) {
    const [url, label] = controlFlip.split('::');
    let done = 0;
    for (const rcs of Object.values(supplement.bills)) for (const rc of rcs) {
      if (rc.url !== url) continue;
      const from = rc.groups.Yea?.includes(label) ? 'Yea' : rc.groups.Nay?.includes(label) ? 'Nay' : null;
      if (!from) continue;
      const to = from === 'Yea' ? 'Nay' : 'Yea';
      rc.groups[from] = rc.groups[from].filter((x) => x !== label);
      rc.groups[to] = [...(rc.groups[to] ?? []), label];
      rc.yea = rc.groups.Yea.length; rc.nay = rc.groups.Nay.length;
      done++;
      console.log(`CONTROL: ${url} "${label}" moved ${from} -> ${to} (tally now ${rc.yea}-${rc.nay})`);
    }
    if (done !== 1) { console.error(`CONTROL NOT APPLIED: "${label}" is not under Yea or Nay of ${url} exactly once (${done})`); return 2; }
  }
  if (controlSwap) {
    const [url, yeaLabel, nayLabel] = controlSwap.split('::');
    let done = 0;
    for (const rcs of Object.values(supplement.bills)) for (const rc of rcs) {
      if (rc.url !== url || !rc.groups.Yea?.includes(yeaLabel) || !rc.groups.Nay?.includes(nayLabel)) continue;
      const before = `${rc.groups.Yea.length}-${rc.groups.Nay.length}`;
      rc.groups.Yea = [...rc.groups.Yea.filter((x) => x !== yeaLabel), nayLabel];
      rc.groups.Nay = [...rc.groups.Nay.filter((x) => x !== nayLabel), yeaLabel];
      const after = `${rc.groups.Yea.length}-${rc.groups.Nay.length}`;
      if (before !== after) { console.error('CONTROL NOT APPLIED: the swap changed the tally'); return 2; }
      done++;
      console.log(`CONTROL: ${url} "${yeaLabel}" Yea -> Nay and "${nayLabel}" Nay -> Yea (tally unchanged ${after})`);
    }
    if (done !== 1) { console.error(`CONTROL NOT APPLIED: ${yeaLabel} under Yea and ${nayLabel} under Nay of ${url}: ${done} times`); return 2; }
  }
  if (controlRefuse) {
    const [ch, label] = [controlRefuse.slice(0, controlRefuse.indexOf('|')), controlRefuse.slice(controlRefuse.indexOf('|') + 1)];
    const row = labels.labels.find((r) => r.chamber === ch && r.label === label);
    if (!row || row.kind === 'bridge') { console.error(`CONTROL NOT APPLIED: label ${controlRefuse} ${row ? 'is already a bridge' : 'not found'}`); return 2; }
    console.log(`CONTROL: label ${ch} "${label}" (${row.kind} -> ${row.person_name}, ${row.votes} votes) marked a bridge with no roster agreement`);
    row.kind = 'bridge'; row.roster_agrees = false;
  }

  // --- People: trusted `openstates` rows of the id map, for every person a label names.
  const personIds = [...new Set(labels.labels.map((r) => r.person_id).filter((x): x is string => !!x))];
  const people = await resolveMemberIds((sql, params) => pool.query(sql, params), 'openstates', personIds);

  // --- The holder's rows.
  let holderBills: HolderBill[];
  let holderVotes: HolderVote[];
  let sessionId: string | null = null;
  if (holderEmit) {
    const base = path.join(holderEmit, holderSource === 'openstates' ? identifier! : String(cw.legiscanSessionId));
    const readJsonl = <T>(f: string): T[] => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as T);
    holderBills = readJsonl<BillPlan>(`${base}.bills.jsonl`).map((b) => ({ externalId: b.externalId, number: b.number, rowId: null }));
    const numberOf = new Map(holderBills.map((b) => [b.externalId, b.number]));
    holderVotes = readJsonl<VotePlan>(`${base}.votes.jsonl`).map((v) => ({
      politicianId: v.politicianId, externalVoteId: v.externalVoteId, position: v.position, voteDate: v.voteDate, yeaCount: v.yeaCount, nayCount: v.nayCount,
      voteQuestion: v.voteQuestion, billNumber: numberOf.get(v.billExternalId) ?? v.billNumber, chamber: (v.chamber as Chamber) ?? chamberFromQuestion(v.voteQuestion),
    }));
    console.log(`holder: ${holderSource} ${holderExternalId}, from ${path.relative(process.cwd(), base)}.*.jsonl (not loaded yet; nothing can be written)`);
  } else {
    const s = await pool.query('SELECT id, source FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2', [jurisdiction, holderExternalId]);
    if (s.rows.length !== 1 || s.rows[0].source !== holderSource) {
      console.error(`refused: the holder session ${holderSource} ${holderExternalId} is not loaded (${s.rows.length} row(s)${s.rows[0] ? `, source ${s.rows[0].source}` : ''}). Load it with its own importer first.`);
      return 1;
    }
    sessionId = String(s.rows[0].id);
    const b = await pool.query('SELECT id, external_id, number, source FROM essentials.legislative_bills WHERE session_id = $1', [sessionId]);
    const otherBills = b.rows.filter((r) => r.source !== holderSource).length;
    if (otherBills) { console.error(`refused: ${otherBills} bill(s) of session ${sessionId} are not ${holderSource}'s`); return 1; }
    holderBills = b.rows.map((r) => ({ externalId: String(r.external_id), number: String(r.number), rowId: String(r.id) }));
    const v = await pool.query(
      `SELECT v.politician_id::text AS pid, v.external_vote_id, v.position, to_char(v.vote_date, 'YYYY-MM-DD') AS vote_date,
              v.yea_count, v.nay_count, v.vote_question, b.number
         FROM essentials.legislative_votes v JOIN essentials.legislative_bills b ON b.id = v.bill_id
        WHERE v.session_id = $1`, [sessionId]);
    holderVotes = v.rows.map((r) => ({
      politicianId: r.pid, externalVoteId: String(r.external_vote_id), position: String(r.position), voteDate: r.vote_date, yeaCount: Number(r.yea_count), nayCount: Number(r.nay_count),
      voteQuestion: String(r.vote_question ?? ''), billNumber: String(r.number), chamber: chamberFromQuestion(String(r.vote_question ?? '')),
    }));
    console.log(`holder: ${holderSource} ${holderExternalId} (session ${sessionId}): ${n(holderBills.length)} bills, ${n(holderVotes.length)} vote rows read by session_id`);
  }
  const noChamber = new Set(holderVotes.filter((v) => !v.externalVoteId.startsWith(`${source}:`) && v.chamber === null).map((v) => v.externalVoteId)).size;

  const settled = fs.existsSync(settledFile) ? parseSettled(fs.readFileSync(settledFile, 'utf8')) : [];
  const plan = planLegislatureSession({ source, supplement, labels, people, holderBills, holderVotes, settled, strictKinds: argv.includes('--strict-kinds') });
  report(plan, supplement.fetched_at, noChamber);

  const jsonOut = arg('--json');
  if (jsonOut) { fs.writeFileSync(jsonOut, JSON.stringify({ state, identifier, holder: { source: holderSource, externalId: holderExternalId, sessionId }, plan }, null, 1)); console.log(`wrote ${jsonOut}`); }

  if (!plan.gate.ok) { console.log('\nGATE STOPPED: nothing written. Settle each open finding on the legislature\'s own page (data/bill-history/legislature-settled.tsv).'); return 1; }
  if (!apply) { console.log('\nDRY RUN: nothing written.'); return 0; }
  if (!sessionId) return 1;
  if (plan.fill.votes.some((v) => !v.billRowId)) { console.error('refused: a fill vote has no holder bill row id'); return 1; }
  return (await applyFill(plan, sessionId)) ? 0 : 1;
}

function report(p: LegislaturePlan, fetchedAt: string, holderNoChamber: number): void {
  console.log(`\n${state} ${identifier}: ${n(p.rollCalls)} roll calls, ${n(p.memberVotes)} member votes in the supplement (fetched ${fetchedAt})`);
  console.log(`  labels ${p.labels.total}: accepted ${Object.entries(p.labels.accepted).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'} · refused ${Object.entries(p.labels.refused).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'}`);
  for (const r of p.labels.refusedList) console.log(`    refused ${r.chamber} "${r.label}" -> ${r.person ?? '(no link)'} [${r.kind ?? '-'}]: ${r.reason}, ${r.votes} votes`);
  console.log(`  member votes not usable: ${Object.entries(p.skipped).map(([k, v]) => `${k} ${n(v)}`).join(' · ') || 'none'}`);
  const pr = p.pairing;
  console.log(`  holder roll calls ${n(pr.holderRollCalls)}${holderNoChamber ? ` (${n(holderNoChamber)} with no chamber)` : ''} · paired ${n(pr.paired)} (${pr.byPass.core ? `caption ${n(pr.byPass.core)}, ` : ''}exact ${n(pr.byPass.exact)}, date differs ${n(pr.byPass.date_differs)}, totals differ ${n(pr.byPass.totals_differ)}; key collisions ${pr.collisionGroups}) · supplement only ${n(pr.supplementOnly)} · holder only ${n(pr.holderOnly)}`);
  const g = p.gate;
  console.log(`\nGATE: member votes compared ${n(g.compared)} · findings ${g.findings.length} (open ${g.findings.filter((f) => f.status === 'open').length}, settled ${g.findings.filter((f) => f.status === 'settled').length}, reader wrong ${g.findings.filter((f) => f.status === 'reader_wrong').length}) · settled rows unused ${g.settledUnused.length} · presence not checkable ${n(g.uncheckablePresence)} → ${g.ok ? 'PASS' : 'STOP'}`);
  for (const f of g.findings.slice(0, 40)) console.log(`    [${f.status}] ${f.kind} ${f.bill} ${f.date} ${f.label ?? ''} ${f.politicianId ?? ''}: supplement ${f.supplementValue}, holder ${f.holderValue} (${f.rollCall} / ${f.holderRollCall})`);
  if (g.findings.length > 40) console.log(`    … ${g.findings.length - 40} more (see --json)`);
  for (const s of g.settledUnused) console.log(`    settled row unused (stale): ${s.rollCall} ${s.politicianId} ${s.kind}`);
  const weak = g.labelChecks.filter((c) => c.couldShowWrongLink === 0);
  console.log(`  person check: ${g.labelChecks.length} accepted labels compared with the holder; ${weak.length} of them only on roll calls where every member voted alike (a wrong link could not show); ${g.labelsNeverCompared} accepted labels never compared (the holder has no row for the person)`);
  console.log(`\nFILL (${source}): roll calls ${n(p.fill.rollCalls)} · member votes ${n(p.fill.votes.length)} · roll calls with no held voter ${n(p.fill.rollCallsNoHeldVoter)}${p.fill.pairOnlyUnpaired ? ` · pair-only roll calls the holder lacks (not filled) ${n(p.fill.pairOnlyUnpaired)}` : ''}`);
  for (const l of p.fill.listed.slice(0, 15)) console.log(`    ${l.bill} ${l.date} ${l.chamber} ${l.yea}-${l.nay}: ${l.heldVoters} held voters  ${l.rollCall}`);
  if (p.fill.listed.length > 15) console.log(`    … ${n(p.fill.listed.length - 15)} more (see --json)`);
  for (const b of p.refusedBills) console.log(`  refused bill ${b.bill}: ${b.rollCalls} roll call(s), ${b.why}`);
}

/** One transaction. Counts by source before the write; read back before COMMIT and after it. */
async function applyFill(p: LegislaturePlan, sessionId: string): Promise<boolean> {
  const counts = async (q: (_sql: string, _params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>) => {
    const v = await q(`SELECT source, count(*)::int AS rows, count(DISTINCT external_vote_id)::int AS roll_calls
                         FROM essentials.legislative_votes WHERE session_id = $1 GROUP BY source`, [sessionId]);
    const b = await q(`SELECT source, count(*)::int AS rows FROM essentials.legislative_bills WHERE session_id = $1 GROUP BY source`, [sessionId]);
    return {
      votes: Object.fromEntries(v.rows.map((r) => [String(r.source), { rows: Number(r.rows), rollCalls: Number(r.roll_calls) }])),
      bills: Object.fromEntries(b.rows.map((r) => [String(r.source), Number(r.rows)])),
    };
  };
  type Counts = Awaited<ReturnType<typeof counts>>;
  const check = (before: Counts, after: Counts): string[] => {
    const diffs: string[] = [];
    const mine = after.votes[source] ?? { rows: 0, rollCalls: 0 };
    if (mine.rows !== p.fill.votes.length) diffs.push(`${source} votes stored ${mine.rows} planned ${p.fill.votes.length}`);
    if (mine.rollCalls !== p.fill.rollCalls) diffs.push(`${source} roll calls stored ${mine.rollCalls} planned ${p.fill.rollCalls}`);
    for (const s of new Set([...Object.keys(before.votes), ...Object.keys(after.votes)])) {
      if (s === source) continue;
      if (JSON.stringify(before.votes[s]) !== JSON.stringify(after.votes[s])) diffs.push(`${s} votes changed: ${JSON.stringify(before.votes[s])} -> ${JSON.stringify(after.votes[s])}`);
    }
    if (JSON.stringify(before.bills) !== JSON.stringify(after.bills)) diffs.push(`bills changed: ${JSON.stringify(before.bills)} -> ${JSON.stringify(after.bills)}`);
    return diffs;
  };
  const client = await pool.connect();
  let before: Counts;
  try {
    await client.query('BEGIN');
    const q = (sql: string, params: unknown[]) => client.query(sql, params);
    before = await counts(q);
    // Our own rows the plan does not hold (a run before a label or id fix): refuse, never delete silently.
    const mine = await client.query('SELECT politician_id::text AS pid, external_vote_id FROM essentials.legislative_votes WHERE session_id = $1 AND source = $2', [sessionId, source]);
    const planned = new Set(p.fill.votes.map((v) => `${v.politicianId}|${v.externalVoteId}`));
    const stale = mine.rows.filter((r) => !planned.has(`${r.pid}|${r.external_vote_id}`));
    if (stale.length) throw new Error(`${stale.length} ${source} row(s) in this session are not in the plan (first: ${stale[0].pid} ${stale[0].external_vote_id}); deleting them needs a reviewed step`);
    const t0 = Date.now();
    const written = await writeLegislatureVotes(q, sessionId, source, p.fill.votes.map((v) => ({
      politicianId: v.politicianId, billId: v.billRowId!, externalVoteId: v.externalVoteId, voteQuestion: v.voteQuestion, position: v.position,
      voteDate: v.voteDate, result: v.result, yeaCount: v.yeaCount, nayCount: v.nayCount,
    })));
    const diffs = check(before, await counts(q));
    if (diffs.length) throw new Error(`read-back MISMATCH: ${diffs.join('; ')}`);
    await client.query('COMMIT');
    console.log(`\nAPPLIED ${state} ${identifier} (session ${sessionId}) in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${n(written)} ${source} member votes on ${n(p.fill.rollCalls)} roll calls; read back before COMMIT: equal to the plan, other sources and bills unchanged`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error(`\nFAILED ${state} ${identifier}, rolled back: ${(err as Error).message}`);
    client.release();
    return false;
  }
  client.release();
  const diffs = check(before, await counts((sql, params) => pool.query(sql, params)));
  console.log(`  read back after COMMIT: ${diffs.length ? 'MISMATCH: ' + diffs.join('; ') : 'equal to the plan'}`);
  return diffs.length === 0;
}

let code = 1;
try { code = await main(); } catch (err) { console.error((err as Error).message); code = 1; } finally { await pool.end(); }
process.exit(code);
