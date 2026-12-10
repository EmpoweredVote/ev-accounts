/**
 * sessionPersonRoutes.ts — a LegiScan people_id whose records in ONE session belong to someone other than the person the
 * id names (bill-history task 87, 2026-12-08).
 *
 * Missouri 2026 (LegiScan session 2239): every House roll call lists people_id 23316, which LegiScan's own people file
 * names Donnie Brown (Rep HD-149). Donnie Brown left the House on 2025-08-31, before the session began. The House
 * Journal's "Brown" on those roll calls is Rep. Chris Brown (HD-016), whose own id 22386 appears on none of them (it
 * carries only his sponsorships). Compared on 44 floor roll calls in 13 journals (Jan 29 – Mar 2, 2026), 23316's
 * position equals the Journal's Brown on all 44.
 *
 * Why not the id map: `legislative_politician_id_map` has one row per id with no session, and 23316 is right for Donnie
 * Brown in 2025 (session 2169, his 335 votes). Moving the row would put his 2025 record on Chris Brown the next time 2169
 * loads; deleting it would let the seat rule pair 23316 with Donnie Brown again (HD-149 is his seat). So each exception is
 * one reviewed row of backend/data/bill-history/legiscan-session-person-routes.tsv, with the record it was read from.
 *
 * Read by bridgeFromPeople (importer.ts), so the weekly refresh and legiscan-add-only-dry-run.ts apply it, and by
 * legiscan-member-fill.ts: in session `legiscan_session_id`, every vote and sponsorship of `people_id` is credited to
 * `to_politician_id`, and the id's people record is never paired by seat (nor written to the id map) in that session.
 * legiscan-supplement.ts (task 91) reads it too. legiscan-disk-import.ts does not: it refuses every session the weekly job loads. openstates-merge.ts --add-only
 * does not either; a route for a merged session needs it added there first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SessionPersonRoute {
  legiscanSessionId: number;
  state: string;
  peopleId: number;
  /** Whom LegiScan's people file names for the id (for the reader; not matched). */
  legiscanRecord: string;
  toPoliticianId: string;
  toName: string;
  /** The legislature's record the route was read from (a URL). */
  evidence: string;
  checked: string;
  note: string;
}

export const SESSION_PERSON_ROUTES_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)), '../../../data/bill-history/legiscan-session-person-routes.tsv');
const HEADER = ['legiscan_session_id', 'state', 'people_id', 'legiscan_record', 'to_politician_id', 'to_name', 'evidence', 'checked', 'note'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Parse the file. Refuses a malformed row and two rows for one (session, people_id). */
export function parseSessionPersonRoutes(text: string): SessionPersonRoute[] {
  const lines = text.split('\n').filter((l) => l.trim() && !l.startsWith('#'));
  if (!lines.length) return [];
  if (lines[0] !== HEADER.join('\t')) throw new Error(`legiscan-session-person-routes: header must be ${HEADER.join(', ')}`);
  const out: SessionPersonRoute[] = [];
  const seen = new Set<string>();
  for (const [i, line] of lines.slice(1).entries()) {
    const f = line.split('\t');
    const where = `legiscan-session-person-routes line ${i + 2}`;
    if (f.length !== HEADER.length) throw new Error(`${where}: ${f.length} fields, want ${HEADER.length}`);
    const [sid, state, pid, legiscanRecord, toPoliticianId, toName, evidence, checked, note] = f;
    if (!/^\d+$/.test(sid)) throw new Error(`${where}: legiscan_session_id ${sid}`);
    if (!/^[A-Z]{2}$/.test(state)) throw new Error(`${where}: state ${state}`);
    if (!/^\d+$/.test(pid)) throw new Error(`${where}: people_id ${pid}`);
    if (!UUID.test(toPoliticianId)) throw new Error(`${where}: to_politician_id must be a politician uuid`);
    if (!toName.trim() || !legiscanRecord.trim()) throw new Error(`${where}: legiscan_record and to_name are required`);
    if (!/^https?:\/\//.test(evidence)) throw new Error(`${where}: evidence must be the legislature's record (a URL)`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checked)) throw new Error(`${where}: checked must be a date`);
    const k = `${sid}|${pid}`;
    if (seen.has(k)) throw new Error(`${where}: session ${sid} people_id ${pid} is listed twice`);
    seen.add(k);
    out.push({ legiscanSessionId: Number(sid), state, peopleId: Number(pid), legiscanRecord, toPoliticianId, toName, evidence, checked, note });
  }
  return out;
}

export function loadSessionPersonRoutes(file = SESSION_PERSON_ROUTES_FILE): SessionPersonRoute[] {
  return fs.existsSync(file) ? parseSessionPersonRoutes(fs.readFileSync(file, 'utf8')) : [];
}

/** The routes of one LegiScan session, people_id -> politician id. */
export function routesForSession(routes: readonly SessionPersonRoute[], legiscanSessionId: number): Map<number, string> {
  return new Map(routes.filter((r) => r.legiscanSessionId === legiscanSessionId).map((r) => [r.peopleId, r.toPoliticianId]));
}

/**
 * Set every routed id of the session in a people_id -> politician map (the importer's bridge, a fill's people map).
 * Returns the routes applied, for the log.
 */
export function applySessionPersonRoutes(
  map: Map<number, string>, routes: readonly SessionPersonRoute[], legiscanSessionId: number,
): SessionPersonRoute[] {
  const applied = routes.filter((r) => r.legiscanSessionId === legiscanSessionId);
  for (const r of applied) map.set(r.peopleId, r.toPoliticianId);
  return applied;
}
