/**
 * legiscan-disk-import.ts — bill history from LegiScan dataset FOLDERS already on disk (task 4.IN-b; ADR 0010
 * amendment "LegiScan from disk where it holds more"). Dry run by default. Never calls LegiScan: no counted query.
 *
 *   npx tsx scripts/bill-history/legiscan-disk-import.ts --state IN --datasets <dir> --sessions 1408,1526 [--chamber lower] \
 *     [--json <out.json>] [--emit <dir>] [--apply]
 *
 *   --datasets  the folder holding `<ST>-<session_id>/` dataset folders and `_lists/<ST>.json` (the saved dataset list),
 *               e.g. ~/Documents/GitHub/.planning/research/legiscan-cache/datasets.
 *   --sessions  LegiScan session ids, comma-separated.
 *   --emit      write each session's rows to <dir>/<session_id>.bills.jsonl and .votes.jsonl, the same shape the Open
 *               States importer emits, for the overlap check (overlap-check.ts --legiscan-emit).
 *   --corrections  backend/data/bill-history/legiscan-corrections.tsv: values the official roll call contradicts. Applied
 *               to the plan before writing; a row that no longer matches its dataset, or matches nothing, refuses the
 *               load. Every row for a requested session must be used.
 *   --chamber   lower|upper: plan only that chamber's roll calls (TX: LegiScan files many Senate record votes under the
 *               wrong bill; its House roll calls match the House Journal, 2026-12-08). Bills and sponsors are planned whole.
 *   roll-call-copies.tsv (always read): a listed LegiScan copy is not planned; a look-alike group the file has not
 *               decided (one bill, date, chamber, totals and question, each with a voter) is refused whole and listed.
 *   --only-people  politician ids (uuid, comma-separated): plan the session as usual (same --chamber as its load), but
 *               write only these people's member votes, cosponsor links and primary sponsorships (a sponsorship only fills
 *               a NULL). For people whose trusted LegiScan id was added after the session was loaded (ADR 0010 § 5; TX 85th
 *               Regular, CA_0650). The read-back still compares the session with the FULL plan, so it passes only when the
 *               stored rows plus these people's rows make the whole session. Refused for a person with no trusted
 *               LegiScan id in the dataset (src/lib/legiscan/diskOnlyPeople.ts), and with --emit.
 *   --series FROM-TO  load only the bills numbered FROM..TO of the (one) session named, for the crosswalk row that names the
 *               dataset with `[series FROM-TO]` (9x TN item 3: TN 112S1 = LegiScan 1777's 7000 series; Open States holds none of it).
 *               The session row is `<id>:<FROM>-<TO>` (crosswalk.ts legiscanSessionExternalId), dated by the series' roll calls.
 *               Refused unless the state's regular supplement refuses the series (SPECIAL_SERIES_FROM, so no roll call is
 *               stored twice) and no planned bill is stored in another session.
 *   --apply     write each session in one transaction (openstates/billHistoryWrite.ts, rows with source 'legiscan'),
 *               then read it back by session_id and fail unless the stored counts equal the plan. Every bill goes on
 *               the topic queue (reason 'legiscan-backfill', task 1.4) and its LegiScan subjects are stored.
 *
 * A session is refused unless:
 *   - the session crosswalk (data/bill-history/session-crosswalk.tsv) has a row for it with held_by legiscan;
 *   - its folder is LegiScan's own (hash.md5 equals our note and the saved dataset list) and its id is not made up;
 *   - the weekly LegiScan job does not own it: no essentials.legiscan_dataset_state row (the weekly job writes one for
 *     every session it loads; this loader never writes one, so the weekly job's skip-if-unchanged never sees these
 *     sessions, and it only ever picks a state's two newest regular sessions anyway: helpers.pickSessionDatasets).
 *
 * People attach only through TRUSTED `legiscan` rows of essentials.legislative_politician_id_map ('seat',
 * 'id_crosswalk', 'manual'; ADR 0009). This loader never writes the map. People it skips are listed, and for each
 * one the report says whether our seat history could pair them (a lead for a reviewed migration, never a link).
 *
 * Reads the database for: the session crosswalk check (legislative_sessions, legiscan_dataset_state by key), the id
 * map's legiscan rows for the dataset's people (by id_value), the state's seat candidates (small); with --apply,
 * each written session by session_id (idx_leg_bills_session, idx_leg_votes_session) and its subjects and queue rows
 * by bill_id. Never reads party.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { legiscanSessionExternalId, loadCrosswalk, rowForLegiscanSession, type Series } from '../../src/lib/openstates/crosswalk.js';
import { SPECIAL_SERIES_FROM } from '../../src/lib/openstates/supplementFromDisk.js';
import { loadCopies, sessionCopies } from '../../src/lib/openstates/rollCallCopies.js';
import type { SessionPlan } from '../../src/lib/openstates/billHistory.js';
import { writeSessionPlan } from '../../src/lib/openstates/billHistoryWrite.js';
import { openDiskDataset, parseCorrections, planDiskSession, readPeople, type Correction } from '../../src/lib/legiscan/diskHistory.js';
import { loadSeatCandidates } from '../../src/lib/legiscan/importer.js';
import { STATE_NAMES, isCommitteeRecord, jurisdictionFor, type DatasetListEntry } from '../../src/lib/legiscan/helpers.js';
import { pairLegiscanPerson } from '../../src/lib/legiscanSeatCheck.js';
import { narrowDiskPlanToPeople } from '../../src/lib/legiscan/diskOnlyPeople.js';
import { familyAgrees } from '../../src/lib/legislatorSeatMatch.js';

const argv = process.argv.slice(2);
const arg = (n: string) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : undefined; };
const state = arg('--state')?.toUpperCase();
const root = arg('--datasets');
const sessionIds = (arg('--sessions') ?? '').split(',').map((s) => s.trim()).filter(Boolean).map(Number);
const apply = argv.includes('--apply');
const emitDir = arg('--emit');
const chamberArg = arg('--chamber');
const seriesArg = arg('--series');
const seriesM = seriesArg?.match(/^(\d+)-(\d+)$/);
if (seriesArg !== undefined && (!seriesM || Number(seriesM[1]) > Number(seriesM[2]))) { console.error('--series must be FROM-TO (from <= to)'); process.exit(2); }
const series: Series | null = seriesM ? { from: Number(seriesM[1]), to: Number(seriesM[2]) } : null;
const onlyPeople = arg('--only-people') !== undefined ? new Set(arg('--only-people')!.split(',').map((x) => x.trim()).filter(Boolean)) : null;
if (onlyPeople && emitDir) { console.error('--only-people writes a part of the plan: not with --emit'); process.exit(2); }
if (chamberArg !== undefined && chamberArg !== 'lower' && chamberArg !== 'upper') { console.error('--chamber must be lower or upper'); process.exit(2); }
if (!state || !/^[A-Z]{2}$/.test(state) || !root || !sessionIds.length || sessionIds.some((s) => !Number.isInteger(s) || s <= 0)) {
  console.error('usage: --state XX --datasets <dir> --sessions <id,id> [--series FROM-TO] [--chamber lower|upper] [--json <file>] [--emit <dir>] [--apply]');
  process.exit(2);
}
if (series && sessionIds.length !== 1) { console.error('--series names one session'); process.exit(2); }
if (series && onlyPeople) { console.error('--series with --only-people is not built'); process.exit(2); }
const TRUSTED = ['seat', 'id_crosswalk', 'manual'];
const n = (x: number) => x.toLocaleString('en-US');
const jurisdiction = jurisdictionFor(state);

function listEntries(): Map<number, DatasetListEntry & { session_tag?: string }> {
  const f = path.join(root!, '_lists', `${state}.json`);
  if (!fs.existsSync(f)) throw new Error(`${f}: no saved dataset list; it is what proves a folder's hash is LegiScan's`);
  const raw = JSON.parse(fs.readFileSync(f, 'utf8'));
  const list: Array<DatasetListEntry & { session_tag?: string }> = Array.isArray(raw) ? raw : Object.values(raw);
  return new Map(list.map((e) => [Number(e.session_id), e]));
}

interface Lead { peopleId: number; name: string; role: string; district: string; votes: number; sponsorships: number; seatPair: string }

async function main(): Promise<number> {
  const corrFile = arg('--corrections');
  const allCorrections: Correction[] = corrFile ? parseCorrections(fs.readFileSync(corrFile, 'utf8')) : [];
  const crosswalk = loadCrosswalk().filter((r) => r.state === state);
  const entries = listEntries();
  const plans: SessionPlan[] = [];
  const leads = new Map<number, Lead>();
  const candidates = await loadSeatCandidates(state!);

  for (const sid of sessionIds) {
    const cw = rowForLegiscanSession(crosswalk, state!, sid, series);
    if (!cw || cw.heldBy !== 'legiscan') {
      console.error(`refused: ${state} LegiScan session ${sid}${series ? ` series ${series.from}-${series.to}` : ''} has no crosswalk row held by legiscan (data/bill-history/session-crosswalk.tsv)`);
      return 1;
    }
    // A series row shares its dataset with the regular row, whose supplement must refuse these bills (special_series),
    // or a roll call would be stored in both sessions.
    const seriesFrom = SPECIAL_SERIES_FROM[state!];
    if (series && (seriesFrom === undefined || series.from < seriesFrom)) {
      console.error(`refused: series ${series.from}-${series.to}: the ${state} regular supplement refuses only bills numbered ${seriesFrom ?? '(no SPECIAL_SERIES_FROM)'}+`);
      return 1;
    }
    const sessionExternalId = legiscanSessionExternalId(cw);
    const entry = entries.get(sid);
    if (!entry) { console.error(`refused: session ${sid} is not in the saved dataset list`); return 1; }
    const owned = await pool.query('SELECT 1 FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = $1', [sid]);
    if (owned.rows.length) { console.error(`refused: session ${sid} is loaded by the weekly LegiScan job (legiscan_dataset_state row)`); return 1; }
    const other = await pool.query(
      `SELECT source FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2`, [jurisdiction, sessionExternalId]);
    if (other.rows.some((r) => r.source !== 'legiscan')) { console.error(`refused: session ${sid} exists with source ${other.rows[0].source}`); return 1; }

    const ds = openDiskDataset(root!, state!, sid);
    const people = readPeople(ds);
    const map = await pool.query(
      `SELECT id_value, politician_id::text AS pid, match_method FROM essentials.legislative_politician_id_map
        WHERE id_type = 'legiscan' AND id_value = ANY($1::text[])`, [people.map((p) => String(p.people_id))]);
    const byId = new Map<number, Set<string>>();
    for (const r of map.rows) {
      if (!TRUSTED.includes(r.match_method)) continue;
      const s = byId.get(Number(r.id_value)) ?? new Set<string>();
      s.add(r.pid);
      byId.set(Number(r.id_value), s);
    }
    const bridge = new Map<number, string>();
    const ambiguous = new Set<number>();
    for (const [id, pids] of byId) { if (pids.size === 1) bridge.set(id, [...pids][0]); else ambiguous.add(id); }

    const plan = planDiskSession({
      state: state!, dataset: ds, entry, bridge, ambiguous, corrections: allCorrections.filter((x) => x.sessionId === sid),
      copies: sessionCopies(loadCopies(), state!, 'legiscan', String(sid)), chambers: chamberArg ? new Set([chamberArg]) : undefined,
      series: series ? { ...series, name: `${cw.identifier} ${STATE_NAMES[state!] ?? state} Special Session` } : undefined,
    });
    if (series) {
      // A planned bill stored in another session would be moved by the write (ON CONFLICT (external_id, jurisdiction)): refuse.
      const elsewhere = await pool.query(
        `SELECT b.external_id, s.external_id AS session FROM essentials.legislative_bills b
           JOIN essentials.legislative_sessions s ON s.id = b.session_id
          WHERE b.jurisdiction = $1 AND b.external_id = ANY($2::text[]) AND s.external_id <> $3`,
        [jurisdiction, plan.bills.map((b) => b.externalId), sessionExternalId]);
      if (elsewhere.rows.length) {
        console.error(`refused: ${elsewhere.rows.length} planned bill(s) are stored in another session (first ${elsewhere.rows[0].external_id} in ${elsewhere.rows[0].session})`);
        return 1;
      }
      console.log(`  series ${series.from}-${series.to}: left out ${n(plan.seriesLeftOut.bills)} bills and ${n(plan.seriesLeftOut.rollCalls)} roll calls of the rest of the dataset; session ${sessionExternalId} dated ${plan.session!.startDate ?? '?'}..${plan.session!.endDate ?? '?'}`);
    }
    plans.push(plan);
    if (onlyPeople) {
      // plan.counts stay the FULL plan's (the read-back target, and what the lines below print); only the rows to write narrow.
      const r = narrowDiskPlanToPeople(plan, onlyPeople, bridge);
      console.log(`--only-people ${sid}: writing ${n(r.votes)} member votes (${[...onlyPeople].map((id) => `${id.slice(0, 8)} ${n(r.perPerson[id] ?? 0)}`).join(', ')}), ${n(r.cosponsorships)} cosponsorships, ${n(r.sponsored)} bills they sponsor (fills a NULL only)`);
    }

    // Leads: who among the skipped people our seat history could pair. A report only; nothing is written.
    const byPerson = new Map(people.map((p) => [Number(p.people_id), p]));
    for (const u of plan.unmatched) {
      const p = byPerson.get(Number(u.personId));
      if (!p || isCommitteeRecord(p)) continue;
      const l = leads.get(Number(u.personId)) ?? {
        peopleId: Number(u.personId), name: String(p.name ?? '?'), role: String(p.role ?? ''), district: String(p.district ?? ''),
        votes: 0, sponsorships: 0,
        seatPair: (() => {
          const r = pairLegiscanPerson({ role: String(p.role ?? ''), district: String(p.district ?? ''), name: String(p.name ?? ''), first_name: String(p.first_name ?? ''), nickname: String(p.nickname ?? '') }, candidates, familyAgrees);
          return r.ok ? `pairs by seat with ${r.politicianId} (${r.rule})` : `no seat pair: ${r.reason}`;
        })(),
      };
      l.votes += u.votes; l.sponsorships += u.sponsorships;
      leads.set(l.peopleId, l);
    }

    const c = plan.counts;
    console.log(`\n${sid}: ${plan.session!.name} (${cw.identifier}; folder ${path.relative(root!, ds.sessionDir)}, hash ${ds.hash.slice(0, 10)})`);
    console.log(`  files: ${n(ds.billFiles.length)} bills · ${n(ds.voteFiles.length)} roll calls · ${n(ds.peopleFiles.length)} people (${n(bridge.size)} with a trusted legiscan id, ${ambiguous.size} on two people)`);
    console.log(`  plan: bills ${n(c.bills)} · sponsors ${n(c.sponsors)} · cosponsors ${n(c.cosponsors)} · roll calls ${n(c.rollCalls)} · member votes ${n(c.memberVotes)} · subjects ${n(c.subjectRows)} on ${n(c.billsWithSubjects)} bills`);
    console.log(`  people matched ${n(c.matchedPeople)} · skipped ${n(c.unmatchedPeople)} · votes skipped ${n(c.votesSkipped.not_held + c.votesSkipped.two_people)} · sponsorships skipped ${n(c.sponsorshipsSkipped.not_held + c.sponsorshipsSkipped.two_people)} (+${n(c.sponsorshipsSkipped.organization)} committee sponsors)`);
    const k = plan.corrected;
    if (corrFile) console.log(`  corrections (official roll call): members ${k.membersApplied} applied + ${k.membersNotHeld} checked, not held · tallies ${k.talliesApplied} (${n(k.rowsRetallied)} rows)`);
    console.log(`  roll calls left out: no held voter ${n(c.rollCallsNoHeldVoter)} · on no bill of the dataset ${n(c.rollCallsNoBill)} · bill mismatch ${n(c.rollCallsOtherSession)}`);
    const la = plan.lookalike;
    console.log(`  look-alikes (roll-call-copies.tsv): listed copies ${n(la.listedCopies)} · undecided groups' roll calls refused ${n(la.undecidedRollCalls)}` +
      (chamberArg ? ` · other chamber left out ${n(la.chamberLeftOut)} (--chamber ${chamberArg})` : ''));
    if (la.undecided.length) console.log(`    undecided: ${la.undecided.slice(0, 12).join(' ')}${la.undecided.length > 12 ? ` … (+${la.undecided.length - 12}; --json lists all)` : ''}`);
  }

  const leadList = [...leads.values()].sort((a, b) => b.votes - a.votes);
  const pairable = leadList.filter((l) => l.seatPair.startsWith('pairs'));
  console.log(`\nSkipped people across these sessions: ${leadList.length}; our seat history pairs ${pairable.length} of them (leads only, never written):`);
  for (const l of pairable) console.log(`  ${l.peopleId} ${l.name} (${l.role} ${l.district}): ${n(l.votes)} votes, ${l.sponsorships} sponsorships — ${l.seatPair}`);

  if (emitDir) {
    fs.mkdirSync(emitDir, { recursive: true });
    for (const p of plans) {
      const base = path.join(emitDir, p.identifier);
      fs.writeFileSync(`${base}.bills.jsonl`, p.bills.map((b) => JSON.stringify(b)).join('\n') + '\n');
      fs.writeFileSync(`${base}.votes.jsonl`, p.votes.map((v) => JSON.stringify(v)).join('\n') + '\n');
    }
    console.log(`\nemitted ${plans.length} session(s) to ${emitDir}`);
  }
  const jsonOut = arg('--json');
  if (jsonOut) {
    fs.writeFileSync(jsonOut, JSON.stringify({
      state, sessions: plans.map((p) => ({ identifier: p.identifier, session: p.session, counts: p.counts, unmatched: p.unmatched, lookalike: (p as { lookalike?: unknown }).lookalike })), leads: leadList,
    }, null, 1));
    console.log(`wrote ${jsonOut}`);
  }

  if (!apply) { console.log('\nDRY RUN: nothing written.'); return 0; }
  return (await applyPlans(plans)) ? 0 : 1;
}

/** One transaction per session; read back by session_id before COMMIT, so a mismatch rolls the session back. */
async function applyPlans(plans: SessionPlan[]): Promise<boolean> {
  const dbBytes = async () => Number((await pool.query('SELECT pg_database_size(current_database()) AS b')).rows[0].b);
  const before = await dbBytes();
  for (const p of plans) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const t0 = Date.now();
      const w = await writeSessionPlan((sql, params) => client.query(sql, params), p, { fillSponsorOnly: !!onlyPeople });
      const rb = (await client.query(
        `WITH b AS (SELECT id, sponsor_id, source FROM essentials.legislative_bills WHERE session_id = $1)
         SELECT (SELECT count(*) FROM b) AS bills,
                (SELECT count(*) FROM b WHERE sponsor_id IS NOT NULL) AS sponsors,
                (SELECT count(*) FROM essentials.legislative_bill_cosponsors c WHERE c.bill_id IN (SELECT id FROM b)) AS cosponsors,
                (SELECT count(*) FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'legiscan') AS votes,
                (SELECT count(DISTINCT external_vote_id) FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'legiscan') AS roll_calls,
                -- A legislature's own roll calls fill a LegiScan session (task 5.b, legislature-import.ts checks them); any other source is wrong here.
                (SELECT count(*) FROM essentials.legislative_votes WHERE session_id = $1 AND source IS DISTINCT FROM 'legiscan' AND coalesce(source, '') NOT LIKE '__-legislature') AS votes_other_source,
                (SELECT count(*) FROM b WHERE source IS DISTINCT FROM 'legiscan') AS bills_other_source,
                (SELECT count(*) FROM essentials.bill_source_subjects s WHERE s.source = 'legiscan' AND s.bill_id IN (SELECT id FROM b)) AS subjects,
                (SELECT count(*) FROM b WHERE NOT EXISTS (SELECT 1 FROM essentials.bill_topic_queue q WHERE q.bill_id = b.id)
                                          AND NOT EXISTS (SELECT 1 FROM essentials.bill_record_class r WHERE r.bill_id = b.id)) AS untagged_unqueued`,
        [w.sessionId],
      )).rows[0];
      const c = p.counts;
      const want: Record<string, number> = {
        bills: c.bills, sponsors: c.sponsors, cosponsors: c.cosponsors, votes: c.memberVotes, roll_calls: c.rollCalls,
        votes_other_source: 0, bills_other_source: 0, subjects: c.subjectRows, untagged_unqueued: 0,
      };
      const diffs = Object.entries(want).filter(([k, v]) => Number(rb[k]) !== v).map(([k, v]) => `${k} stored ${rb[k]} planned ${v}`);
      if (diffs.length) throw new Error(`read-back MISMATCH: ${diffs.join('; ')}`);
      await client.query('COMMIT');
      console.log(`\nAPPLIED ${p.identifier} (session ${w.sessionId}) in ${((Date.now() - t0) / 1000).toFixed(0)} s: bills ${n(w.bills)} · sponsors ${n(w.sponsors)} · cosponsors inserted ${n(w.cosponsorsInserted)} · member votes ${n(w.votes)} · subjects +${n(w.subjectsAdded)} −${n(w.subjectsRemoved)} · newly queued ${n(w.queued)}`);
      console.log(`  read back (before COMMIT): ${Object.keys(want).map((k) => `${k} ${n(Number(rb[k]))}`).join(' · ')} → equal to the plan`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`\nFAILED ${p.identifier}, rolled back: ${(err as Error).message}`);
      client.release();
      return false;
    }
    client.release();
  }
  const after = await dbBytes();
  console.log(`\ndatabase size: ${(before / 1e9).toFixed(3)} GB → ${(after / 1e9).toFixed(3)} GB (${after >= before ? '+' : ''}${((after - before) / 1e6).toFixed(0)} MB)`);
  return true;
}

let code = 1;
try { code = await main(); } finally { await pool.end(); }
process.exit(code);
