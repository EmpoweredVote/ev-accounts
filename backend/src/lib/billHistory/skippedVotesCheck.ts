/**
 * skippedVotesCheck — the weekly check of "auto-fill on add" (skippedPeople.ts): people in
 * data/bill-history/skipped-people.tsv whose source id now has a trusted id-map row, but whose skipped votes the
 * session still lacks. Run by the `member-ids` job (memberIdHealth.ts) right after the seat sync, which is where new
 * ids appear; the count goes into the run-log row as `skipped_votes_not_loaded`, so job-health rule (j) emails on a
 * RISE only (a newly linked person whose fill was not run: the action is `fill-on-add.ts`), never on a standing count.
 *
 * Reads: the id map by id_value (small); essentials.legislative_votes by politician_id = ANY(…) (idx_leg_vote leads
 * with politician_id), and bills / cosponsors by sponsor_id and politician_id (both indexed), for linked people only.
 * Nothing is read from the votes table when nobody in the list is linked. Never an unfiltered aggregate.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPending, parseSkippedList, trustedBridge, type IdMapRow, type SkippedRow, type StoredCounts } from './skippedPeople.js';

type Db = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SKIPPED_PEOPLE_PATH = path.resolve(HERE, '../../../data/bill-history/skipped-people.tsv');

export function loadSkippedList(file = SKIPPED_PEOPLE_PATH): SkippedRow[] {
  return parseSkippedList(fs.readFileSync(file, 'utf8'));
}

export async function readIdMap(db: Db, rows: SkippedRow[]): Promise<IdMapRow[]> {
  const ids = [...new Set(rows.map((r) => r.personId))];
  if (!ids.length) return [];
  const { rows: m } = await db.query(
    `SELECT id_type, id_value, politician_id::text AS politician_id, match_method FROM essentials.legislative_politician_id_map
      WHERE id_type IN ('openstates', 'legiscan') AND id_value = ANY($1::text[])`, [ids]);
  return m.map((r) => ({ idType: String(r.id_type), idValue: String(r.id_value), politicianId: String(r.politician_id), method: String(r.match_method) }));
}

/** Stored votes and sponsorship links per (politician, session), for the given politicians and sessions only. */
export async function readStored(db: Db, politicianIds: string[], sessionIds: string[]): Promise<Map<string, StoredCounts>> {
  const out = new Map<string, StoredCounts>();
  if (!politicianIds.length || !sessionIds.length) return out;
  const get = (k: string) => out.get(k) ?? (out.set(k, { votes: 0, legiscanVotes: 0, links: 0 }), out.get(k)!);
  const { rows: v } = await db.query(
    `SELECT politician_id::text AS politician_id, session_id::text AS session_id, count(*)::int AS votes,
            count(*) FILTER (WHERE source = 'legiscan')::int AS legiscan_votes
       FROM essentials.legislative_votes
      WHERE politician_id = ANY($1::uuid[]) AND session_id = ANY($2::uuid[]) GROUP BY 1, 2`, [politicianIds, sessionIds]);
  for (const r of v) {
    const s = get(`${r.politician_id}|${r.session_id}`);
    s.votes = Number(r.votes);
    s.legiscanVotes = Number(r.legiscan_votes);
  }
  const { rows: l } = await db.query(
    `SELECT x.politician_id::text AS politician_id, b.session_id::text AS session_id, count(*)::int AS links
       FROM (SELECT c.politician_id, c.bill_id FROM essentials.legislative_bill_cosponsors c WHERE c.politician_id = ANY($1::uuid[])
             UNION ALL
             SELECT s.sponsor_id, s.id FROM essentials.legislative_bills s WHERE s.sponsor_id = ANY($1::uuid[])) x
       JOIN essentials.legislative_bills b ON b.id = x.bill_id
      WHERE b.session_id = ANY($2::uuid[]) GROUP BY 1, 2`, [politicianIds, sessionIds]);
  for (const r of l) get(`${r.politician_id}|${r.session_id}`).links = Number(r.links);
  return out;
}

export interface SkippedVotesMeasure {
  /** Distinct linked people with at least one session not loaded. */
  count: number;
  examples: string[];
  /** List rows: loaded, and waiting (no trusted id yet). */
  loaded: number;
  waiting: number;
  pending: ReturnType<typeof findPending>['pending'];
}

export async function measureSkippedVotes(db: Db, rows: SkippedRow[] = loadSkippedList(), only?: Set<string>): Promise<SkippedVotesMeasure> {
  const idMap = await readIdMap(db, rows);
  const bridge = trustedBridge(idMap);
  const linked = rows.filter((r) => bridge.has(`${r.source}:${r.personId}`));
  const stored = await readStored(db, [...new Set(linked.map((r) => bridge.get(`${r.source}:${r.personId}`)!))], [...new Set(linked.map((r) => r.sessionId))]);
  const r = findPending(rows, idMap, stored, only);
  const people = new Map<string, string>();
  for (const p of r.pending) {
    if (people.has(p.politicianId)) continue;
    people.set(p.politicianId, `${p.row.name} (${p.row.state} ${p.row.session} ${p.row.loader}, ${p.row.votes} votes; ${p.row.source}:${p.row.personId})`);
  }
  return { count: people.size, examples: [...people.values()].sort(), loaded: r.loaded.length, waiting: r.waiting.length, pending: r.pending };
}
