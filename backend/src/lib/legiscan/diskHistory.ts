/**
 * diskHistory.ts — plan a LegiScan session from a dataset FOLDER on disk, for the bill history backfill
 * (task 4.IN-b, ADR 0010 amendment "LegiScan from disk where it holds more"). No LegiScan API call, no counted query.
 *
 * The folders are LegiScan's own dataset ZIPs, unzipped: `<root>/<ST>-<session_id>/` holding `.legiscan.json`
 * (our note: session id, state, the hash LegiScan listed) and `<ST>/<session folder>/{bill,vote,people}/*.json`
 * plus LegiScan's `hash.md5`. Research saved them (`.planning/research/legiscan-cache/datasets`).
 *
 * The plan has the same shape as the Open States plan (openstates/billHistory.ts), so one writer
 * (openstates/billHistoryWrite.ts) loads both, in one transaction per session, and the overlap check reads both
 * sides' emitted rows. The rows are the weekly importer's rows (importer.ts): bill `legiscan-<bill_id>`, vote
 * `legiscan-<roll_call_id>`, position normalizeVoteCast, sponsor = sponsor_order 1, subjects legiscanSubjectRows.
 * Differences from the weekly importer, on purpose:
 *   - No committees. The importer's committee upsert repoints a committee's session_id to the session being loaded,
 *     so loading an old session would move current committees onto it.
 *   - No new id-map rows. People attach ONLY through a trusted `legiscan` row already in the map (ADR 0009); the
 *     weekly importer pairs new people by seat and writes the row itself. Here a person with no trusted row is
 *     skipped and reported, and a reviewed migration adds the row.
 *   - A roll call with no date keeps a null date (the importer writes today's date).
 *   - Look-alike roll calls (ADR 0010 "One roll call listed twice by one source"): two or more roll calls of one bill with
 *     one date, chamber, totals and question (its "RC #" aside) and at least one voter each. A copy listed in
 *     roll-call-copies.tsv is not planned; a group the file has not decided (a pair neither listed real nor resolved by a
 *     listed copy) is refused whole, listed, never written: LegiScan's TX 85R dataset holds 180 such groups (2026-12-08).
 *   - `chambers` (optional) plans only the roll calls of those chambers: LegiScan files many TX Senate record votes under
 *     the wrong bill (Senate Journal check 2026-12-08), while its House roll calls match the House Journal.
 *
 * Antipartisan rule: party fields in LegiScan's people records are never read.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  STATE_NAMES, isCommitteeRecord, jurisdictionFor, normalizeBillStatus, normalizeVoteCast, parseIsoDate, sessionName,
  type DatasetListEntry,
} from './helpers.js';
import { legiscanSubjectRows } from '../recordTopics/sourceSubjects.js';
import type { BillPlan, SessionCounts, SessionPlan, UnmatchedPerson, VotePlan } from '../openstates/billHistory.js';
import { sessionPath } from './sessionDoor.js';
import { questionSansRc } from '../openstates/mergeHeld.js';
import type { sessionCopies } from '../openstates/rollCallCopies.js';
import { billInSeries } from '../openstates/crosswalk.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

/** LegiScan session ids at or above this are made up by convert.py (ADR 0009 § 5); the database CHECK agrees. */
export const MADE_UP_SESSION_FROM = 900001;

export interface DiskDataset {
  /** `<root>/<ST>-<session_id>` */
  dir: string;
  /** `<dir>/<ST>/<session folder>` */
  sessionDir: string;
  sessionId: number;
  state: string;
  /** LegiScan's own hash.md5 from the ZIP. */
  hash: string;
  billFiles: string[];
  voteFiles: string[];
  peopleFiles: string[];
}

/**
 * Open one dataset folder and check it is a real LegiScan dataset for this state and session: our note and
 * LegiScan's hash.md5 agree, the session id is not a made-up one, and the folder holds exactly one session.
 * Throws on any mismatch; never guesses.
 */
export function openDiskDataset(root: string, state: string, sessionId: number): DiskDataset {
  if (sessionId >= MADE_UP_SESSION_FROM) throw new Error(`${state}-${sessionId}: session id is in the made-up range (convert.py), not LegiScan's`);
  const dir = sessionPath(`${state}-${sessionId}`, root); // brought back from our storage when it is not here, or throws
  const notePath = path.join(dir, '.legiscan.json');
  if (!fs.existsSync(notePath)) throw new Error(`${dir}: no .legiscan.json (not a LegiScan dataset folder)`);
  const note = JSON.parse(fs.readFileSync(notePath, 'utf8'));
  if (note.session_id !== sessionId || String(note.state).toUpperCase() !== state) {
    throw new Error(`${dir}: .legiscan.json names ${note.state}-${note.session_id}`);
  }
  const stDir = path.join(dir, state);
  const sessions = fs.existsSync(stDir) ? fs.readdirSync(stDir).filter((d) => fs.statSync(path.join(stDir, d)).isDirectory()) : [];
  if (sessions.length !== 1) throw new Error(`${dir}: expected one session folder under ${state}/, found ${sessions.length}`);
  const sessionDir = path.join(stDir, sessions[0]);
  const hashPath = path.join(sessionDir, 'hash.md5');
  if (!fs.existsSync(hashPath)) throw new Error(`${sessionDir}: no hash.md5 (not LegiScan's own ZIP contents)`);
  const hash = fs.readFileSync(hashPath, 'utf8').trim();
  if (hash !== note.dataset_hash) throw new Error(`${sessionDir}: hash.md5 ${hash} differs from .legiscan.json ${note.dataset_hash}`);
  const list = (sub: string) => {
    const d = path.join(sessionDir, sub);
    return fs.existsSync(d) ? fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().map((f) => path.join(d, f)) : [];
  };
  return { dir, sessionDir, sessionId, state, hash, billFiles: list('bill'), voteFiles: list('vote'), peopleFiles: list('people') };
}

const readJson = (f: string): Json => JSON.parse(fs.readFileSync(f, 'utf8'));

/** Every LegiScan person in the dataset (people/*.json), committees included. */
export function readPeople(ds: DiskDataset): Json[] {
  return ds.peopleFiles.map((f) => readJson(f).person ?? readJson(f));
}

/** The session row's name: the weekly importer's form for a regular session; a special keeps LegiScan's tag. */
export function diskSessionName(state: string, entry: Pick<DatasetListEntry, 'year_start' | 'year_end' | 'special'> & { session_tag?: string }): string {
  const stateName = STATE_NAMES[state] ?? state;
  if (!entry.special) return sessionName(stateName, entry);
  const end = entry.year_end ?? entry.year_start;
  const years = end !== entry.year_start ? `${entry.year_start}-${end}` : `${entry.year_start}`;
  return `${years} ${stateName} ${entry.session_tag || 'Special Session'}`;
}

/**
 * A value in a LegiScan dataset that the official roll call contradicts (backend/data/bill-history/legiscan-corrections.tsv).
 * `member`: one member's position; `tally`: the roll call's official yea and nay counts; `wrong_person`: the dataset names a
 * member the official roll call shows is someone else (MI 2021: a senator's id on two House roll calls, where the House Journal
 * lists the representative of that name) — the row is dropped, written for nobody (a refusal: the right member's vote waits).
 * A wrong_person row may name the record's member (`official_people_id`, the file's optional 14th column; follow-ups run 2,
 * 2026-12-09, MI Pat Outman): the dataset's row is then planned for that member, with the dataset's value, as if LegiScan had
 * filed it under them. Refused (throws) when the dataset already lists that member on the roll call: two rows would count them
 * twice. A member we do not hold gets no row (the drop stands). The weekly job (weeklyGuard.ts) still only drops the row.
 * `not_a_bill`: a bill number the legislature does not hold (TN 110: LegiScan's HB2728–HB2819, filed 2018-02-01, are second records of
 * HB2428–HB2519; the General Assembly's bill search answers "Bill not found") — the bill is dropped from the plan. Only a bill with no
 * roll call: one that carries votes throws (never guess where its votes go).
 * `wrong_bill`: a roll call the official journal shows is ANOTHER bill's record vote (TX Senate: LegiScan files a neighbouring
 * bill's tally and named nays under this bill, while the journal shows a different vote for it) — the roll call is dropped whole,
 * written for nobody. The row names the dataset's bill and date, and planning throws if the dataset no longer files the roll call
 * under them (stale). The ids are returned (`wrongBill`) so a caller can tell stored rows of these roll calls from other strays.
 * `date`: the official date of a roll call the dataset leaves undated (MO 2024: LegiScan dates every House roll call 0000-00-00;
 * the House Journal day whose roll call lists every member the same way). The `date` column is the OFFICIAL date. Only fills a
 * missing date: planning throws if the dataset dates the roll call (stale) or files it under another bill.
 * `result`: the roll call's official outcome where LegiScan's `passed` flag says the other (TX Senate 88R/89R: seven "Amendment fails
 * of adoption" roll calls LegiScan marks passed; the Senate Journal prints "failed of adoption", fewer yeas than nays). `legiscan_vote`
 * holds LegiScan's result and `official_vote` the official one, each `passed` or `failed`; every stored row of the roll call gets the
 * official one. Planning throws if the dataset no longer gives LegiScan's result or files the roll call under another bill (stale).
 */
export interface Correction {
  kind: 'member' | 'tally' | 'wrong_person' | 'not_a_bill' | 'wrong_bill' | 'date' | 'result';
  sessionId: number;
  /** 0 for not_a_bill. */
  rollCallId: number;
  /** The dataset's bill number (the `bill` column); the key of a not_a_bill row. */
  billNumber: string;
  /** wrong_bill: the dataset's date of the roll call, checked. date: the official date the undated roll call gets. */
  date?: string;
  peopleId: number | null;
  /** What the dataset says (vote_text; for a result row its `passed` flag as `passed` or `failed`), checked before the correction is applied. */
  legiscanVote: string;
  /** The official value in LegiScan's own labels (Yea, Nay, Absent, NV); for a result row, `passed` or `failed`. */
  officialVote: string;
  officialYea: number | null;
  officialNay: number | null;
  url: string;
  /** wrong_person only: the LegiScan people id of the member the record names (the 14th column); null: drop the row. */
  officialPeopleId?: number | null;
}

const CORRECTION_HEADER = ['kind', 'legiscan_session_id', 'roll_call_id', 'bill', 'date', 'people_id', 'member', 'legiscan_vote',
  'official_vote', 'official_label', 'official_yea', 'official_nay', 'official_url'];
/** The optional 14th column: a header may name it; rows of a 14-column file may leave it off. */
const OPTIONAL_COLUMN = 'official_people_id';

/** Parse the corrections file strictly: a malformed row throws, because a dropped row would load a known-wrong vote. */
export function parseCorrections(text: string): Correction[] {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, '')).filter((l) => l.trim() && !l.startsWith('#'));
  const header = lines[0]?.split('\t').join('|');
  const wide = header === [...CORRECTION_HEADER, OPTIONAL_COLUMN].join('|');
  if (header !== CORRECTION_HEADER.join('|') && !wide) throw new Error(`corrections: header must be ${CORRECTION_HEADER.join(' | ')} [| ${OPTIONAL_COLUMN}]`);
  const seen = new Set<string>();
  return lines.slice(1).map((line, i) => {
    const f = line.split('\t');
    const where = `corrections row ${i + 2}`;
    if (f.length !== CORRECTION_HEADER.length && !(wide && f.length === CORRECTION_HEADER.length + 1)) throw new Error(`${where}: ${f.length} fields`);
    const toPid = (f[CORRECTION_HEADER.length] ?? '').trim();
    const [kind, sid, rc, bill, , pid, , lsVote, offVote, , yea, nay, url] = f.map((x) => x.trim());
    const date = f[4].trim();
    if (kind !== 'member' && kind !== 'tally' && kind !== 'wrong_person' && kind !== 'not_a_bill' && kind !== 'wrong_bill' && kind !== 'date' && kind !== 'result') throw new Error(`${where}: kind ${kind}`);
    if (kind === 'date' && (!bill || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000') || pid || lsVote || offVote || yea || nay)) throw new Error(`${where}: date row needs the roll call, bill and the official date, and no people_id or votes`);
    if (kind === 'wrong_bill' && (!bill || !/^\d{4}-\d{2}-\d{2}$/.test(date) || pid || lsVote || offVote || yea || nay)) throw new Error(`${where}: wrong_bill row needs the roll call, bill and date, and no people_id or votes`);
    if (kind === 'result' && (!bill || pid || yea || nay || !['passed', 'failed'].includes(lsVote) || !['passed', 'failed'].includes(offVote) || lsVote === offVote)) throw new Error(`${where}: result row needs the roll call, bill, legiscan_vote and official_vote (passed|failed, different), and no people_id or tally`);
    if (kind === 'not_a_bill' && (rc || !bill || pid || lsVote || offVote || yea || nay)) throw new Error(`${where}: not_a_bill row needs the bill column and no roll call, people_id or votes`);
    if (!/^\d+$/.test(sid) || (kind !== 'not_a_bill' && !/^\d+$/.test(rc))) throw new Error(`${where}: session or roll call id`);
    if (!/^https:\/\//.test(url)) throw new Error(`${where}: an official https url is required`);
    if (kind === 'member' && (!/^\d+$/.test(pid) || !lsVote || !['Yea', 'Nay', 'Absent', 'NV'].includes(offVote))) throw new Error(`${where}: member row needs people_id, legiscan_vote and official_vote (Yea|Nay|Absent|NV)`);
    if (kind === 'wrong_person' && (!/^\d+$/.test(pid) || !lsVote || offVote)) throw new Error(`${where}: wrong_person row needs people_id and legiscan_vote, and no official_vote`);
    if (kind === 'tally' && (!/^\d+$/.test(yea) || !/^\d+$/.test(nay))) throw new Error(`${where}: tally row needs official_yea and official_nay`);
    if (toPid && (kind !== 'wrong_person' || !/^\d+$/.test(toPid) || toPid === pid)) throw new Error(`${where}: official_people_id is a LegiScan people id, given only on a wrong_person row, never the row's own`);
    const key = kind === 'not_a_bill' ? `${kind}|${bill}` : `${kind}|${rc}|${pid}`;
    if (seen.has(key)) throw new Error(`${where}: listed twice`);
    seen.add(key);
    return {
      kind, sessionId: Number(sid), rollCallId: kind === 'not_a_bill' ? 0 : Number(rc), billNumber: bill, date,
      peopleId: kind === 'member' || kind === 'wrong_person' ? Number(pid) : null, legiscanVote: lsVote,
      officialVote: offVote, officialYea: kind === 'tally' ? Number(yea) : null, officialNay: kind === 'tally' ? Number(nay) : null, url,
      officialPeopleId: toPid ? Number(toPid) : null,
    } as Correction;
  });
}

export interface DiskPlanInput {
  state: string;
  dataset: DiskDataset;
  /** The dataset list entry for this session (from the saved `_lists/<ST>.json`); its hash must equal the folder's. */
  entry: DatasetListEntry & { session_tag?: string };
  /** LegiScan people_id → politician id, from TRUSTED `legiscan` rows of the id map only. */
  bridge: Map<number, string>;
  /** LegiScan people ids that a trusted row puts on two politicians: skipped as `two_people`. */
  ambiguous?: Set<number>;
  /** Corrections for THIS session. Each must match the dataset and be used, or planning throws. */
  corrections?: Correction[];
  /** roll-call-copies.tsv decisions for THIS LegiScan session (sessionCopies(..., 'legiscan', String(session_id))). Given:
   *  listed copies are left out and undecided look-alike groups refused. Absent: every roll call is planned (the supplement
   *  decides look-alikes itself). */
  copies?: ReturnType<typeof sessionCopies>;
  /** Plan only roll calls of these chambers (`lower`, `upper`); others are left out and counted. Default: every chamber. */
  chambers?: ReadonlySet<string>;
  /**
   * Load only bills numbered `from`..`to` (a crosswalk `[series FROM-TO]` row, 9x TN item 3: TN 112S1 is LegiScan 1777's
   * 7000 series). The session row is `<session_id>:<from>-<to>`, named `name`, dated by the series' first and last roll
   * call. Other bills and their roll calls are left out and counted (seriesLeftOut); a correction on them is not this
   * plan's (it belongs to the dataset's whole row). A series holding no bill refuses.
   */
  series?: { from: number; to: number; name: string };
}

export interface LookalikeCounts {
  /** Roll calls roll-call-copies.tsv lists as a copy (or partial): not planned. */
  listedCopies: number;
  /** Roll calls of look-alike groups the file has not decided: refused whole. */
  undecidedRollCalls: number;
  /** Their ids (`legiscan-<roll_call_id>`), sorted. */
  undecided: string[];
  /** Roll calls of a chamber not asked for (`chambers`). */
  chamberLeftOut: number;
}

export interface CorrectionCounts {
  /** Member corrections applied to a planned row (the member is someone we hold). */
  membersApplied: number;
  /** Member corrections checked against the dataset, for a member we do not hold (no row to correct). */
  membersNotHeld: number;
  talliesApplied: number;
  /** Planned vote rows whose yea and nay counts were set from a tally correction. */
  rowsRetallied: number;
  /** Dataset member votes dropped by a wrong_person correction. */
  wrongPersonDropped: number;
  /** Dataset member votes a wrong_person correction planned for the member the record names (official_people_id). */
  wrongPersonMoved: number;
  /** Dataset bills dropped by a not_a_bill correction. */
  notABillDropped: number;
  /** Dataset roll calls dropped whole by a wrong_bill correction. */
  wrongBillDropped: number;
  /** Undated dataset roll calls given their official date by a date correction. */
  datesApplied: number;
  /** Roll calls whose rows get the official result (passed/failed) from a result correction. */
  resultsApplied: number;
}

const emptyCounts = (): SessionCounts => ({
  bills: 0, sponsors: 0, cosponsors: 0, rollCalls: 0, rollCallsNoHeldVoter: 0, memberVotes: 0, rollCallsNoBill: 0, rollCallsOtherSession: 0,
  votesSkipped: { not_held: 0, name_only: 0, two_people: 0, no_person_id: 0 },
  sponsorshipsSkipped: { not_held: 0, name_only: 0, two_people: 0, no_person_id: 0, organization: 0 },
  billsSeveralPrimaries: 0, leadsFromRecord: 0, billsWithSubjects: 0, subjectRows: 0, matchedPeople: 0, unmatchedPeople: 0,
  overrideRoutes: { votes: 0, sponsorships: 0 }, officialListVotes: 0, chamberPersonFixes: 0, rollCallsCommittee: 0, rollCallsChamberFromSize: 0, rollCallsCarryRepeat: 0, rollCallsBeforeTerm: 0, rollCallsAfterTerm: 0, rollCallsMissingSide: 0,
});

const chamberOf = (c: unknown): string | null => (c === 'H' || c === 'A' ? 'lower' : c === 'S' ? 'upper' : null);

/** Plan one LegiScan session from its folder. Reads files only. */
export function planDiskSession(input: DiskPlanInput): SessionPlan & { corrected: CorrectionCounts; lookalike: LookalikeCounts; wrongBill: string[]; seriesLeftOut: { bills: number; rollCalls: number } } {
  const { state, dataset: ds, entry, bridge } = input;
  const ambiguous = input.ambiguous ?? new Set<number>();
  const corrections = input.corrections ?? [];
  const wrongSession = corrections.filter((c) => c.sessionId !== ds.sessionId);
  if (wrongSession.length) throw new Error(`${wrongSession.length} correction(s) belong to another session`);
  const memberFix = new Map(corrections.filter((c) => c.kind === 'member').map((c) => [`${c.rollCallId}|${c.peopleId}`, c]));
  const tallyFix = new Map(corrections.filter((c) => c.kind === 'tally').map((c) => [c.rollCallId, c]));
  const wrongFix = new Map(corrections.filter((c) => c.kind === 'wrong_person').map((c) => [`${c.rollCallId}|${c.peopleId}`, c]));
  const notABill = new Map(corrections.filter((c) => c.kind === 'not_a_bill').map((c) => [c.billNumber, c]));
  const wrongBill = new Map(corrections.filter((c) => c.kind === 'wrong_bill').map((c) => [c.rollCallId, c]));
  const dateFix = new Map(corrections.filter((c) => c.kind === 'date').map((c) => [c.rollCallId, c]));
  const resultFix = new Map(corrections.filter((c) => c.kind === 'result').map((c) => [c.rollCallId, c]));
  const wrongBillIds: string[] = [];
  const usedFix = new Set<Correction>();
  const corrected: CorrectionCounts = { membersApplied: 0, membersNotHeld: 0, talliesApplied: 0, rowsRetallied: 0, wrongPersonDropped: 0, wrongPersonMoved: 0, notABillDropped: 0, wrongBillDropped: 0, datesApplied: 0, resultsApplied: 0 };
  if (entry.session_id !== ds.sessionId) throw new Error(`list entry is session ${entry.session_id}, folder is ${ds.sessionId}`);
  if (entry.dataset_hash !== ds.hash) throw new Error(`${state}-${ds.sessionId}: folder hash ${ds.hash} is not the listed hash ${entry.dataset_hash}`);

  const counts = emptyCounts();
  const people = new Map<number, Json>(readPeople(ds).map((p) => [Number(p.people_id), p]));
  const skipped = new Map<number, UnmatchedPerson>();
  const skip = (pid: number, kind: 'votes' | 'sponsorships') => {
    const p = people.get(pid);
    const reason = ambiguous.has(pid) ? 'two_people' : 'not_held';
    const u = skipped.get(pid) ?? { personId: String(pid), name: p?.name ?? '?', reason, votes: 0, sponsorships: 0 };
    u[kind]++;
    skipped.set(pid, u);
    return reason;
  };
  const held = (pid: number) => (ambiguous.has(pid) ? undefined : bridge.get(pid));

  // Roll calls by id. LegiScan writes vote/<roll_call_id>.json.
  const rollCalls = new Map<number, Json>();
  for (const f of ds.voteFiles) {
    const rc = readJson(f).roll_call ?? readJson(f);
    if (rc?.roll_call_id) rollCalls.set(Number(rc.roll_call_id), rc);
  }
  // date corrections: give an undated roll call its official date before anything keys on the date (look-alike groups, the
  // supplement's rules). The bill is checked where the bill files are read.
  for (const [rcId, dc] of dateFix) {
    const rc = rollCalls.get(rcId);
    if (!rc) continue; // reported below as matching nothing
    const have = String(rc.date ?? '');
    if (have && !have.startsWith('0000')) throw new Error(`correction date ${rcId}: the dataset already dated ${have}; the corrections file is stale`);
    rc.date = dc.date;
  }

  // Look-alike groups: one bill, date, chamber, totals and question ("RC #" aside), each with a voter. A roll call with
  // no voter writes no row, so it is never part of a group (ADR 0010, AZ 2026-12-08).
  // Only when the caller passes the file's decisions (legiscan-disk-import.ts): legiscan-supplement.ts plans through here too
  // and applies its own ls_twin rule (supplementFromDisk.ts, with --no-chamber's key), so it passes none and sees every roll call.
  const copies = input.copies ?? { copies: new Map<string, string>(), partial: new Set<string>(), real: new Set<string>() };
  const lookalike: LookalikeCounts = { listedCopies: 0, undecidedRollCalls: 0, undecided: [], chamberLeftOut: 0 };
  const refusedRc = new Set<number>();
  const byKey = new Map<string, number[]>();
  for (const [id, rc] of rollCalls) {
    if (copies.copies.has(`legiscan-${id}`)) continue;
    if (!(rc.votes ?? []).length) continue;
    const k = [rc.bill_id, rc.date ?? '', rc.chamber ?? '', Number(rc.yea ?? 0), Number(rc.nay ?? 0), questionSansRc(String(rc.desc ?? ''))].join('|');
    byKey.set(k, [...(byKey.get(k) ?? []), id]);
  }
  for (const ids of input.copies ? byKey.values() : []) {
    if (ids.length < 2) continue;
    const open = ids.some((a, i) => ids.slice(i + 1).some((b) => !copies.real.has(`legiscan-${a}|legiscan-${b}`)));
    if (open) for (const id of ids) refusedRc.add(id);
  }
  lookalike.undecided = [...refusedRc].sort((a, b) => a - b).map((id) => `legiscan-${id}`);

  const bills: BillPlan[] = [];
  const votes: VotePlan[] = [];
  const voteKeys = new Set<string>();
  const usedRollCalls = new Set<number>();
  const rollCallsWithRows = new Set<number>();
  const matched = new Set<string>();
  const series = input.series;
  const seriesLeftOut = { bills: 0, rollCalls: 0 };
  const outBills = new Set<number>();
  const seriesDates: string[] = [];

  for (const f of ds.billFiles) {
    const bill = readJson(f).bill ?? readJson(f);
    if (!bill?.bill_id) continue;
    if (series && !billInSeries(String(bill.bill_number ?? ''), series)) {
      seriesLeftOut.bills++;
      outBills.add(Number(bill.bill_id));
      for (const stub of bill.votes ?? []) {
        const id = Number(stub.roll_call_id);
        if (rollCalls.has(id) && !usedRollCalls.has(id)) { usedRollCalls.add(id); seriesLeftOut.rollCalls++; }
      }
      continue;
    }
    const externalId = `legiscan-${bill.bill_id}`;
    const status = bill.status ?? 1;
    const dropBill = notABill.get(String(bill.bill_number ?? ''));
    if (dropBill) {
      if ((bill.votes ?? []).length) throw new Error(`correction not_a_bill ${bill.bill_number}: the dataset gives it a roll call; refused`);
      usedFix.add(dropBill);
      corrected.notABillDropped++;
      continue;
    }

    let sponsorId: string | null = null;
    const cosponsors = new Set<string>();
    for (const sp of bill.sponsors ?? []) {
      const pid = Number(sp.people_id);
      const person = people.get(pid) ?? sp;
      if (isCommitteeRecord(person) || isCommitteeRecord(sp)) { counts.sponsorshipsSkipped.organization++; continue; }
      const pol = held(pid);
      if (!pol) { counts.sponsorshipsSkipped[skip(pid, 'sponsorships')]++; continue; }
      matched.add(pol);
      if ((sp.sponsor_order ?? 99) === 1) sponsorId = pol;
      else cosponsors.add(pol);
    }
    if (sponsorId) cosponsors.delete(sponsorId);

    const subjects = [...new Set(legiscanSubjectRows(externalId, bill).map((r) => r.subject))];
    bills.push({
      externalId, number: bill.bill_number ?? bill.number ?? '', title: bill.title ?? '',
      summary: typeof bill.description === 'string' && bill.description.trim() ? bill.description.trim() : null,
      rawStatus: String(status), statusLabel: normalizeBillStatus(status, bill.status_desc ?? ''),
      introducedAt: parseIsoDate(bill.history?.[0]?.date), passedAt: null, signedAt: null, url: bill.url || null,
      sponsorId, cosponsorIds: [...cosponsors], subjects,
    });
    counts.bills++;
    if (sponsorId) counts.sponsors++;
    counts.cosponsors += cosponsors.size;
    if (subjects.length) { counts.billsWithSubjects++; counts.subjectRows += subjects.length; }

    const seenStubs = new Set<number>();
    for (const stub of bill.votes ?? []) {
      const rcId = Number(stub.roll_call_id);
      const rc = rollCalls.get(rcId);
      if (!rc || seenStubs.has(rcId)) continue; // LegiScan can list one roll call twice on a bill
      seenStubs.add(rcId);
      usedRollCalls.add(rcId);
      if (Number(rc.bill_id) !== Number(bill.bill_id)) { counts.rollCallsOtherSession++; continue; }
      if (series && /^\d{4}-\d{2}-\d{2}$/.test(String(rc.date ?? '')) && !String(rc.date).startsWith('0000')) seriesDates.push(String(rc.date));
      const dc = dateFix.get(rcId);
      if (dc) {
        if (dc.billNumber !== String(bill.bill_number ?? '')) {
          throw new Error(`correction date ${rcId}: the dataset files it under ${bill.bill_number}, the corrections file says ${dc.billNumber}; the file is stale`);
        }
        usedFix.add(dc);
        corrected.datesApplied++;
      }
      // result corrections: checked here, before any drop, like a date row (a later drop leaves the row used, not "matching nothing").
      const datasetResult = rc.passed === 1 ? 'passed' : 'failed';
      const rs = resultFix.get(rcId);
      if (rs) {
        if (rs.billNumber !== String(bill.bill_number ?? '') || rs.legiscanVote !== datasetResult) {
          throw new Error(`correction result ${rcId}: the dataset files it under ${bill.bill_number} and the dataset says ${datasetResult}, the corrections file says ${rs.billNumber} and ${rs.legiscanVote}; the file is stale`);
        }
        usedFix.add(rs);
        corrected.resultsApplied++;
      }
      const result = rs ? rs.officialVote : datasetResult;
      const wb = wrongBill.get(rcId);
      if (wb) {
        if (wb.billNumber !== String(bill.bill_number ?? '') || wb.date !== String(rc.date ?? '')) {
          throw new Error(`correction wrong_bill ${rcId}: the dataset files it under ${bill.bill_number} on ${rc.date}, the corrections file says ${wb.billNumber} on ${wb.date}; the file is stale`);
        }
        usedFix.add(wb);
        corrected.wrongBillDropped++;
        wrongBillIds.push(`legiscan-${rcId}`);
        continue;
      }
      if (copies.copies.has(`legiscan-${rcId}`)) { lookalike.listedCopies++; continue; }
      if (refusedRc.has(rcId)) { lookalike.undecidedRollCalls++; continue; }
      if (input.chambers && !input.chambers.has(chamberOf(rc.chamber) ?? '')) { lookalike.chamberLeftOut++; continue; }
      let rows = 0;
      const tally = tallyFix.get(rcId);
      if (tally) { usedFix.add(tally); corrected.talliesApplied++; }
      for (const mv of rc.votes ?? []) {
        let pid = Number(mv.people_id);
        const wrong = wrongFix.get(`${rcId}|${pid}`);
        if (wrong) {
          if (String(mv.vote_text) !== wrong.legiscanVote) {
            throw new Error(`correction ${rcId}/${pid}: the dataset says ${mv.vote_text}, the corrections file says ${wrong.legiscanVote}; the file is stale`);
          }
          usedFix.add(wrong);
          const to = wrong.officialPeopleId ?? null;
          if (to !== null && (rc.votes ?? []).some((o: Json) => Number(o.people_id) === to)) {
            throw new Error(`correction ${rcId}/${pid}: the dataset already lists ${to} on this roll call; moving the row would count them twice`);
          }
          if (to === null || !held(to)) {
            if (to !== null) counts.votesSkipped[skip(to, 'votes')]++;
            corrected.wrongPersonDropped++;
            continue;
          }
          corrected.wrongPersonMoved++;
          pid = to;
        }
        const fix = memberFix.get(`${rcId}|${pid}`);
        if (fix) {
          if (String(mv.vote_text) !== fix.legiscanVote) {
            throw new Error(`correction ${rcId}/${pid}: the dataset says ${mv.vote_text}, the corrections file says ${fix.legiscanVote}; the file is stale`);
          }
          usedFix.add(fix);
        }
        const pol = held(pid);
        if (!pol) { if (fix) corrected.membersNotHeld++; counts.votesSkipped[skip(pid, 'votes')]++; continue; }
        const key = `${pol}|${externalId}|${rcId}`;
        if (voteKeys.has(key)) continue;
        voteKeys.add(key);
        matched.add(pol);
        votes.push({
          politicianId: pol, billExternalId: externalId, billNumber: bill.bill_number ?? '', chamber: chamberOf(rc.chamber),
          externalVoteId: `legiscan-${rcId}`, voteQuestion: rc.desc ?? 'Vote',
          position: normalizeVoteCast(fix ? fix.officialVote : mv.vote_text),
          voteDate: parseIsoDate(rc.date), result,
          yeaCount: tally ? tally.officialYea! : Number(rc.yea ?? 0), nayCount: tally ? tally.officialNay! : Number(rc.nay ?? 0),
        });
        if (fix) corrected.membersApplied++;
        if (tally) corrected.rowsRetallied++;
        rows++;
      }
      if (rows) rollCallsWithRows.add(rcId); else counts.rollCallsNoHeldVoter++;
    }
  }
  // With a series, a correction on a bill outside it is the dataset's whole row's, not this plan's.
  const outside = (c: Correction) => !!series && (c.kind === 'not_a_bill'
    ? !billInSeries(c.billNumber ?? '', series)
    : outBills.has(Number(rollCalls.get(c.rollCallId!)?.bill_id)));
  const unused = corrections.filter((c) => !usedFix.has(c) && !outside(c));
  if (unused.length) {
    throw new Error(`${unused.length} correction(s) match nothing in the dataset (first: ${unused[0].kind} ${unused[0].kind === 'not_a_bill' ? unused[0].billNumber : unused[0].kind === 'wrong_bill' || unused[0].kind === 'date' || unused[0].kind === 'result' ? unused[0].rollCallId : `${unused[0].rollCallId}/${unused[0].peopleId ?? '-'}`})`);
  }
  counts.rollCallsNoBill = [...rollCalls.keys()].filter((id) => !usedRollCalls.has(id)).length;
  counts.rollCalls = rollCallsWithRows.size;
  counts.memberVotes = votes.length;
  counts.matchedPeople = matched.size;
  counts.unmatchedPeople = skipped.size;
  if (series && !counts.bills) throw new Error(`series ${series.from}-${series.to} holds no bill of LegiScan session ${ds.sessionId}`);
  seriesDates.sort();

  return {
    identifier: String(ds.sessionId),
    status: 'load',
    session: {
      externalId: series ? `${ds.sessionId}:${series.from}-${series.to}` : String(ds.sessionId), jurisdiction: jurisdictionFor(state),
      name: series ? series.name : diskSessionName(state, entry),
      startDate: series ? seriesDates[0] ?? null : null, endDate: series ? seriesDates[seriesDates.length - 1] ?? null : null,
      isCurrent: false, source: 'legiscan',
    },
    bills, votes, counts,
    unmatched: [...skipped.values()].sort((a, b) => b.votes + b.sponsorships - (a.votes + a.sponsorships)),
    corrected,
    lookalike,
    wrongBill: wrongBillIds.sort(),
    seriesLeftOut,
  };
}

/**
 * The weekly importer's DatasetReader (importer.ts) over a folder on disk, for tools written against a ZIP
 * (legiscan-member-fill.ts --from-disk). Bills and roll calls are indexed by id from the files themselves.
 */
export function diskDatasetReader(ds: DiskDataset): {
  billIds: number[]; rollCallCount: number; readBills(ids: number[]): Map<number, Json>; readRollCall(id: number): Json | undefined;
} {
  const bills = new Map<number, string>();
  for (const f of ds.billFiles) { const b = readJson(f).bill ?? readJson(f); if (b?.bill_id) bills.set(Number(b.bill_id), f); }
  const rcs = new Map<number, string>();
  for (const f of ds.voteFiles) { const r = readJson(f).roll_call ?? readJson(f); if (r?.roll_call_id) rcs.set(Number(r.roll_call_id), f); }
  return {
    billIds: [...bills.keys()],
    rollCallCount: rcs.size,
    readBills(ids) {
      const out = new Map<number, Json>();
      for (const id of ids) { const f = bills.get(id); if (f) out.set(id, readJson(f).bill ?? readJson(f)); }
      return out;
    },
    readRollCall(id) { const f = rcs.get(id); return f ? (readJson(f).roll_call ?? readJson(f)) : undefined; },
  };
}
