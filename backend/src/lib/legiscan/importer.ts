/**
 * importer.ts — loads LegiScan weekly datasets into essentials.legislative_*.
 *
 * Flow per state (about 1 query when nothing changed, 3 per changed session):
 *   getDatasetList -> per session: skip if dataset_hash unchanged -> getDataset (ZIP)
 *   -> getSessionPeople -> match legislators -> bills, sponsors, committees, roll calls.
 *   Committees only: LegiScan has no committee rosters, so no memberships are written.
 * Everything after the downloads is local work on the ZIP contents (zero queries).
 * ev-cto decision 0031. Ported from backend/scripts/legiscan/import_state_legislative.py.
 *
 * Antipartisan rule: party fields in LegiScan's people records are never read or stored.
 */
import AdmZip from 'adm-zip';
import { pool } from '../db.js';
import { legiscanQuery } from './client.js';
import {
  STATE_NAMES,
  committeeChamber,
  isCommitteeRecord,
  jurisdictionFor,
  normalizeBillStatus,
  normalizeVoteCast,
  parseIsoDate,
  pickSessionDatasets,
  sessionName,
  specialsNotInCrosswalk,
  type DatasetListEntry,
  type SessionLabel,
} from './helpers.js';
import { saveOrHold, tallyArchive, type ArchiveTally } from './archive.js';
import { getDatasetZip } from './datasetSource.js';
import { pairLegiscanPerson, parseOurSeat, type Chamber, type SeatCandidate } from '../legiscanSeatCheck.js';
import { applySessionPersonRoutes, loadSessionPersonRoutes, routesForSession, type SessionPersonRoute } from './sessionPersonRoutes.js';
import { familyAgrees } from '../legislatorSeatMatch.js';
import { legiscanSubjectRows, syncSourceSubjects, queueBills, type SourceSubjectRow } from '../recordTopics/sourceSubjects.js';
import { CARRY_OVER_STATES } from '../openstates/billHistory.js';
import { heldKeys, isCarryRepeat, type CarryOverFilter, type HeldVote } from './carryOver.js';
import { planWeeklyAddOnly, type AddOnlyReason, type DatasetRollCall, type StoredRollCall } from './addOnly.js';
import { loadCopies, sessionCopies, type CopyDecision } from '../openstates/rollCallCopies.js';
import type { Correction } from './diskHistory.js';
import { WeeklyGuard, emptyGuardTally, loadLegiscanCorrections, type GuardTally } from './weeklyGuard.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Json = any;

export interface ImportOptions {
  dryRun?: boolean;
  force?: boolean;
  sessions?: SessionLabel[];
  /**
   * LegiScan session ids that have moved to Open States (the session crosswalk marks them `openstates`,
   * ADR 0010 § 3). Never loaded: loading one would re-create the rows the swap migration deleted.
   */
  handedToOpenStates?: ReadonlySet<number>;
  /** Each downloaded dataset's save outcome is added here (refresh.ts logs it; job-health rule (k)). */
  archiveTally?: ArchiveTally;
  /**
   * Every LegiScan session id a row of the session crosswalk names. Given, the result lists the state's special
   * sessions no row names (specialsNotInCrosswalk): sessions we load from Open States, not from this job.
   */
  crosswalkLegiscanIds?: ReadonlySet<number>;
  /**
   * LegiScan session ids the crosswalk marks `openstates+legiscan` (merged: Open States base, LegiScan supplement, ADR 0010
   * § 3a). Loaded in add-only mode (importAddOnly): only roll calls Open States holds no pair for, votes only, insert-only.
   * A session in handedToOpenStates too is skipped.
   */
  mergedSessions?: ReadonlySet<number>;
  /**
   * legiscan-corrections.tsv and roll-call-copies.tsv, parsed (weeklyGuard.ts). Absent: read from backend/data/bill-history.
   * Every session is loaded through them: a wrong_bill roll call or a listed copy is never written, a corrected member,
   * tally or date is written as the record has it.
   */
  corrections?: Correction[];
  copies?: CopyDecision[];
}

/** What add-only mode did across a state's merged sessions (bill-history task 49). */
export interface AddOnlyTally {
  sessions: number;
  rollCallsWritten: number;
  /** Member vote rows queued (written unless a dry run). Also counted in ImportResult.votes. */
  votes: number;
  /** Roll calls not written, by reason (addOnly.ts). `held` is the usual case: the session already holds it. */
  refused: Record<string, number>;
  /** The refusals worth a look (not `held`, `os_same_key` or `listed_copy`): `<ST> <session> legiscan-<id> <reason> <against>`. */
  refusedList: string[];
  /** The roll calls written: `<ST> <session> legiscan-<id>`. */
  writtenList: string[];
}

export interface ImportResult {
  bridgeRows: number;
  bills: number;
  votes: number;
  cosponsors: number;
  committees: number;
  sessionsSkipped: number;
  /**
   * Member votes left out because a carry-over state's second-year session repeats a first-year roll call the previous
   * session holds for that member (carryOver.ts, bill-history task 46).
   */
  carryRepeatsSkipped: number;
  /** Special sessions no crosswalk row names, as `<ST> <session_id> <year>` (only with opts.crosswalkLegiscanIds). */
  specialsNotInCrosswalk: string[];
  /** Merged sessions loaded in add-only mode (opts.mergedSessions). */
  addOnly: AddOnlyTally;
  /** What legiscan-corrections.tsv and roll-call-copies.tsv kept out or corrected (weeklyGuard.ts). */
  guard: GuardTally;
  errors: string[];
}

export const emptyAddOnlyTally = (): AddOnlyTally => ({ sessions: 0, rollCallsWritten: 0, votes: 0, refused: {}, refusedList: [], writtenList: [] });

const emptyResult = (): ImportResult => ({
  bridgeRows: 0, bills: 0, votes: 0, cosponsors: 0, committees: 0,
  sessionsSkipped: 0, carryRepeatsSkipped: 0, specialsNotInCrosswalk: [], addOnly: emptyAddOnlyTally(), guard: emptyGuardTally(), errors: [],
});

const log = (msg: string) => console.info(`[legiscan] ${msg}`);

const TRANSIENT = /Connection terminated|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|timeout|57P01|08006/i;

/**
 * pool.query with retries for dropped connections and short network outages (a long load
 * must survive a blip). Waits 5s, 15s, 45s, 2min, 5min between tries, then gives up.
 */
async function query(text: string, params?: unknown[]): Promise<{ rows: any[] }> {
  const waits = [5_000, 15_000, 45_000, 120_000, 300_000];
  for (let attempt = 0; ; attempt++) {
    try {
      // A fresh copy per attempt: the driver can consume the array it is given.
      return await pool.query(text, params ? [...params] : undefined);
    } catch (err) {
      const msg = (err as Error).message ?? '';
      if (attempt >= waits.length || !TRANSIENT.test(msg)) throw err;
      log(`database error (${msg.slice(0, 80)}); retry ${attempt + 1} in ${waits[attempt] / 1000}s`);
      await new Promise((r) => setTimeout(r, waits[attempt]));
    }
  }
}

// ---------------------------------------------------------------------------
// Dataset download
// ---------------------------------------------------------------------------

/**
 * A dataset ZIP, read a slice at a time.
 *
 * 🔴 THIS SHAPE EXISTS BECAUSE THE EAGER ONE RAN OUT OF HEAP. Until 2026-10-11 this module
 * parsed every bill and every roll call of a session into two Maps and returned them, so peak
 * memory was the WHOLE session before a single row was written. On 2026-10-11 the weekly cron
 * died with `FATAL ERROR: Reached heap limit` at ~254 MB on California — the first state it
 * actually had to process, the rest having been skipped as unchanged. Same defect, same fix, as
 * `ocpfAdapter` on 2026-10-03: read a slice, write it, then read the next.
 *
 * What stays resident is the COMPRESSED archive plus two id -> entry-name indexes. JSON
 * compresses roughly ten to one, and a Buffer is external memory rather than V8 old space —
 * which is the space that ran out. What is transient is one slice of parsed bills.
 *
 * 🟢 Lazy reads are only bounded because adm-zip does not cache: for an archive that was READ
 * rather than built, `_centralHeader.changed` is false, so `getData()` re-inflates every call
 * and never fills `uncompressedData`. `datasetReader.test.ts` holds a control on that, because
 * if a future version starts caching this design silently becomes the old one.
 */
export interface DatasetReader {
  /** Every bill id in the dataset. Ids only — the bills are read on demand. */
  readonly billIds: number[];
  readonly rollCallCount: number;
  /**
   * What the index pass actually cost. `bytesScanned` is the metric this module is judged on:
   * it must stay proportional to the NUMBER of entries, never to their SIZE. See the control in
   * datasetReader.test.ts.
   */
  readonly indexStats: { entries: number; bytesScanned: number; fullParseFallbacks: number };
  /** Parse ONLY these bills. The caller drops the Map when the slice is written. */
  readBills(ids: number[]): Map<number, Json>;
  readRollCall(rollCallId: number): Json | undefined;
  /** The dataset's people/*.json records (the getSessionPeople people), or [] when it has none. */
  readPeople?(): Json[];
}

/**
 * How much of an entry the index pass reads to find its id.
 *
 * LegiScan writes the id first — `{"bill":{"bill_id":1234,...` — so a few KB is generous. An
 * entry whose id is not in that window falls back to a full parse and is counted, because a
 * silent fallback would reintroduce the whole defect one file at a time.
 */
export const INDEX_PREFIX_BYTES = 4096;

/** Entries indexed between yields. The await is what lets a major GC actually finish. */
const INDEX_YIELD_EVERY = 200;

/**
 * Entries between progress lines. Deliberately frequent: a run that dies partway through must
 * leave behind enough of a curve to read, and this loop has now killed the process three times.
 */
const INDEX_REPORT_EVERY = 500;

export async function readDatasetZip(zipBuffer: Buffer): Promise<DatasetReader> {
  const zip = new AdmZip(zipBuffer);
  const billEntries = new Map<number, string>();
  const rollCallEntries = new Map<number, string>();
  const peopleEntries: string[] = [];
  const indexStats = { entries: 0, bytesScanned: 0, fullParseFallbacks: 0 };

  // ── THE INDEX PASS ───────────────────────────────────────────────────────────────────────
  //
  // 🔴 THIS LOOP IS WHY THE 2026-10-11 19:45 RUN DIED, AND THE FIRST FIX DID NOT HELP. It used
  // to inflate every entry, turn it into a string and `JSON.parse` it — in order to read ONE
  // INTEGER. Nothing was retained, which is what the first fix achieved and what its control
  // checked, but 27.5 MiB of compressed JSON inflates to roughly 250-300 MB, and allocating
  // that much in large strings and object graphs back to back, in a synchronous loop that never
  // yields, exhausts a 400 MB heap anyway. The log said so in as many words:
  // `FATAL ERROR: Ineffective mark-compacts near heap limit`.
  //
  // ▶ So removing RETENTION was not enough; the ALLOCATION had to go too. Two changes:
  //   1. read a bounded PREFIX and pull the id out of it, instead of parsing the entry;
  //   2. yield every INDEX_YIELD_EVERY entries, so a major GC can run to completion.
  //
  // ⚠ The id regex is applied to a prefix, so it cannot match a nested `bill_id` from deeper in
  // the document — LegiScan puts the id first. If it ever does not, the fallback catches it and
  // `fullParseFallbacks` says how often, rather than the pass silently going quadratic again.
  const BILL_ID = /"bill_id"\s*:\s*(\d+)/;
  const ROLL_CALL_ID = /"roll_call_id"\s*:\s*(\d+)/;

  const entries = zip.getEntries();

  // ── TELEMETRY ────────────────────────────────────────────────────────────────────────────
  //
  // 🔴 PRINTED BEFORE AND DURING THE LOOP, NEVER ONLY AFTER IT. Three runs died inside this
  // pass (2026-10-11 14:01, 19:45, 20:34) and each time the figures that would have explained
  // it — how many entries there are, how the heap climbs — sat in a summary line AFTER the
  // loop, which a run that dies in the loop never reaches. Twice I placed a diagnostic behind
  // the failure and learned nothing from a whole deploy-and-trigger cycle.
  //
  // ▶ A diagnostic is only worth having where the process can still reach it.
  //
  // What this measures: `heapUsed` is V8's old space, which is what `Reached heap limit` and
  // `Ineffective mark-compacts` are about; `external` is Buffers (zlib output lands here, and
  // if THAT is what grows then the heap is the wrong thing to have been tuning); `rss` is what
  // the 512 MiB container actually kills on. Reading all three apart is the point — the last
  // three runs could not distinguish them.
  const mib = (n: number) => (n / 1_048_576).toFixed(1);
  log(`session index: ${entries.length} entries in archive, scanning`);
  const reportProgress = (i: number) => {
    const m = process.memoryUsage();
    log(
      `index ${i}/${entries.length}: heap ${mib(m.heapUsed)} MiB, external ${mib(m.external)} MiB, ` +
      `rss ${mib(m.rss)} MiB, scanned ${mib(indexStats.bytesScanned)} MiB, ` +
      `${billEntries.size} bills, ${rollCallEntries.size} roll calls, ${indexStats.fullParseFallbacks} fallbacks`,
    );
  };

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (i > 0 && i % INDEX_YIELD_EVERY === 0) {
      // A macrotask boundary. Without it the mutator never pauses and the collector never
      // finishes; `setImmediate` is enough for V8 to complete a major GC between slices.
      await new Promise((r) => setImmediate(r));
    }
    if (i > 0 && i % INDEX_REPORT_EVERY === 0) reportProgress(i);
    if (entry.isDirectory || !entry.entryName.endsWith('.json')) continue;
    const path = entry.entryName.toLowerCase();
    const isBill = path.includes('/bill/');
    const isRollCall = path.includes('/vote/') || path.includes('/rollcall/');
    // People files are small (a few hundred per session); their names are kept, and read only by readPeople().
    if (path.includes('/people/')) { peopleEntries.push(entry.entryName); continue; }
    if (!isBill && !isRollCall) continue;

    indexStats.entries++;
    let data: Buffer;
    try {
      data = entry.getData();
    } catch {
      continue;
    }

    // Only this slice becomes a JS string. For a 50 KB bill that is 4 KB instead of 50 KB,
    // and no object graph at all.
    const prefixLength = Math.min(INDEX_PREFIX_BYTES, data.length);
    const prefix = data.subarray(0, prefixLength).toString('utf8');
    indexStats.bytesScanned += prefixLength;

    const hit = (isBill ? BILL_ID : ROLL_CALL_ID).exec(prefix);
    if (hit) {
      const id = Number(hit[1]);
      if (Number.isFinite(id)) {
        (isBill ? billEntries : rollCallEntries).set(id, entry.entryName);
        continue;
      }
    }

    // Fallback: the id was not in the prefix. Correctness first, and counted so the cost is
    // visible rather than silent.
    indexStats.fullParseFallbacks++;
    indexStats.bytesScanned += data.length - prefixLength;
    try {
      const parsed: Json = JSON.parse(data.toString('utf8'));
      if (isBill) {
        const bill = parsed.bill ?? parsed;
        if (bill?.bill_id) billEntries.set(bill.bill_id, entry.entryName);
      } else {
        const rc = parsed.roll_call ?? parsed;
        if (rc?.roll_call_id) rollCallEntries.set(rc.roll_call_id, entry.entryName);
      }
    } catch {
      continue;
    }
  }

  reportProgress(entries.length);

  const readOne = (entryName: string | undefined, unwrap: (j: Json) => Json): Json | undefined => {
    if (!entryName) return undefined;
    const entry = zip.getEntry(entryName);
    if (!entry) return undefined;
    try {
      return unwrap(JSON.parse(entry.getData().toString('utf8')));
    } catch {
      return undefined;
    }
  };

  return {
    billIds: [...billEntries.keys()],
    rollCallCount: rollCallEntries.size,
    indexStats,
    readBills(ids: number[]): Map<number, Json> {
      const out = new Map<number, Json>();
      for (const id of ids) {
        const bill = readOne(billEntries.get(id), (j) => j.bill ?? j);
        if (bill) out.set(id, bill);
      }
      return out;
    },
    readRollCall(rollCallId: number): Json | undefined {
      return readOne(rollCallEntries.get(rollCallId), (j) => j.roll_call ?? j);
    },
    readPeople(): Json[] {
      return peopleEntries.map((n) => readOne(n, (j) => j.person ?? j)).filter((p) => p?.people_id);
    },
  };
}

/**
 * Open one dataset: our copy first (bucket, then the hold), LegiScan only for a version it never sent us
 * (datasetSource.ts, CA_0753). A ZIP that came from LegiScan is saved to the bucket here.
 */
export async function openDataset(
  apiKey: string,
  ds: DatasetListEntry,
  archive: { state: string; dryRun: boolean; tally?: ArchiveTally },
): Promise<DatasetReader> {
  const { zip, from } = await getDatasetZip(apiKey, archive.state, ds, { caller: 'legiscan-job' });
  // ⚠ A BISECT LINE, NOT A PROGRESS LINE: on 2026-10-11 the heap ran out before a single bill was read, and the
  // last of "<size>", "zip read" and "indexed" to appear names the stage that died.
  log(`session ${ds.session_id}: zip read from ${from}, ${(zip.length / 1_048_576).toFixed(1)} MiB`);
  // Keep a copy so research reads ours instead of downloading it again (archive.ts says why).
  // A refused save never fails the import: the ZIP is held in our database for the next run to save (archive.ts).
  if (from === 'legiscan') {
    const outcome = await saveOrHold(archive.state, ds, zip, { dryRun: archive.dryRun });
    if (archive.tally) tallyArchive(archive.tally, archive.state, ds.session_id, outcome);
  } else if (archive.tally) {
    tallyArchive(archive.tally, archive.state, ds.session_id, from === 'bucket' ? 'already-saved' : 'held');
  }
  const reader = await readDatasetZip(zip);
  const { entries, bytesScanned, fullParseFallbacks } = reader.indexStats;
  log(
    `dataset ${ds.session_id} indexed: ${reader.billIds.length} bills, ${reader.rollCallCount} roll calls ` +
    `(${entries} entries, ${(bytesScanned / 1_048_576).toFixed(1)} MiB scanned, ${fullParseFallbacks} full-parse fallbacks)`,
  );
  return reader;
}

// ---------------------------------------------------------------------------
// Session + state bookkeeping
// ---------------------------------------------------------------------------

async function getOrCreateSession(
  jurisdiction: string, name: string, externalId: number, isCurrent: boolean,
): Promise<string> {
  const found = await query(
    'SELECT id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2',
    [jurisdiction, String(externalId)],
  );
  if (found.rows.length) return found.rows[0].id;
  const ins = await query(
    `INSERT INTO essentials.legislative_sessions (id, jurisdiction, name, external_id, is_current, source)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, 'legiscan') RETURNING id`,
    [jurisdiction, name, String(externalId), isCurrent],
  );
  return ins.rows[0].id;
}

export async function isUnchanged(sessionId: number, hash: string): Promise<boolean> {
  const { rows } = await query(
    'SELECT dataset_hash, bills FROM essentials.legiscan_dataset_state WHERE legiscan_session_id = $1',
    [sessionId],
  );
  return rows.length > 0 && rows[0].dataset_hash === hash && Number(rows[0].bills) > 0;
}

export async function markImported(
  sessionId: number, jurisdiction: string, hash: string, bridgeCount: number, bills: number,
): Promise<void> {
  await query(
    `INSERT INTO essentials.legiscan_dataset_state
       (legiscan_session_id, jurisdiction, dataset_hash, bridge_count, bills, imported_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (legiscan_session_id) DO UPDATE SET
       jurisdiction = EXCLUDED.jurisdiction, dataset_hash = EXCLUDED.dataset_hash,
       bridge_count = EXCLUDED.bridge_count, bills = EXCLUDED.bills, imported_at = now()`,
    [sessionId, jurisdiction, hash, bridgeCount, bills],
  );
}

// ---------------------------------------------------------------------------
// Legislator bridge: LegiScan people_id -> essentials.politicians.id
// ---------------------------------------------------------------------------

/**
 * Everyone we hold a state legislative seat for in one state (current or past office_terms, and
 * legislative_service history), with the seats parsed, for pairLegiscanPerson.
 */
export async function loadSeatCandidates(stateCode: string): Promise<SeatCandidate[]> {
  const { rows } = await query(
    `SELECT s.pid, p.full_name, s.ch, s.label, s.tail,
            EXISTS (SELECT 1 FROM essentials.legislative_politician_id_map m
                     WHERE m.politician_id = p.id AND m.id_type = 'openstates'
                       AND m.match_method IN ('seat','id_crosswalk','manual')) AS trusted_os
       FROM (SELECT ot.politician_id AS pid, CASE d.district_type WHEN 'STATE_UPPER' THEN 'upper' ELSE 'lower' END AS ch,
                    coalesce(d.label, '') AS label, coalesce(substring(d.ocd_id from '[^:]+$'), '') AS tail
               FROM essentials.office_terms ot
               JOIN essentials.offices o ON o.id = ot.office_id
               JOIN essentials.districts d ON d.id = o.district_id
              WHERE d.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND UPPER(d.state) = $1
             UNION
             SELECT ls.politician_id, ls.chamber, coalesce(ls.district_label, ''), ''
               FROM essentials.legislative_service ls
              WHERE ls.state_usps = $1 AND ls.chamber IN ('upper', 'lower')) s
       JOIN essentials.politicians p ON p.id = s.pid`,
    [stateCode.toUpperCase()],
  );
  const byPid = new Map<string, SeatCandidate>();
  for (const r of rows) {
    const c: SeatCandidate = byPid.get(r.pid) ?? { politicianId: r.pid, fullName: r.full_name, seats: [], hasTrustedOpenStatesId: !!r.trusted_os };
    // Massachusetts ocd tails are a running count, not the district: the tail is read only when there is no label.
    c.seats.push(parseOurSeat(r.ch as Chamber, r.label, r.label ? '' : r.tail));
    byPid.set(r.pid, c);
  }
  return [...byPid.values()];
}

export async function buildLegislatorBridge(
  apiKey: string, legiscanSessionId: number, stateCode: string, dryRun: boolean, reader?: DatasetReader,
): Promise<{ bridge: Map<number, string>; people: Json[]; unmatched: string[] }> {
  // Our copy first: the dataset already holds the session's people (the same records getSessionPeople returns).
  // LegiScan is asked only when the dataset has none.
  const fromDataset = reader?.readPeople?.() ?? [];
  let people: Json[];
  if (fromDataset.length) {
    log(`session ${legiscanSessionId}: ${fromDataset.length} people read from the dataset (no LegiScan query)`);
    people = fromDataset;
  } else {
    const data = await legiscanQuery(apiKey, 'getSessionPeople', { id: String(legiscanSessionId) });
    people = data?.sessionpeople?.people ?? [];
  }
  return bridgeFromPeople(people, legiscanSessionId, stateCode, dryRun);
}

/**
 * The bridge from LegiScan people records already fetched (buildLegislatorBridge), or read from a dataset on disk
 * (scripts/bill-history/legiscan-add-only-dry-run.ts, which never calls LegiScan). With dryRun, no id-map row is written.
 */
export async function bridgeFromPeople(
  people: Json[], legiscanSessionId: number, stateCode: string, dryRun: boolean,
  routes: readonly SessionPersonRoute[] = loadSessionPersonRoutes(),
): Promise<{ bridge: Map<number, string>; people: Json[]; unmatched: string[] }> {
  const bridge = new Map<number, string>();
  const unmatched: string[] = [];
  // A people_id whose records in THIS session belong to someone else (sessionPersonRoutes.ts, task 87) is routed by its
  // reviewed row: never bridged through the id map's row for it, never paired by seat, never written to the id map.
  const routed = routesForSession(routes, legiscanSessionId);

  // One query for every bridge that already exists.
  const existing = await query(
    `SELECT id_value, politician_id FROM essentials.legislative_politician_id_map
     WHERE id_type = 'legiscan' AND id_value = ANY($1::text[])`,
    [people.map((p) => String(p.people_id))],
  );
  const known = new Map<string, string>(existing.rows.map((r) => [r.id_value, r.politician_id]));

  // A NEW LegiScan person is paired by SEAT, never by name alone (ADR 0009, task ID-3). Until 2026-12 this
  // matched on first + last name within the state and wrote the link silently; five California senators'
  // ids sat on Assembly members (fixed 2026-11-20) and five more were found on 2026-12-05.
  let candidates: SeatCandidate[] | null = null;
  let matched = 0, alreadyBridged = 0;
  for (const person of people) {
    // A committee listed as a sponsor is not a legislator, even if an old id row points at it.
    if (isCommitteeRecord(person)) continue;
    if (routed.has(Number(person.people_id))) continue;

    const prior = known.get(String(person.people_id));
    if (prior) { bridge.set(person.people_id, prior); alreadyBridged++; continue; }

    candidates ??= await loadSeatCandidates(stateCode);
    const r = pairLegiscanPerson(
      { role: String(person.role ?? ''), district: String(person.district ?? ''), name: String(person.name ?? ''),
        first_name: String(person.first_name ?? ''), nickname: String(person.nickname ?? '') },
      candidates, familyAgrees,
    );
    if (!r.ok) {
      unmatched.push(`${person.people_id} ${person.name ?? '?'} (${person.role ?? '?'} ${person.district ?? '?'}): ${r.reason}`);
      continue;
    }
    bridge.set(person.people_id, r.politicianId);
    matched++;
    if (!dryRun) {
      await query(
        `INSERT INTO essentials.legislative_politician_id_map
           (id, politician_id, id_type, id_value, verified_at, source, match_method)
         VALUES (gen_random_uuid(), $1, 'legiscan', $2, NOW(), $3, 'id_crosswalk')
         ON CONFLICT DO NOTHING`,
        [r.politicianId, String(person.people_id), `legiscan-state-people session ${legiscanSessionId}; ${r.rule}`],
      );
    }
  }
  for (const r of applySessionPersonRoutes(bridge, routes, legiscanSessionId)) {
    log(`bridge ${stateCode}: session ${legiscanSessionId} routes LegiScan ${r.peopleId} (${r.legiscanRecord}) to ${r.toName} ${r.toPoliticianId}`);
  }
  log(`bridge ${stateCode}: ${matched} new (by seat), ${alreadyBridged} existing, ${routed.size} routed, ${unmatched.length} unmatched`);
  for (const u of unmatched) log(`  unmatched LegiScan person ${u}`);
  return { bridge, people, unmatched };
}

// ---------------------------------------------------------------------------
// Committees, sponsors
// ---------------------------------------------------------------------------

async function upsertCommittee(
  c: Json, jurisdiction: string, sessionId: string, dryRun: boolean,
): Promise<string | null> {
  const ext = String(c?.committee_id ?? '');
  if (!ext || ext === '0' || dryRun) return null;
  const { rows } = await query(
    `INSERT INTO essentials.legislative_committees
       (id, session_id, external_id, jurisdiction, name, type, chamber, is_current, source)
     VALUES (gen_random_uuid(), $1, $2, $3, $4, 'committee', $5, true, 'legiscan')
     ON CONFLICT (external_id, jurisdiction) DO UPDATE SET
       name = EXCLUDED.name, chamber = COALESCE(EXCLUDED.chamber, legislative_committees.chamber),
       session_id = EXCLUDED.session_id
     RETURNING id`,
    [sessionId, ext, jurisdiction, c.name ?? 'Unknown Committee', committeeChamber(c.chamber)],
  );
  return rows[0]?.id ?? null;
}

// ---------------------------------------------------------------------------
// Votes: queued, written in batches
// ---------------------------------------------------------------------------

type VoteRow = [
  politicianId: string, billId: string | null, sessionId: string, externalVoteId: string,
  question: string, position: string, voteDate: string | null, result: string,
  yea: number, nay: number,
];

/** 5,000 rows x 10 values = 50,000, safely under the 65,535-value limit of one statement. */
export const MAX_ROWS_PER_STATEMENT = 5000;

export class VoteBuffer {
  private rows = new Map<string, VoteRow>();
  written = 0;
  /** insertOnly: ON CONFLICT DO NOTHING (add-only mode never overwrites a stored row). Default: refresh the row. */
  constructor(private batchSize = 1000, private insertOnly = false) {}

  add(rows: VoteRow[]): void {
    for (const r of rows) this.rows.set(`${r[0]}|${r[1]}|${r[2]}|${r[3]}`, r);
  }
  get full(): boolean { return this.rows.size >= this.batchSize; }

  async flush(): Promise<void> {
    if (!this.rows.size) return;
    const all = [...this.rows.values()];
    this.rows = new Map();
    const COLS = 10;
    // One statement carries at most 65,535 values (a 16-bit count in the protocol), and the
    // buffer can hold far more rows than that after a group of new bills. Write in slices.
    for (let start = 0; start < all.length; start += MAX_ROWS_PER_STATEMENT) {
      const batch = all.slice(start, start + MAX_ROWS_PER_STATEMENT);
      const params: unknown[] = [];
      const tuples = batch.map((r, i) => {
        params.push(...r);
        const o = i * COLS;
        const ph = Array.from({ length: COLS }, (_, k) => `$${o + k + 1}`).join(', ');
        return `(gen_random_uuid(), ${ph}, 'legiscan')`;
      });
      await query(
        `INSERT INTO essentials.legislative_votes
           (id, politician_id, bill_id, session_id, external_vote_id, vote_question, position,
            vote_date, result, yea_count, nay_count, source)
         VALUES ${tuples.join(', ')}
         ${this.insertOnly
           ? 'ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO NOTHING'
           : `ON CONFLICT (politician_id, bill_id, session_id, external_vote_id) DO UPDATE SET
           position = EXCLUDED.position, vote_question = EXCLUDED.vote_question, result = EXCLUDED.result`}`,
        params,
      );
      this.written += batch.length;
    }
  }
}

/** A carry-over state's filter for one session, the bill's number, and a tally of the member votes it left out. */
export interface CarryContext {
  filter: CarryOverFilter;
  billNumber: string;
  tally: { skipped: number };
}

/**
 * Queue the vote rows of one roll call for our legislators. Returns how many rows.
 * With `carry`, a member's vote the previous session already holds (a carry-over repeat, carryOver.ts) is left out.
 */
export function queueRollCall(
  rc: Json, billDbId: string, sessionId: string, bridge: Map<number, string>, buffer: VoteBuffer,
  dryRun: boolean, carry?: CarryContext, guard?: WeeklyGuard,
): number {
  const voteDate = parseIsoDate(rc.date) ?? guard?.officialDate(rc) ?? new Date().toISOString().slice(0, 10);
  // legiscan-corrections.tsv `result` rows (weeklyGuard.ts): the record's outcome where LegiScan's `passed` flag says the other.
  const result = guard?.officialResult(rc) ?? (rc.passed === 1 ? 'passed' : 'failed');
  const official = guard?.officialTally(Number(rc.roll_call_id));
  const rows: VoteRow[] = [];
  for (const mv of rc.votes ?? []) {
    const politicianId = bridge.get(mv.people_id);
    if (!politicianId) continue;
    if (carry && isCarryRepeat(carry.filter, politicianId, carry.billNumber, voteDate, rc.desc ?? 'Vote', rc.yea ?? 0, rc.nay ?? 0)) {
      carry.tally.skipped++;
      continue;
    }
    // legiscan-corrections.tsv (weeklyGuard.ts): the record's position, or no row for a wrong_person or stale member row.
    const voteText = guard ? guard.memberVote(Number(rc.roll_call_id), Number(mv.people_id), String(mv.vote_text)) : mv.vote_text;
    if (voteText === null) continue;
    rows.push([
      politicianId, billDbId, sessionId, `legiscan-${rc.roll_call_id}`,
      rc.desc ?? 'Vote', normalizeVoteCast(voteText), voteDate, result,
      official ? official.yea : rc.yea ?? 0, official ? official.nay : rc.nay ?? 0,
    ]);
  }
  if (!dryRun) buffer.add(rows);
  return rows.length;
}

// ---------------------------------------------------------------------------
// Bills (new ones in full; existing ones refreshed: status and roll calls)
// ---------------------------------------------------------------------------

const BILL_CHUNK = 400;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * Store LegiScan subjects and fill empty summaries, queueing every bill whose topic inputs changed
 * (CA_0440). New bills get subjects inserted, so they are queued too. Chunked so one statement
 * never carries a whole state's session.
 */
async function syncLegiscanTopicInputs(
  billIds: string[], rows: SourceSubjectRow[], summaryFills: Array<[string, string]>,
): Promise<void> {
  const db = { query };
  const byBill = new Map<string, SourceSubjectRow[]>();
  for (const r of rows) {
    const list = byBill.get(r.billId);
    if (list) list.push(r); else byBill.set(r.billId, [r]);
  }
  let added = 0, removed = 0, queued = 0;
  for (const part of chunk(billIds, 1000)) {
    const res = await syncSourceSubjects(db, part, ['legiscan'], part.flatMap((id) => byBill.get(id) ?? []));
    added += res.added; removed += res.removed; queued += res.queued;
  }
  for (const part of chunk(summaryFills, 500)) {
    const upd = await query(
      `UPDATE essentials.legislative_bills b SET summary = v.summary
         FROM (VALUES ${placeholders(part.length, 2)}) AS v(id, summary)
        WHERE b.id = v.id::uuid AND coalesce(b.summary, '') = ''
       RETURNING b.id`,
      part.flat(),
    );
    queued += await queueBills(db, upd.rows.map((r) => r.id), 'summary');
  }
  log(`record topics: ${added} subjects added, ${removed} removed, ${summaryFills.length} summaries filled, ${queued} bills queued`);
}

/** Multi-row VALUES placeholders: ($1,$2,..),($n,..) for rows of `width` columns. */
function placeholders(rows: number, width: number, startAt = 1): string {
  return Array.from({ length: rows }, (_, r) =>
    `(${Array.from({ length: width }, (_, c) => `$${startAt + r * width + c}`).join(', ')})`).join(', ');
}

async function importBills(
  reader: DatasetReader, sessionId: string, jurisdiction: string,
  bridge: Map<number, string>, dryRun: boolean, carryFilter?: CarryOverFilter, guard?: WeeklyGuard,
): Promise<{ bills: number; votes: number; cosponsors: number; committees: Map<number, string>; errors: string[]; carryRepeatsSkipped: number }> {
  const existingRows = await query(
    `SELECT external_id, id, raw_status, coalesce(summary, '') = '' AS no_summary
       FROM essentials.legislative_bills
     WHERE jurisdiction = $1 AND session_id = $2`,
    [jurisdiction, sessionId],
  );
  const existing = new Map<string, { id: string; rawStatus: string; noSummary: boolean }>(
    existingRows.rows.map((r) => [r.external_id, { id: r.id, rawStatus: r.raw_status, noSummary: r.no_summary }]),
  );
  log(`${reader.billIds.length} bills in dataset, ${existing.size} already in the database`);

  const buffer = new VoteBuffer();
  const statusUpdates: Array<[string, string, string]> = [];
  // Record topics (CA_0440): LegiScan's own subjects for every bill seen, and its description as the
  // summary where we hold none. A fill of an empty summary only, never an overwrite.
  const subjectBillIds: string[] = [];
  const subjectRows: SourceSubjectRow[] = [];
  const summaryFills: Array<[string, string]> = [];
  const committees = new Map<number, string>();
  const errors: string[] = [];
  let votes = 0, cosponsors = 0, count = 0;

  // IDS ONLY. Partitioning used to hold every parsed bill in `sorted`; it now sorts numbers,
  // and the bills themselves are read a slice at a time inside the loops below.
  const sortedIds = [...reader.billIds].sort((a, b) => a - b);
  const freshIds = sortedIds.filter((id) => !existing.has(`legiscan-${id}`));
  // A not_a_bill row (legiscan-corrections.tsv) is a bill number the legislature does not hold: never created.
  const realBill = (bill: Json) => !guard?.notABill(String(bill.bill_number ?? bill.number ?? ''));
  const knownIds = sortedIds.filter((id) => existing.has(`legiscan-${id}`));

  const carryTally = { skipped: 0 };
  const queueVotes = (bill: Json, billDbId: string) => {
    const carry = carryFilter && typeof bill.bill_number === 'string'
      ? { filter: carryFilter, billNumber: bill.bill_number, tally: carryTally } : undefined;
    for (const stub of bill.votes ?? []) {
      const rc = stub.roll_call_id ? reader.readRollCall(stub.roll_call_id) : undefined;
      if (!rc) continue;
      // A wrong_bill roll call or a listed copy (weeklyGuard.ts) is never written: a clean-up deleted its rows.
      if (guard?.knownBad(rc, String(bill.bill_number ?? bill.number ?? ''))) continue;
      votes += queueRollCall(rc, billDbId, sessionId, bridge, buffer, dryRun, carry, guard);
    }
  };

  // --- Existing bills: refresh status, queue roll calls. One slice resident at a time.
  for (const groupIds of chunk(knownIds, BILL_CHUNK)) {
    for (const [billId, bill] of reader.readBills(groupIds)) {
      const prior = existing.get(`legiscan-${billId}`)!;
      const status = bill.status ?? 1;
      if (String(status) !== String(prior.rawStatus)) {
        statusUpdates.push([prior.id, String(status), normalizeBillStatus(status, bill.status_desc ?? '')]);
      }
      subjectBillIds.push(prior.id);
      subjectRows.push(...legiscanSubjectRows(prior.id, bill));
      const desc = typeof bill.description === 'string' ? bill.description.trim() : '';
      if (prior.noSummary && desc) summaryFills.push([prior.id, desc]);
      queueVotes(bill, prior.id);
      count++;
      if (!dryRun && buffer.full) await buffer.flush();
    }
  }

  // --- New bills, one slice at a time: committees, then bills / sponsors / cosponsors.
  //
  // COMMITTEES MOVED, DELIBERATELY. They used to be collected in a single pass over EVERY fresh
  // bill before any insert ran — and that pass is precisely what this change removes, because it
  // required every fresh bill to be resident at once. They are now upserted per slice. The map is
  // complete by the time this function returns, which is all `upsertMemberships` needs, and
  // nothing inside the loop reads it. The one visible difference is the error path: an import
  // that gives up after 20 errors no longer leaves later slices' committees written.
  for (const groupIds of chunk(freshIds, BILL_CHUNK)) {
    const group = [...reader.readBills(groupIds).entries()].filter(([, bill]) => realBill(bill));
    if (!group.length) continue;

    const sliceCommittees = new Map<number, Json>();
    for (const [, bill] of group) {
      if (bill.committee?.committee_id) sliceCommittees.set(bill.committee.committee_id, bill.committee);
      for (const ref of bill.referrals ?? []) {
        if (ref.committee_id && !sliceCommittees.has(ref.committee_id)) sliceCommittees.set(ref.committee_id, ref);
      }
    }
    for (const [cid, c] of sliceCommittees) {
      if (committees.has(cid)) continue;
      const id = await upsertCommittee(c, jurisdiction, sessionId, dryRun);
      if (id) committees.set(cid, id);
    }

    if (dryRun) {
      for (const [, bill] of group) { queueVotes(bill, 'dry-run'); count++; }
      continue;
    }

    {
      try {
        const params: unknown[] = [];
        for (const [billId, bill] of group) {
          const status = bill.status ?? 1;
          params.push(
            sessionId, `legiscan-${billId}`, jurisdiction, bill.bill_number ?? bill.number ?? '',
            bill.title ?? '', typeof bill.description === 'string' ? bill.description.trim() : '',
            String(status), normalizeBillStatus(status, bill.status_desc ?? ''),
            parseIsoDate(bill.history?.[0]?.date), bill.url ?? '',
          );
        }
        const ins = await query(
          `INSERT INTO essentials.legislative_bills
             (id, session_id, external_id, jurisdiction, number, title, summary,
              raw_status, status_label, introduced_at, url, source)
           SELECT gen_random_uuid(), v.* FROM (VALUES ${
             Array.from({ length: group.length }, (_, r) => {
               const o = r * 10;
               return `($${o + 1}::uuid, $${o + 2}, $${o + 3}, $${o + 4}, $${o + 5}, $${o + 6}::text, $${o + 7}, $${o + 8}, $${o + 9}::date, $${o + 10}, 'legiscan'::text)`;
             }).join(', ')
           }) AS v(session_id, external_id, jurisdiction, number, title, summary,
                   raw_status, status_label, introduced_at, url, source)
           ON CONFLICT (external_id, jurisdiction) DO UPDATE SET
             title = EXCLUDED.title, raw_status = EXCLUDED.raw_status,
             status_label = EXCLUDED.status_label, url = EXCLUDED.url
           RETURNING external_id, id`,
          params,
        );
        const ids = new Map<string, string>(ins.rows.map((r) => [r.external_id, r.id]));

        const cosponsorRows: Array<[string, string]> = [];
        const sponsorRows: Array<[string, string]> = [];
        for (const [billId, bill] of group) {
          const billDbId = ids.get(`legiscan-${billId}`);
          if (!billDbId) continue;
          subjectBillIds.push(billDbId);
          subjectRows.push(...legiscanSubjectRows(billDbId, bill));
          for (const sp of bill.sponsors ?? []) {
            const pol = bridge.get(sp.people_id);
            if (!pol) continue;
            if ((sp.sponsor_order ?? 99) === 1) sponsorRows.push([billDbId, pol]);
            else cosponsorRows.push([billDbId, pol]);
          }
          queueVotes(bill, billDbId);
          count++;
        }
        for (const part of chunk(cosponsorRows, 1000)) {
          await query(
            `INSERT INTO essentials.legislative_bill_cosponsors (id, bill_id, politician_id)
             SELECT gen_random_uuid(), v.bill_id::uuid, v.politician_id::uuid
             FROM (VALUES ${placeholders(part.length, 2)}) AS v(bill_id, politician_id)
             ON CONFLICT (bill_id, politician_id) DO NOTHING`,
            part.flat(),
          );
          cosponsors += part.length;
        }
        for (const part of chunk(sponsorRows, 1000)) {
          await query(
            `UPDATE essentials.legislative_bills b SET sponsor_id = v.sponsor_id::uuid
             FROM (VALUES ${placeholders(part.length, 2)}) AS v(id, sponsor_id)
             WHERE b.id = v.id::uuid`,
            part.flat(),
          );
        }
        if (buffer.full) await buffer.flush();
      } catch (err) {
        errors.push(`bill batch: ${(err as Error).message}`);
        if (errors.length > 20) { errors.push('too many errors, aborting bill import'); break; }
      }
    }
  }

  if (!dryRun) {
    try {
      await buffer.flush();
      for (const part of chunk(statusUpdates, 1000)) {
        await query(
          `UPDATE essentials.legislative_bills b
           SET raw_status = v.raw_status, status_label = v.status_label
           FROM (VALUES ${placeholders(part.length, 3)}) AS v(id, raw_status, status_label)
           WHERE b.id = v.id::uuid`,
          part.flat(),
        );
      }
    } catch (err) {
      errors.push(`final flush: ${(err as Error).message}`);
    }
    try {
      await syncLegiscanTopicInputs(subjectBillIds, subjectRows, summaryFills);
    } catch (err) {
      errors.push(`record-topic inputs: ${(err as Error).message}`);
    }
  }
  log(`bills processed ${count} (${statusUpdates.length} status changes), ${votes} vote rows, ${errors.length} errors` +
    (carryFilter ? `, ${carryTally.skipped} carry-over repeats left out (the previous session holds them)` : ''));
  return { bills: count, votes, cosponsors, committees, errors, carryRepeatsSkipped: carryTally.skipped };
}

// ---------------------------------------------------------------------------
// One state
// ---------------------------------------------------------------------------

/** The picked datasets less any session the crosswalk has handed to Open States (ADR 0010 § 3). */
export function withoutHandedOver<T extends { dataset: { session_id: number } }>(
  picks: T[], handed: ReadonlySet<number> | undefined,
): T[] {
  return handed?.size ? picks.filter((p) => !handed.has(p.dataset.session_id)) : picks;
}

export async function importState(
  apiKey: string, stateCode: string, opts: ImportOptions = {},
): Promise<ImportResult> {
  const dryRun = !!opts.dryRun;
  const result = emptyResult();
  const stateName = STATE_NAMES[stateCode];
  const jurisdiction = jurisdictionFor(stateCode);

  const list = await legiscanQuery(apiKey, 'getDatasetList', { state: stateCode });
  let datasets: DatasetListEntry[] = list?.datasetlist ?? [];
  if (!Array.isArray(datasets)) datasets = Object.values(datasets);

  if (opts.crosswalkLegiscanIds) {
    for (const d of specialsNotInCrosswalk(datasets, opts.crosswalkLegiscanIds)) {
      log(`${stateCode}: special session ${d.session_id} (${d.year_start}) is in no session-crosswalk row: not loaded by this job; load it from Open States once a monthly dump holds it`);
      result.specialsNotInCrosswalk.push(`${stateCode} ${d.session_id} ${d.year_start}`);
    }
  }
  // Read once per state: a file that will not parse stops the state before any write (a dropped row would undo a correction).
  const corrections = opts.corrections ?? loadLegiscanCorrections();
  const copyDecisions = opts.copies ?? loadCopies();
  const allPicks = pickSessionDatasets(datasets, opts.sessions);
  const picks = withoutHandedOver(allPicks, opts.handedToOpenStates);
  for (const { label, dataset } of allPicks) {
    if (!picks.some((p) => p.dataset === dataset)) {
      log(`${stateCode} ${label}: session ${dataset.session_id} is held by Open States (session crosswalk), skipped`);
    } else if (opts.mergedSessions?.has(dataset.session_id)) {
      log(`${stateCode} ${label}: session ${dataset.session_id} is merged (Open States base, LegiScan supplement): add-only mode`);
    }
  }
  if (!allPicks.length) {
    result.errors.push(`no regular-session datasets found for ${stateCode}`);
    return result;
  }

  for (const { label, dataset: ds } of picks) {
    // `dataset_size` is LegiScan's own figure for the ZIP, and it is logged BEFORE the
    // download on purpose: on 2026-10-11 the job died inside the fetch, so every number that
    // would have explained why was still unprinted. A size that only prints on success is no
    // use for diagnosing a failure to reach success.
    const advertised = ds.dataset_size ? `${(ds.dataset_size / 1_048_576).toFixed(1)} MiB` : 'size unknown';
    log(`${stateCode} ${label}: session ${ds.session_id} (${ds.year_start}), hash ${ds.dataset_hash.slice(0, 10)}, ${advertised}`);

    // Unchanged since the last good import: stop before spending any more queries.
    // A grown legislator roster is not noticed here; use force after roster changes.
    if (!dryRun && !opts.force && (await isUnchanged(ds.session_id, ds.dataset_hash))) {
      log(`${stateCode} ${label}: unchanged, skipped`);
      result.sessionsSkipped++;
      continue;
    }

    const reader = await openDataset(apiKey, ds, { state: stateCode, dryRun, tally: opts.archiveTally });
    const sessionId = await getOrCreateSession(
      jurisdiction, sessionName(stateName, ds), ds.session_id, label === 'current',
    );
    const { bridge } = await buildLegislatorBridge(apiKey, ds.session_id, stateCode, dryRun, reader);
    result.bridgeRows += bridge.size;
    if (!bridge.size) {
      log(`${stateCode} ${label}: no legislators matched, skipping bills and votes`);
      continue;
    }

    const carry = CARRY_OVER_STATES.has(stateCode) ? await carryOverFilterFor(jurisdiction, ds, datasets) : undefined;
    const guard = new WeeklyGuard(stateCode, ds.session_id, corrections, copyDecisions, result.guard);
    if (guard.size) log(`${stateCode} ${label}: ${guard.size} rows of legiscan-corrections.tsv / roll-call-copies.tsv apply to session ${ds.session_id}`);
    if (opts.mergedSessions?.has(ds.session_id)) {
      // Merged session (ADR 0010 § 3a item 5): add only what Open States lacks; never a bill, never an overwrite.
      // A refusal of the whole session (the second check in addOnly.ts) is this session's error: the state's other
      // session still loads, and the dataset is not marked imported, so next week tries again.
      try {
        const a = await importAddOnly(reader, sessionId, stateCode, ds.session_id, bridge, dryRun, carry, result.addOnly, guard);
        result.carryRepeatsSkipped += a.carryRepeatsSkipped;
        result.votes += a.votes;
        result.errors.push(...a.errors);
        if (!dryRun && a.errors.length === 0) await markImported(ds.session_id, jurisdiction, ds.dataset_hash, bridge.size, reader.billIds.length);
      } catch (err) {
        result.errors.push(`${stateCode} ${ds.session_id} add-only: ${(err as Error).message}`);
      }
      continue;
    }
    const r = await importBills(reader, sessionId, jurisdiction, bridge, dryRun, carry, guard);
    result.carryRepeatsSkipped += r.carryRepeatsSkipped;
    result.bills += r.bills;
    result.votes += r.votes;
    result.cosponsors += r.cosponsors;
    result.committees += r.committees.size;
    result.errors.push(...r.errors);
    // No committee memberships: LegiScan publishes no rosters. Its people records with a committee_id
    // are committees listed as bill sponsors (isCommitteeRecord), not members. Seats come from the
    // legislatures' own rosters or Open States, never from here.

    if (!dryRun && r.bills > 0 && r.errors.length === 0) {
      await markImported(ds.session_id, jurisdiction, ds.dataset_hash, bridge.size, r.bills);
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// Add-only mode for a merged session (ADR 0010 § 3a item 5, bill-history task 49)
// ---------------------------------------------------------------------------

/** Every roll call of one merged session, any source, one row per roll call (idx_leg_votes_session). */
export const STORED_ROLL_CALLS_SQL = `SELECT v.external_vote_id, v.source, coalesce(b.number, '') AS number,
       to_char(v.vote_date, 'YYYY-MM-DD') AS date, v.yea_count AS yea, v.nay_count AS nay, coalesce(v.vote_question, '') AS question
  FROM essentials.legislative_votes v
  LEFT JOIN essentials.legislative_bills b ON b.id = v.bill_id
 WHERE v.session_id = $1
 GROUP BY 1, 2, 3, 4, 5, 6, 7`;

/** The refusals worth a look in the run's log row; the rest are the expected case. */
const NOTABLE: ReadonlySet<AddOnlyReason> = new Set(['no_date', 'bill_not_held', 'os_near', 'ls_twin']);
const LIST_CAP = 50;

/**
 * Load one merged session in add-only mode: write the member votes of each LegiScan roll call addOnly.ts decides
 * `write` (Open States holds no roll call it pairs with), insert-only. Writes no bill, sponsor, cosponsor, status,
 * subject or summary: the merge decided the session's bills (§ 3a item 3), and add-only means nothing stored changes.
 * Reads the session's bills and its roll calls (one row each) by session_id. Adds its counts to `tally`.
 */
export async function importAddOnly(
  reader: Pick<DatasetReader, 'billIds' | 'readBills' | 'readRollCall'>, sessionId: string, stateCode: string, legiscanSessionId: number,
  bridge: Map<number, string>, dryRun: boolean, carryFilter: CarryOverFilter | undefined, tally: AddOnlyTally,
  guard?: WeeklyGuard,
): Promise<{ votes: number; carryRepeatsSkipped: number; errors: string[]; decisions: ReturnType<typeof planWeeklyAddOnly> }> {
  const bills = await query(
    `SELECT external_id, id FROM essentials.legislative_bills WHERE session_id = $1 AND source = 'legiscan'`, [sessionId]);
  const billRow = new Map<string, string>(bills.rows.map((r) => [r.external_id, r.id]));
  const stored: StoredRollCall[] = (await query(STORED_ROLL_CALLS_SQL, [sessionId])).rows.map((r) => ({
    externalVoteId: r.external_vote_id, source: r.source, billNumber: r.number, date: r.date,
    yea: Number(r.yea), nay: Number(r.nay), question: r.question,
  }));

  // Pass 1: every roll call of the dataset, light (no member votes kept).
  const dataset: DatasetRollCall[] = [];
  const billOf = new Map<number, { billId: number; number: string }>();
  const wrongBill = new Set<string>();
  for (const groupIds of chunk([...reader.billIds].sort((a, b) => a - b), BILL_CHUNK)) {
    for (const [billId, bill] of reader.readBills(groupIds)) {
      const number = String(bill.bill_number ?? bill.number ?? '');
      for (const stub of bill.votes ?? []) {
        const rc = stub.roll_call_id ? reader.readRollCall(stub.roll_call_id) : undefined;
        if (!rc) continue;
        if (guard?.knownBad(rc, number) === 'wrong_bill') wrongBill.add(`legiscan-${rc.roll_call_id}`);
        dataset.push({ id: Number(rc.roll_call_id), billId, billNumber: number, date: parseIsoDate(rc.date), question: rc.desc ?? 'Vote', yea: rc.yea ?? 0, nay: rc.nay ?? 0 });
        if (!billOf.has(Number(rc.roll_call_id))) billOf.set(Number(rc.roll_call_id), { billId, number });
      }
    }
  }
  const copies = sessionCopies(loadCopies(), stateCode, 'legiscan', String(legiscanSessionId));
  const plan = planWeeklyAddOnly({
    state: stateCode, dataset, stored, heldLegiscanBills: new Set(billRow.keys()),
    lsCopies: new Set(copies.copies.keys()), lsReal: copies.real, lsWrongBill: wrongBill,
  });

  // Pass 2: the roll calls to write, member votes through the bridge (a carry-over repeat still left out), insert-only.
  const buffer = new VoteBuffer(1000, true);
  const carryTally = { skipped: 0 };
  const errors: string[] = [];
  let votes = 0;
  for (const id of [...plan.write].sort((a, b) => a - b)) {
    const rc = reader.readRollCall(id);
    const b = billOf.get(id)!;
    const billDbId = billRow.get(`legiscan-${b.billId}`)!;
    const carry = carryFilter ? { filter: carryFilter, billNumber: b.number, tally: carryTally } : undefined;
    votes += queueRollCall(rc, billDbId, sessionId, bridge, buffer, dryRun, carry, guard);
    if (!dryRun && buffer.full) await buffer.flush();
  }
  if (!dryRun) {
    try { await buffer.flush(); } catch (err) { errors.push(`add-only flush: ${(err as Error).message}`); }
  }

  tally.sessions++;
  tally.rollCallsWritten += plan.write.size;
  tally.votes += votes;
  for (const [k, n] of Object.entries(plan.counts)) if (k !== 'write' && n) tally.refused[k] = (tally.refused[k] ?? 0) + n;
  for (const d of plan.decisions) {
    if (d.write && tally.writtenList.length < LIST_CAP) tally.writtenList.push(`${stateCode} ${legiscanSessionId} legiscan-${d.id}`);
    if (!d.write && NOTABLE.has(d.reason!) && tally.refusedList.length < LIST_CAP) {
      tally.refusedList.push(`${stateCode} ${legiscanSessionId} legiscan-${d.id} ${d.reason}${d.against ? ` ${d.against}` : ''}`);
    }
  }
  const c = plan.counts;
  log(`${stateCode} ${legiscanSessionId} add-only: ${dataset.length} dataset roll calls, ${stored.length} stored; ` +
    `write ${c.write} (${votes} member votes${carryFilter ? `, ${carryTally.skipped} carry-over repeats left out` : ''}); ` +
    `refused: held ${c.held}, Open States same key ${c.os_same_key}, Open States within 3 days ${c.os_near}, LegiScan twin ${c.ls_twin}, ` +
    `listed copy ${c.listed_copy}, wrong bill ${c.wrong_bill}, bill not held ${c.bill_not_held}, no date ${c.no_date}`);
  for (const d of plan.decisions) {
    if (d.write) log(`  add-only write legiscan-${d.id}`);
    else if (NOTABLE.has(d.reason!)) log(`  add-only refused legiscan-${d.id}: ${d.reason}${d.against ? ` (${d.against})` : ''}`);
  }
  return { votes, carryRepeatsSkipped: carryTally.skipped, errors, decisions: plan };
}

// ---------------------------------------------------------------------------
// Carry-over states (bill-history task 46)
// ---------------------------------------------------------------------------

/**
 * The regular session one year before `ds`, among ALL the state's datasets: not only the two the job loads (in 2027
 * Hawaii 2026 is the job's 'previous' session and still needs 2025), whatever LEGISCAN_SESSIONS picked, and even when
 * the crosswalk handed it to Open States (Hawaii 2025 is merged, task 45).
 */
export function previousYearDataset(ds: DatasetListEntry, datasets: DatasetListEntry[]): DatasetListEntry | undefined {
  return datasets.find((d) => (d.special ?? 0) === 0 && d.session_id !== ds.session_id && d.year_start === ds.year_start - 1);
}

/**
 * The carry-over filter for `ds`: its first year and every member vote the previous session holds, from any source.
 * None when there is no previous-year session, or we hold none (then the second-year listing is the only copy: keep it).
 * Reads the previous session's rows by session_id (idx_leg_votes_session; Hawaii 2025 ~40k rows).
 */
export async function carryOverFilterFor(jurisdiction: string, ds: DatasetListEntry, datasets: DatasetListEntry[]): Promise<CarryOverFilter | undefined> {
  const prev = previousYearDataset(ds, datasets);
  if (!prev) return undefined;
  const s = await query(
    `SELECT id FROM essentials.legislative_sessions WHERE jurisdiction = $1 AND external_id = $2`,
    [jurisdiction, String(prev.session_id)],
  );
  if (!s.rows.length) {
    log(`carry-over: previous session ${prev.session_id} (${prev.year_start}) is not held; nothing to repeat, every roll call kept`);
    return undefined;
  }
  const f = await heldVotesFilter(s.rows[0].id, ds.year_start);
  log(`carry-over: session ${ds.session_id} (${ds.year_start}) checked against ${prev.session_id} (${prev.year_start}): ${f.heldRows} member votes held`);
  return f;
}

/**
 * The carry-over filter for a session starting `sessionStartYear`, from the stored member votes of the session before
 * it (`previousSessionId`, a legislative_sessions uuid), every source. Also used by legiscan-member-fill.ts.
 */
export async function heldVotesFilter(previousSessionId: string, sessionStartYear: number): Promise<CarryOverFilter & { heldRows: number }> {
  const { rows } = await query(
    `SELECT v.politician_id, b.number, to_char(v.vote_date, 'YYYY-MM-DD') AS date, v.vote_question AS question,
            v.yea_count AS yea, v.nay_count AS nay
       FROM essentials.legislative_votes v
       JOIN essentials.legislative_bills b ON b.id = v.bill_id
      WHERE v.session_id = $1`,
    [previousSessionId],
  );
  return { sessionStartYear, held: heldKeys(rows as HeldVote[]), heldRows: rows.length };
}

// ---------------------------------------------------------------------------
// Every state with a sitting state legislator
// ---------------------------------------------------------------------------

export async function statesWithLegislators(): Promise<string[]> {
  const { rows } = await query(
    `SELECT DISTINCT UPPER(d.state) AS state
     FROM essentials.office_terms ot
     JOIN essentials.offices o ON o.id = ot.office_id
     JOIN essentials.districts d ON d.id = o.district_id
     WHERE d.district_type IN ('STATE_UPPER', 'STATE_LOWER') AND ot.term_end IS NULL`,
  );
  return rows.map((r) => r.state as string).filter((s) => STATE_NAMES[s]).sort();
}

export { emptyResult };
