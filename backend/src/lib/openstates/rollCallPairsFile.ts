/**
 * rollCallPairsFile.ts — data/bill-history/roll-call-pairs.tsv: which LegiScan roll call is which stored roll call, read on
 * the legislature's record, for same-day groups whose members cannot tell their roll calls apart (KY 2020RS-2024RS, where the
 * Open States dump gives no totals; 9x-ky-ambiguous-roll-calls, 2026-12-09). Read by legiscan-supplement.ts with
 * --stored-totals-unknown and handed to rollCallPairing.ts pairUnknownTotals (`decided`), which still applies every member
 * check to a listed pair: the file decides only WHICH roll call, never that the members agree.
 * Also read by openstates-merge.ts (mergeHeld.ts planMerge `decidedPairs`; 9x MS 2026): a listed pair is made although its
 * totals differ, the bill, day, chamber and members both hold still checked, and the votes written carry LegiScan's totals.
 * 🔴 Matching data never decides a row. Each row names the record roll call (RCS#/RSN#) and the record it was read on.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface DecidedPair {
  state: string;
  /** The LegiScan session id of the dataset (`1747`). */
  legiscanSession: string;
  /** The stored roll call (Open States `ocd-vote/…`). */
  storedId: string;
  /** The LegiScan roll call (`legiscan-<roll_call_id>`). */
  legiscanId: string;
  /** The record's roll call number both are (`RSN# 1854`, `RCS# 256`). */
  recordRollCall: string;
  evidence: string;
  checked: string;
  note: string;
}

export const PAIRS_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data/bill-history/roll-call-pairs.tsv');
const HEADER = ['state', 'legiscan_session', 'stored_id', 'legiscan_id', 'record_roll_call', 'evidence', 'checked', 'note'];

/** Parse the file. Refuses a malformed row and a stored or LegiScan roll call named twice. */
export function parsePairs(text: string): DecidedPair[] {
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  if (lines[0].split('\t').join('\t') !== HEADER.join('\t')) throw new Error(`roll-call-pairs: header must be ${HEADER.join(', ')}`);
  const out: DecidedPair[] = [];
  const seen = new Set<string>();
  for (const [i, line] of lines.slice(1).entries()) {
    const at = `roll-call-pairs line ${i + 2}`;
    const f = line.split('\t');
    if (f.length !== HEADER.length) throw new Error(`${at}: ${f.length} fields, want ${HEADER.length}`);
    const [state, legiscanSession, storedId, legiscanId, recordRollCall, evidence, checked, note] = f;
    if (!/^[A-Z]{2}$/.test(state)) throw new Error(`${at}: state ${state}`);
    if (!/^[1-9]\d*$/.test(legiscanSession)) throw new Error(`${at}: legiscan_session ${legiscanSession}`);
    if (!storedId || storedId.startsWith('legiscan-')) throw new Error(`${at}: stored_id must be a stored (non-LegiScan) roll call id`);
    if (!/^legiscan-\d+$/.test(legiscanId)) throw new Error(`${at}: legiscan_id ${legiscanId}`);
    if (!recordRollCall.trim()) throw new Error(`${at}: record_roll_call is empty`);
    if (!/^https?:\/\//.test(evidence)) throw new Error(`${at}: evidence must be the legislature's record (a URL)`);
    for (const k of [`s|${storedId}`, `l|${legiscanId}`]) {
      if (seen.has(k)) throw new Error(`${at}: ${k.slice(2)} is named twice`);
      seen.add(k);
    }
    out.push({ state, legiscanSession, storedId, legiscanId, recordRollCall, evidence, checked, note });
  }
  return out;
}

export function loadPairs(file = PAIRS_FILE): DecidedPair[] {
  return fs.existsSync(file) ? parsePairs(fs.readFileSync(file, 'utf8')) : [];
}

/** One dataset's decided pairs: stored id -> LegiScan id. */
export function sessionPairs(all: DecidedPair[], state: string, legiscanSession: string): Map<string, string> {
  return new Map(all.filter((d) => d.state === state && d.legiscanSession === legiscanSession).map((d) => [d.storedId, d.legiscanId]));
}
