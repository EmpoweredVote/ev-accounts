/**
 * legiscan-supplement.ts — LegiScan supplement FROM DISK for a session Open States holds (ADR 0010 § 3a, "LegiScan
 * supplement from disk", bill-history task 91). Dry run by default. Never calls LegiScan: no API call, no counted download.
 *
 *   npx tsx scripts/bill-history/legiscan-supplement.ts --state GA --identifier 2017_18 \
 *     --datasets ~/Documents/GitHub/.planning/research/legiscan-cache/datasets [--legiscan-session 1404] [--no-chamber] \
 *     [--out <report.json>] [--apply]
 *   (the same as `openstates-merge.ts --supplement-from-disk <datasets root> --state … --identifier …`)
 *
 * The planner is src/lib/openstates/supplementFromDisk.ts (its header has the rule). In short: the session's stored rows
 * of every source but LegiScan stay as they are; the session's LegiScan dataset on disk adds what they lack — roll calls
 * Open States holds no pair for (written whole), and members missing from a roll call Open States holds (on an exact pair).
 * Every doubt refuses. Never deletes, never overwrites (a NULL sponsor_id may be filled).
 *
 *   --identifier        the Open States session (crosswalk row). Its LegiScan id comes from the row; --legiscan-session
 *                       names it for a DRY RUN while the row still says none (the two must agree when both are given).
 *   --datasets          the folder of `<ST>-<id>/` dataset folders and `_lists/<ST>.json`. The folder's hash.md5 must equal
 *                       our note and the saved dataset list's hash, and its years the crosswalk row's.
 *   --no-chamber        pair without the chamber (LegiScan names none: NV, ME).
 *   --carry-over        treat the state as a carry-over state for this run (VA: a biennium's second-year dataset repeats the
 *                       first year's roll calls on carried bills under new ids): the previous session (the crosswalk's primary
 *                       row of the year before) must be held, and a member's vote it holds on the same bill (state alias),
 *                       date, chamber word and totals is not written (carryOver.ts), and every LegiScan roll call dated before
 *                       the row's first year is refused whole (`prior_session`). CARRY_OVER_STATES (HI) get the member filter only.
 *   --folded-from <YYYY-MM-DD>  with --legiscan-session naming ANOTHER dataset than the row's: a special session LegiScan
 *                       keeps apart while Open States folds it into this row's session (VA 2021 Special Session I = LegiScan
 *                       1828, inside Open States "2021", whose row names 1759). The day the special began: every roll call of
 *                       that dataset dated earlier is refused (`before_special`; LegiScan repeats the regular session's roll
 *                       calls on continued bills there). Stored LegiScan rows of other datasets (the row's own) are left out
 *                       of the plan's held / not-named checks. --apply still needs the row held_by openstates+legiscan.
 *   --paired-only       write only members missing from a roll call Open States holds (an exact pair); refuse every roll call
 *                       that would be written whole (`unpaired`). TN 111/112: half of those are filed under the wrong bill.
 *   --stored-totals-unknown  pair stored roll calls whose totals are 0-0 although members voted (KY 2020RS-2024RS: the
 *                       Open States dump gives no counts) on bill + date + chamber and their members (rollCallPairing.ts
 *                       pairUnknownTotals; the planner header has the rule). The members LegiScan lists per roll call, trusted
 *                       or not, are read from the dataset's vote files. Without it such a roll call refuses LegiScan's (os_loose).
 *                       With it, data/bill-history/roll-call-pairs.tsv (rollCallPairsFile.ts) decides the same-day groups the
 *                       members cannot separate, read on the record; every listed pair of the session must end `supplement`
 *                       against its stored roll call, or --apply is refused (a listed pair that no longer fits is a finding).
 *   --out               the report: counts, every roll call written whole (to check a sample on the legislature's record:
 *                       LegiScan files some under a neighbouring bill), every refused roll call with its rule, disagreements (Open States wins), sponsor
 *                       differences, skipped people (with whether our seat history could pair them: a lead, never a link)
 *                       and, with --apply, every inserted row's id (the rollback: a keyed delete). Written BEFORE the
 *                       transaction; refuses to overwrite a file.
 *   --apply             one transaction; the session read back by session_id before COMMIT and after. Needs --out, the
 *                       crosswalk row held_by `openstates+legiscan` naming this LegiScan session, and the session row
 *                       source `openstates` (a § 3a-merged session is not this tool's).
 *   --control           (never writes) the control on a § 3a-merged session (crosswalk `openstates+legiscan`, LegiScan session
 *                       row, dataset hash = legiscan_dataset_state): its stored LegiScan rows are hidden and must be planned
 *                       back exactly (roll call, member, bill, position, date, totals, question). Exit 1 on any difference.
 *   --control-tamper near,loose,member  with --control: give up to 200 written-whole roll calls an Open States roll call a day
 *                       later (other totals → os_near; same totals → os_loose), or hide one Open States member vote on up to 200
 *                       paired roll calls (that member's LegiScan row must come back); exactly that change and no other.
 *   --control-off <rules>  with --control: switch planner rules off (os_holds, os_loose, os_near, ls_twin, …) to watch the
 *                       control fail.
 *
 * Tennessee (SPECIAL_SERIES_FROM): on a regular (primary) row, the dataset's extraordinary-session bills (7000 and up) and
 * every roll call dated inside a crosswalk special row's stored dates (the same assembly's years) are refused; a special row of
 * those years with no session row or no dates refuses the run. TERM_DATED_STATES: a roll call dated before the session row's
 * first year or after its end date is refused (`outside_term`), as the Open States import leaves it out.
 *
 * Refused: a session the weekly LegiScan job owns (a legiscan_dataset_state row, or one of the two newest regular sessions
 * in the saved list), a made-up session id, a folder whose hash differs, a bill key that does not pair one to one, a
 * LegiScan roll call with no chamber (without --no-chamber), a carry-over state whose previous session we do not hold,
 * and --apply while the session holds LegiScan rows the dataset plan does not name.
 *
 * People attach only through TRUSTED `legiscan` rows of the id map ('seat', 'id_crosswalk', 'manual') and the reviewed
 * rows of legiscan-session-person-routes.tsv. Values the official roll call contradicts are corrected from
 * legiscan-corrections.tsv; a `wrong_bill` roll call there (the journal shows it is another bill's vote) is dropped whole, and
 * its stored rows are reported apart ("left for the clean-up"), not counted as rows the plan does not name. Reads: the
 * session's bills and votes by session_id (each EXPLAINed first: a sequential scan on a bill table stops the run), the id map
 * by id_value. Never an unfiltered aggregate. Never reads party.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { pool } from '../../src/lib/db.js';
import { legiscanSessionExternalId, loadCrosswalk } from '../../src/lib/openstates/crosswalk.js';
import { CARRY_OVER_STATES, TERM_DATED_STATES } from '../../src/lib/openstates/billHistory.js';
import { loadCopies, sessionCopies } from '../../src/lib/openstates/rollCallCopies.js';
import { loadPairs, sessionPairs } from '../../src/lib/openstates/rollCallPairsFile.js';
import { flagValue } from '../../src/lib/openstates/cliArgs.js';
import { openDiskDataset, parseCorrections, planDiskSession, readPeople } from '../../src/lib/legiscan/diskHistory.js';
import { heldVotesFilter, loadSeatCandidates } from '../../src/lib/legiscan/importer.js';
import { isCommitteeRecord, jurisdictionFor, pickSessionDatasets, type DatasetListEntry } from '../../src/lib/legiscan/helpers.js';
import { applySessionPersonRoutes, loadSessionPersonRoutes } from '../../src/lib/legiscan/sessionPersonRoutes.js';
import { pairLegiscanPerson } from '../../src/lib/legiscanSeatCheck.js';
import { heldKeys, type HeldVote } from '../../src/lib/legiscan/carryOver.js';
import { aliasNumber } from '../../src/lib/openstates/mergeHeld.js';
import { familyAgrees } from '../../src/lib/legislatorSeatMatch.js';
import { SPECIAL_SERIES_FROM, datasetYearsFit, planSupplement, supplementRows, writeSupplement, type StoredBill, type StoredVote, type SupplementRule } from '../../src/lib/openstates/supplementFromDisk.js';

type Q = (sql: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
const TRUSTED = ['seat', 'id_crosswalk', 'manual'];
/** Specials supplemented into a row with --folded-from (state|identifier -> LegiScan datasets): VA 2021 SS I (task 9x VA). */
const FOLDED_SPECIALS: Readonly<Record<string, number[]>> = { 'VA|2021': [1828] };
const CORRECTIONS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/bill-history/legiscan-corrections.tsv');

async function explained(q: Q, sql: string, params: unknown[]) {
  const plan = (await q('EXPLAIN ' + sql, params)).rows.map((r) => String(r['QUERY PLAN'])).join('\n');
  if (/Seq Scan on (legislative_votes|legislative_bills|legislative_bill_cosponsors)\b/.test(plan)) throw new Error(`refused: sequential scan\n${plan}`);
  return q(sql, params);
}
const BILLS_SQL = `SELECT b.id::text, b.external_id, b.number, b.source, b.sponsor_id::text,
       ARRAY(SELECT c.politician_id::text FROM essentials.legislative_bill_cosponsors c WHERE c.bill_id = b.id) AS cosponsors
  FROM essentials.legislative_bills b WHERE b.session_id = $1`;
const VOTES_SQL = `SELECT id::text, politician_id::text, bill_id::text, external_vote_id, position, to_char(vote_date, 'YYYY-MM-DD') AS vote_date,
       yea_count, nay_count, vote_question, source FROM essentials.legislative_votes WHERE session_id = $1`;
const READBACK_SQL = `SELECT 'votes' AS t, coalesce(source, '') AS source, count(*)::int AS n FROM essentials.legislative_votes WHERE session_id = $1 GROUP BY 2
  UNION ALL SELECT 'bills', coalesce(source, ''), count(*)::int FROM essentials.legislative_bills WHERE session_id = $1 GROUP BY 2
  UNION ALL SELECT 'cosponsors', '', count(*)::int FROM essentials.legislative_bill_cosponsors c JOIN essentials.legislative_bills b ON b.id = c.bill_id WHERE b.session_id = $1
  UNION ALL SELECT 'sponsored', '', count(*)::int FROM essentials.legislative_bills WHERE session_id = $1 AND sponsor_id IS NOT NULL`;
const tally = (rows: Record<string, unknown>[]) => Object.fromEntries(rows.map((r) => [`${r.t}${r.source ? `:${r.source}` : ''}`, Number(r.n)]));
const n = (x: number) => x.toLocaleString('en-US');

export async function runSupplementCli(argv: string[]): Promise<number> {
  const arg = (f: string) => flagValue(argv, f);
  const state = arg('--state')?.toUpperCase();
  const identifier = arg('--identifier');
  const root = arg('--datasets') ?? arg('--supplement-from-disk');
  const out = arg('--out');
  const apply = argv.includes('--apply');
  const control = argv.includes('--control');
  const ignoreChamber = argv.includes('--no-chamber');
  const carryFlag = argv.includes('--carry-over');
  const pairedOnly = argv.includes('--paired-only');
  const foldedFrom = arg('--folded-from');
  const totalsUnknown = argv.includes('--stored-totals-unknown');
  const off = new Set((arg('--control-off') ?? '').split(',').filter(Boolean) as SupplementRule[]);
  const lsFlag = arg('--legiscan-session');
  if (!state || !identifier || !root) { console.error('usage: --state XX --identifier <openstates session> --datasets <root> [--legiscan-session <id>] [--no-chamber] [--stored-totals-unknown] [--out <file>] [--apply | --control [--control-off <rules>]]'); return 2; }
  if (apply && (control || off.size)) { console.error('--control never writes'); return 2; }
  if (off.size && !control) { console.error('--control-off goes with --control'); return 2; }
  if (apply && !out) { console.error('--apply needs --out <file.json> (it is the rollback)'); return 2; }
  if (out && fs.existsSync(out)) { console.error(`refused: ${out} exists`); return 2; }

  const cw = loadCrosswalk().find((r) => r.state === state && r.identifier === identifier);
  if (!cw) { console.error(`refused: no crosswalk row for ${state} ${identifier}`); return 1; }
  if (foldedFrom !== undefined && (!/^\d{4}-\d{2}-\d{2}$/.test(foldedFrom) || !lsFlag || Number(lsFlag) === cw.legiscanSessionId || control)) {
    console.error('refused: --folded-from YYYY-MM-DD goes with --legiscan-session naming a dataset other than the row\'s (not with --control)'); return 2;
  }
  if (lsFlag && cw.legiscanSessionId !== null && Number(lsFlag) !== cw.legiscanSessionId && foldedFrom === undefined) { console.error(`refused: --legiscan-session ${lsFlag}, the crosswalk row names ${cw.legiscanSessionId}`); return 1; }
  const lsId = foldedFrom !== undefined ? Number(lsFlag) : cw.legiscanSessionId ?? (lsFlag ? Number(lsFlag) : null);
  if (!lsId || !Number.isInteger(lsId)) { console.error(`refused: ${state} ${identifier}: no LegiScan session (the crosswalk row says none; name it with --legiscan-session for a dry run)`); return 1; }
  if (cw.heldBy === 'legiscan') { console.error(`refused: ${state} ${identifier} is held by LegiScan (the disk loader's, not this tool's)`); return 1; }
  if (control && cw.heldBy !== 'openstates+legiscan') { console.error('refused: --control runs on a § 3a-merged session (openstates+legiscan)'); return 1; }
  if (apply && (cw.heldBy !== 'openstates+legiscan' || (cw.legiscanSessionId !== lsId && foldedFrom === undefined))) {
    console.error(`refused: --apply needs the crosswalk row held_by openstates+legiscan naming LegiScan session ${lsId} (it is ${cw.heldBy}, ${cw.legiscanSessionId ?? 'none'})`); return 1;
  }
  const jurisdiction = jurisdictionFor(state);
  const q: Q = (sql, params) => pool.query(sql, params);

  // The dataset: LegiScan's own folder, hash = our note = the saved list; years = the crosswalk row's (a special's may lie inside them).
  const listFile = path.join(root, '_lists', `${state}.json`);
  const rawList = JSON.parse(fs.readFileSync(listFile, 'utf8'));
  const list: Array<DatasetListEntry & { session_tag?: string }> = Array.isArray(rawList) ? rawList : Object.values(rawList);
  const entry = list.find((e) => Number(e.session_id) === lsId);
  if (!entry) { console.error(`refused: LegiScan session ${lsId} is not in ${listFile}`); return 1; }
  const ds = openDiskDataset(root, state, lsId);
  // Roll-call years, read from every vote file (a regular biennial dataset over a one-year row needs them; TX 86, 87).
  const rcFiles = ds.voteFiles.map((f) => JSON.parse(fs.readFileSync(f, 'utf8')).roll_call ?? {});
  const rcYears = rcFiles.map((r) => Number(String(r.date ?? '').slice(0, 4))).filter((y) => y > 0);
  // Every member each roll call lists, trusted or not (--stored-totals-unknown: the room for stored voters LegiScan holds no trusted id for).
  const lsListed = new Map<string, number>(rcFiles.filter((r) => r.roll_call_id).map((r) => [`legiscan-${r.roll_call_id}`, Array.isArray(r.votes) ? r.votes.length : 0]));
  const voteYears = rcYears.length === ds.voteFiles.length && rcYears.length ? { first: Math.min(...rcYears), last: Math.max(...rcYears) } : null;
  if (!datasetYearsFit(entry, cw, voteYears)) {
    console.error(`refused: LegiScan ${lsId} is ${entry.year_start}-${entry.year_end} (roll calls ${voteYears ? `${voteYears.first}-${voteYears.last}` : 'undated'}), the crosswalk row ${cw.startYear}-${cw.endYear}`); return 1;
  }
  const owned = await q('SELECT dataset_hash FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = $1', [lsId]);
  const weeklyPicks = new Set(pickSessionDatasets(list).map((p) => p.dataset.session_id));
  if (!control && (owned.rows.length || weeklyPicks.has(lsId))) { console.error(`refused: LegiScan session ${lsId} is the weekly job's (${owned.rows.length ? 'legiscan_dataset_state row' : 'one of the two newest regular sessions'})`); return 1; }
  if (control && owned.rows[0]?.dataset_hash !== ds.hash) { console.error(`refused: control needs the folder hash ${ds.hash} to be the loaded one (${String(owned.rows[0]?.dataset_hash ?? 'none')})`); return 1; }

  // The session row: Open States' (a Phase 4 session), or for the control the merged LegiScan one.
  const s = control
    ? await q(`SELECT id::text, source FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2`, [jurisdiction, String(lsId)])
    : await q(`SELECT id::text, source, to_char(start_date, 'YYYY-MM-DD') AS s, to_char(end_date, 'YYYY-MM-DD') AS e FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2`, [jurisdiction, `openstates:${identifier}`]);
  if (s.rows.length !== 1 || s.rows[0].source !== (control ? 'legiscan' : 'openstates')) { console.error(`refused: ${state} ${identifier}: ${s.rows.length} session row(s) of the expected source`); return 1; }
  const sessionId = String(s.rows[0].id);
  // TERM_DATED_STATES: the session row's dates (the dump's, corrected by the crosswalk's date-fix) bound its roll calls.
  const term = !control && TERM_DATED_STATES.has(state) ? { start: (s.rows[0].s as string) ?? null, end: (s.rows[0].e as string) ?? null } : undefined;
  if (term && (!term.start || !term.end)) { console.error(`refused: ${state} ${identifier} is term-dated and its session row has no start or end date`); return 1; }
  if (term) console.log(`  term-dated (TERM_DATED_STATES): roll calls outside ${term.start.slice(0, 4)}..${term.end} refused`);

  // People: trusted id-map rows, then this session's reviewed routes.
  const people = readPeople(ds);
  const map = await q(`SELECT id_value, politician_id::text AS pid, match_method FROM essentials.legislative_politician_id_map WHERE id_type = 'legiscan' AND id_value = ANY($1::text[])`,
    [people.map((p) => String(p.people_id))]);
  const byId = new Map<number, Set<string>>();
  for (const r of map.rows) if (TRUSTED.includes(String(r.match_method))) byId.set(Number(r.id_value), new Set([...(byId.get(Number(r.id_value)) ?? []), String(r.pid)]));
  const bridge = new Map<number, string>();
  const ambiguous = new Set<number>();
  for (const [id, pids] of byId) { if (pids.size === 1) bridge.set(id, [...pids][0]); else ambiguous.add(id); }
  const routed = applySessionPersonRoutes(bridge, loadSessionPersonRoutes(), lsId);
  for (const r of routed) ambiguous.delete(r.peopleId);
  const corrections = parseCorrections(fs.readFileSync(CORRECTIONS, 'utf8')).filter((c) => c.sessionId === lsId);
  const disk = planDiskSession({ state, dataset: ds, entry, bridge, ambiguous, corrections });

  // Stored rows, every source, by session_id.
  const storedBills: StoredBill[] = (await explained(q, BILLS_SQL, [sessionId])).rows.map((r) => ({
    id: String(r.id), externalId: String(r.external_id), number: String(r.number), source: String(r.source ?? ''), sponsorId: (r.sponsor_id as string) ?? null, cosponsorIds: (r.cosponsors as string[]) ?? [],
  }));
  const storedAll: StoredVote[] = (await explained(q, VOTES_SQL, [sessionId])).rows.map((r) => ({
    id: String(r.id), politicianId: String(r.politician_id), billId: String(r.bill_id), externalVoteId: String(r.external_vote_id), position: String(r.position),
    voteDate: (r.vote_date as string) ?? null, yeaCount: Number(r.yea_count), nayCount: Number(r.nay_count), voteQuestion: String(r.vote_question ?? ''), source: String(r.source ?? ''),
  }));
  // --folded-from: the row's own dataset's LegiScan rows are not this dataset's; leave them out of held / not-named checks
  // (the base is every non-LegiScan row either way).
  const thisDataset = new Set(lsListed.keys());
  // And on the row's own run, the rows a folded special's run wrote (FOLDED_SPECIALS) are that dataset's, not stale rows.
  const foldedIds = new Set<string>();
  if (foldedFrom === undefined) for (const f of FOLDED_SPECIALS[`${state}|${identifier}`] ?? []) {
    for (const v of openDiskDataset(root, state, f).voteFiles) foldedIds.add(`legiscan-${path.basename(v, '.json')}`);
  }
  const storedScoped = foldedFrom !== undefined ? storedAll.filter((r) => r.source !== 'legiscan' || thisDataset.has(r.externalVoteId))
    : storedAll.filter((r) => r.source !== 'legiscan' || !foldedIds.has(r.externalVoteId));
  const storedLs = storedScoped.filter((r) => r.source === 'legiscan');
  const storedVotes = control ? storedScoped.filter((r) => r.source !== 'legiscan') : storedScoped;

  const copies = sessionCopies(loadCopies(), state, 'legiscan', String(lsId));
  const decidedPairs = sessionPairs(loadPairs(), state, String(lsId));
  if (decidedPairs.size && !totalsUnknown) { console.error(`refused: roll-call-pairs.tsv lists ${decidedPairs.size} pair(s) for ${state} ${lsId}; they are read only with --stored-totals-unknown`); return 1; }
  let carry;
  if (CARRY_OVER_STATES.has(state) || carryFlag) {
    // The year before's primary row; a special session the dump gives no class is primary too (VA 2020specialI), so the
    // regular session (identifier = the year) wins when there are several.
    const prevRows = loadCrosswalk().filter((r) => r.state === state && r.classification === 'primary' && r.startYear === cw.startYear - 1);
    const prev = prevRows.find((r) => r.identifier === String(cw.startYear - 1)) ?? (prevRows.length === 1 ? prevRows[0] : undefined);
    // The previous session's row: Open States-held or supplemented (`openstates:<id>`), or LegiScan-held (its id).
    const exts = prev ? [`openstates:${prev.identifier}`, ...(prev.legiscanSessionId !== null ? [String(prev.legiscanSessionId)] : [])] : [];
    const ps = exts.length ? await q('SELECT id::text FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = ANY($2::text[])', [jurisdiction, exts]) : { rows: [] };
    if (ps.rows.length !== 1) { console.error(`refused: ${state} is a carry-over state and the previous session (${exts.join(' or ') || 'no crosswalk row'}) is not held`); return 1; }
    if (carryFlag) {
      // --carry-over (VA): the held set keyed through the state's bill-number alias, as the planner keys LegiScan's votes.
      const { rows } = await explained(q, `SELECT v.politician_id::text, b.number, to_char(v.vote_date, 'YYYY-MM-DD') AS date, v.vote_question AS question,
               v.yea_count AS yea, v.nay_count AS nay
          FROM essentials.legislative_votes v JOIN essentials.legislative_bills b ON b.id = v.bill_id WHERE v.session_id = $1`, [String(ps.rows[0].id)]);
      carry = { sessionStartYear: cw.startYear, held: heldKeys(rows.map((r) => ({ ...r, number: aliasNumber(state, String(r.number)) })) as unknown as HeldVote[]) };
      console.log(`  carry-over (--carry-over): previous session ${prev!.identifier}: ${n(rows.length)} held member votes`);
    } else carry = await heldVotesFilter(String(ps.rows[0].id), cw.startYear);
  }

  // Extraordinary sessions folded into a General Assembly dataset (TN): their number series, and each held special's dates.
  let specials: { seriesFrom: number; windows: Array<{ session: string; start: string; end: string }> } | undefined;
  if (SPECIAL_SERIES_FROM[state] !== undefined && cw.classification === 'primary') {
    const rows = loadCrosswalk().filter((r) => r.state === state && r.classification === 'special' && r.startYear >= cw.startYear && r.endYear <= cw.endYear);
    const windows: Array<{ session: string; start: string; end: string }> = [];
    for (const r of rows) {
      // A special held by LegiScan from the GA dataset's number series (crosswalk [series FROM-TO], 112S1) has its own session id.
      const extId = r.heldBy === 'legiscan' ? legiscanSessionExternalId(r) : `openstates:${r.identifier}`;
      const w = await q(`SELECT to_char(start_date, 'YYYY-MM-DD') AS s, to_char(end_date, 'YYYY-MM-DD') AS e FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2`, [jurisdiction, extId]);
      if (w.rows.length !== 1 || !w.rows[0].s || !w.rows[0].e) { console.error(`refused: special ${state} ${r.identifier} has ${w.rows.length} session row(s) or no dates; its window is unknown`); return 1; }
      windows.push({ session: r.identifier, start: String(w.rows[0].s), end: String(w.rows[0].e) });
    }
    specials = { seriesFrom: SPECIAL_SERIES_FROM[state], windows };
    console.log(`  extraordinary sessions in the dataset: bills numbered ${specials.seriesFrom}+ refused; windows ${windows.map((w) => `${w.session} ${w.start}..${w.end}`).join(', ') || 'none'}`);
  }
  const plan = planSupplement({
    state, storedBills, storedVotes, lsBills: disk.bills, lsVotes: disk.votes, ignoreChamber, specials, term, pairedOnly,
    lsCopies: new Set(copies.copies.keys()), lsReal: copies.real, carry, disable: off, firstYear: cw.startYear, refuseBeforeFirstYear: carryFlag,
    wrongBill: new Set(disk.wrongBill), storedTotalsUnknown: totalsUnknown, lsListed, foldedFrom, decidedPairs,
  });
  const c = plan.counts;
  // Every pair roll-call-pairs.tsv lists for this session must be made as listed: a row that no longer fits is a finding.
  const unusedPairs = [...decidedPairs].filter(([os, ls]) => { const d = plan.rollCalls.get(ls); return !(d?.decision === 'supplement' && d.against === os); });
  const before = tally((await explained(q, READBACK_SQL, [sessionId])).rows);
  console.log(`${state} ${identifier} (LegiScan ${lsId}, session ${sessionId}) — ${control ? 'CONTROL' : apply ? 'APPLY' : 'DRY RUN (nothing written)'}${ignoreChamber ? ', no chamber' : ''}${pairedOnly ? ', paired only' : ''}${foldedFrom ? `, folded special from ${foldedFrom}` : ''}`);
  console.log(`  dataset ${path.relative(root, ds.sessionDir)} hash ${ds.hash}: ${n(ds.billFiles.length)} bills · ${n(ds.voteFiles.length)} roll calls · people with a trusted id ${n(bridge.size)} (routes ${routed.length}, on two people ${ambiguous.size}) · corrections ${corrections.length}`);
  console.log(`  stored now: ${JSON.stringify(before)}`);
  console.log(`  bills: LegiScan ${n(c.lsBills)} · paired with a stored bill ${n(plan.matchedBills)} · new (LegiScan only) ${n(plan.newBills.length)} · refused ${plan.refusedBills.length}${plan.refusedBills.length ? ` (${plan.refusedBills.filter((b) => b.reason !== 'special_series').map((b) => `${b.number} ${b.reason}: ${b.stored}`).concat(plan.refusedBills.some((b) => b.reason === 'special_series') ? [`special_series ${plan.refusedBills.filter((b) => b.reason === 'special_series').length}, listed in --out`] : []).join(', ')})` : ''} · stored ${n(storedBills.length)}`);
  console.log(`  sponsors: fill ${plan.sponsors.sponsorFills.length} (refused, already a cosponsor ${plan.sponsors.fillRefused.length}) · different, stored kept ${plan.sponsorDiffers.length} · cosponsor links add ${n(plan.sponsors.cosponsorAdds.length)} (held ${n(plan.sponsors.heldCosponsor.length)}, the lead ${plan.sponsors.leadNotCosponsor.length}) + new bills' own`);
  console.log(`  roll calls with a held voter: LegiScan ${n(c.lsRollCalls)} · stored (other sources) ${n(c.baseRollCalls)} · ${JSON.stringify(c.byDecision)}`);
  if (totalsUnknown) console.log(`  stored totals unknown (--stored-totals-unknown): paired on members ${n(c.pairedByMembers)} · stored unknown-total roll calls refused by that rule ${JSON.stringify(c.unknownTotalsRefused)} · roll-call-pairs.tsv ${decidedPairs.size} listed, ${unusedPairs.length} not made${unusedPairs.length ? ` (${unusedPairs.map(([os, ls]) => `${ls}=${os}: ${plan.rollCalls.get(ls)?.decision ?? 'not planned'}`).join(', ')})` : ''}`);
  console.log(`  member votes: candidates ${n(c.lsVotes)} → add ${n(c.adds)} (whole roll calls ${n(c.addsWhole)}, members missing from a paired roll call ${n(c.addsOnPaired)}) · Open States holds ${n(c.osHolds)} · on refused roll calls ${n(c.refusedVotes)} · already held ${n(c.held)} · same core text held that day ${n(c.coreHeld)} · carry-over repeats ${n(c.carryRepeat)}`);
  console.log(`  disagreements (Open States wins, listed): ${plan.disagreements.length} · stored LegiScan rows the plan does not name: ${plan.storedLsNotPlanned.length}`);
  console.log(`  wrong_bill roll calls (corrections file, dropped whole): ${disk.wrongBill.length} · their stored LegiScan rows, left for the clean-up: ${plan.storedLsWrongBill.length}`);
  const dc = disk.counts;
  console.log(`  people skipped (no trusted id): ${dc.unmatchedPeople} — votes ${n(dc.votesSkipped.not_held + dc.votesSkipped.two_people)}, sponsorships ${n(dc.sponsorshipsSkipped.not_held + dc.sponsorshipsSkipped.two_people)}`);

  if (control) {
    const f = (r: { billId: string; position: string; voteDate: string | null; yeaCount: number; nayCount: number; voteQuestion: string }) =>
      [r.billId, r.position, r.voteDate, r.yeaCount, r.nayCount, r.voteQuestion].join('|');
    // Compared: the stored rows of people the trusted bridge links (a row linked by an untrusted id-map row is never a
    // candidate, by rule), on roll calls no stricter-than-the-merge rule refuses (ls_twin, no_date, os_disagree: the merge
    // kept those).
    const linked = new Set(bridge.values());
    const stricter = (id: string) => ['ls_twin', 'no_date', 'os_disagree'].includes(plan.rollCalls.get(id)?.decision ?? '');
    const untrusted = storedLs.filter((r) => !linked.has(r.politicianId));
    const byStricter = storedLs.filter((r) => linked.has(r.politicianId) && stricter(r.externalVoteId));
    console.log(`  CONTROL scope: stored LegiScan rows of people with no trusted id (never candidates) ${n(untrusted.length)} · on roll calls a stricter rule refuses ${n(byStricter.length)} (${new Set(byStricter.map((r) => r.externalVoteId)).size} roll calls: ${JSON.stringify(byStricter.reduce<Record<string, number>>((m, r) => { const d = plan.rollCalls.get(r.externalVoteId)!.decision; m[d] = (m[d] ?? 0) + 1; return m; }, {}))})`);
    const wrongBill = new Set(disk.wrongBill);
    const expect = new Map(storedLs.filter((r) => linked.has(r.politicianId) && !stricter(r.externalVoteId) && !wrongBill.has(r.externalVoteId)).map((r) => [`${r.externalVoteId}|${r.politicianId}`, f(r)]));
    const rows = supplementRows(plan, () => 'x');
    const got = new Map(rows.votes.map((r) => [`${r.externalVoteId}|${r.politicianId}`, f(r)]));
    const lacking = [...expect.keys()].filter((k) => !got.has(k));
    const extra = [...got.keys()].filter((k) => !expect.has(k));
    const differ = [...expect.keys()].filter((k) => got.has(k) && got.get(k) !== expect.get(k));
    const why = (k: string) => JSON.stringify(plan.rollCalls.get(k.split('|')[0]) ?? 'not a candidate');
    const reasons = (ks: string[]) => ks.reduce<Record<string, number>>((m, k) => { const w = plan.rollCalls.get(k.split('|')[0])?.decision ?? 'not a candidate'; m[w] = (m[w] ?? 0) + 1; return m; }, {});
    console.log(`  CONTROL: stored LegiScan rows ${n(expect.size)} on ${new Set(storedLs.map((r) => r.externalVoteId)).size} roll calls · planned ${n(got.size)} · lacking ${lacking.length} · extra ${extra.length} · values differ ${differ.length}`);
    if (lacking.length) console.log(`    lacking by roll-call decision: ${JSON.stringify(reasons(lacking))}`);
    if (extra.length) console.log(`    extra by roll-call decision: ${JSON.stringify(reasons(extra))}`);
    for (const k of lacking.slice(0, 5)) console.log(`    lacking ${k}: ${expect.get(k)} ${why(k)}`);
    for (const k of extra.slice(0, 5)) console.log(`    extra   ${k}: ${got.get(k)} ${why(k)}`);
    for (const k of differ.slice(0, 5)) console.log(`    differ  ${k}: stored ${expect.get(k)} · plan ${got.get(k)}`);
    const ok = expect.size > 0 && !lacking.length && !extra.length && !differ.length;
    // Tamper controls: the merged session never holds a LegiScan roll call beside an unpaired Open States one (the merge
    // held those back) nor, in UT 2026, a member missing from a paired roll call, so the comparison above cannot see the
    // os_near, os_loose and members_missing rules. Each tamper changes one thing on up to 200 roll calls, asserts it is
    // present, re-plans, and requires exactly the expected change and no other.
    const tampers = (arg('--control-tamper') ?? '').split(',').filter(Boolean);
    let tamperOk = true;
    const decided = (p: typeof plan) => new Map([...p.rollCalls].map(([id, d]) => [id, d.decision]));
    const baseDec = decided(plan);
    const shift = (d: string) => new Date(Date.parse(d) + 86_400_000).toISOString().slice(0, 10);
    const billOf = new Map(plan.voteAdds.filter((v) => 'storedBillId' in v.billRef).map((v) => [v.vote.externalVoteId, (v.billRef as { storedBillId: string }).storedBillId]));
    const lsRc = new Map(disk.votes.map((v) => [v.externalVoteId, v]));
    for (const t of tampers) {
      if (!['near', 'loose', 'member'].includes(t)) { console.error(`unknown tamper ${t}`); return 2; }
      let tv: StoredVote[];
      let targets: string[];
      if (t === 'member') {
        const osByRc = new Map<string, StoredVote[]>();
        for (const r of storedVotes) osByRc.set(r.externalVoteId, [...(osByRc.get(r.externalVoteId) ?? []), r]);
        const cand = new Set(disk.votes.map((v) => `${v.externalVoteId}|${v.politicianId}`));
        const hide: StoredVote[] = [];
        for (const [ls, d] of [...plan.rollCalls].sort()) {
          if (d.decision !== 'supplement' || hide.length >= 200) continue;
          const r = (osByRc.get(d.against!) ?? []).filter((x) => cand.has(`${ls}|${x.politicianId}`)).sort((a, b) => a.politicianId.localeCompare(b.politicianId))[0];
          if (r) hide.push(r);
        }
        const hidden = new Set(hide.map((r) => r.id));
        tv = storedVotes.filter((r) => !hidden.has(r.id));
        const lsOf = new Map([...plan.rollCalls].filter(([, d]) => d.decision === 'supplement').map(([ls, d]) => [d.against!, ls]));
        targets = hide.map((r) => `${lsOf.get(r.externalVoteId)}|${r.politicianId}`);
        if (tv.length !== storedVotes.length - targets.length || !targets.length) { console.log(`  TAMPER ${t}: NOT APPLIED`); tamperOk = false; continue; }
      } else {
        targets = [...plan.rollCalls].filter(([id, d]) => d.decision === 'write' && billOf.has(id)).map(([id]) => id).sort().slice(0, 200);
        const fake = targets.map((id, i): StoredVote => {
          const v = lsRc.get(id)!;
          return { id: `tamper-${i}`, politicianId: `tamper-${i}`, billId: billOf.get(id)!, externalVoteId: `tamper-rc-${i}`, position: 'yea', voteDate: shift(v.voteDate!),
            yeaCount: v.yeaCount + (t === 'near' ? 5 : 0), nayCount: v.nayCount, voteQuestion: v.voteQuestion, source: 'openstates' };
        });
        tv = [...storedVotes, ...fake];
        if (tv.length !== storedVotes.length + targets.length || !targets.length) { console.log(`  TAMPER ${t}: NOT APPLIED`); tamperOk = false; continue; }
      }
      const tp = planSupplement({ state, storedBills, storedVotes: tv, lsBills: disk.bills, lsVotes: disk.votes, ignoreChamber, specials, term, pairedOnly,
        lsCopies: new Set(copies.copies.keys()), lsReal: copies.real, carry, disable: off, firstYear: cw.startYear, refuseBeforeFirstYear: carryFlag });
      const td = decided(tp);
      const want = t === 'near' ? 'os_near' : 'os_loose';
      if (t === 'member') {
        const before = new Set(plan.voteAdds.map((v) => `${v.vote.externalVoteId}|${v.vote.politicianId}`));
        const now = new Set(tp.voteAdds.map((v) => `${v.vote.externalVoteId}|${v.vote.politicianId}`));
        const added = [...now].filter((k) => !before.has(k)), gone = [...before].filter((k) => !now.has(k));
        const hit = targets.filter((k) => now.has(k)).length;
        const changedDec = [...baseDec].filter(([id, d]) => td.get(id) !== d).length;
        const pass = hit === targets.length && added.length === targets.length && !gone.length && !changedDec;
        tamperOk &&= pass;
        console.log(`  TAMPER member: ${targets.length} Open States member votes hidden on paired roll calls · their LegiScan rows added ${hit} · other adds ${added.length - hit} · rows lost ${gone.length} · roll-call decisions changed ${changedDec} → ${pass ? 'PASSED' : 'FAILED'}`);
      } else {
        const hit = targets.filter((id) => td.get(id) === want).length;
        // A roll call on a tampered bill may meet the fake one too (same bill, within 3 days): only other bills must not move.
        const tBills = new Set(targets.map((id) => lsRc.get(id)!.billExternalId));
        const other = [...baseDec].filter(([id, d]) => !targets.includes(id) && !tBills.has(lsRc.get(id)!.billExternalId) && td.get(id) !== d).length;
        const pass = hit === targets.length && !other;
        tamperOk &&= pass;
        console.log(`  TAMPER ${t}: ${targets.length} written-whole roll calls given an Open States roll call a day later (${t === 'near' ? 'other totals' : 'same totals'}) · refused ${want} ${hit} · ${JSON.stringify(targets.reduce<Record<string, number>>((m, id) => { const d = td.get(id)!; m[d] = (m[d] ?? 0) + 1; return m; }, {}))} · other decisions changed ${other} → ${pass ? 'PASSED' : 'FAILED'}`);
      }
    }
    console.log(`  CONTROL ${ok ? 'PASSED: planned back exactly' : 'FAILED'}${tampers.length ? ` · tampers ${tamperOk ? 'PASSED' : 'FAILED'}` : ''}${off.size ? ` (rules off: ${[...off].join(', ')})` : ''}`);
    if (out) fs.writeFileSync(out, JSON.stringify({ state, identifier, legiscanSession: lsId, mode: 'control', off: [...off], counts: c, lacking, extra, differ }, null, 1), { flag: 'wx' });
    return ok && tamperOk ? 0 : 1;
  }

  // Leads: skipped people our seat history could pair (never written).
  const candidates = await loadSeatCandidates(state);
  const byPerson = new Map(people.map((p) => [Number(p.people_id), p]));
  const leads = disk.unmatched.filter((u) => { const p = byPerson.get(Number(u.personId)); return p && !isCommitteeRecord(p); }).map((u) => {
    const p = byPerson.get(Number(u.personId))!;
    const r = pairLegiscanPerson({ role: String(p.role ?? ''), district: String(p.district ?? ''), name: String(p.name ?? ''), first_name: String(p.first_name ?? ''), nickname: String(p.nickname ?? '') }, candidates, familyAgrees);
    return { peopleId: Number(u.personId), name: u.name, role: String(p.role ?? ''), district: String(p.district ?? ''), reason: u.reason, votes: u.votes, sponsorships: u.sponsorships,
      seatPair: r.ok ? `pairs by seat with ${r.politicianId} (${r.rule})` : `no seat pair: ${r.reason}` };
  });
  console.log(`  of them our seat history could pair ${leads.filter((l) => l.seatPair.startsWith('pairs')).length} (leads for a reviewed migration, never a link)`);

  const rows = supplementRows(plan, randomUUID);
  const refused = [...plan.rollCalls].filter(([, d]) => d.decision !== 'write' && d.decision !== 'supplement').map(([id, d]) => ({ id, ...d }));
  const report = {
    state, identifier, legiscanSession: lsId, sessionId, datasetHash: ds.hash, mode: apply ? 'apply' : 'dry-run', ignoreChamber, pairedOnly, carryOver: carryFlag, foldedFrom: foldedFrom ?? null, storedTotalsUnknown: totalsUnknown, before, counts: c,
    pairedByMembers: [...plan.rollCalls].filter(([, d]) => d.by === 'members').map(([id, d]) => ({ legiscan: id, stored: d.against })),
    decidedPairs: { listed: decidedPairs.size, notMade: unusedPairs.map(([stored, legiscan]) => ({ stored, legiscan, decision: plan.rollCalls.get(legiscan)?.decision ?? null })) },
    bills: { legiscan: c.lsBills, matched: plan.matchedBills, new: plan.newBills.length }, refusedBills: plan.refusedBills, sponsorDiffers: plan.sponsorDiffers, fillRefused: plan.sponsors.fillRefused,
    wholeRollCalls: [...plan.rollCalls].filter(([, d]) => d.decision === 'write').map(([id]) => id).sort(),
    refusedRollCalls: refused, disagreements: plan.disagreements, storedLsNotPlanned: plan.storedLsNotPlanned,
    wrongBill: disk.wrongBill, storedLsWrongBill: plan.storedLsWrongBill, skippedPeople: leads,
    added: apply ? {
      bills: rows.bills.map((b) => ({ id: b.id, external_id: b.externalId })), sponsorFills: rows.sponsorFills.map(([id, p]) => ({ id, old: null, new: p })),
      cosponsors: rows.cosponsors.map((x) => ({ id: x.id, bill_id: x.billId, politician_id: x.politicianId })),
      votes: rows.votes.map((v) => ({ id: v.id, external_vote_id: v.externalVoteId, politician_id: v.politicianId })),
    } : undefined,
    // A dry run lists the member votes it would add (roll call|politician), so a sample can be checked before --apply.
    plannedVotes: apply ? undefined : plan.voteAdds.map(({ vote: v }) => `${v.externalVoteId}|${v.politicianId}`).sort(),
  };
  if (out) { fs.writeFileSync(out, JSON.stringify(report, null, 1), { flag: 'wx' }); console.log(`  wrote ${out}`); }
  if (!apply) return 0;
  if (unusedPairs.length) { console.error(`refused: ${unusedPairs.length} pair(s) roll-call-pairs.tsv lists for this session were not made as listed (e.g. ${unusedPairs[0].join(' = ')})`); return 1; }
  if (plan.storedLsNotPlanned.length) { console.error(`refused: the session holds ${plan.storedLsNotPlanned.length} LegiScan row(s) the dataset plan does not name (e.g. ${plan.storedLsNotPlanned[0]})`); return 1; }
  if (!rows.bills.length && !rows.votes.length && !rows.cosponsors.length && !rows.sponsorFills.length) { console.log('  nothing to write'); return 0; }

  const expectAfter = { ...before };
  const bump = (k: string, d: number) => { if (d) expectAfter[k] = (expectAfter[k] ?? 0) + d; };
  bump('votes:legiscan', rows.votes.length); bump('bills:legiscan', rows.bills.length); bump('cosponsors', rows.cosponsors.length);
  bump('sponsored', rows.sponsorFills.length + rows.bills.filter((b) => b.sponsorId).length);
  const same = (a: Record<string, number>, b: Record<string, number>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => (a[k] ?? 0) === (b[k] ?? 0));
  const dbBytes = async () => Number((await q('SELECT pg_database_size(current_database()) AS b', [])).rows[0].b);
  const size0 = await dbBytes();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cq: Q = (sql, params) => client.query(sql, params);
    const w = await writeSupplement(cq, sessionId, jurisdiction, `${state} ${identifier}`, plan.newBills, rows);
    console.log(`  written: ${JSON.stringify(w)}`);
    const t = tally((await explained(cq, READBACK_SQL, [sessionId])).rows);
    if (!same(t, expectAfter)) throw new Error(`read-back before COMMIT: ${JSON.stringify(t)} expected ${JSON.stringify(expectAfter)}`);
    await client.query('COMMIT');
    console.log(`  read back before COMMIT (session_id): ${JSON.stringify(t)} = planned`);
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
  const t2 = tally((await explained(q, READBACK_SQL, [sessionId])).rows);
  if (!same(t2, expectAfter)) throw new Error(`read-back after COMMIT: ${JSON.stringify(t2)} expected ${JSON.stringify(expectAfter)}`);
  const size1 = await dbBytes();
  console.log(`  read back after COMMIT: ${JSON.stringify(t2)} · database ${(size0 / 1e9).toFixed(3)} → ${(size1 / 1e9).toFixed(3)} GB`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let code = 1;
  try { code = await runSupplementCli(process.argv.slice(2)); } catch (e) { console.error(e); } finally { await pool.end(); }
  process.exit(code);
}
