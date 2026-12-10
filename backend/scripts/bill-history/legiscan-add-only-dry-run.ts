/**
 * legiscan-add-only-dry-run.ts — what the weekly LegiScan job's add-only mode (src/lib/legiscan/addOnly.ts, importer.ts
 * importAddOnly; ADR 0010 § 3a item 5, bill-history task 49) would write into a merged session, from a dataset on disk.
 * Never writes. Never calls LegiScan: the API key is removed from the environment before anything runs.
 *
 *   npx tsx scripts/bill-history/legiscan-add-only-dry-run.ts --state UT --session 2214 --from-disk <datasets root> [--out <file.json>]
 *   npx tsx scripts/bill-history/legiscan-add-only-dry-run.ts --state UT --session 2214 --zip <dataset.zip>
 *   npx tsx scripts/bill-history/legiscan-add-only-dry-run.ts --state NV --session 1981 --replay <rollback.jsonl>[,<…>]
 *
 *   --from-disk   a dataset FOLDER `<root>/<ST>-<session>` (diskHistory.ts; .planning/research/legiscan-cache/datasets).
 *   --zip         a dataset ZIP (LegiScan's own, e.g. our copy in the legiscan-datasets bucket).
 *   --replay      no dataset on disk: replay the LegiScan rows the session was loaded with, as if LegiScan sent them
 *                 again: the session's stored LegiScan rows plus the LegiScan rows the merge's rollback files saved
 *                 (every earlier run's file). Expected: nothing to write, since each such roll call is either held or
 *                 was deleted because Open States holds it (or it is a listed copy). People are linked as stored.
 *   --pretend-merged   allow a session the crosswalk does not mark openstates+legiscan (a control only).
 *   --prev-session <id>   the previous-year LegiScan session for a carry-over state (default: from the crosswalk).
 *
 * Path: the job's own function (importAddOnly, dry run). The bridge for --from-disk/--zip is the job's
 * (bridgeFromPeople, dry run: seat pairing in memory, no id-map row written).
 *
 * Controls (each prints PASS or FAIL and exits 1 on FAIL), using the planner on the same inputs:
 *   --control-os <n>    n stored Open States roll calls on LegiScan bills, copied as
 *                       new LegiScan roll calls (same bill, date, totals; those no LegiScan roll call pairs with first):
 *                       every copy must be refused (os_same_key). The partner-free ones copied one day later must be
 *                       refused too (os_near).
 *   --control-new <n>   n held LegiScan roll calls on bills no other source holds a roll call of (then: none within 30
 *                       days), taken out of the stored set (as if new): each must be written, with exactly the stored
 *                       member rows (person and position). A session with no such roll call prints NO MATERIAL.
 */
import fs from 'node:fs';
import AdmZip from 'adm-zip';
delete process.env.LEGISCAN_API_KEY; // this tool never calls LegiScan
import { pool } from '../../src/lib/db.js';
import { bridgeFromPeople, carryOverFilterFor, emptyAddOnlyTally, importAddOnly, readDatasetZip, STORED_ROLL_CALLS_SQL } from '../../src/lib/legiscan/importer.js';
import { diskDatasetReader, openDiskDataset, readPeople } from '../../src/lib/legiscan/diskHistory.js';
import { jurisdictionFor, normalizeVoteCast, parseIsoDate, type DatasetListEntry } from '../../src/lib/legiscan/helpers.js';
import { planWeeklyAddOnly, type DatasetRollCall, type StoredRollCall } from '../../src/lib/legiscan/addOnly.js';
import { CARRY_OVER_STATES } from '../../src/lib/openstates/billHistory.js';
import { loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { loadCopies, sessionCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;
const argv = process.argv.slice(2);
const arg = (n: string) => flagValue(argv, n);
const state = arg('--state')?.toUpperCase();
const session = Number(arg('--session'));
const fromDisk = arg('--from-disk');
const zipFile = arg('--zip');
const replay = arg('--replay')?.split(',').filter(Boolean);
const out = arg('--out');
const prevOverride = arg('--prev-session');
const controlOs = Number(arg('--control-os') ?? 0);
const controlNew = Number(arg('--control-new') ?? 0);
const pretend = argv.includes('--pretend-merged');
if (!state || !Number.isInteger(session) || session <= 0 || [fromDisk, zipFile, replay].filter(Boolean).length !== 1) {
  console.error('usage: --state XX --session <LegiScan id> (--from-disk <root> | --zip <file> | --replay <rollback files>) [--out f] [--control-os n] [--control-new n]');
  process.exit(2);
}

type Reader = { billIds: number[]; readBills(ids: number[]): Map<number, Json>; readRollCall(id: number): Json | undefined };
const q = (sql: string, p: unknown[]) => pool.query(sql, p);

async function explained(sql: string, p: unknown[]) {
  const plan = (await q('EXPLAIN ' + sql, p)).rows.map((r: Json) => String(r['QUERY PLAN'])).join('\n');
  if (/Seq Scan on (legislative_votes|legislative_bills)\b/.test(plan)) throw new Error(`refused: sequential scan\n${plan}`);
  return q(sql, p);
}

/** The session's LegiScan rows as loaded: stored + every rollback file's LegiScan rows of this session. */
async function replayReader(sessionId: string): Promise<{ reader: Reader; bridge: Map<number, string>; rows: number; fromRollback: number }> {
  const stored = (await explained(
    `SELECT id::text, politician_id::text, bill_id::text, external_vote_id, position, to_char(vote_date, 'YYYY-MM-DD') AS date,
            yea_count, nay_count, vote_question, result FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'legiscan'`, [sessionId])).rows;
  const ids = new Set(stored.map((r: Json) => r.id));
  const rows: Json[] = [...stored];
  let fromRollback = 0;
  for (const f of replay!) {
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const r = JSON.parse(line);
      if (r.op || r.session_id !== sessionId || r.source !== 'legiscan' || ids.has(r.id)) continue;
      ids.add(r.id);
      rows.push({ ...r, date: r.vote_date ? String(r.vote_date).slice(0, 10) : null });
      fromRollback++;
    }
  }
  const bills = (await q(`SELECT id::text, external_id, number FROM essentials.legislative_bills WHERE session_id = $1 AND source = 'legiscan'`, [sessionId])).rows;
  const billById = new Map(bills.map((b: Json) => [b.id, b]));
  const people = new Map<string, number>();
  const bridge = new Map<number, string>();
  const rcs = new Map<number, Json>();
  const billVotes = new Map<number, Set<number>>();
  for (const r of rows) {
    const b = billById.get(r.bill_id) as Json;
    if (!b) throw new Error(`row ${r.id}: bill ${r.bill_id} is not a LegiScan bill of the session`);
    const billId = Number(String(b.external_id).replace(/^legiscan-/, ''));
    const rcId = Number(String(r.external_vote_id).replace(/^legiscan-/, ''));
    if (!people.has(r.politician_id)) { people.set(r.politician_id, people.size + 1); bridge.set(people.size, r.politician_id); }
    let rc = rcs.get(rcId);
    if (!rc) {
      rc = { roll_call_id: rcId, date: r.date, desc: r.vote_question, yea: Number(r.yea_count), nay: Number(r.nay_count), passed: r.result === 'passed' ? 1 : 0, votes: [], _bill: billId, _number: b.number };
      rcs.set(rcId, rc);
    }
    rc.votes.push({ people_id: people.get(r.politician_id), vote_text: String(r.position).replace('_', ' ') });
    billVotes.set(billId, (billVotes.get(billId) ?? new Set()).add(rcId));
  }
  const billJson = new Map<number, Json>();
  for (const b of bills) {
    const id = Number(String(b.external_id).replace(/^legiscan-/, ''));
    billJson.set(id, { bill_id: id, bill_number: b.number, votes: [...(billVotes.get(id) ?? [])].map((roll_call_id) => ({ roll_call_id })) });
  }
  const reader: Reader = {
    billIds: [...billJson.keys()],
    readBills: (want) => new Map(want.filter((i) => billJson.has(i)).map((i) => [i, billJson.get(i)])),
    readRollCall: (id) => rcs.get(id),
  };
  return { reader, bridge, rows: rows.length, fromRollback };
}

function zipPeople(file: string): Json[] {
  const z = new AdmZip(file);
  return z.getEntries().filter((e) => /\/people\/[^/]+\.json$/.test(e.entryName)).map((e) => { const j = JSON.parse(e.getData().toString('utf8')); return j.person ?? j; });
}

async function main(): Promise<number> {
  const cw = loadCrosswalk();
  const row = cw.find((r) => r.legiscanSessionId === session && r.series === null);
  if (!row || row.state !== state) { console.error(`refused: no crosswalk row for ${state} LegiScan ${session}`); return 2; }
  if (row.heldBy !== 'openstates+legiscan' && !pretend) { console.error(`refused: ${state} ${session} is held_by ${row.heldBy}, not merged (use --pretend-merged for a control)`); return 2; }
  const jurisdiction = jurisdictionFor(state);
  const s = await q(`SELECT id::text FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2`, [jurisdiction, String(session)]);
  if (!s.rows.length) { console.error(`refused: no session row for ${state} ${session}`); return 2; }
  const sessionId = s.rows[0].id as string;

  let reader: Reader, bridge: Map<number, string>, source: string;
  if (replay) {
    const r = await replayReader(sessionId);
    reader = r.reader; bridge = r.bridge; source = `replay: ${r.rows} LegiScan rows (${r.fromRollback} from rollback files)`;
  } else {
    const dbHash = (await q(`SELECT dataset_hash FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = $1`, [session])).rows[0]?.dataset_hash;
    let people: Json[];
    if (fromDisk) {
      const ds = openDiskDataset(fromDisk, state, session);
      reader = diskDatasetReader(ds); people = readPeople(ds); source = `disk ${ds.dir} hash ${ds.hash} (database ${dbHash})`;
    } else {
      reader = await readDatasetZip(fs.readFileSync(zipFile!)); people = zipPeople(zipFile!); source = `zip ${zipFile} (database hash ${dbHash})`;
    }
    bridge = (await bridgeFromPeople(people, session, state, true)).bridge;
  }

  let carry;
  if (CARRY_OVER_STATES.has(state)) {
    const datasets: DatasetListEntry[] = cw.filter((r) => r.state === state && r.legiscanSessionId !== null && r.classification === 'primary')
      .map((r) => ({ session_id: r.legiscanSessionId!, year_start: r.startYear, special: 0, dataset_hash: '', access_key: '' }));
    if (prevOverride) datasets.push({ session_id: Number(prevOverride), year_start: row.startYear - 1, special: 0, dataset_hash: '', access_key: '' });
    carry = await carryOverFilterFor(jurisdiction, { session_id: session, year_start: row.startYear, special: 0, dataset_hash: '', access_key: '' }, datasets);
  }

  // The job's own function, dry run.
  const tally = emptyAddOnlyTally();
  const r = await importAddOnly(reader, sessionId, state, session, bridge, true, carry, tally);
  const report: Json = {
    state, session, sessionId, source, bridge: bridge.size, counts: r.decisions.counts, votes: r.votes, carryRepeatsSkipped: r.carryRepeatsSkipped,
    written: r.decisions.decisions.filter((d) => d.write).map((d) => d.id),
    notable: tally.refusedList, controls: {} as Record<string, unknown>,
  };
  console.info(`\n${state} ${session}: ${source}; bridge ${bridge.size}`);
  console.info(`  decisions ${JSON.stringify(r.decisions.counts)}; member votes to write ${r.votes}; carry-over repeats left out ${r.carryRepeatsSkipped}`);

  // Controls: the planner on the same inputs, with one thing changed.
  let failed = false;
  if (controlOs || controlNew) {
    const stored: StoredRollCall[] = (await q(STORED_ROLL_CALLS_SQL, [sessionId])).rows.map((x: Json) => ({
      externalVoteId: x.external_vote_id, source: x.source, billNumber: x.number, date: x.date, yea: Number(x.yea), nay: Number(x.nay), question: x.question }));
    const lsBills = (await q(`SELECT external_id, number FROM essentials.legislative_bills WHERE session_id = $1 AND source = 'legiscan'`, [sessionId])).rows;
    const held = new Set<string>(lsBills.map((b: Json) => b.external_id));
    const dataset: DatasetRollCall[] = [];
    for (const id of reader.billIds) for (const [bid, bill] of reader.readBills([id])) for (const st of bill.votes ?? []) {
      const rc = reader.readRollCall(st.roll_call_id); if (!rc) continue;
      dataset.push({ id: Number(rc.roll_call_id), billId: bid, billNumber: String(bill.bill_number), date: parseIsoDate(rc.date), question: rc.desc ?? 'Vote', yea: rc.yea ?? 0, nay: rc.nay ?? 0 });
    }
    const copies = sessionCopies(loadCopies(), state, 'legiscan', String(session));
    const base = { state, heldLegiscanBills: held, lsCopies: new Set(copies.copies.keys()), lsReal: copies.real };
    const { mergeBillKey } = await import('../../src/lib/openstates/mergeHeld.js');
    const keyOf = (n: string) => mergeBillKey(state, n);
    const lsKeys = new Set(dataset.map((d) => `${keyOf(d.billNumber)}|${d.date}|${d.yea}|${d.nay}`));
    const lsBillByKey = new Map<string, { id: number; number: string }>(lsBills.map((b: Json) => [keyOf(b.number), { id: Number(String(b.external_id).replace(/^legiscan-/, '')), number: b.number }]));

    if (controlOs) {
      // Same day: any stored Open States roll call on a LegiScan bill, those no LegiScan roll call pairs with first.
      // A day later: only those no LegiScan roll call pairs with (one the merge paired is "taken", and a LegiScan roll call
      // a day away from it is a different vote the merge would keep whole, so it is written).
      const onLsBills = stored.filter((o) => o.source !== 'legiscan' && o.date && lsBillByKey.has(keyOf(o.billNumber)))
        .filter((o, i, a) => a.findIndex((x) => x.externalVoteId === o.externalVoteId) === i);
      const free = (o: StoredRollCall) => !lsKeys.has(`${keyOf(o.billNumber)}|${o.date}|${o.yea}|${o.nay}`);
      const sameDay = [...onLsBills.filter(free), ...onLsBills.filter((o) => !free(o))].slice(0, controlOs);
      const dayLater = onLsBills.filter(free).slice(0, controlOs);
      const fake = (picks: StoredRollCall[], shift: number) => picks.map((o, i) => {
        const b = lsBillByKey.get(keyOf(o.billNumber))!;
        const d = new Date(`${o.date}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + shift);
        return { id: 990_000_000 + i, billId: b.id, billNumber: b.number, date: d.toISOString().slice(0, 10), question: `House ${o.question}`, yea: o.yea, nay: o.nay };
      });
      const why = (fakes: DatasetRollCall[]) => {
        const p = planWeeklyAddOnly({ ...base, dataset: [...dataset, ...fakes], stored });
        return fakes.map((f) => p.decisions.find((d) => d.id === f.id)!).map((d) => (d.write ? 'write' : d.reason!));
      };
      const sameWhy = why(fake(sameDay, 0)), laterWhy = why(fake(dayLater, 1));
      const ok = sameDay.length > 0 && sameWhy.every((w) => w === 'os_same_key') && laterWhy.every((w) => w !== 'write');
      report.controls.os = { sameDay: sameDay.length, sameDayFree: sameDay.filter(free).length, sameKey: count(sameWhy), dayLater: dayLater.length, dayLaterWhy: count(laterWhy), pass: ok };
      console.info(`  control-os: ${sameDay.length} Open States roll calls copied as new LegiScan ones (${sameDay.filter(free).length} with no LegiScan partner): ${JSON.stringify(count(sameWhy))}; ` +
        `${dayLater.length} with no partner, a day later: ${JSON.stringify(count(laterWhy))}: ${ok ? 'PASS' : 'FAIL'}`);
      failed ||= !ok;
    }
    if (controlNew) {
      // Bills no other source holds a roll call of first; then roll calls with none of another source on their bill
      // within 30 days (ten times the rule's window), so a session where Open States touched every bill still has material.
      const others = stored.filter((o) => o.source !== 'legiscan');
      const otherBills = new Set(others.map((o) => keyOf(o.billNumber)));
      const heldIds = new Set(stored.filter((o) => o.source === 'legiscan').map((o) => o.externalVoteId));
      const far = (d: DatasetRollCall) => !others.some((o) => keyOf(o.billNumber) === keyOf(d.billNumber) && (!o.date || !d.date || Math.abs(Date.parse(o.date) - Date.parse(d.date)) <= 30 * 86_400_000));
      const held1 = dataset.filter((d) => heldIds.has(`legiscan-${d.id}`)).filter((d, i, a) => a.findIndex((x) => x.id === d.id) === i);
      const picks = [...held1.filter((d) => !otherBills.has(keyOf(d.billNumber))), ...held1.filter((d) => otherBills.has(keyOf(d.billNumber)) && far(d))].slice(0, controlNew);
      const taken = new Set(picks.map((p) => `legiscan-${p.id}`));
      const p = planWeeklyAddOnly({ ...base, dataset, stored: stored.filter((o) => !taken.has(o.externalVoteId)) });
      const decided = picks.map((x) => p.decisions.find((d) => d.id === x.id)!);
      // The member rows the job would queue for each (bridge, normalizeVoteCast) against the stored rows.
      let rowsMatch = true, compared = 0;
      for (const x of picks) {
        const rc = reader.readRollCall(x.id);
        const want = (await q(`SELECT politician_id::text AS p, position FROM essentials.legislative_votes WHERE session_id = $1 AND external_vote_id = $2`, [sessionId, `legiscan-${x.id}`])).rows
          .map((w: Json) => `${w.p}|${w.position}`).sort();
        const got = (rc.votes ?? []).filter((v: Json) => bridge.has(v.people_id)).map((v: Json) => `${bridge.get(v.people_id)}|${normalizeVoteCast(v.vote_text)}`).sort();
        compared += want.length;
        if (want.join() !== got.join()) { rowsMatch = false; console.info(`    legiscan-${x.id}: stored ${want.length} rows, would write ${got.length}`); }
      }
      // No material (every held roll call has another source's roll call on its bill within 30 days): reported, not a fail.
      const ok = decided.every((d) => d.write) && rowsMatch;
      report.controls.new = { picked: picks.length, decided: count(decided.map((d) => (d.write ? 'write' : d.reason!))), memberRowsCompared: compared, rowsMatch, pass: ok };
      console.info(`  control-new: ${picks.length} held LegiScan roll calls taken out as if new: ${JSON.stringify(count(decided.map((d) => (d.write ? 'write' : d.reason!))))}; member rows ${rowsMatch ? 'identical' : 'DIFFER'} (${compared} compared): ${!picks.length ? 'NO MATERIAL' : ok ? 'PASS' : 'FAIL'}`);
      failed ||= !ok;
    }
  }
  if (out) fs.writeFileSync(out, JSON.stringify(report, null, 1));
  return failed ? 1 : 0;
}

const count = (xs: string[]) => xs.reduce<Record<string, number>>((a, x) => ({ ...a, [x]: (a[x] ?? 0) + 1 }), {});

main().then(async (code) => { await pool.end(); process.exit(code); }).catch(async (e) => { console.error(e); await pool.end(); process.exit(1); });
