/**
 * openstates-merge.ts — Open States base, LegiScan supplement, for one session we hold from LegiScan (ADR 0010 § 3a,
 * amendment 2026-12-07). Dry run by default. Never calls LegiScan.
 *
 *   npx tsx scripts/bill-history/openstates-merge.ts --state NV --extract <extract dir> --identifier 83 \
 *     [--no-chamber] [--prior-rollback <file.jsonl>[,<file.jsonl>]] [--out <report.json>] [--apply --rollback <file.jsonl>]
 *
 *   --extract     one state's extract of the monthly Open States dump (as openstates-import.ts).
 *   --identifier  the Open States session; its crosswalk row names the LegiScan session.
 *   --no-chamber  pair roll calls without the chamber (NV, ME: LegiScan questions name none). Without it the planner
 *                 refuses a LegiScan roll call that names no chamber.
 *   --prior-rollback  a RE-RUN on a session an earlier run merged: the earlier run(s)' rollback file(s). The plan is
 *                 made against the original LegiScan rows (the database's plus these), so an Open States roll call paired
 *                 last time stays paired; then only rows still in the database are deleted, and the run refuses if a row
 *                 an earlier run deleted would now be kept (src/lib/openstates/mergeHeld.ts rebaseOnPriorDeletes).
 *                 Without it a re-run plans against what is left and can hold back roll calls it already wrote.
 *   --out         write the full report (counts, disagreements, flagged and held-back roll calls, sponsor differences).
 *   --apply       write the plan in one transaction (src/lib/openstates/mergeHeld.ts writeMerge), read the session back
 *                 by session_id before COMMIT and after. Needs the crosswalk row held_by `openstates+legiscan`, and
 *                 --rollback: every LegiScan row the plan deletes is saved there, whole, before anything is written.
 *
 *   One roll call listed twice by one source (src/lib/openstates/rollCallCopies.ts): the roll calls
 *                 backend/data/bill-history/roll-call-copies.tsv lists as a copy are taken out first. A LegiScan copy's rows
 *                 and the stored rows of an Open States copy are deleted (saved in --rollback with the rest), each replaced
 *                 by the same member's row on the roll call it copies. --apply is refused while a LegiScan group would be
 *                 kept whole beside a paired twin, or an Open States group from several scrapes, is undecided.
 *                 A `partial` (an incomplete listing of one roll call) is acted on as a copy; its full roll call may pair
 *                 with LegiScan's own incomplete listing (src/lib/openstates/mergeHeld.ts, osPartialKept).
 *   Flags are read once each: a flag given twice is refused (src/lib/openstates/cliArgs.ts).
 *
 * Reads: the session row; its bills (idx_leg_bills_session) with cosponsors (uq_leg_bill_cosponsors); its votes
 * (idx_leg_votes_session); the id map (via the Open States planner). Each big read is EXPLAINed first and the run stops
 * on a sequential scan. Never an unfiltered aggregate.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { pool } from '../../src/lib/db.js';
import { loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import { planOpenStatesImport } from '../../src/lib/openstates/billHistory.js';
import { planMerge, rebaseOnPriorDeletes, writeMerge, type LsBillRow, type LsVoteRow } from '../../src/lib/openstates/mergeHeld.js';
import { loadCopies, sessionCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';

const argv = process.argv.slice(2);
const arg = (n: string) => flagValue(argv, n); // refuses a flag given twice
const state = arg('--state')?.toUpperCase();
const extract = arg('--extract');
const identifier = arg('--identifier');
const out = arg('--out');
const rollback = arg('--rollback');
const priorRollback = arg('--prior-rollback')?.split(',').filter(Boolean) ?? [];
const apply = argv.includes('--apply');
const ignoreChamber = argv.includes('--no-chamber');
if (!state || !extract || !identifier) {
  console.error('usage: --state XX --extract <dir> --identifier <openstates session> [--no-chamber] [--out <file>] [--apply --rollback <file>]');
  process.exit(2);
}
if (apply && !rollback) { console.error('--apply needs --rollback <file.jsonl>'); process.exit(2); }

type Q = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
async function explained(q: Q, sql: string, params: unknown[]) {
  const plan = (await q('EXPLAIN ' + sql, params)).rows.map((r) => String(r['QUERY PLAN'])).join('\n');
  if (/Seq Scan on (legislative_votes|legislative_bills|legislative_bill_cosponsors)\b/.test(plan)) throw new Error(`refused: sequential scan\n${plan}`);
  return q(sql, params);
}

const VOTES_SQL = `SELECT id::text, politician_id::text, bill_id::text, external_vote_id, position, to_char(vote_date, 'YYYY-MM-DD') AS vote_date,
       yea_count, nay_count, vote_question, roll_call_id::text, confirmed_from::text, worked_out
  FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'legiscan'`;
const BILLS_SQL = `SELECT b.id::text, b.external_id, b.number, b.sponsor_id::text,
       ARRAY(SELECT c.politician_id::text FROM essentials.legislative_bill_cosponsors c WHERE c.bill_id = b.id) AS cosponsors
  FROM essentials.legislative_bills b WHERE b.session_id = $1 AND b.source = 'legiscan'`;
const COUNT_SQL = `SELECT source, count(*)::int AS n FROM essentials.legislative_votes WHERE session_id = $1 GROUP BY source`;
const OS_STORED_SQL = `SELECT id::text, politician_id::text, external_vote_id FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'openstates'`;
const BILL_COUNT_SQL = `SELECT source, count(*)::int AS n FROM essentials.legislative_bills WHERE session_id = $1 GROUP BY source`;
const bySource = (rows: Record<string, unknown>[]) => Object.fromEntries(rows.map((r) => [String(r.source), Number(r.n)]));

async function main(): Promise<number> {
  const cw = loadCrosswalk().find((r) => r.state === state && r.identifier === identifier);
  if (!cw || cw.legiscanSessionId === null) { console.error(`refused: ${state} ${identifier} has no crosswalk row naming a LegiScan session`); return 1; }
  if (cw.heldBy === 'openstates') { console.error(`refused: ${state} ${identifier} is held by Open States alone`); return 1; }
  if (apply && cw.heldBy !== 'openstates+legiscan') { console.error(`refused: --apply needs the crosswalk row held_by openstates+legiscan (it is ${cw.heldBy})`); return 1; }
  const jurisdiction = jurisdictionFor(state!);
  const q: Q = (sql, params) => pool.query(sql, params);

  // Open States plan (dry run of the importer, the session kept as held).
  const copies = loadCopies();
  const lsDecided = sessionCopies(copies, state!, 'legiscan', String(cw.legiscanSessionId));
  const osDecided = sessionCopies(copies, state!, 'openstates', identifier!);
  const [osPlan] = await planOpenStatesImport({ state: state!, extractDir: extract!, sessions: [identifier!], crosswalk: loadCrosswalk(), query: q as never, includeHeld: true, copies });
  if (!osPlan || osPlan.status !== 'load') { console.error(`refused: no Open States plan for ${state} ${identifier}`); return 1; }

  const s = await q(`SELECT id::text FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 AND source = 'legiscan'`, [jurisdiction, String(cw.legiscanSessionId)]);
  if (s.rows.length !== 1) { console.error(`refused: LegiScan session ${cw.legiscanSessionId}: ${s.rows.length} rows`); return 1; }
  const sessionId = String(s.rows[0].id);

  const lsBills: LsBillRow[] = (await explained(q, BILLS_SQL, [sessionId])).rows.map((r) => ({
    id: String(r.id), externalId: String(r.external_id), number: String(r.number), sponsorId: (r.sponsor_id as string) ?? null, cosponsorIds: (r.cosponsors as string[]) ?? [],
  }));
  const toLsRow = (r: Record<string, unknown>): LsVoteRow => ({
    id: String(r.id), politicianId: String(r.politician_id), billId: String(r.bill_id), externalVoteId: String(r.external_vote_id),
    position: String(r.position), voteDate: r.vote_date ? String(r.vote_date).slice(0, 10) : null, yeaCount: Number(r.yea_count), nayCount: Number(r.nay_count),
    voteQuestion: String(r.vote_question ?? ''), rollCallId: (r.roll_call_id as string) ?? null, confirmedFrom: (r.confirmed_from as string) ?? null, workedOut: (r.worked_out as boolean) ?? null,
  });
  const lsNow: LsVoteRow[] = (await explained(q, VOTES_SQL, [sessionId])).rows.map(toLsRow);
  // A re-run: add back the rows earlier runs deleted (saved whole in their rollback files), so the plan sees the original.
  // A copy clean-up's rollback file also holds the stored rows of Open States copies it deleted: they are planned again
  // as deletions (osStored below), so the re-run counts them done.
  const prior: LsVoteRow[] = [];
  const priorOs: Array<{ id: string; politicianId: string; externalVoteId: string }> = [];
  for (const f of priorRollback) {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const r = JSON.parse(line) as Record<string, unknown>;
      if (r.session_id !== sessionId || (r.source !== 'legiscan' && r.source !== 'openstates')) { console.error(`refused: ${f} holds a row of another session or source (${String(r.id)})`); return 1; }
      if (r.source === 'openstates') priorOs.push({ id: String(r.id), politicianId: String(r.politician_id), externalVoteId: String(r.external_vote_id) });
      else prior.push(toLsRow(r));
    }
  }
  const nowIds = new Set(lsNow.map((r) => r.id));
  const priorIds = new Set([...prior.map((r) => r.id), ...priorOs.map((r) => r.id)]);
  if (priorIds.size !== prior.length + priorOs.length) { console.error('refused: a row appears twice in the prior rollback files'); return 1; }
  const backAlready = prior.filter((r) => nowIds.has(r.id)).length;
  if (backAlready) { console.error(`refused: ${backAlready} row(s) in the prior rollback files are in the database again`); return 1; }
  const lsVotes = [...lsNow, ...prior];
  if (prior.length) console.log(`  re-run: planned against the original LegiScan rows: ${lsNow.length} in the database + ${prior.length} from ${priorRollback.join(', ')}`);
  const before = bySource((await explained(q, COUNT_SQL, [sessionId])).rows);
  const billsBefore = bySource((await explained(q, BILL_COUNT_SQL, [sessionId])).rows);

  if ((before.openstates ?? 0) > 0 && !prior.length) {
    console.error(`refused: the session already holds ${before.openstates} Open States votes (an earlier merge). A re-run must plan ` +
      'against the original LegiScan rows: pass the earlier run(s) rollback file(s) with --prior-rollback.');
    return 1;
  }
  const totalBefore = Object.values(before).reduce((a, n) => a + n, 0);
  const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;
  // Stored Open States rows are read on a re-run (an earlier merge wrote them): listed copies are deleted, and a stored row
  // the plan neither writes nor deletes refuses --apply.
  const osNow = prior.length ? (await explained(q, OS_STORED_SQL, [sessionId])).rows.map((r) => ({ id: String(r.id), politicianId: String(r.politician_id), externalVoteId: String(r.external_vote_id) })) : [];
  if (osNow.some((r) => priorIds.has(r.id))) { console.error('refused: an Open States row in the prior rollback files is in the database again'); return 1; }
  const osStored = [...osNow, ...priorOs];
  const fullPlan = planMerge({
    state: state!, osBills: osPlan.bills, osVotes: osPlan.votes, lsBills, lsVotes, ignoreChamber,
    lsCopies: lsDecided.copies, lsReal: lsDecided.real, osCopies: osDecided.copies, osStored,
    osPartialKept: new Set([...osDecided.partial].map((id) => osDecided.copies.get(id)!)),
  });
  const plan = prior.length ? rebaseOnPriorDeletes(fullPlan, priorIds) : fullPlan;
  const c = plan.counts;
  const flaggedBy = plan.flagged.reduce<Record<string, number>>((a, f) => ({ ...a, [f.kind]: (a[f.kind] ?? 0) + 1 }), {});
  console.log(`${state} ${identifier} (LegiScan ${cw.legiscanSessionId}, ${sessionId}) — ${apply ? 'APPLY' : 'DRY RUN (nothing written)'}${ignoreChamber ? ', no chamber' : ''}`);
  console.log(`  votes in session now: ${JSON.stringify(before)} · bills: ${JSON.stringify(billsBefore)}`);
  console.log(`  bills: LegiScan ${lsBills.length} · Open States ${osPlan.bills.length} · matched ${plan.billMatch.size} · new (Open States only) ${plan.newBills.length} · LegiScan only ${plan.lsOnlyBills}`);
  console.log(`  sponsors filled ${plan.sponsorFills.length} · sponsor differs (LegiScan kept) ${plan.sponsorDiffers.length} · cosponsor links added ${plan.cosponsorAdds.length} (+ new bills' own)`);
  console.log(`  roll calls: LegiScan ${c.lsRollCalls} · Open States ${c.osRollCalls} · paired exact ${c.pairedExact}, full roll call of a partial ${c.pairedPartial} (collision groups ${c.collisionGroups}) · LegiScan unpaired (kept whole) ${c.lsUnpairedRollCalls}`);
  console.log(`  flagged, not paired: ${JSON.stringify(flaggedBy)} · Open States roll calls held back ${plan.heldBackOsRollCalls.length} (${c.heldBackVotes} votes)`);
  console.log(`  member votes: LegiScan ${lsNow.length}${prior.length ? ` now (+${prior.length} deleted by the earlier run)` : ''} → deleted (Open States replaces) ${plan.lsDeletes.length} · kept ${c.lsKept} (on paired roll calls ${c.lsKeptOnPaired})`);
  console.log(`                Open States written ${c.osWritten} · after ${c.after} (change ${signed(c.after - totalBefore)} on ${totalBefore} now)`);
  console.log(`  disagreements (Open States wins, LegiScan value listed): ${plan.disagreements.length} · LegiScan votes lost: 0 (asserted)`);
  const osOpen = (osPlan.copies?.candidates ?? []).filter((g) => g.undecided.length);
  const lsDouble = plan.copyCandidates.filter((g) => g.doubleCounts);
  console.log(`  one roll call listed twice (roll-call-copies.tsv): LegiScan copies ${lsDecided.copies.size} (rows deleted ${plan.lsCopyDeletes.length}) · ` +
    `Open States copies ${osDecided.copies.size} (left out ${osPlan.copies?.votesDropped ?? 0} votes; stored rows deleted ${plan.osCopyDeletes.length})`);
  console.log(`  stored Open States rows outside the plan: ${plan.osStrays.length} · undecided: LegiScan groups ${plan.copyCandidates.filter((g) => g.undecided.length).length} (a twin kept whole beside a paired one: ${lsDouble.length}) · ` +
    `Open States groups ${osOpen.length} (from several scrapes: ${osOpen.filter((g) => g.severalScrapes).length})`);
  if (out) {
    fs.writeFileSync(out, JSON.stringify({ state, identifier, legiscanSession: cw.legiscanSessionId, sessionId, ignoreChamber, before, billsBefore, counts: c,
      newBills: plan.newBills.map((b) => ({ id: b.externalId, number: b.number })), sponsorFills: plan.sponsorFills.length, sponsorDiffers: plan.sponsorDiffers,
      cosponsorAdds: plan.cosponsorAdds.length, disagreements: plan.disagreements, flagged: plan.flagged, heldBack: plan.heldBackOsRollCalls,
      priorRollback, priorDeleted: prior.length, lsCopyDeletes: plan.lsCopyDeletes.length, osCopyDeletes: plan.osCopyDeletes.length,
      copyCandidates: plan.copyCandidates, osCopyCandidates: osPlan.copies?.candidates ?? [],
      lsNowByPid: lsNow.reduce<Record<string, number>>((m, r) => ({ ...m, [r.politicianId]: (m[r.politicianId] ?? 0) + 1 }), {}),
      lsKeptByPid: (() => { const del = new Set(plan.lsDeletes); return lsNow.filter((r) => !del.has(r.id)).reduce<Record<string, number>>((m, r) => ({ ...m, [r.politicianId]: (m[r.politicianId] ?? 0) + 1 }), {}); })(),
      osWrittenByPid: plan.osWrites.reduce<Record<string, number>>((a, w) => ({ ...a, [w.vote.politicianId]: (a[w.vote.politicianId] ?? 0) + 1 }), {}),
    }, null, 1));
    console.log(`  wrote ${out}`);
  }
  if (!apply) return 0;
  if (plan.osStrays.length) {
    console.error(`refused: ${plan.osStrays.length} stored Open States row(s) are neither in the plan nor listed copies (e.g. ${plan.osStrays.slice(0, 3).map((r) => `${r.externalVoteId} ${r.politicianId}`).join('; ')})`);
    return 1;
  }
  const blocking = [...lsDouble.map((g) => `LegiScan ${g.ids.join(', ')}`), ...osOpen.filter((g) => g.severalScrapes).map((g) => `Open States ${g.ids.join(', ')}`)];
  if (blocking.length) {
    console.error(`refused: ${blocking.length} undecided group(s) would count one roll call twice; check each on the legislature's record and add it to roll-call-copies.tsv`);
    for (const b of blocking.slice(0, 10)) console.error(`  ${b}`);
    return 1;
  }

  // --- Rollback file first: every row the plan deletes, whole (read by primary key).
  const allDeletes = [...plan.lsDeletes, ...plan.lsCopyDeletes, ...plan.osCopyDeletes];
  const rb = fs.openSync(rollback!, 'wx'); // refuses to overwrite an earlier run's file
  for (let i = 0; i < allDeletes.length; i += 5000) {
    const part = allDeletes.slice(i, i + 5000);
    const rows = (await explained(q, 'SELECT * FROM essentials.legislative_votes WHERE id = ANY($1::uuid[])', [part])).rows;
    if (rows.length !== part.length) throw new Error(`rollback read ${rows.length} of ${part.length}`);
    fs.writeSync(rb, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
  }
  fs.closeSync(rb);
  console.log(`  rollback: ${allDeletes.length} rows saved to ${rollback} (LegiScan replaced ${plan.lsDeletes.length}, LegiScan copies ${plan.lsCopyDeletes.length}, Open States copies ${plan.osCopyDeletes.length})`);

  // Open States rows after = exactly the plan's (a re-run upserts the same rows; a row outside the plan would show here).
  const expectVotes = { ...before, legiscan: (before.legiscan ?? 0) - plan.lsDeletes.length - plan.lsCopyDeletes.length, openstates: c.osWritten };
  const expectBills = { ...billsBefore, openstates: plan.newBills.length };
  const same = (a: Record<string, number>, b: Record<string, number>) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => (a[k] ?? 0) === (b[k] ?? 0));
  };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cq: Q = (sql, params) => client.query(sql, params);
    const w = await writeMerge(cq, sessionId, jurisdiction, identifier!, plan);
    console.log(`  written: ${JSON.stringify(w)}`);
    const v = bySource((await explained(cq, COUNT_SQL, [sessionId])).rows);
    const b = bySource((await explained(cq, BILL_COUNT_SQL, [sessionId])).rows);
    if (!same(v, expectVotes) || !same(b, expectBills)) {
      throw new Error(`read-back before COMMIT: votes ${JSON.stringify(v)} expected ${JSON.stringify(expectVotes)}; bills ${JSON.stringify(b)} expected ${JSON.stringify(expectBills)}`);
    }
    await client.query('COMMIT');
    console.log(`  read back before COMMIT: votes ${JSON.stringify(v)} · bills ${JSON.stringify(b)}`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  const v2 = bySource((await explained(q, COUNT_SQL, [sessionId])).rows);
  const b2 = bySource((await explained(q, BILL_COUNT_SQL, [sessionId])).rows);
  if (!same(v2, expectVotes) || !same(b2, expectBills)) throw new Error(`read-back after COMMIT differs: ${JSON.stringify(v2)} ${JSON.stringify(b2)}`);
  console.log(`  read back after COMMIT: votes ${JSON.stringify(v2)} · bills ${JSON.stringify(b2)}`);
  return 0;
}

main().then((code) => pool.end().then(() => process.exit(code))).catch((e) => { console.error(e); pool.end().then(() => process.exit(1)); });
