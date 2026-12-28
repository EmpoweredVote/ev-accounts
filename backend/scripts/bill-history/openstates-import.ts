/**
 * openstates-import.ts — bill history from the Open States dump (ADR 0010). Dry run (Task 3.1); --apply (Task 3.3).
 *
 *   npx tsx scripts/bill-history/openstates-import.ts --state WA --extract <dir> \
 *     [--sessions 2017-2018,2019-2020 | before-legiscan] [--dry-run] [--json <out.json>] [--crosscheck <dir>]
 *     [--include-held] [--emit <dir>] [--apply | --subjects-only] [--only-people <ids> [--no-votes] | --bills-only]
 *
 *   --extract     one state's extract of the monthly dump (scripts/stage5/openstates/extract.py writes
 *                 <work dir>/extracts/<YYYY-MM>/<st>/). Open States' own ids are read from it.
 *   --sessions    Open States session identifiers, comma-separated, or `before-legiscan` (the default):
 *                 the crosswalk's Open States sessions from 2017 that start before the first LegiScan one.
 *   --dry-run     the default. Prints, per session, what the load WOULD write. Writes nothing.
 *   --apply       write the planned sessions: one transaction per session, batched upserts on Open States ids only
 *                 (src/lib/openstates/billHistoryWrite.ts). Then reads each session back by session_id and fails
 *                 unless the stored counts equal the plan. Refused with --include-held. Stores each bill's subjects
 *                 (bill_source_subjects, source 'openstates', CA_0501) and puts every bill on bill_topic_queue
 *                 (task 1.4: every old bill gets subject tags; the weekly Mac run codes them).
 *   --subjects-only  for sessions already loaded (before task 1.4): write only the subjects and the queue rows,
 *                 matching the plan's bills to stored rows by Open States id. Bills, cosponsors and votes are not
 *                 touched. Fails if a planned bill is not stored. Same read-back of subjects and queue.
 *   --json        also write the per-session counts and the unmatched people to a file.
 *   --include-held  plan a session the crosswalk gives to LegiScan instead of skipping it. Dry run only: for the
 *                 overlap check (Task 3.2, scripts/bill-history/overlap-check.ts), which compares it with our LegiScan rows.
 *   --emit        write each planned session's rows to <dir>/<identifier>.bills.jsonl and .votes.jsonl (one row per line).
 *   --only-people politician ids (uuid, comma-separated): plan the whole session as usual, but write only these people's
 *                 member votes and cosponsorships (bills are still upserted, which sets their primary sponsor). For people
 *                 whose trusted Open States id was added after the session was loaded (task 3.5: a record follows the
 *                 official). The read-back still compares the session's totals with the FULL plan, so it passes only
 *                 when the stored rows plus these people's rows make the whole session. A stored primary sponsor is
 *                 kept: a named person's sponsorship only fills a NULL (fillSponsorOnly, billHistoryWrite.ts). On a session
 *                 that holds rows of another source (a LegiScan supplement from disk, ADR 0010 § 3a) the session cannot equal
 *                 the Open States plan, so the read-back compares it before and after the write instead
 *                 (src/lib/openstates/onlyPeopleReadback.ts: only the named people's rows changed), before COMMIT and again after.
 *                 Only --only-people plans a session held `openstates+legiscan` (mergedForPeople); every other run skips it.
 *                 On such a session a named person's planned vote is left out when LegiScan already holds a row of that
 *                 person on the same bill within NEAR_DAYS (3) days (dropVotesLegiScanHolds, onlyPeoplePlan.ts; 4x TN item 2;
 *                 the window: 9x TX Birdwell, one Senate vote dated a day apart by the two sources): the member-list
 *                 links of votes Open States left with no person id are the members the supplement added.
 *   --no-votes    with --only-people: write the named people's sponsorships and cosponsor links but none of their member
 *                 votes. For a person whose votes the session already holds from a LegiScan supplement (ADR 0010 § 3a):
 *                 their Open States votes would be a second row on each roll call the supplement paired
 *                 (src/lib/openstates/onlyPeoplePlan.ts; GA Freddie Powell Sims, 4x GA follow-ups 2026-12-08).
 *   --bills-only  as --only-people with no one: upsert every bill (setting its primary sponsor; a stored cosponsor link
 *                 of that sponsor is dropped, billHistoryWrite.ts), write no member vote or cosponsorship. For a sponsor
 *                 fix on a loaded session (South Dakota leads, task 39). The read-back compares with the full plan.
 *   --override-routes  the file `convert.py --override-routes <file>` wrote for this extract (task ID-8 step 6): the
 *                 rows name_overrides.json moves are kept under the member it names (by the id map, like any row).
 *                 Refused unless written for this extract and the work folder's name_overrides.json bytes (the work
 *                 folder holds extracts/: three levels above --extract). Without it those rows are skipped, as before.
 *                 South Dakota: the file also names each bill's lead sponsor from the legislature's record (`leads`,
 *                 task 39), so a run without it plans no lead and writes sponsor_id NULL over the stored lead. North
 *                 Dakota likewise, from the Legislative Branch's API file (65th-67th, 4x ND item 5).
 *                 🔴 A session listed in backend/data/bill-history/required-routes.tsv (its stored leads or routed rows came
 *                 from such a file: ND 65-67S1, MI 2017-2020, SD 2017s-2024, ...) is refused without a routes file holding
 *                 that session's rows (src/lib/openstates/requiredRoutes.ts; run 4 T1). The refusal names the file to pass.
 *   --without-required-routes "<reason>"  plan a listed session without its routes file anyway (a control or a look at the
 *                 plan without the routes), for a written reason of 20 characters or more; each waived session is printed.
 *   --crosscheck  a datasets-openstates folder (convert.py output): print its bill and roll-call counts
 *                 beside ours. Its numbers are made up and are never written (ADR 0009 § 5); counts only.
 *
 * One bill under two bill objects (src/lib/openstates/billCopies.ts): a pair backend/data/bill-history/bill-copies.tsv
 * lists is planned as the kept bill only; the copy's roll calls move to it, and one the kept bill also carries is left out.
 *
 * One roll call listed several times (src/lib/openstates/rollCallCopies.ts): the roll calls
 * backend/data/bill-history/roll-call-copies.tsv lists as a copy are never planned. Every other group of roll calls that
 * agree on bill, date, chamber, motion, totals and voters is printed; --apply is refused while a group whose rows came
 * from several scrapes (a probable copy, Ohio 135th) is undecided. Check it on the legislature's record and add a row.
 *
 * Reads the database for the session list of the state and the `openstates` rows of
 * essentials.legislative_politician_id_map (both small); with --apply, also each written session by session_id
 * (idx_leg_bills_session, idx_leg_votes_session), and its subjects and queue rows by bill_id (primary keys).
 * Never reads party. Never calls LegiScan.
 */
import 'dotenv/config';
import fs from 'node:fs';
import { missingExtract } from '../lib/openStatesExtract.js';
import path from 'node:path';
import { pool } from '../../src/lib/db.js';
import { loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { planOpenStatesImport, type SessionPlan } from '../../src/lib/openstates/billHistory.js';
import { readOverrideRoutes, type OverrideRoutes } from '../../src/lib/openstates/overrideRoutes.js';
import { RequiredRoutesError, WAIVER_FLAG } from '../../src/lib/openstates/requiredRoutes.js';
import { writeSessionPlan, writeSubjectsAndQueue } from '../../src/lib/openstates/billHistoryWrite.js';
import { loadCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';
import { sessionFolders } from '../../src/lib/legiscan/sessionDoor.js';
import { expectedPerPerson, onlyPeopleDiffs, snapshotSession, type SessionSnapshot } from '../../src/lib/openstates/onlyPeopleReadback.js';
import { dropVotesLegiScanHolds, legiScanHoldsKey, narrowPlanToPeople, NEAR_DAYS } from '../../src/lib/openstates/onlyPeoplePlan.js';

const argv = process.argv.slice(2);
const arg = (n: string) => flagValue(argv, n); // refuses a flag given twice
const state = arg('--state')?.toUpperCase();
const extract = arg('--extract');
const sessionsArg = arg('--sessions') ?? 'before-legiscan';
if (!state || !/^[A-Z]{2}$/.test(state) || !extract) {
  console.error('usage: --state XX --extract <extract dir> [--sessions <list|before-legiscan>] [--dry-run] [--json <file>] [--crosscheck <dir>]');
  process.exit(2);
}
const apply = argv.includes('--apply');
const subjectsOnly = argv.includes('--subjects-only');
const includeHeld = argv.includes('--include-held');
if ((apply || subjectsOnly) && includeHeld) {
  console.error('--apply / --subjects-only with --include-held is refused: a held session is only planned for the overlap check, never written.');
  process.exit(2);
}
if (apply && subjectsOnly) {
  console.error('--apply and --subjects-only are two different writes; give one.');
  process.exit(2);
}
const emitDir = arg('--emit');
const billsOnly = argv.includes('--bills-only');
if (billsOnly && arg('--only-people')) { console.error('--bills-only and --only-people are separate runs.'); process.exit(2); }
const noVotes = argv.includes('--no-votes');
if (noVotes && !arg('--only-people')) { console.error('--no-votes goes with --only-people.'); process.exit(2); }
// --bills-only = --only-people with no one: every bill is upserted (its sponsor set), no member vote or cosponsorship written.
const onlyPeople = billsOnly ? new Set<string>() : arg('--only-people') ? new Set(arg('--only-people')!.split(',').map((x) => x.trim()).filter(Boolean)) : null;
if (onlyPeople && (includeHeld || emitDir)) {
  console.error('--only-people / --bills-only is for writing a load; it is refused with --include-held and --emit.');
  process.exit(2);
}

const sessions = sessionsArg === 'before-legiscan' ? 'before-legiscan' as const : sessionsArg.split(',').map((s) => s.trim()).filter(Boolean);
const query = async (sql: string, params: unknown[]) => pool.query(sql, params);

const routesFile = arg('--override-routes');
const routesWaiver = arg(WAIVER_FLAG);
let plans: SessionPlan[];
try {
  const overridesFile = path.resolve(extract, '..', '..', '..', 'name_overrides.json');
  const routes: OverrideRoutes | undefined = routesFile ? readOverrideRoutes(routesFile, state, path.resolve(extract), overridesFile) : undefined;
  plans = await planOpenStatesImport({ state, extractDir: path.resolve(extract), sessions, crosswalk: loadCrosswalk(), query, includeHeld, routes, copies: loadCopies(),
    // --only-people may fill a session with a LegiScan supplement (openstates+legiscan); a full --apply never writes one.
    mergedForPeople: !!onlyPeople && !billsOnly, routesWaiver });
} catch (err) {
  await pool.end();
  if (err instanceof RequiredRoutesError) { console.error(err.message); process.exit(1); }
  const away = missingExtract(extract); // after the routes guard, which speaks first
  if (away) { console.error(away); process.exit(2); }
  throw err;
}

/** convert.py's own counts for the same session, from <dir>/<ST>-*\/.openstates.json. */
function crosscheck(dir: string | undefined): Map<string, Record<string, number>> {
  const out = new Map<string, Record<string, number>>();
  if (!dir) return out;
  for (const d of sessionFolders(state!, dir)) {
    const f = path.join(d, '.openstates.json');
    if (!fs.existsSync(f)) continue;
    const j = JSON.parse(fs.readFileSync(f, 'utf8'));
    out.set(j.openstates_session, j.counts ?? {});
  }
  return out;
}
const cc = crosscheck(arg('--crosscheck'));

// --only-people: keep the full plan's counts (the read-back target), write only the named people's rows.
if (onlyPeople) {
  for (const p of plans) {
    // A named person's sponsorship fills a NULL sponsor_id; every other bill keeps its stored sponsor (fillSponsorOnly), so a
    // LegiScan sponsor fill (ADR 0010 § 3a supplement) is never written back to NULL. --bills-only keeps the old upsert.
    const r = narrowPlanToPeople(p, onlyPeople, { billsOnly, noVotes });
    // A session with a LegiScan supplement (ADR 0010 § 3a): a named person's vote LegiScan already holds on the same bill and
    // day would be a second row for that roll call (dropVotesLegiScanHolds). Read by session_id, the named people only.
    if (p.status === 'load' && p.votes.length) {
      const sid = (await pool.query(
        `SELECT id FROM essentials.legislative_sessions WHERE external_id = $1 AND jurisdiction = $2 AND source = 'openstates'`,
        [p.session!.externalId, p.session!.jurisdiction])).rows[0]?.id;
      if (sid) {
        const held = await pool.query(
          `SELECT v.politician_id::text AS pid, b.external_id, to_char(v.vote_date AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS d
             FROM essentials.legislative_votes v JOIN essentials.legislative_bills b ON b.id = v.bill_id
            WHERE v.session_id = $1 AND v.source = 'legiscan' AND v.politician_id = ANY($2::uuid[]) AND v.vote_date IS NOT NULL`,
          [sid, [...onlyPeople]]);
        const stored = await pool.query(
          `SELECT politician_id::text AS pid, external_vote_id FROM essentials.legislative_votes
            WHERE session_id = $1 AND source = 'openstates' AND politician_id = ANY($2::uuid[])`, [sid, [...onlyPeople]]);
        const d = dropVotesLegiScanHolds(p, new Set(held.rows.map((x) => legiScanHoldsKey(x.pid, x.external_id, x.d))),
          new Set(stored.rows.map((x) => `${x.pid}|${x.external_vote_id}`)), NEAR_DAYS);
        r.votes -= d.dropped;
        for (const [id, k] of Object.entries(d.perPerson)) r.perPerson[id] -= k;
        console.log(`--only-people ${p.identifier}: ${held.rowCount} stored LegiScan rows of the named people; left out ${d.dropped} planned votes LegiScan holds (same person and bill, within ${NEAR_DAYS} days)`);
      }
    }
    console.log(`--only-people ${p.identifier}: writing ${r.votes} member votes${noVotes ? ' (--no-votes)' : ''} (${[...onlyPeople].map((id) => `${id.slice(0, 8)} ${r.perPerson[id] ?? 0}`).join(', ')}), ${r.cosponsorships} cosponsorships, ${r.sponsored} bills they sponsor`);
  }
}

const n = (x: number) => x.toLocaleString('en-US');
console.log(`Open States → bill tables, ${state}, ${apply ? 'PLAN (written below)' : subjectsOnly ? 'PLAN (subjects and queue written below)' : 'DRY RUN (nothing written)'}. Extract: ${path.resolve(extract)}`);
console.log(routesFile ? `name_overrides.json applied from ${path.resolve(routesFile)} (convert.py --override-routes)` : 'name_overrides.json NOT applied (no --override-routes): the rows it moves are skipped');
for (const p of plans) {
  if (p.status === 'skip_held') {
    console.log(`\n${p.identifier}: SKIPPED, already held by LegiScan (${p.reason})`);
    continue;
  }
  const c = p.counts;
  const vs = c.votesSkipped, ss = c.sponsorshipsSkipped;
  console.log(`\n${p.identifier}: ${p.session!.name} → legislative_sessions.external_id ${p.session!.externalId}`);
  console.log(`  bills ${n(c.bills)} · sponsors ${n(c.sponsors)} · cosponsors ${n(c.cosponsors)} · roll calls ${n(c.rollCalls)} · member votes ${n(c.memberVotes)}`);
  console.log(`  subjects ${n(c.subjectRows)} on ${n(c.billsWithSubjects)} of ${n(c.bills)} bills · every bill goes on the topic queue`);
  console.log(`  people matched ${n(c.matchedPeople)} · unmatched members ${n(c.unmatchedPeople)} (skipped, ADR 0010 § 5)`);
  console.log(`  member votes skipped: not held ${n(vs.not_held)} · name row only ${n(vs.name_only)} · one id on two people ${n(vs.two_people)} · no person id ${n(vs.no_person_id)}`);
  if (routesFile) console.log(`  moved by name_overrides.json before the id map: member votes ${n(c.overrideRoutes.votes)} · sponsorships ${n(c.overrideRoutes.sponsorships)}`);
  if (routesFile) console.log(`  linked by the legislature's member list (votes with no person id): member votes ${n(c.officialListVotes)}`);
  if (c.chamberPersonFixes) console.log(`  moved by chamber-person-fixes.tsv (right name, wrong chamber): member votes ${n(c.chamberPersonFixes)}`);
  const bc = p.billCopies;
  if (bc) {
    console.log(`  one bill under two bill objects (bill-copies.tsv): copy objects left out ${n(bc.bills)} · their roll calls the kept bill also carries, left out ${n(bc.rollCallsDropped)} · roll calls only the copy carries, planned on the kept bill ${n(bc.rollCallsMoved)}`);
    for (const x of bc.pairs.filter((q) => Object.keys(q.droppedRollCalls).length || q.movedRollCalls.length)) {
      console.log(`    ${x.copyBill} → ${x.keptBill}: ${Object.entries(x.droppedRollCalls).map(([c, k]) => `${c} = ${k} (left out)`).concat(x.movedRollCalls.map((m) => `${m} (moved)`)).join('; ')}`);
    }
  }
  console.log(`  sponsorships skipped: not held ${n(ss.not_held)} · name row only ${n(ss.name_only)} · one id on two people ${n(ss.two_people)} · no person id ${n(ss.no_person_id)} · committee sponsor ${n(ss.organization)}`);
  console.log(`  roll calls left out: no held voter ${n(c.rollCallsNoHeldVoter)} · no bill ${n(c.rollCallsNoBill)} · bill in another session ${n(c.rollCallsOtherSession)} · bills with several primary sponsors ${n(c.billsSeveralPrimaries)}`);
  if (c.leadsFromRecord) console.log(`  lead sponsor named by the routes file (the legislature's record): ${n(c.leadsFromRecord)} bills`);
  if (c.rollCallsCarryRepeat || c.rollCallsBeforeTerm) console.log(`  carry-over (CARRY_OVER_STATES): first-year roll calls the previous session holds, left out ${n(c.rollCallsCarryRepeat)} · dated before the term, left out ${n(c.rollCallsBeforeTerm)}`);
  if (c.rollCallsAfterTerm) console.log(`  dated after the session ended (TERM_DATED_STATES), left out ${n(c.rollCallsAfterTerm)}`);
  if (c.rollCallsMissingSide) console.log(`  roll calls whose listed voters leave out a whole side their totals count (TALLY_CHECKED_STATES), left out ${n(c.rollCallsMissingSide)}`);
  if (c.rollCallsCommittee || c.rollCallsChamberFromSize) console.log(`  size rule (SIZE_RULES): committee roll calls ${n(c.rollCallsCommittee)} · floor roll calls given a chamber by size ${n(c.rollCallsChamberFromSize)}`);
  const x = cc.get(p.identifier);
  if (x) console.log(`  cross-check, convert.py folder: bills ${n(x.bills ?? 0)} · roll calls ${n(x.rollcalls ?? 0)} · member votes ${n(x.member_votes ?? 0)} (every voter, held or not)`);
  const cp = p.copies;
  if (cp) {
    const open = cp.candidates.filter((g) => g.undecided.length);
    console.log(`  one roll call listed twice (roll-call-copies.tsv): copies left out ${n(cp.dropped)} (${n(cp.votesDropped)} member votes) · undecided groups ${n(open.length)}, from several scrapes ${n(open.filter((g) => g.severalScrapes).length)}`);
    for (const g of open.filter((x) => x.severalScrapes).slice(0, 5)) console.log(`    probable copy, undecided: ${g.ids.join(', ')}`);
  }
  const top = p.unmatched.slice(0, 5).map((u) => `${u.name} (${u.reason}, ${u.votes} votes)`).join('; ');
  if (top) console.log(`  most-skipped unmatched: ${top}`);
}

if (emitDir) {
  fs.mkdirSync(emitDir, { recursive: true });
  for (const p of plans.filter((x) => x.status === 'load')) {
    const base = path.join(emitDir, p.identifier);
    fs.writeFileSync(`${base}.bills.jsonl`, p.bills.map((b) => JSON.stringify(b)).join('\n') + '\n');
    fs.writeFileSync(`${base}.votes.jsonl`, p.votes.map((v) => JSON.stringify(v)).join('\n') + '\n');
    console.log(`\nemitted ${base}.bills.jsonl (${n(p.bills.length)}) and .votes.jsonl (${n(p.votes.length)})`);
  }
}

const jsonOut = arg('--json');
if (jsonOut) {
  fs.writeFileSync(jsonOut, JSON.stringify(plans.map((p) => ({
    identifier: p.identifier, status: p.status, reason: p.reason, session: p.session, counts: p.counts, unmatched: p.unmatched,
  })), null, 1));
  console.log(`\nwrote ${jsonOut}`);
}

/** Write each planned session in its own transaction, then read it back by session_id and compare with the plan. */
async function applyPlans(): Promise<boolean> {
  const dbBytes = async () => Number((await pool.query('SELECT pg_database_size(current_database()) AS b')).rows[0].b);
  const before = await dbBytes();
  let ok = true;
  for (const p of plans.filter((x) => x.status === 'load')) {
    const client = await pool.connect();
    let sessionId: string;
    let before: SessionSnapshot | undefined, after: SessionSnapshot | undefined;
    let written: Awaited<ReturnType<typeof writeSessionPlan>> | undefined;
    try {
      await client.query('BEGIN');
      const t0 = Date.now();
      const named = onlyPeople && !billsOnly ? [...onlyPeople] : null;
      if (named) {
        const sid = (await client.query(
          `SELECT id FROM essentials.legislative_sessions WHERE external_id = $1 AND jurisdiction = $2 AND source = 'openstates'`,
          [p.session!.externalId, p.session!.jurisdiction],
        )).rows[0]?.id;
        if (!sid) throw new Error(`session ${p.session!.externalId} is not loaded: --only-people fills a loaded session`);
        before = await snapshotSession((sql, params) => client.query(sql, params), String(sid), named);
      }
      const w = await writeSessionPlan((sql, params) => client.query(sql, params), p, { fillSponsorOnly: !!named });
      written = w;
      if (named) {
        after = await snapshotSession((sql, params) => client.query(sql, params), w.sessionId, named);
        const per = expectedPerPerson(named, p.votes, before!, noVotes);
        const diffs = onlyPeopleDiffs(before!, after, { planBills: p.counts.bills, perPerson: per, cosponsorsInserted: w.cosponsorsInserted, cosponsorsDropped: w.cosponsorsDroppedAsSponsor });
        console.log(`  --only-people check before COMMIT (onlyPeopleReadback.ts): ${diffs.length ? 'MISMATCH: ' + diffs.join('; ') : 'only the named people\'s rows changed'}`);
        if (diffs.length) throw new Error('--only-people check failed');
      }
      await client.query('COMMIT');
      sessionId = w.sessionId;
      console.log(`\nAPPLIED ${p.identifier} (session ${w.sessionId}) in ${((Date.now() - t0) / 1000).toFixed(0)} s: bills ${n(w.bills)} · sponsors ${n(w.sponsors)} · cosponsors inserted ${n(w.cosponsorsInserted)} · cosponsor links of the sponsor dropped ${n(w.cosponsorsDroppedAsSponsor)} · member votes ${n(w.votes)} · subjects +${n(w.subjectsAdded)} −${n(w.subjectsRemoved)} · newly queued ${n(w.queued)}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`\nFAILED ${p.identifier}, rolled back: ${(err as Error).message}`);
      ok = false;
      client.release();
      break;
    }
    client.release();
    // Read back. Every read leads with session_id (bills, votes) or bill_id (cosponsors), ADR 0010 § 7.
    const rb = (await pool.query(
      `SELECT
         (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1) AS bills,
         (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1 AND sponsor_id IS NOT NULL) AS sponsors,
         (SELECT count(*) FROM essentials.legislative_bill_cosponsors c
            WHERE c.bill_id IN (SELECT id FROM essentials.legislative_bills WHERE session_id = $1)) AS cosponsors,
         (SELECT count(*) FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'openstates') AS votes,
         (SELECT count(DISTINCT external_vote_id) FROM essentials.legislative_votes WHERE session_id = $1 AND source = 'openstates') AS roll_calls,
         -- A legislature's own roll calls fill an Open States session (task 5.b, legislature-import.ts checks them); any other source is wrong here.
         (SELECT count(*) FROM essentials.legislative_votes WHERE session_id = $1 AND source IS DISTINCT FROM 'openstates' AND coalesce(source, '') NOT LIKE '__-legislature') AS votes_other_source,
         (SELECT count(*) FROM essentials.legislative_bills WHERE session_id = $1 AND source IS DISTINCT FROM 'openstates') AS bills_other_source`,
      [sessionId],
    )).rows[0];
    const c = p.counts;
    const want = { bills: c.bills, sponsors: c.sponsors, cosponsors: c.cosponsors, votes: c.memberVotes, roll_calls: c.rollCalls, votes_other_source: 0, bills_other_source: 0 };
    const diffs = Object.entries(want).filter(([k, v]) => Number(rb[k]) !== v).map(([k, v]) => `${k} stored ${rb[k]} planned ${v}`);
    // A session holding rows of another source (a LegiScan supplement, ADR 0010 § 3a) cannot equal the Open States plan;
    // --only-people there is judged by the before/after check above, run again after COMMIT.
    const otherSource = before && (before.votesOther > 0 || before.billsOther > 0);
    if (otherSource) {
      const again = await snapshotSession((sql, params) => pool.query(sql, params), sessionId, [...onlyPeople!]);
      const per = expectedPerPerson([...onlyPeople!], p.votes, before!, noVotes);
      const d2 = onlyPeopleDiffs(before!, again, { planBills: c.bills, perPerson: per, cosponsorsInserted: written!.cosponsorsInserted, cosponsorsDropped: written!.cosponsorsDroppedAsSponsor });
      console.log(`  read back: rows of another source held (votes ${n(before!.votesOther)}, bills ${n(before!.billsOther)}), so not compared with the full plan (${diffs.join('; ') || 'no difference'}); before/after after COMMIT → ${d2.length ? 'MISMATCH: ' + d2.join('; ') : 'only the named people\'s rows changed'}`);
      if (d2.length) ok = false;
    } else {
      console.log(`  read back: ${Object.keys(want).map((k) => `${k} ${n(Number(rb[k]))}`).join(' · ')} → ${diffs.length ? 'MISMATCH: ' + diffs.join('; ') : 'equal to the plan'}`);
      if (diffs.length) ok = false;
    }
    if (!(await readBackSubjectsAndQueue(sessionId, p))) ok = false;
  }
  const after = await dbBytes();
  console.log(`\ndatabase size: ${(before / 1e9).toFixed(3)} GB → ${(after / 1e9).toFixed(3)} GB (${after >= before ? '+' : ''}${((after - before) / 1e6).toFixed(0)} MB)`);
  return ok;
}

/**
 * Subjects stored for the session's bills equal the plan, and no bill of the session is both off the topic queue and
 * never coded. Reads lead with bill_id (bill_source_subjects, bill_topic_queue, bill_record_class primary keys).
 */
async function readBackSubjectsAndQueue(sessionId: string, p: SessionPlan): Promise<boolean> {
  const rb = (await pool.query(
    `WITH b AS (SELECT id FROM essentials.legislative_bills WHERE session_id = $1)
     SELECT
       (SELECT count(*) FROM essentials.bill_source_subjects s WHERE s.source = 'openstates' AND s.bill_id IN (SELECT id FROM b)) AS subjects,
       (SELECT count(*) FROM b WHERE EXISTS (SELECT 1 FROM essentials.bill_topic_queue q WHERE q.bill_id = b.id)) AS queued,
       (SELECT count(*) FROM b WHERE NOT EXISTS (SELECT 1 FROM essentials.bill_topic_queue q WHERE q.bill_id = b.id)
                                  AND NOT EXISTS (SELECT 1 FROM essentials.bill_record_class c WHERE c.bill_id = b.id)) AS untagged_unqueued`,
    [sessionId],
  )).rows[0];
  const diffs: string[] = [];
  if (Number(rb.subjects) !== p.counts.subjectRows) diffs.push(`subjects stored ${rb.subjects} planned ${p.counts.subjectRows}`);
  if (Number(rb.untagged_unqueued) !== 0) diffs.push(`${rb.untagged_unqueued} bill(s) neither queued nor coded`);
  console.log(`  read back: subjects ${n(Number(rb.subjects))} · bills on the topic queue ${n(Number(rb.queued))} · neither queued nor coded ${n(Number(rb.untagged_unqueued))} → ${diffs.length ? 'MISMATCH: ' + diffs.join('; ') : 'as planned'}`);
  return diffs.length === 0;
}

/** --subjects-only: sessions loaded before task 1.4 get their subjects and queue rows; nothing else is written. */
async function subjectsOnlyPlans(): Promise<boolean> {
  let ok = true;
  for (const p of plans.filter((x) => x.status === 'load')) {
    const ses = (await pool.query(
      `SELECT id FROM essentials.legislative_sessions WHERE external_id = $1 AND jurisdiction = $2 AND source = 'openstates'`,
      [p.session!.externalId, p.session!.jurisdiction],
    )).rows;
    if (ses.length !== 1) { console.error(`\nFAILED ${p.identifier}: session ${p.session!.externalId} is not loaded; run --apply instead`); ok = false; break; }
    const sessionId = String(ses[0].id);
    const stored = (await pool.query(
      `SELECT external_id, id FROM essentials.legislative_bills WHERE session_id = $1 AND source = 'openstates'`, [sessionId],
    )).rows;
    const billIds = new Map(stored.map((r) => [String(r.external_id), String(r.id)]));
    const missing = p.bills.filter((b) => !billIds.has(b.externalId)).length;
    if (missing) { console.error(`\nFAILED ${p.identifier}: ${missing} planned bill(s) are not stored; run --apply instead`); ok = false; break; }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const t0 = Date.now();
      const w = await writeSubjectsAndQueue((sql, params) => client.query(sql, params), p, billIds);
      await client.query('COMMIT');
      console.log(`\nSUBJECTS ${p.identifier} (session ${sessionId}) in ${((Date.now() - t0) / 1000).toFixed(0)} s: ${n(p.bills.length)} bills · subjects +${n(w.subjectsAdded)} −${n(w.subjectsRemoved)} · newly queued ${n(w.queued)}`);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      console.error(`\nFAILED ${p.identifier}, rolled back: ${(err as Error).message}`);
      ok = false;
      client.release();
      break;
    }
    client.release();
    if (!(await readBackSubjectsAndQueue(sessionId, p))) ok = false;
  }
  return ok;
}

let exitCode = 0;
const probable = plans.flatMap((p) => (p.copies?.candidates ?? []).filter((g) => g.severalScrapes && g.undecided.length).map((g) => `${p.identifier}: ${g.ids.join(', ')}`));
if (apply && probable.length) {
  console.error(`\nrefused: ${probable.length} group(s) of roll calls from several scrapes are undecided (probable copies; each would count twice). ` +
    'Check them on the legislature\'s record and add them to backend/data/bill-history/roll-call-copies.tsv (copy or real).');
  for (const x of probable.slice(0, 10)) console.error(`  ${x}`);
  await pool.end();
  process.exit(1);
}
try {
  if (apply) exitCode = (await applyPlans()) ? 0 : 1;
  else if (subjectsOnly) exitCode = (await subjectsOnlyPlans()) ? 0 : 1;
} finally {
  await pool.end();
}
process.exit(exitCode);
