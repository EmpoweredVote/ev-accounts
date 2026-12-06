/**
 * stateTableRead.ts — read state roll calls from essentials.legislative_votes (read only).
 *
 * For each state asked for: its sessions (by jurisdiction), then per session the bills (by session_id, indexed) that
 * fit a wanted store bill (stateTableVotes.billFits), then that session's votes on those bills (by session_id,
 * indexed; the bill filter is applied to the session's rows). A session with no wanted bill is not read. Every
 * member's row is read, not only the roster's, so a twin roll call (same bill, date and totals) is always seen and
 * the match refuses both. Each query runs inside BEGIN READ ONLY ... ROLLBACK with a statement timeout.
 */
import type { Pool, PoolClient } from 'pg';
import { jurisdictionFor } from '../../src/lib/legiscan/helpers.js';
import { groupRollCalls, type TableRollCall, type TableVoteRow } from './federalTableVotes.js';
import { billFits, type StateBill } from './stateTableVotes.js';

const SESSIONS = `SELECT id::text AS id, external_id FROM essentials.legislative_sessions WHERE jurisdiction = $1 ORDER BY external_id`;
const BILLS = `SELECT id::text AS id, number FROM essentials.legislative_bills WHERE session_id = $1`;
const VOTES = `SELECT v.politician_id::text AS politician_id, v.external_vote_id, v.bill_id::text AS bill_id,
       to_char(v.vote_date AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS vote_date,
       v.vote_question, v.position, v.yea_count, v.nay_count
  FROM essentials.legislative_votes v
 WHERE v.session_id = $1
   AND v.bill_id = ANY($2::uuid[])
   AND v.politician_id IS NOT NULL`;

async function readOnly<T>(client: PoolClient, timeout: string, run: () => Promise<T>): Promise<T> {
  await client.query('BEGIN READ ONLY');
  try {
    await client.query(`SET LOCAL statement_timeout = '${timeout}'`);
    return await run();
  } finally {
    await client.query('ROLLBACK');
  }
}

export type StateReadLog = { state: string; session: string; bills: number; rows: number };

export async function readStateRollCalls(
  pool: Pool,
  bills: StateBill[],
  log: (line: StateReadLog) => void = () => {},
): Promise<TableRollCall[]> {
  const states = [...new Set(bills.map((b) => b.state))];
  const rows: TableVoteRow[] = [];
  const client = await pool.connect();
  try {
    for (const state of states) {
      const jurisdiction = jurisdictionFor(state);
      const wanted = bills.filter((b) => b.state === state);
      const sessions = await readOnly(client, '20s', async () => (await client.query(SESSIONS, [jurisdiction])).rows);
      for (const s of sessions) {
        const all = await readOnly(client, '20s', async () => (await client.query(BILLS, [s.id])).rows as Array<{ id: string; number: string }>);
        const fit = all.filter((b) => wanted.some((w) => billFits(w, b.number)));
        if (!fit.length) { log({ state, session: s.external_id, bills: 0, rows: 0 }); continue; }
        const numberOf = new Map(fit.map((b) => [b.id, b.number]));
        const res = await readOnly(client, '60s', async () => (await client.query(VOTES, [s.id, fit.map((b) => b.id)])).rows);
        for (const r of res) {
          rows.push({
            politician_id: r.politician_id, external_vote_id: r.external_vote_id, bill_number: numberOf.get(r.bill_id)!,
            congress: s.external_id, vote_date: r.vote_date, vote_question: r.vote_question ?? '', position: r.position,
            yea_count: Number(r.yea_count), nay_count: Number(r.nay_count), jurisdiction,
          });
        }
        log({ state, session: s.external_id, bills: fit.length, rows: res.length });
      }
    }
  } finally {
    client.release();
  }
  return groupRollCalls(rows);
}
