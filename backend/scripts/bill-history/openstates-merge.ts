/**
 * openstates-merge.ts — Open States base, LegiScan supplement, for one session we hold from LegiScan (ADR 0010 § 3a,
 * amendment 2026-12-07). Dry run by default. Never calls LegiScan.
 *
 *   npx tsx scripts/bill-history/openstates-merge.ts --state NV --extract <extract dir> --identifier 83 \
 *     [--no-chamber] [--prior-rollback <file.jsonl>[,<file.jsonl>]] [--override-routes <routes.json>] [--out <report.json>]
 *     [--apply --rollback <file.jsonl>]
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
 *   --override-routes  the file `convert.py --override-routes <file>` wrote for this extract, as openstates-import.ts takes
 *                 it (task 64, Nevada 82nd/83rd): the Open States plan keeps each row name_overrides.json moves (or the
 *                 legislature's member list links) under the member it names, by the id map like any row; without it those
 *                 rows are skipped, as before. Same checks as the importer (src/lib/openstates/overrideRoutes.ts
 *                 readOverrideRoutes: this state, this extract, the work folder's name_overrides.json bytes; the planner
 *                 refuses a row the extract ties to someone else). One more here: a route of this session whose member the
 *                 extract does not seat in it (no chamber membership overlapping the session, routesToUnseated) refuses
 *                 the run. 🔴 Once a session holds routed rows, every later run on it (re-run, --add-only, --control) needs
 *                 the flag too: a stored Open States row the plan does not write is a stray, and --apply is refused.
 *                 🔴 A session listed in backend/data/bill-history/required-routes.tsv (UT 2026, NV 82/83, MI 2017-2020, ...)
 *                 is refused without a routes file holding its rows (src/lib/openstates/requiredRoutes.ts); a deliberate run
 *                 without it: --without-required-routes "<written reason>".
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
 *   --add-only <LegiScan people ids> --from-disk <datasets root>   (ADR 0010 § 3a item 5, task 37) people linked to LegiScan
 *                 AFTER the session was merged: write only the LegiScan rows the merge would have kept for them (a roll call
 *                 Open States lacks or held back, or a member Open States leaves out of a paired one), never a second copy of
 *                 a vote Open States holds, nor a row on a listed LegiScan copy (the member's row on the roll call it copies stands for
 *                 it). Needs --prior-rollback (every earlier run's file). Rows come from the session's
 *                 LegiScan dataset folder on disk (hash = legiscan_dataset_state); never the API. Votes only: cosponsorships
 *                 and sponsor fills the dataset offers are counted, not written. --apply inserts in one transaction (ON
 *                 CONFLICT DO NOTHING; a row already held fails the run), --rollback gets the inserted ids first, and the named
 *                 people are read back by session_id + politician_id before and after COMMIT (src/lib/openstates/mergeHeld.ts
 *                 planAddOnly). Refused while the merge itself has work left (re-run it first).
 *   --sponsors    with --add-only / --control: plan the named people's LegiScan cosponsorships and sponsor fills instead of their
 *                 votes (task 48; mergeHeld.ts planAddOnlySponsors, sponsorControl). Never deletes a link or overwrites a sponsor.
 *   --control <LegiScan people ids> --from-disk <datasets root>   the add-only control: people ALREADY linked are taken out of
 *                 the plan and added back from the dataset; the plan must reproduce the LegiScan rows the merge kept for them,
 *                 exactly (roll call, bill, position, date, totals, question). Never writes; exit 1 on any difference.
 *   --supplement-from-disk <datasets root>   the other direction (ADR 0010 § 3a "LegiScan supplement from disk", task 91): a
 *                 session Open States holds gets LegiScan's missing rows from its dataset on disk. Runs
 *                 scripts/bill-history/legiscan-supplement.ts with the same arguments (--state, --identifier, …; see its header).
 *                 --add-only and a merge re-run refuse such a session: re-run the supplement instead.
 *   --keep-legiscan  the merge with every stored LegiScan row kept (Chris Andrews 2026-12-09, TN 113; mergeHeld.ts keepLegiScan):
 *                 the same plan, but no LegiScan row is deleted. An Open States vote is left out when LegiScan holds that member on
 *                 the paired roll call (a disagreement keeps LegiScan's value: settle it on the record first) or on the same bill
 *                 and day (the --only-people guard of #2121); an unpaired roll call is not written when it has an Open States
 *                 twin (same bill, day, chamber, tally) or LegiScan holds it under another bill (same day, tally, member votes).
 *                 Written: Open States roll calls LegiScan lacks, members Open States
 *                 adds to a paired roll call, bills/sponsor fills/cosponsor links as the merge plans them. Refused if the plan
 *                 deletes a listed copy, and with --add-only, --control or --prior-rollback (a first run only; a second run is
 *                 refused anyway once the session holds Open States votes). --rollback then lists the cosponsor links and
 *                 sponsor fills it adds; undo = delete the session's `openstates` vote (and bill) rows plus those.
 *                 The companion-bill rule skips a roll call on a bill kind no LegiScan bill of the session has (SN: LegiScan
 *                 holds no Mississippi nomination; mergeHeld.ts keepLegiScan `lsBills`).
 *   --second-pass with --keep-legiscan: a session an earlier --keep-legiscan run merged (crosswalk `openstates+legiscan`, Open
 *                 States votes stored), when a later change lets the plan write more (9x MS 2026: decided pairs, the bill-kind
 *                 rule). The plan is made as the first pass made it; every stored Open States row must be one it writes, and only
 *                 the rest are written, on the stored bill rows (mergeHeld.ts planSecondPass). Votes only: refused if the plan
 *                 still fills a sponsor or adds a cosponsor link. Nothing is deleted. --rollback lists the key of every vote row it
 *                 inserts (politician_id, bill_id, session_id, external_vote_id, source openstates) before writing; undo = delete
 *                 those rows.
 *   Decided pairs (backend/data/bill-history/roll-call-pairs.tsv, rows of this LegiScan session): an Open States roll call and the
 *                 LegiScan roll call the legislature's record shows are one, paired although the totals differ (the bill, day,
 *                 chamber and every member both hold must agree; src/lib/openstates/mergeHeld.ts planMerge `decidedPairs`). The
 *                 Open States votes written on one carry LegiScan's totals, which the row's evidence shows are the record's.
 *   Flags are read once each: a flag given twice is refused (src/lib/openstates/cliArgs.ts).
 *
 * Reads: the session row; its bills (idx_leg_bills_session) with cosponsors (uq_leg_bill_cosponsors); its votes
 * (idx_leg_votes_session); the id map (via the Open States planner). Each big read is EXPLAINed first and the run stops
 * on a sequential scan. Never an unfiltered aggregate.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { legiscanSessionExternalId, loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import { planOpenStatesImport } from '../../src/lib/openstates/billHistory.js';
import { keepLegiScan, planAddOnly, planAddOnlySponsors, planMerge, planSecondPass, rebaseOnPriorDeletes, sponsorControl, writeMerge, type LsBillRow, type LsVoteRow } from '../../src/lib/openstates/mergeHeld.js';
import { diskDatasetReader, openDiskDataset } from '../../src/lib/legiscan/diskHistory.js';
import { planMemberFill, type DbBill } from '../lib/legiscanMemberFill.js';
import { randomUUID } from 'node:crypto';
import { loadCopies, sessionCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';
import { peopleSeatedInSession, readOverrideRoutes, routesToUnseated, type OverrideRoutes } from '../../src/lib/openstates/overrideRoutes.js';
import { RequiredRoutesError, WAIVER_FLAG } from '../../src/lib/openstates/requiredRoutes.js';
import { loadPairs, sessionPairs } from '../../src/lib/openstates/rollCallPairsFile.js';

const argv = process.argv.slice(2);
const arg = (n: string) => flagValue(argv, n); // refuses a flag given twice
if (argv.includes('--supplement-from-disk')) {
  // The other direction (ADR 0010 § 3a "LegiScan supplement from disk", task 91): a session Open States holds gets
  // LegiScan's missing rows from its dataset on disk. scripts/bill-history/legiscan-supplement.ts has the flags.
  const { runSupplementCli } = await import('./legiscan-supplement.js');
  let code = 1;
  try { code = await runSupplementCli(argv); } catch (e) { console.error(e); } finally { await pool.end(); }
  process.exit(code);
}
const state = arg('--state')?.toUpperCase();
const extract = arg('--extract');
const identifier = arg('--identifier');
const out = arg('--out');
const rollback = arg('--rollback');
const priorRollback = arg('--prior-rollback')?.split(',').filter(Boolean) ?? [];
const apply = argv.includes('--apply');
const ignoreChamber = argv.includes('--no-chamber');
const addOnly = arg('--add-only')?.split(',').filter(Boolean).map(Number) ?? [];
const control = arg('--control')?.split(',').filter(Boolean).map(Number) ?? [];
const fromDisk = arg('--from-disk');
const sponsorsMode = argv.includes('--sponsors');
const routesFile = arg('--override-routes');
const routesWaiver = arg(WAIVER_FLAG);
const keepLs = argv.includes('--keep-legiscan');
const secondPass = argv.includes('--second-pass');
if (!state || !extract || !identifier) {
  console.error('usage: --state XX --extract <dir> --identifier <openstates session> [--no-chamber] [--override-routes <file>] [--out <file>] [--apply --rollback <file>]');
  process.exit(2);
}
if (apply && !rollback) { console.error('--apply needs --rollback <file.jsonl>'); process.exit(2); }
if ((addOnly.length || control.length) && (!fromDisk || !priorRollback.length)) {
  console.error('--add-only / --control need --from-disk <datasets root> and --prior-rollback <the merge rollback file(s)>'); process.exit(2);
}
if (addOnly.length && control.length) { console.error('--add-only and --control are separate runs'); process.exit(2); }
if (sponsorsMode && !addOnly.length && !control.length) { console.error('--sponsors goes with --add-only or --control'); process.exit(2); }
if (control.length && apply) { console.error('--control never writes'); process.exit(2); }
if (keepLs && (addOnly.length || control.length || priorRollback.length)) { console.error('--keep-legiscan is a first merge of a session: it goes with neither --add-only, --control nor --prior-rollback'); process.exit(2); }
if (secondPass && !keepLs) { console.error('--second-pass goes with --keep-legiscan'); process.exit(2); }
if ([...addOnly, ...control].some((n) => !Number.isInteger(n) || n <= 0)) { console.error('--add-only / --control take LegiScan people ids'); process.exit(2); }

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
const OS_BILLS_SQL = `SELECT external_id, id::text FROM essentials.legislative_bills WHERE session_id = $1 AND source = 'openstates'`;
const BILL_COUNT_SQL = `SELECT source, count(*)::int AS n FROM essentials.legislative_bills WHERE session_id = $1 GROUP BY source`;
const bySource = (rows: Record<string, unknown>[]) => Object.fromEntries(rows.map((r) => [String(r.source), Number(r.n)]));

// --- Add-only (ADR 0010 § 3a item 5, task 37): LegiScan rows for people linked after the merge, never a second copy.
type MergeIn = Parameters<typeof planMerge>[0];
interface AddOnlyCtx {
  q: Q; sessionId: string; jurisdiction: string; lsBills: LsBillRow[]; lsNow: LsVoteRow[]; lsVotes: LsVoteRow[];
  priorIds: Set<string>; osNow: Array<{ id: string; politicianId: string; externalVoteId: string }>; before: Record<string, number>; merge: MergeIn;
}
const ADD_ONLY_FIELDS = (r: LsVoteRow) => [r.billId, r.position, r.voteDate, r.yeaCount, r.nayCount, r.voteQuestion].join('|');

async function runAddOnly(c: AddOnlyCtx): Promise<number> {
  const cw = loadCrosswalk().find((r) => r.state === state && r.identifier === identifier)!;
  if (cw.heldBy !== 'openstates+legiscan') { console.error(`refused: add-only needs the crosswalk row held_by openstates+legiscan (it is ${cw.heldBy})`); return 1; }
  const ids = addOnly.length ? addOnly : control;
  const map = await c.q(
    `SELECT id_value, politician_id::text AS pid, match_method FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND id_value = ANY($1::text[])`,
    [ids.map(String)]);
  const people = new Map<number, string>();
  for (const r of map.rows) if (['seat', 'id_crosswalk', 'manual'].includes(String(r.match_method))) people.set(Number(r.id_value), String(r.pid));
  const missing = ids.filter((p) => !people.has(p));
  if (missing.length) { console.error(`refused: no trusted id-map row for LegiScan people ${missing.join(', ')}`); return 1; }
  if (new Set(people.values()).size !== people.size) { console.error('refused: two LegiScan ids map to one politician'); return 1; }

  // The session's LegiScan dataset, from disk; its hash must be the one the weekly job loaded. Never the API.
  const disk = openDiskDataset(fromDisk!, state!, cw.legiscanSessionId!);
  const st = await c.q('SELECT dataset_hash FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = $1', [cw.legiscanSessionId]);
  if (st.rows[0]?.dataset_hash !== disk.hash) { console.error(`refused: folder hash ${disk.hash} is not the hash the weekly job loaded (${String(st.rows[0]?.dataset_hash ?? 'none')})`); return 1; }
  const reader = diskDatasetReader(disk);
  const dbBills = new Map<string, DbBill>(c.lsBills.map((b) => [b.externalId, { id: b.id, sponsor_id: b.sponsorId }]));
  function* bills() { const all = [...reader.billIds].sort((x, y) => x - y); for (let i = 0; i < all.length; i += 400) yield* reader.readBills(all.slice(i, i + 400)); }
  const fill = planMemberFill(bills(), (id) => reader.readRollCall(id), people, dbBills, c.sessionId);
  const addRows: LsVoteRow[] = fill.votes.map((v, i) => ({
    id: `add:${i}`, politicianId: String(v[0]), billId: String(v[1]), externalVoteId: String(v[3]), voteQuestion: String(v[4]), position: String(v[5]),
    voteDate: v[6] ? String(v[6]).slice(0, 10) : null, yeaCount: Number(v[8]), nayCount: Number(v[9]), rollCallId: null, confirmedFrom: null, workedOut: null,
  }));
  const result = new Map(fill.votes.map((v, i) => [`add:${i}`, String(v[7])]));
  console.log(`  dataset ${disk.hash} (from disk): ${reader.billIds.length} bills, ${reader.rollCallCount} roll calls; rows for the ${people.size} named: ${addRows.length}` +
    ` (bills naming them not in the session: ${fill.billsNotInDb}; cosponsorships ${fill.cosponsors.length} and sponsor fills ${fill.sponsorFills.length} offered, not written by add-only)`);
  const pids = new Set(people.values());
  if (sponsorsMode) {
    const hidden = new Map([...dbBills].map(([k, b]) => [k, { ...b, sponsor_id: b.sponsor_id && pids.has(b.sponsor_id) ? null : b.sponsor_id }]));
    const leads = control.length ? planMemberFill(bills(), () => undefined, people, hidden, c.sessionId).sponsorFills : [];
    return runSponsors(c, people, fill.cosponsors, fill.sponsorFills, fill.sponsorConflicts, leads);
  }

  if (control.length) {
    // CONTROL: people already linked (their LegiScan rows were in the merge). Take them out, plan them as added rows, and
    // the plan must reproduce the rows the merge kept for them, exactly (same roll calls, same values).
    const lsVotes = c.lsVotes.filter((r) => !pids.has(r.politicianId));
    const takenOut = new Set(c.lsVotes.filter((r) => pids.has(r.politicianId)).map((r) => r.id));
    const priorDeleted = new Set([...c.priorIds].filter((id) => !takenOut.has(id)));
    const osStoredKeys = new Set(c.osNow.map((r) => `${r.externalVoteId}|${r.politicianId}`));
    const plan = planAddOnly({ ...c.merge, lsVotes, addRows, priorDeleted, osStoredKeys });
    let bad = 0;
    for (const [lid, pid] of people) {
      const expect = new Map(c.lsNow.filter((r) => r.politicianId === pid).map((r) => [r.externalVoteId, ADD_ONLY_FIELDS(r)]));
      const got = new Map(plan.adds.filter((r) => r.politicianId === pid).map((r) => [r.externalVoteId, ADD_ONLY_FIELDS(r)]));
      const lacking = [...expect.keys()].filter((k) => !got.has(k));
      const extra = [...got.keys()].filter((k) => !expect.has(k));
      const differ = [...expect.keys()].filter((k) => got.has(k) && got.get(k) !== expect.get(k));
      const ok = !lacking.length && !extra.length && !differ.length && expect.size > 0;
      if (!ok) bad++;
      console.log(`  control ${lid} ${pid}: kept in DB ${expect.size} · planned ${got.size} · lacking ${lacking.length} · extra ${extra.length} · values differ ${differ.length} → ${ok ? 'REPRODUCED' : 'FAILED'}`);
      for (const k of [...lacking.slice(0, 3)]) console.log(`      lacking ${k}: ${expect.get(k)}`);
      for (const k of [...extra.slice(0, 3)]) console.log(`      extra   ${k}: ${got.get(k)}`);
      for (const k of [...differ.slice(0, 3)]) console.log(`      differ  ${k}: DB ${expect.get(k)} · plan ${got.get(k)}`);
    }
    console.log(`  CONTROL ${bad ? `FAILED for ${bad} of ${people.size}` : `PASSED: ${people.size} of ${people.size} reproduced exactly`}`);
    return bad ? 1 : 0;
  }

  const osStoredKeys = new Set(c.osNow.map((r) => `${r.externalVoteId}|${r.politicianId}`));
  const plan = planAddOnly({ ...c.merge, addRows, priorDeleted: c.priorIds, osStoredKeys });
  if (plan.counts.lsKeptNow !== c.lsNow.length) { console.error(`refused: the re-planned merge keeps ${plan.counts.lsKeptNow} LegiScan rows; the session holds ${c.lsNow.length}`); return 1; }
  console.log(`${state} ${identifier} (LegiScan ${cw.legiscanSessionId}, ${c.sessionId}) — ADD-ONLY ${apply ? 'APPLY' : 'DRY RUN (nothing written)'}`);
  console.log(`  votes in session now: ${JSON.stringify(c.before)} · roll calls paired ${plan.counts.pairedExact} · Open States held back ${plan.counts.heldBack}`);
  console.log(`  named rows ${plan.counts.addRows} → written ${plan.counts.adds} (of them on paired roll calls, member Open States lacks: ${plan.counts.addsOnPaired}) · not written (Open States holds the vote) ${plan.counts.replacedByOs} · not written (on a listed copy) ${plan.counts.onCopy}`);
  const osBy = new Map<string, number>(); for (const r of c.osNow) if (pids.has(r.politicianId)) osBy.set(r.politicianId, (osBy.get(r.politicianId) ?? 0) + 1);
  for (const [lid, pid] of people) {
    const t = plan.perPerson.get(pid) ?? { adds: 0, replacedByOs: 0, onPaired: 0, onCopy: 0 };
    console.log(`    ${lid} ${pid}: Open States ${osBy.get(pid) ?? 0} · add ${t.adds} (on paired ${t.onPaired}) · Open States holds ${t.replacedByOs} · on a listed copy ${t.onCopy} → ${(osBy.get(pid) ?? 0) + t.adds}`);
  }
  if (out) fs.writeFileSync(out, JSON.stringify({ state, identifier, sessionId: c.sessionId, mode: 'add-only', counts: plan.counts, people: Object.fromEntries([...people].map(([l, p]) => [l, { pid: p, ...plan.perPerson.get(p), openstates: osBy.get(p) ?? 0 }])) }, null, 1));
  if (!apply) return 0;

  // Rollback file first: the ids of every row this run inserts (undo = delete these ids).
  const rows = plan.adds.map((r) => ({ ...r, id: randomUUID() }));
  const resultOf = new Map(plan.adds.map((r, i) => [rows[i].id, result.get(r.id)!]));
  const rb = fs.openSync(rollback!, 'wx');
  fs.writeSync(rb, rows.map((r) => JSON.stringify({ op: 'insert', table: 'essentials.legislative_votes', id: r.id, session_id: c.sessionId, politician_id: r.politicianId, external_vote_id: r.externalVoteId })).join('\n') + '\n');
  fs.closeSync(rb);
  console.log(`  rollback: ${rows.length} inserted row ids saved to ${rollback} (undo: delete these ids)`);
  const PER_PERSON_SQL = `SELECT politician_id::text AS pid, source, count(*)::int AS n FROM essentials.legislative_votes WHERE session_id = $1 AND politician_id = ANY($2::uuid[]) GROUP BY 1, 2`;
  const perPid = async (qq: Q) => {
    const m = new Map<string, Record<string, number>>();
    for (const r of (await explained(qq, PER_PERSON_SQL, [c.sessionId, [...pids]])).rows) m.set(String(r.pid), { ...(m.get(String(r.pid)) ?? {}), [String(r.source)]: Number(r.n) });
    return m;
  };
  const beforeP = await perPid(c.q);
  const check = (m: Map<string, Record<string, number>>) => [...pids].filter((p) => {
    const b = beforeP.get(p) ?? {}, a = m.get(p) ?? {};
    return (a.legiscan ?? 0) !== (b.legiscan ?? 0) + (plan.perPerson.get(p)?.adds ?? 0) || (a.openstates ?? 0) !== (b.openstates ?? 0);
  });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cq: Q = (sql, params) => client.query(sql, params);
    let inserted = 0;
    for (let i = 0; i < rows.length; i += 5000) {
      const part = rows.slice(i, i + 5000);
      const res = await cq(
        `INSERT INTO essentials.legislative_votes
           (id, politician_id, bill_id, session_id, external_vote_id, vote_question, position, vote_date, result, yea_count, nay_count, source)
         SELECT v.id, v.p, v.b, $1::uuid, v.e, v.q, v.pos, v.d, v.res, v.y, v.n, 'legiscan'
           FROM unnest($2::uuid[], $3::uuid[], $4::uuid[], $5::text[], $6::text[], $7::text[], $8::date[], $9::text[], $10::int[], $11::int[])
             AS v(id, p, b, e, q, pos, d, res, y, n)
         ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO NOTHING`,
        [c.sessionId, part.map((r) => r.id), part.map((r) => r.politicianId), part.map((r) => r.billId), part.map((r) => r.externalVoteId),
          part.map((r) => r.voteQuestion), part.map((r) => r.position), part.map((r) => r.voteDate), part.map((r) => resultOf.get(r.id)!),
          part.map((r) => r.yeaCount), part.map((r) => r.nayCount)]);
      inserted += res.rowCount ?? 0;
    }
    if (inserted !== rows.length) throw new Error(`inserted ${inserted} of ${rows.length} (a row already held: add-only never overwrites)`);
    const v = bySource((await explained(cq, COUNT_SQL, [c.sessionId])).rows);
    const expectV = { ...c.before, legiscan: (c.before.legiscan ?? 0) + rows.length };
    const short = check(await perPid(cq));
    if (JSON.stringify(Object.entries(v).sort()) !== JSON.stringify(Object.entries(expectV).sort()) || short.length) {
      throw new Error(`read-back before COMMIT: session ${JSON.stringify(v)} expected ${JSON.stringify(expectV)}; people off: ${short.join(', ') || 'none'}`);
    }
    await client.query('COMMIT');
    console.log(`  read back before COMMIT (session_id, politician_id): ${JSON.stringify(v)}; ${pids.size} people as planned`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  const short2 = check(await perPid(c.q));
  const v2 = bySource((await explained(c.q, COUNT_SQL, [c.sessionId])).rows);
  if (short2.length) throw new Error(`read-back after COMMIT: people off: ${short2.join(', ')}`);
  console.log(`  read back after COMMIT (session_id, politician_id): ${JSON.stringify(v2)}; ${pids.size} people as planned`);
  return 0;
}

// --- Add-only sponsorships (task 48): the named people's LegiScan cosponsorships and sponsor fills the session lacks.
async function runSponsors(c: AddOnlyCtx, people: Map<number, string>, cosponsors: Array<[string, string]>, fills: Array<[string, string]>,
  conflicts: Array<{ bill: string; legiscan: string; held: string }>, leads: Array<[string, string]>): Promise<number> {
  const cw = loadCrosswalk().find((r) => r.state === state && r.identifier === identifier)!;
  console.log(`${state} ${identifier} (LegiScan ${cw.legiscanSessionId}, ${c.sessionId}) — ADD-ONLY SPONSORSHIPS ${control.length ? 'CONTROL' : apply ? 'APPLY' : 'DRY RUN (nothing written)'}`);
  console.log(`  offered for the ${people.size} named: cosponsorships ${cosponsors.length} · sponsor fills ${fills.length} · sponsor conflicts (bill has another sponsor, kept) ${conflicts.length}`);
  for (const x of conflicts.slice(0, 20)) console.log(`    conflict ${x.bill}: LegiScan lead ${x.legiscan} · held ${x.held}`);
  if (control.length) {
    const billMatch = planMerge(c.merge).billMatch;
    let bad = 0;
    for (const [lid, pid] of people) {
      const r = sponsorControl({ pid, lsBills: c.lsBills, osBills: c.merge.osBills, billMatch, lsCosponsors: cosponsors, lsLeads: leads });
      const ok = !r.lacking.length && !r.unexplained.length && r.heldCo + r.heldLead > 0;
      if (!ok) bad++;
      console.log(`  control ${lid} ${pid}: held cosponsor ${r.heldCo} · lead ${r.heldLead} · LegiScan names (co ${cosponsors.filter(([, p]) => p === pid).length}, lead ${leads.filter(([, p]) => p === pid).length}) · lacking ${r.lacking.length} · unexplained ${r.unexplained.length} → ${ok ? 'REPRODUCED' : 'FAILED'}`);
      for (const k of r.lacking.slice(0, 3)) console.log(`      lacking ${k}`);
      for (const k of r.unexplained.slice(0, 3)) console.log(`      unexplained ${k}`);
    }
    console.log(`  CONTROL ${bad ? `FAILED for ${bad} of ${people.size}` : `PASSED: ${people.size} of ${people.size} reproduced exactly`}`);
    return bad ? 1 : 0;
  }
  const plan = planAddOnlySponsors({ lsBills: c.lsBills, cosponsors, sponsorFills: fills });
  console.log(`  cosponsorships: write ${plan.cosponsorAdds.length} · already held (Open States or LegiScan) ${plan.heldCosponsor.length} · person is the bill's lead ${plan.leadNotCosponsor.length}`);
  console.log(`  sponsor fills: write ${plan.sponsorFills.length} · refused (person already a cosponsor) ${plan.fillRefused.length}`);
  for (const [b, p] of plan.fillRefused) console.log(`    refused fill ${b} ${p}`);
  const number = new Map(c.lsBills.map((b) => [b.id, b.number]));
  for (const [lid, pid] of people) {
    const t = plan.perPerson.get(pid) ?? { cosponsors: 0, sponsors: 0, held: 0, lead: 0, refused: 0 };
    console.log(`    ${lid} ${pid}: cosponsor +${t.cosponsors} (held ${t.held}, lead ${t.lead}) · sponsor +${t.sponsors} (refused ${t.refused})`);
  }
  if (out) fs.writeFileSync(out, JSON.stringify({ state, identifier, sessionId: c.sessionId, mode: 'add-only-sponsors',
    cosponsorAdds: plan.cosponsorAdds.map(([b, p]) => ({ bill: b, number: number.get(b), pid: p })), sponsorFills: plan.sponsorFills.map(([b, p]) => ({ bill: b, number: number.get(b), pid: p })),
    held: plan.heldCosponsor.length, lead: plan.leadNotCosponsor.length, fillRefused: plan.fillRefused, conflicts,
    people: Object.fromEntries([...people].map(([l, p]) => [l, { pid: p, ...plan.perPerson.get(p) }])) }, null, 1));
  if (!apply) return 0;
  if (!plan.cosponsorAdds.length && !plan.sponsorFills.length) { console.log('  nothing to write'); return 0; }

  const coRows = plan.cosponsorAdds.map(([b, p]) => ({ id: randomUUID(), b, p }));
  const rb = fs.openSync(rollback!, 'wx');
  fs.writeSync(rb, [...coRows.map((r) => JSON.stringify({ op: 'insert', table: 'essentials.legislative_bill_cosponsors', id: r.id, bill_id: r.b, politician_id: r.p })),
    ...plan.sponsorFills.map(([b, p]) => JSON.stringify({ op: 'fill', table: 'essentials.legislative_bills', id: b, column: 'sponsor_id', old: null, new: p }))].join('\n') + '\n');
  fs.closeSync(rb);
  console.log(`  rollback: ${coRows.length} inserted cosponsor ids and ${plan.sponsorFills.length} filled bills saved to ${rollback} (undo: delete those ids; set those sponsor_ids back to NULL)`);
  const readBills = async (qq: Q) => new Map((await explained(qq, BILLS_SQL, [c.sessionId])).rows.map((r) => [String(r.id), { sponsor: (r.sponsor_id as string) ?? null, co: new Set((r.cosponsors as string[]) ?? []) }]));
  const tot = (m: Map<string, { sponsor: string | null; co: Set<string> }>) => ({ co: [...m.values()].reduce((a, b) => a + b.co.size, 0), sp: [...m.values()].filter((b) => b.sponsor).length });
  const beforeT = tot(new Map(c.lsBills.map((b) => [b.id, { sponsor: b.sponsorId, co: new Set(b.cosponsorIds) }])));
  const verify = (m: Map<string, { sponsor: string | null; co: Set<string> }>) => {
    const t = tot(m);
    const miss = coRows.filter((r) => !m.get(r.b)?.co.has(r.p)).length + plan.sponsorFills.filter(([b, p]) => m.get(b)?.sponsor !== p).length;
    if (miss || t.co !== beforeT.co + coRows.length || t.sp !== beforeT.sp + plan.sponsorFills.length) {
      throw new Error(`read-back: ${miss} planned link(s) missing; cosponsor links ${t.co} (expected ${beforeT.co + coRows.length}); bills with a sponsor ${t.sp} (expected ${beforeT.sp + plan.sponsorFills.length})`);
    }
    return t;
  };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cq: Q = (sql, params) => client.query(sql, params);
    const ins = await cq(
      `INSERT INTO essentials.legislative_bill_cosponsors (id, bill_id, politician_id)
       SELECT v.id, v.b, v.p FROM unnest($1::uuid[], $2::uuid[], $3::uuid[]) AS v(id, b, p)
       ON CONFLICT (bill_id, politician_id) DO NOTHING`,
      [coRows.map((r) => r.id), coRows.map((r) => r.b), coRows.map((r) => r.p)]);
    if ((ins.rowCount ?? 0) !== coRows.length) throw new Error(`inserted ${ins.rowCount} of ${coRows.length} cosponsor links (one already held: add-only never overwrites)`);
    if (plan.sponsorFills.length) {
      const up = await cq(
        `UPDATE essentials.legislative_bills b SET sponsor_id = v.p FROM unnest($1::uuid[], $2::uuid[]) AS v(id, p)
          WHERE b.id = v.id AND b.sponsor_id IS NULL AND b.source = 'legiscan' AND b.session_id = $3::uuid`,
        [plan.sponsorFills.map(([b]) => b), plan.sponsorFills.map(([, p]) => p), c.sessionId]);
      if ((up.rowCount ?? 0) !== plan.sponsorFills.length) throw new Error(`filled ${up.rowCount} of ${plan.sponsorFills.length} sponsors`);
    }
    const t = verify(await readBills(cq));
    await client.query('COMMIT');
    console.log(`  read back before COMMIT (session_id): cosponsor links ${beforeT.co} → ${t.co} · bills with a sponsor ${beforeT.sp} → ${t.sp}`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  const t2 = verify(await readBills(c.q));
  console.log(`  read back after COMMIT (session_id): cosponsor links ${t2.co} · bills with a sponsor ${t2.sp}; every planned link present`);
  return 0;
}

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
  const decidedPairs = sessionPairs(loadPairs(), state!, String(cw.legiscanSessionId));
  // name_overrides.json rows, as openstates-import.ts --override-routes reads them (the work folder is three levels above --extract).
  let routes: OverrideRoutes | undefined;
  if (routesFile) {
    routes = readOverrideRoutes(routesFile, state!, path.resolve(extract!), path.resolve(extract!, '..', '..', '..', 'name_overrides.json'));
    const seated = await peopleSeatedInSession(path.resolve(extract!), identifier!);
    const unseated = routesToUnseated(routes, identifier!, seated);
    if (unseated.length) {
      console.error(`refused: ${unseated.length} route(s) of ${state} ${identifier} name a member the extract does not seat in that session (no chamber membership overlapping it):`);
      for (const u of unseated.slice(0, 10)) console.error(`  ${u.kind} row ${u.rowId} -> ${u.to}`);
      return 1;
    }
  }
  const [osPlan] = await planOpenStatesImport({ state: state!, extractDir: extract!, sessions: [identifier!], crosswalk: loadCrosswalk(), query: q as never, includeHeld: true, routes, copies, routesWaiver });
  if (!osPlan || osPlan.status !== 'load') { console.error(`refused: no Open States plan for ${state} ${identifier}`); return 1; }
  console.log(routesFile
    ? `  name_overrides.json applied from ${path.resolve(routesFile)}: member votes moved ${osPlan.counts.overrideRoutes.votes} · sponsorships moved ${osPlan.counts.overrideRoutes.sponsorships} · votes linked by the legislature's member list ${osPlan.counts.officialListVotes}`
    : '  name_overrides.json NOT applied (no --override-routes): the rows it moves are skipped');
  if (osPlan.counts.chamberPersonFixes) console.log(`  Open States member votes moved by chamber-person-fixes.tsv (right name, wrong chamber): ${osPlan.counts.chamberPersonFixes}`);

  const s = await q(`SELECT id::text FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 AND source = 'legiscan'`, [jurisdiction, legiscanSessionExternalId(cw)]);
  if (s.rows.length !== 1) {
    const os = await q(`SELECT 1 FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2 AND source = 'openstates'`, [jurisdiction, `openstates:${identifier}`]);
    if (os.rows.length) {
      // Supplemented from disk (task 91): an Open States session row, LegiScan rows added to it. Not a merge; its add-only
      // for people linked later is a re-run of the supplement, which plans against the dataset itself and writes only rows
      // the session does not hold.
      console.error(`refused: ${state} ${identifier} is an Open States session supplemented from disk; re-run scripts/bill-history/legiscan-supplement.ts (also for people linked later)`);
      return 1;
    }
    console.error(`refused: LegiScan session ${cw.legiscanSessionId}: ${s.rows.length} rows`); return 1;
  }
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

  if (secondPass) {
    if (cw.heldBy !== 'openstates+legiscan' || !(before.openstates > 0)) {
      console.error(`refused: --second-pass needs a session an earlier --keep-legiscan run merged (crosswalk ${cw.heldBy}, Open States votes ${before.openstates ?? 0})`); return 1;
    }
  } else if ((before.openstates ?? 0) > 0 && !prior.length) {
    console.error(`refused: the session already holds ${before.openstates} Open States votes (an earlier merge). A re-run must plan ` +
      'against the original LegiScan rows: pass the earlier run(s) rollback file(s) with --prior-rollback.');
    return 1;
  }
  const totalBefore = Object.values(before).reduce((a, n) => a + n, 0);
  const signed = (n: number) => `${n >= 0 ? '+' : ''}${n}`;
  // Stored Open States rows are read on a re-run (an earlier merge wrote them): listed copies are deleted, and a stored row
  // the plan neither writes nor deletes refuses --apply.
  const osNow = prior.length || secondPass ? (await explained(q, OS_STORED_SQL, [sessionId])).rows.map((r) => ({ id: String(r.id), politicianId: String(r.politician_id), externalVoteId: String(r.external_vote_id) })) : [];
  if (osNow.some((r) => priorIds.has(r.id))) { console.error('refused: an Open States row in the prior rollback files is in the database again'); return 1; }
  const osStored = [...osNow, ...priorOs];
  if (addOnly.length || control.length) {
    return runAddOnly({ q, sessionId, jurisdiction, lsBills, lsNow, lsVotes, priorIds, osNow, before,
      merge: { state: state!, osBills: osPlan.bills, osVotes: osPlan.votes, lsBills, lsVotes, ignoreChamber,
        lsCopies: lsDecided.copies, lsReal: lsDecided.real, osCopies: osDecided.copies, osStored, decidedPairs,
        osPartialKept: new Set([...osDecided.partial].map((id) => osDecided.copies.get(id)!)) } });
  }
  const fullPlan = planMerge({
    state: state!, osBills: osPlan.bills, osVotes: osPlan.votes, lsBills, lsVotes, ignoreChamber,
    lsCopies: lsDecided.copies, lsReal: lsDecided.real, osCopies: osDecided.copies, osStored, decidedPairs,
    osPartialKept: new Set([...osDecided.partial].map((id) => osDecided.copies.get(id)!)),
  });
  const kept0 = keepLs ? keepLegiScan(fullPlan, lsVotes, osPlan.votes, lsBills, state!) : null;
  const second = kept0 && secondPass ? planSecondPass(kept0, {
    osKeys: new Set(osNow.map((r) => `${r.externalVoteId}|${r.politicianId}`)),
    osBills: new Map((await explained(q, OS_BILLS_SQL, [sessionId])).rows.map((r) => [String(r.external_id), String(r.id)])),
  }) : null;
  if (osNow.length && second && new Set(osNow.map((r) => `${r.externalVoteId}|${r.politicianId}`)).size !== osNow.length) { console.error('refused: a member holds two stored Open States rows on one roll call'); return 1; }
  const kept = second ?? kept0;
  const plan = kept ?? (prior.length ? rebaseOnPriorDeletes(fullPlan, priorIds) : fullPlan);
  const c = plan.counts;
  const flaggedBy = plan.flagged.reduce<Record<string, number>>((a, f) => ({ ...a, [f.kind]: (a[f.kind] ?? 0) + 1 }), {});
  console.log(`${state} ${identifier} (LegiScan ${cw.legiscanSessionId}, ${sessionId}) — ${apply ? 'APPLY' : 'DRY RUN (nothing written)'}${ignoreChamber ? ', no chamber' : ''}`);
  console.log(`  votes in session now: ${JSON.stringify(before)} · bills: ${JSON.stringify(billsBefore)}`);
  console.log(`  bills: LegiScan ${lsBills.length} · Open States ${osPlan.bills.length} · matched ${plan.billMatch.size} · new (Open States only) ${plan.newBills.length} · LegiScan only ${plan.lsOnlyBills}`);
  console.log(`  sponsors filled ${plan.sponsorFills.length} · sponsor differs (LegiScan kept) ${plan.sponsorDiffers.length} · cosponsor links added ${plan.cosponsorAdds.length} (+ new bills' own)`);
  console.log(`  roll calls: LegiScan ${c.lsRollCalls} · Open States ${c.osRollCalls} · paired exact ${c.pairedExact}, full roll call of a partial ${c.pairedPartial}, read on the record (roll-call-pairs.tsv) ${c.pairedDecided} of ${decidedPairs.size} listed (collision groups ${c.collisionGroups}) · LegiScan unpaired (kept whole) ${c.lsUnpairedRollCalls}`);
  console.log(`  flagged, not paired: ${JSON.stringify(flaggedBy)} · Open States roll calls held back ${plan.heldBackOsRollCalls.length} (${c.heldBackVotes} votes)`);
  console.log(`  member votes: LegiScan ${lsNow.length}${prior.length ? ` now (+${prior.length} deleted by the earlier run)` : ''} → deleted (Open States replaces) ${plan.lsDeletes.length} · kept ${c.lsKept} (on paired roll calls ${c.lsKeptOnPaired})`);
  console.log(`                Open States written ${c.osWritten} · after ${c.after} (change ${signed(c.after - totalBefore)} on ${totalBefore} now)`);
  if (kept) {
    console.log(`  KEEP LEGISCAN: no LegiScan row deleted · Open States votes left out: member LegiScan holds on the paired roll call ${kept.keep.heldOnPairedRollCall}` +
      ` · member LegiScan holds on the same bill and day ${kept.keep.sameBillAndDay} · unpaired roll call with an Open States twin ${kept.keep.openStatesTwin}` +
      ` · unpaired roll call LegiScan holds under another bill ${kept.keep.legiScanUnderOtherBill}` +
      ` (written anyway, a bill kind LegiScan holds none of: ${kept.keep.billKindLegiScanLacks})`);
    if (second) console.log(`  SECOND PASS: stored Open States rows ${second.secondPass.storedOs} (all in the plan; left out ${second.secondPass.alreadyStored}) · to write ${second.secondPass.toWrite} · stored Open States bills used ${second.heldBillIds.size}`);
    console.log(`  disagreements (LegiScan value kept, Open States value listed): ${plan.disagreements.length}`);
  } else console.log(`  disagreements (Open States wins, LegiScan value listed): ${plan.disagreements.length} · LegiScan votes lost: 0 (asserted)`);
  const osOpen = (osPlan.copies?.candidates ?? []).filter((g) => g.undecided.length);
  const lsDouble = plan.copyCandidates.filter((g) => g.doubleCounts);
  console.log(`  one roll call listed twice (roll-call-copies.tsv): LegiScan copies ${lsDecided.copies.size} (rows deleted ${plan.lsCopyDeletes.length}) · ` +
    `Open States copies ${osDecided.copies.size} (left out ${osPlan.copies?.votesDropped ?? 0} votes; stored rows deleted ${plan.osCopyDeletes.length})`);
  console.log(`  stored Open States rows outside the plan: ${plan.osStrays.length} · undecided: LegiScan groups ${plan.copyCandidates.filter((g) => g.undecided.length).length} (a twin kept whole beside a paired one: ${lsDouble.length}) · ` +
    `Open States groups ${osOpen.length} (from several scrapes: ${osOpen.filter((g) => g.severalScrapes).length})`);
  if (out) {
    fs.writeFileSync(out, JSON.stringify({ state, identifier, legiscanSession: cw.legiscanSessionId, sessionId, ignoreChamber, keepLegiScan: kept?.keep ?? null, secondPass: second?.secondPass ?? null, before, billsBefore, counts: c,
      newBills: plan.newBills.map((b) => ({ id: b.externalId, number: b.number })), sponsorFills: plan.sponsorFills.length, sponsorDiffers: plan.sponsorDiffers,
      cosponsorAdds: plan.cosponsorAdds.length, disagreements: plan.disagreements, flagged: plan.flagged, heldBack: plan.heldBackOsRollCalls,
      priorRollback, priorDeleted: prior.length, lsCopyDeletes: plan.lsCopyDeletes.length, osCopyDeletes: plan.osCopyDeletes.length,
      copyCandidates: plan.copyCandidates, osCopyCandidates: osPlan.copies?.candidates ?? [],
      lsNowByPid: lsNow.reduce<Record<string, number>>((m, r) => ({ ...m, [r.politicianId]: (m[r.politicianId] ?? 0) + 1 }), {}),
      lsKeptByPid: (() => { const del = new Set(plan.lsDeletes); return lsNow.filter((r) => !del.has(r.id)).reduce<Record<string, number>>((m, r) => ({ ...m, [r.politicianId]: (m[r.politicianId] ?? 0) + 1 }), {}); })(),
      // keep-LegiScan: every Open States vote it writes (few), with its LegiScan partner roll call if paired.
      keepWrites: kept ? (() => { const pr = new Map(plan.pairs); return plan.osWrites.map((w) => ({ rc: w.vote.externalVoteId, pid: w.vote.politicianId,
        position: w.vote.position, date: w.vote.voteDate, bill: w.vote.billNumber, ls: pr.get(w.vote.externalVoteId) ?? null })); })() : undefined,
      osWrittenByPid: plan.osWrites.reduce<Record<string, number>>((a, w) => ({ ...a, [w.vote.politicianId]: (a[w.vote.politicianId] ?? 0) + 1 }), {}),
    }, null, 1));
    console.log(`  wrote ${out}`);
  }
  if (!apply) return 0;
  if (plan.osStrays.length) {
    console.error(`refused: ${plan.osStrays.length} stored Open States row(s) are neither in the plan nor listed copies (e.g. ${plan.osStrays.slice(0, 3).map((r) => `${r.externalVoteId} ${r.politicianId}`).join('; ')})`);
    return 1;
  }
  // --keep-legiscan replaces no twin, so a LegiScan twin group adds no double count here: both twins stay as stored (any double
  // count among them is already in the database and needs its own decision), and the members it lacks are written once (the
  // twins agree on every member). Listed, not blocking. An Open States group from several scrapes still blocks.
  if (kept) for (const g of lsDouble) console.log(`  LegiScan twin group kept as stored (not changed by --keep-legiscan): ${g.ids.join(', ')}`);
  const blocking = [...(kept ? [] : lsDouble).map((g) => `LegiScan ${g.ids.join(', ')}`), ...osOpen.filter((g) => g.severalScrapes).map((g) => `Open States ${g.ids.join(', ')}`)];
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
  if (second) {
    // Nothing is deleted; the file lists the key of every vote row the second pass inserts (undo = delete these rows).
    const billOf = (w: (typeof plan.osWrites)[number]) => ('lsBillId' in w.billRef ? w.billRef.lsBillId : second.heldBillIds.get(w.billRef.osExternalId));
    const lines = plan.osWrites.map((w) => JSON.stringify({ op: 'insert', table: 'essentials.legislative_votes', source: 'openstates-second-pass',
      politician_id: w.vote.politicianId, bill_id: billOf(w), session_id: sessionId, external_vote_id: w.vote.externalVoteId }));
    if (lines.length) fs.writeSync(rb, lines.join('\n') + '\n');
  } else if (kept) {
    // Nothing is deleted; the file lists what the run adds besides the Open States votes (the session held none before:
    // undo = delete the session's source 'openstates' vote rows, these cosponsor links, set these sponsor_ids back to NULL).
    // Lines without `source` are refused by --prior-rollback, so the file cannot be mistaken for a merge's.
    const lines = [...plan.cosponsorAdds.map(([b, p]) => JSON.stringify({ op: 'insert', table: 'essentials.legislative_bill_cosponsors', bill_id: b, politician_id: p })),
      ...plan.sponsorFills.map((f) => JSON.stringify({ op: 'fill', table: 'essentials.legislative_bills', id: f.billId, column: 'sponsor_id', old: null, new: f.sponsorId }))];
    if (lines.length) fs.writeSync(rb, lines.join('\n') + '\n');
  }
  fs.closeSync(rb);
  console.log(`  rollback: ${allDeletes.length} rows saved to ${rollback} (LegiScan replaced ${plan.lsDeletes.length}, LegiScan copies ${plan.lsCopyDeletes.length}, Open States copies ${plan.osCopyDeletes.length})`);

  // Open States rows after = exactly the plan's (a re-run upserts the same rows; a row outside the plan would show here).
  const expectVotes = { ...before, legiscan: (before.legiscan ?? 0) - plan.lsDeletes.length - plan.lsCopyDeletes.length,
    openstates: second ? (before.openstates ?? 0) + c.osWritten : c.osWritten };
  const expectBills = { ...billsBefore, openstates: second ? (billsBefore.openstates ?? 0) : plan.newBills.length };
  const same = (a: Record<string, number>, b: Record<string, number>) => {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...keys].every((k) => (a[k] ?? 0) === (b[k] ?? 0));
  };
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cq: Q = (sql, params) => client.query(sql, params);
    const w = await writeMerge(cq, sessionId, jurisdiction, identifier!, plan, second?.heldBillIds);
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

main().then((code) => pool.end().then(() => process.exit(code))).catch((e) => { console.error(e instanceof RequiredRoutesError ? e.message : e); pool.end().then(() => process.exit(1)); });
