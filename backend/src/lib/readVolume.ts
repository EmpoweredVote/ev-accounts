/**
 * readVolume — big-table read guard 3 (Chris, 2026-12-10): a daily check of how much each query read from disk.
 *
 * Why: run-3 migration CA_0704 full-scanned essentials.legislative_votes four times (~22 GB of the daily Disk IO budget,
 * ev-cto 0038) and nothing said so. pg_stat_statements counts blocks read per query (`shared_blks_read`, 8 kB each)
 * since its last reset. 🔴 That view is shared: never reset it. So job-health keeps the counters it saw last time in
 * ops.statement_read_snapshot (CA_0706), reports every query whose count grew by more than READ_VOLUME_ALERT_BLOCKS
 * (1 GiB) since then, and saves today's counters for tomorrow.
 *
 * Reads go through two SECURITY DEFINER functions (CA_0706), because job-health runs as ev_api, which cannot see other
 * roles' query ids or text: ops.statement_read_counters() (numbers only) and ops.statement_query_text(ids) (text, for
 * the queries over the line only). Both read pg_stat_statements' shared memory and its query-text file: no table.
 *
 * Alerts only when actionable: an email line only for a query over the line, or for a check that could not run.
 */

/** 1 GiB in 8 kB blocks. */
export const READ_VOLUME_ALERT_BLOCKS = 131_072;
/** Query text in an email line is cut to this many characters. */
export const READ_VOLUME_TEXT_CHARS = 300;
/** At most this many queries are listed one per line; the rest are counted. */
export const READ_VOLUME_MAX_LINES = 10;

export const READ_VOLUME_JOB = 'database read volume (pg_stat_statements)';

export interface ReadCounter {
  userid: number;
  dbid: number;
  queryid: string;
  toplevel: boolean;
  sharedBlksRead: number;
  calls: number;
  rolname: string | null;
  statsReset: Date | null;
}

export interface SnapshotRow {
  userid: number;
  dbid: number;
  queryid: string;
  toplevel: boolean;
  sharedBlksRead: number;
  statsReset: Date | null;
  takenAt: Date;
}

export interface ReadVolumeHit {
  userid: number;
  dbid: number;
  queryid: string;
  toplevel: boolean;
  blocks: number;
  calls: number;
  rolname: string | null;
}

export interface ReadVolumeResult {
  /** What the growth is measured from: yesterday's snapshot, or the counters' reset (no snapshot, or reset since). */
  basis: 'snapshot' | 'stats-reset' | 'no-snapshot';
  since: Date | null;
  hits: ReadVolumeHit[];
  /** How many counters were compared: 0 means the check saw nothing, which is itself a problem. */
  examined: number;
}

const keyOf = (r: { userid: number; dbid: number; queryid: string; toplevel: boolean }) =>
  `${r.userid}|${r.dbid}|${r.queryid}|${r.toplevel}`;

/** The pure diff: today's counters against the saved snapshot. */
export function readVolumeDeltas(previous: SnapshotRow[], current: ReadCounter[], thresholdBlocks: number): ReadVolumeResult {
  const statsReset = current.find((c) => c.statsReset)?.statsReset ?? null;
  const prevReset = previous.find((p) => p.statsReset)?.statsReset ?? null;
  let basis: ReadVolumeResult['basis'] = 'snapshot';
  if (previous.length === 0) basis = 'no-snapshot';
  else if (statsReset && (!prevReset || statsReset.getTime() > prevReset.getTime())) basis = 'stats-reset';

  const prev = basis === 'snapshot' ? new Map(previous.map((p) => [keyOf(p), p.sharedBlksRead])) : new Map<string, number>();
  const hits: ReadVolumeHit[] = [];
  for (const c of current) {
    const before = prev.get(keyOf(c));
    // A counter below its snapshot was evicted and re-added: everything it holds is new.
    const blocks = before === undefined || c.sharedBlksRead < before ? c.sharedBlksRead : c.sharedBlksRead - before;
    if (blocks > thresholdBlocks) {
      hits.push({ userid: c.userid, dbid: c.dbid, queryid: c.queryid, toplevel: c.toplevel, blocks, calls: c.calls, rolname: c.rolname });
    }
  }
  hits.sort((a, b) => b.blocks - a.blocks);
  const since = basis === 'snapshot'
    ? new Date(Math.max(...previous.map((p) => p.takenAt.getTime())))
    : statsReset;
  return { basis, since, hits, examined: current.length };
}

/** Query text fit for an email: a password literal blanked, whitespace collapsed, cut to `max` characters. */
export function redactQueryText(text: string, max = READ_VOLUME_TEXT_CHARS): string {
  const t = text.replace(/(PASSWORD\s+)'(?:[^']|'')*'/gi, "$1'***'").replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

const gb = (blocks: number) => ((blocks * 8192) / 1e9).toFixed(1);

/** Job-health problems for this check (rule (l)). */
export function readVolumeProblems(input: { result?: ReadVolumeResult; texts?: Map<string, string>; error?: string }): Array<{ job: string; what: string; since: Date | null }> {
  if (input.error) {
    return [{ job: READ_VOLUME_JOB, what: `could not run the daily read-volume check: ${input.error.slice(0, 200)}`, since: null }];
  }
  const r = input.result;
  if (!r) return [];
  if (r.examined === 0) {
    return [{
      job: READ_VOLUME_JOB,
      what: 'the read-volume check saw 0 counters in pg_stat_statements, so it checked nothing. Action: confirm the ' +
        'extension is on and ops.statement_read_counters() (CA_0706) returns rows',
      since: null,
    }];
  }
  const window = r.basis === 'snapshot' ? 'since the last daily check' : 'since pg_stat_statements was last reset';
  const out = r.hits.slice(0, READ_VOLUME_MAX_LINES).map((h) => ({
    job: READ_VOLUME_JOB,
    what:
      `one query read ${gb(h.blocks)} GB from disk (${h.blocks.toLocaleString('en-US')} blocks of 8 kB) in ${h.calls} ` +
      `call${h.calls === 1 ? '' : 's'} ${window}, as ${h.rolname ?? `role ${h.userid}`}: ` +
      `"${redactQueryText(input.texts?.get(h.queryid) ?? '(text not available)')}". Action: find what ran it (a migration, ` +
      'a script or a job); if it will run again, give it a filter an index LEADS and EXPLAIN it first (CLAUDE.md "Never ' +
      'aggregate the big tables")',
    since: r.since,
  }));
  const more = r.hits.length - READ_VOLUME_MAX_LINES;
  if (more > 0) {
    out.push({ job: READ_VOLUME_JOB, what: `and ${more} more quer${more === 1 ? 'y' : 'ies'} over 1 GB ${window}`, since: r.since });
  }
  return out;
}

interface Queryable {
  query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }>;
}

/** Today's counters, through the CA_0706 definer function. */
export async function fetchReadCounters(db: Queryable): Promise<ReadCounter[]> {
  const { rows } = await db.query<{
    userid: number; dbid: number; queryid: string; toplevel: boolean; shared_blks_read: string; calls: string; rolname: string | null; stats_reset: Date | null;
  }>('SELECT userid, dbid, queryid::text AS queryid, toplevel, shared_blks_read, calls, rolname, stats_reset FROM ops.statement_read_counters()');
  return rows.map((r) => ({
    userid: Number(r.userid), dbid: Number(r.dbid), queryid: r.queryid, toplevel: r.toplevel,
    sharedBlksRead: Number(r.shared_blks_read), calls: Number(r.calls), rolname: r.rolname, statsReset: r.stats_reset,
  }));
}

export async function fetchSnapshot(db: Queryable): Promise<SnapshotRow[]> {
  const { rows } = await db.query<{
    userid: number; dbid: number; queryid: string; toplevel: boolean; shared_blks_read: string; stats_reset: Date | null; taken_at: Date;
  }>('SELECT userid, dbid, queryid::text AS queryid, toplevel, shared_blks_read, stats_reset, taken_at FROM ops.statement_read_snapshot');
  return rows.map((r) => ({
    userid: Number(r.userid), dbid: Number(r.dbid), queryid: r.queryid, toplevel: r.toplevel,
    sharedBlksRead: Number(r.shared_blks_read), statsReset: r.stats_reset, takenAt: r.taken_at,
  }));
}

/** The text of the queries over the line only (cut to 500 characters by the function). */
export async function fetchQueryTexts(db: Queryable, queryids: string[]): Promise<Map<string, string>> {
  if (queryids.length === 0) return new Map();
  const { rows } = await db.query<{ queryid: string; query: string }>(
    'SELECT queryid::text AS queryid, query FROM ops.statement_query_text($1::bigint[])', [queryids],
  );
  return new Map(rows.map((r) => [r.queryid, r.query]));
}

interface PoolLike extends Queryable {
  connect(): Promise<Queryable & { release(): void }>;
}

/** Replace the snapshot with exactly the counters this check compared (so no read falls between two windows). */
export async function saveSnapshot(pool: PoolLike, counters: ReadCounter[], takenAt: Date): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM ops.statement_read_snapshot');
    await client.query(
      `INSERT INTO ops.statement_read_snapshot (userid, dbid, queryid, toplevel, shared_blks_read, stats_reset, taken_at)
       SELECT u, d, q, t, b, $6, $7 FROM unnest($1::oid[], $2::oid[], $3::bigint[], $4::boolean[], $5::bigint[]) AS x(u, d, q, t, b)
       ON CONFLICT DO NOTHING`,
      [
        counters.map((c) => c.userid), counters.map((c) => c.dbid), counters.map((c) => c.queryid),
        counters.map((c) => c.toplevel), counters.map((c) => c.sharedBlksRead),
        counters.find((c) => c.statsReset)?.statsReset ?? null, takenAt,
      ],
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Read counters and snapshot, compute the growth, fetch the text of the queries over the line. Writes nothing. */
export async function runReadVolumeCheck(db: Queryable, thresholdBlocks = READ_VOLUME_ALERT_BLOCKS): Promise<{
  counters: ReadCounter[]; result: ReadVolumeResult; texts: Map<string, string>;
}> {
  const counters = await fetchReadCounters(db);
  const previous = await fetchSnapshot(db);
  const result = readVolumeDeltas(previous, counters, thresholdBlocks);
  const texts = await fetchQueryTexts(db, [...new Set(result.hits.slice(0, READ_VOLUME_MAX_LINES).map((h) => h.queryid))]);
  return { counters, result, texts };
}
