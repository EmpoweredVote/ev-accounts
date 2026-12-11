/**
 * bill-copies-cleanup.ts — remove the stored copy of a bill that Open States holds under two bill objects (bill-history
 * task 75; src/lib/openstates/billCopies.ts, backend/data/bill-history/bill-copies.tsv). Dry run by default. Never calls
 * LegiScan.
 *
 *   npx tsx scripts/bill-history/bill-copies-cleanup.ts --state IN --extract <extract dir> --sessions 2024 \
 *     [--override-routes <routes.json>] [--drift-only] [--apply --rollback <file.jsonl>]
 *
 * The importer plans each listed pair as the kept bill only, from now on. This script brings the stored rows to that plan,
 * one session per transaction:
 *   - a member vote on a copy bill whose roll call the planner left out (the same roll call as one of the kept bill) is
 *     deleted, only when the kept roll call holds the same member's row with the same position;
 *   - a member vote on a roll call only the copy carries is moved to the kept bill (bill_id updated; old value in the
 *     rollback file), only when the kept bill holds no row of that member on that roll call;
 *   - the copy's cosponsor links are deleted, only when the kept bill holds the same member (as a cosponsor or as its
 *     sponsor); the copy's sponsor must be the kept bill's, or none;
 *   - the copy bill rows are deleted. bill_source_subjects, bill_record_class, bill_subject_tags, bill_topic_queue and
 *     bill_question_links rows go with them (ON DELETE CASCADE), each saved first. legislative_roll_calls and
 *     legislative_sponsorships (no cascade) must hold no row of a copy; inform.* holds no bill id (checked 2026-12-08).
 *   Any other row on a copy bill stops the run. Every row written is saved whole in --rollback before anything is
 *   written (the file must not exist). Before COMMIT the session is read back by session_id and compared with the plan
 *   (bills, sponsors, cosponsors, Open States member votes with position, Open States subjects): any difference rolls back.
 *   A dry run executes the same transaction and rolls it back.
 *
 *   --drift-only  read-only: print the differences between the stored session and the plan (the same comparison).
 *   --override-routes  the routes file the session was loaded with (openstates-import.ts --override-routes; South Dakota's
 *                 lead sponsors come from it). Without it the plan differs from what the import stored, and the gate stops.
 *                 A session listed in backend/data/bill-history/required-routes.tsv is refused before that without a routes
 *                 file holding its rows (src/lib/openstates/requiredRoutes.ts; --without-required-routes "<written reason>").
 *
 * Reads: the session's bills and votes by session_id (idx_leg_bills_session, idx_leg_votes_session), cosponsors and the
 * bill_id tables by bill_id. Each read of votes or bills is EXPLAINed first and the run stops on a sequential scan.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { pool } from '../../src/lib/db.js';
import { loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { planOpenStatesImport, type SessionPlan } from '../../src/lib/openstates/billHistory.js';
import { loadCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';
import { readOverrideRoutes } from '../../src/lib/openstates/overrideRoutes.js';
import { RequiredRoutesError, WAIVER_FLAG } from '../../src/lib/openstates/requiredRoutes.js';

const argv = process.argv.slice(2);
const arg = (n: string) => flagValue(argv, n);
const state = arg('--state')?.toUpperCase();
const extract = arg('--extract');
const sessions = arg('--sessions')?.split(',').map((s) => s.trim()).filter(Boolean);
const rollback = arg('--rollback');
const apply = argv.includes('--apply');
const driftOnly = argv.includes('--drift-only');
if (!state || !extract || !sessions?.length) {
  console.error('usage: --state XX --extract <dir> --sessions <ids> [--override-routes <file>] [--drift-only] [--apply --rollback <file.jsonl>]');
  process.exit(2);
}
if (apply && !rollback) { console.error('--apply needs --rollback <file.jsonl>'); process.exit(2); }
if (apply && driftOnly) { console.error('--apply and --drift-only are two different runs'); process.exit(2); }
if (rollback && fs.existsSync(rollback)) { console.error(`refused: ${rollback} exists`); process.exit(2); }

type Q = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
async function explained(q: Q, sql: string, params: unknown[]) {
  const plan = (await q('EXPLAIN ' + sql, params)).rows.map((r) => String(r['QUERY PLAN'])).join('\n');
  if (/Seq Scan on (legislative_votes|legislative_bills|legislative_bill_cosponsors)\b/.test(plan)) throw new Error(`refused: sequential scan\n${plan}`);
  return q(sql, params);
}

const CASCADE_TABLES = ['bill_source_subjects', 'bill_record_class', 'bill_subject_tags', 'bill_topic_queue', 'bill_question_links'] as const;
const BLOCKING_TABLES = ['legislative_roll_calls', 'legislative_sponsorships'] as const;

/** The stored session against the plan: every difference, as `kind: key` lines (empty = no drift). */
async function drift(q: Q, sessionId: string, p: SessionPlan): Promise<string[]> {
  const bills = (await explained(q, `SELECT id::text, external_id, sponsor_id::text FROM essentials.legislative_bills WHERE session_id = $1 AND source = 'openstates'`, [sessionId])).rows;
  const extOf = new Map(bills.map((b) => [String(b.id), String(b.external_id)]));
  const ids = [...extOf.keys()];
  const co = (await explained(q, `SELECT bill_id::text, politician_id::text FROM essentials.legislative_bill_cosponsors WHERE bill_id = ANY($1::uuid[])`, [ids])).rows;
  const subj = (await q(`SELECT bill_id::text, subject FROM essentials.bill_source_subjects WHERE source = 'openstates' AND bill_id = ANY($1::uuid[])`, [ids])).rows;
  const votes = (await explained(q, `SELECT politician_id::text, bill_id::text, external_vote_id, position FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'openstates'`, [sessionId])).rows;
  const stored = new Set<string>(), planned = new Set<string>();
  for (const b of bills) stored.add(`bill ${b.external_id} sponsor ${b.sponsor_id ?? '-'}`);
  for (const c of co) stored.add(`cosponsor ${extOf.get(String(c.bill_id))} ${c.politician_id}`);
  for (const s of subj) stored.add(`subject ${extOf.get(String(s.bill_id))} ${s.subject}`);
  for (const v of votes) stored.add(`vote ${v.politician_id} ${extOf.get(String(v.bill_id)) ?? `(bill ${v.bill_id} not an Open States bill of the session)`} ${v.external_vote_id} ${v.position}`);
  for (const b of p.bills) {
    planned.add(`bill ${b.externalId} sponsor ${b.sponsorId ?? '-'}`);
    for (const c of b.cosponsorIds) planned.add(`cosponsor ${b.externalId} ${c}`);
    for (const s of b.subjects) planned.add(`subject ${b.externalId} ${s}`);
  }
  for (const v of p.votes) planned.add(`vote ${v.politicianId} ${v.billExternalId} ${v.externalVoteId} ${v.position}`);
  return [...[...stored].filter((x) => !planned.has(x)).map((x) => `stored only: ${x}`), ...[...planned].filter((x) => !stored.has(x)).map((x) => `planned only: ${x}`)];
}

function summarize(lines: string[]): string {
  const by = new Map<string, number>();
  for (const l of lines) { const k = l.split(' ').slice(0, 3).join(' '); by.set(k, (by.get(k) ?? 0) + 1); }
  return lines.length ? [...by].map(([k, n]) => `${k} ${n}`).join(' · ') : 'none';
}

const routesFile = arg('--override-routes');
const routes = routesFile ? readOverrideRoutes(routesFile, state, path.resolve(extract), path.resolve(extract, '..', '..', '..', 'name_overrides.json')) : undefined;
let plans: SessionPlan[];
try {
  plans = await planOpenStatesImport({ state, extractDir: path.resolve(extract), sessions, crosswalk: loadCrosswalk(), query: (s, p) => pool.query(s, p), copies: loadCopies(), routes, routesWaiver: arg(WAIVER_FLAG) });
} catch (err) {
  await pool.end();
  if (err instanceof RequiredRoutesError) { console.error(err.message); process.exit(1); }
  throw err;
}
let exitCode = 0;
try {
  for (const p of plans.filter((x) => x.status === 'load')) {
    const ses = (await pool.query(`SELECT id::text FROM essentials.legislative_sessions WHERE external_id = $1 AND jurisdiction = $2 AND source = 'openstates'`, [p.session!.externalId, p.session!.jurisdiction])).rows;
    if (ses.length !== 1) throw new Error(`${p.identifier}: session ${p.session!.externalId} is not stored`);
    const sessionId = String(ses[0].id);
    const before = await drift((s, x) => pool.query(s, x), sessionId, p);
    console.log(`\n${state} ${p.identifier} (session ${sessionId}): drift before, stored vs plan: ${before.length} (${summarize(before)})`);
    if (driftOnly) { for (const l of before.slice(0, 40)) console.log(`  ${l}`); if (before.length) exitCode = 1; continue; }
    const bc = p.billCopies;
    if (!bc) { console.log('  no bill-copies.tsv pair in this session: nothing to do'); continue; }
    const cross = bc.pairs.filter((x) => x.keptSession);
    if (cross.length) throw new Error(`${cross.length} bill-copies.tsv row(s) name a kept bill of another session (kept_session, e.g. ${cross[0].copyBill} = ${cross[0].keptSession} ${cross[0].keptBill}): this tool only cleans pairs within one session; remove those stored copies with a reviewed migration`);

    const client: PoolClient = await pool.connect();
    const q: Q = (s, x) => client.query(s, x);
    try {
      await client.query('BEGIN');
      const exts = bc.pairs.flatMap((x) => [x.copyExternalId, x.keptExternalId]);
      const stored = (await explained(q, `SELECT * FROM essentials.legislative_bills WHERE session_id = $1 AND external_id = ANY($2::text[])`, [sessionId, exts])).rows;
      const byExt = new Map(stored.map((b) => [String(b.external_id), b]));
      const copyIds: string[] = [];
      const keptOf = new Map<string, string>(); // copy row id → kept row id
      for (const x of bc.pairs) {
        const c = byExt.get(x.copyExternalId), k = byExt.get(x.keptExternalId);
        if (!k || k.number !== x.keptBill || k.source !== 'openstates') throw new Error(`${x.keptBill} (${x.keptExternalId}) is not stored as an Open States bill of the session`);
        if (!c) { console.log(`  ${x.copyBill} (${x.copyExternalId}): not stored (already removed)`); continue; }
        if (c.number !== x.copyBill || c.source !== 'openstates') throw new Error(`${x.copyExternalId} is stored as ${c.number} (${c.source}), not ${x.copyBill}`);
        if (c.sponsor_id && c.sponsor_id !== k.sponsor_id) throw new Error(`${x.copyBill}: its sponsor ${c.sponsor_id} is not ${x.keptBill}'s (${k.sponsor_id})`);
        copyIds.push(String(c.id)); keptOf.set(String(c.id), String(k.id));
      }
      const pairOfCopy = new Map(bc.pairs.map((x) => [String(byExt.get(x.copyExternalId)?.id), x]));
      const save: Array<Record<string, unknown>> = [];

      // Votes on copy bills.
      const votes = (await explained(q, `SELECT * FROM essentials.legislative_votes WHERE session_id = $1 AND bill_id = ANY($2::uuid[])`, [sessionId, copyIds])).rows;
      const keptVotes = (await explained(q, `SELECT id::text, politician_id::text, bill_id::text, external_vote_id, position FROM essentials.legislative_votes WHERE session_id = $1 AND bill_id = ANY($2::uuid[])`, [sessionId, [...keptOf.values()]])).rows;
      const keptKey = new Map(keptVotes.map((v) => [`${v.bill_id}|${v.external_vote_id}|${v.politician_id}`, String(v.position)]));
      const del: string[] = [], move: string[] = [];
      for (const v of votes) {
        const pair = pairOfCopy.get(String(v.bill_id))!, kept = keptOf.get(String(v.bill_id))!;
        const ev = String(v.external_vote_id);
        if (pair.droppedRollCalls[ev]) {
          const twin = keptKey.get(`${kept}|${pair.droppedRollCalls[ev]}|${v.politician_id}`);
          if (twin !== v.position) throw new Error(`${pair.copyBill} ${ev}: member ${v.politician_id} voted ${v.position}; the kept roll call ${pair.droppedRollCalls[ev]} holds ${twin ?? 'no row'} for them. Nothing deleted.`);
          del.push(String(v.id)); save.push({ table: 'legislative_votes', op: 'delete', row: v });
        } else if (pair.movedRollCalls.includes(ev)) {
          if (keptKey.has(`${kept}|${ev}|${v.politician_id}`)) throw new Error(`${pair.keptBill} already holds member ${v.politician_id} on ${ev}`);
          move.push(String(v.id)); save.push({ table: 'legislative_votes', op: 'update', id: v.id, old: { bill_id: v.bill_id }, new: { bill_id: kept } });
        } else throw new Error(`${pair.copyBill}: stored roll call ${ev} (source ${v.source}) is neither left out nor moved by the plan. Nothing written.`);
      }
      // Cosponsor links.
      const co = (await explained(q, `SELECT * FROM essentials.legislative_bill_cosponsors WHERE bill_id = ANY($1::uuid[])`, [copyIds])).rows;
      const keptCo = new Set((await explained(q, `SELECT bill_id::text, politician_id::text FROM essentials.legislative_bill_cosponsors WHERE bill_id = ANY($1::uuid[])`, [[...keptOf.values()]])).rows.map((r) => `${r.bill_id}|${r.politician_id}`));
      // A cosponsor of the copy may be the kept bill's sponsor (SD 2022: HJR 1 has no single sponsor, so Pischke is stored as
      // its cosponsor; he is HJR 5001's sponsor).
      const keptSponsor = new Map(stored.map((b) => [String(b.id), b.sponsor_id ? String(b.sponsor_id) : null]));
      for (const c of co) {
        const kept = keptOf.get(String(c.bill_id))!;
        if (!keptCo.has(`${kept}|${c.politician_id}`) && keptSponsor.get(kept) !== String(c.politician_id)) throw new Error(`${pairOfCopy.get(String(c.bill_id))!.copyBill}: cosponsor ${c.politician_id} is neither a cosponsor nor the sponsor of the kept bill. Nothing deleted.`);
        save.push({ table: 'legislative_bill_cosponsors', op: 'delete', row: c });
      }
      // Rows that go with the bill (cascade), and rows that would block it.
      const cascade: Record<string, number> = {};
      for (const t of CASCADE_TABLES) {
        const r = (await q(`SELECT * FROM essentials.${t} WHERE bill_id = ANY($1::uuid[])`, [copyIds])).rows;
        cascade[t] = r.length;
        for (const row of r) save.push({ table: t, op: 'delete (cascade)', row });
      }
      for (const t of BLOCKING_TABLES) {
        const n = (await q(`SELECT count(*)::int n FROM essentials.${t} WHERE bill_id = ANY($1::uuid[])`, [copyIds])).rows[0].n;
        if (n) throw new Error(`${t} holds ${n} row(s) of a copy bill; not handled here. Nothing written.`);
      }
      for (const b of stored.filter((x) => copyIds.includes(String(x.id)))) save.push({ table: 'legislative_bills', op: 'delete', row: b });

      console.log(`  copy bills ${copyIds.length} · member votes deleted ${del.length} (roll calls the kept bill also carries) · moved to the kept bill ${move.length} · cosponsor links deleted ${co.length}`);
      console.log(`  with the bills (cascade): ${CASCADE_TABLES.map((t) => `${t} ${cascade[t]}`).join(' · ')}`);
      const file = rollback ?? path.resolve(`bill-copies-${state}-${p.identifier}.dry-run.rollback.jsonl`);
      if (apply || rollback) {
        fs.writeFileSync(file, save.map((r) => JSON.stringify(r)).join('\n') + '\n', { flag: 'wx' });
        console.log(`  rollback file: ${file} (${save.length} rows)`);
      }

      const n = async (sql: string, params: unknown[], want: number, what: string) => {
        const r = await q(sql, params);
        if ((r.rowCount ?? -1) !== want) throw new Error(`${what}: ${r.rowCount} rows, want ${want}`);
      };
      for (const [copy, kept] of keptOf) {
        const ids = votes.filter((v) => String(v.bill_id) === copy && move.includes(String(v.id))).map((v) => String(v.id));
        if (ids.length) await n(`UPDATE essentials.legislative_votes SET bill_id = $1 WHERE id = ANY($2::uuid[]) AND bill_id = $3`, [kept, ids, copy], ids.length, 'move votes');
      }
      await n(`DELETE FROM essentials.legislative_votes WHERE id = ANY($1::uuid[])`, [del], del.length, 'delete votes');
      await n(`DELETE FROM essentials.legislative_bill_cosponsors WHERE bill_id = ANY($1::uuid[])`, [copyIds], co.length, 'delete cosponsors');
      await n(`DELETE FROM essentials.legislative_bills WHERE id = ANY($1::uuid[])`, [copyIds], copyIds.length, 'delete bills');

      const after = await drift(q, sessionId, p);
      console.log(`  drift after (inside the transaction), stored vs plan: ${after.length} (${summarize(after)})`);
      for (const l of after.slice(0, 20)) console.log(`    ${l}`);
      if (after.length) throw new Error('the session does not equal the plan after the clean-up; rolled back');
      if (apply) { await client.query('COMMIT'); console.log('  COMMITTED'); }
      else { await client.query('ROLLBACK'); console.log('  dry run: rolled back'); }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    if (apply) {
      const again = await drift((s, x) => pool.query(s, x), sessionId, p);
      console.log(`  read back after COMMIT: drift ${again.length} (${summarize(again)})`);
      if (again.length) exitCode = 1;
    }
  }
} finally {
  await pool.end();
}
process.exit(exitCode);
