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
 * Alerts only when actionable (Chris, 2026-12-10): the email names only NEW offenders. A query (keyed on its queryid
 * alone) is emailed
 *   - the first time it reads more than 1 GiB in a window ("new"), and
 *   - again only when its DAILY read reaches READ_VOLUME_JUMP_FACTOR (3x) the daily read it was last emailed at ("jump").
 * The daily read is the window's growth divided by the window's length in days, so the first run (a window of several
 * days since the counters' reset) is comparable with the daily runs after it. Every other query over the line
 * ("repeat") goes to the job log only. What was emailed is kept in ops.statement_read_reported (CA_0710), written only
 * after the email went out, so a failed email re-reports the same offenders next day. A check that could not run is
 * always emailed.
 */

/** 1 GiB in 8 kB blocks. */
export const READ_VOLUME_ALERT_BLOCKS = 131_072;
/** Query text in an email line is cut to this many characters. */
export const READ_VOLUME_TEXT_CHARS = 300;
/** At most this many queries are listed one per line; the rest are counted. */
export const READ_VOLUME_MAX_LINES = 10;

/** A query already reported is emailed again when its daily read is at least this many times the one last emailed. */
export const READ_VOLUME_JUMP_FACTOR = 3;
/** A window shorter than this is measured as this long, so a short window cannot inflate a daily rate. */
const MIN_WINDOW_DAYS = 1 / 24;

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
  /** null: saved before the snapshot kept calls. */
  calls: number | null;
  statsReset: Date | null;
  takenAt: Date;
}

export interface ReadVolumeHit {
  userid: number;
  dbid: number;
  queryid: string;
  toplevel: boolean;
  blocks: number;
  /** Calls in the same window as `blocks`; null when the snapshot did not hold them. */
  calls: number | null;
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

/** A row of ops.statement_read_reported: a query already emailed, and the daily read it was emailed at. */
export interface ReportedRow {
  queryid: string;
  firstReportedAt: Date;
  lastReportedAt: Date;
  reportedDailyBlocks: number;
}

/** The hits of one query id, summed over roles, with its daily read and whether it is emailed. */
export interface ClassifiedHit {
  queryid: string;
  blocks: number;
  /** null when any role's calls in the window are not known. */
  calls: number | null;
  rolnames: string[];
  dailyBlocks: number;
  kind: 'new' | 'jump' | 'repeat';
  /** For a query already reported: the daily read it was last emailed at. */
  previousDailyBlocks?: number;
}

export interface ClassifiedHits {
  /** Emailed: new offenders and jumps, biggest first. */
  alert: ClassifiedHit[];
  /** Logged only: queries already reported that did not jump, biggest first. */
  repeat: ClassifiedHit[];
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

  const prev = basis === 'snapshot' ? new Map(previous.map((p) => [keyOf(p), p])) : new Map<string, SnapshotRow>();
  const hits: ReadVolumeHit[] = [];
  for (const c of current) {
    const before = prev.get(keyOf(c));
    // A counter below its snapshot, in blocks or in calls, was evicted and re-added: everything it holds is new.
    const whole = before === undefined || c.sharedBlksRead < before.sharedBlksRead || (before.calls !== null && c.calls < before.calls);
    const blocks = whole ? c.sharedBlksRead : c.sharedBlksRead - before.sharedBlksRead;
    if (blocks > thresholdBlocks) {
      const calls = whole ? c.calls : before.calls === null ? null : c.calls - before.calls;
      hits.push({ userid: c.userid, dbid: c.dbid, queryid: c.queryid, toplevel: c.toplevel, blocks, calls, rolname: c.rolname });
    }
  }
  hits.sort((a, b) => b.blocks - a.blocks);
  const since = basis === 'snapshot'
    ? new Date(Math.max(...previous.map((p) => p.takenAt.getTime())))
    : statsReset;
  return { basis, since, hits, examined: current.length };
}

/** Split the hits into the ones to email (new, jump) and the ones to log (repeat). Pure. */
export function classifyReadHits(result: ReadVolumeResult, reported: ReportedRow[], now: Date): ClassifiedHits {
  const windowDays = result.since ? Math.max((now.getTime() - result.since.getTime()) / 86_400_000, MIN_WINDOW_DAYS) : 1;
  const byQuery = new Map<string, { blocks: number; calls: number | null; rolnames: Set<string> }>();
  for (const h of result.hits) {
    const g = byQuery.get(h.queryid) ?? { blocks: 0, calls: 0, rolnames: new Set<string>() };
    g.blocks += h.blocks;
    g.calls = g.calls === null || h.calls === null ? null : g.calls + h.calls;
    g.rolnames.add(h.rolname ?? `role ${h.userid}`);
    byQuery.set(h.queryid, g);
  }
  const known = new Map(reported.map((r) => [r.queryid, r]));
  const out: ClassifiedHits = { alert: [], repeat: [] };
  for (const [queryid, g] of byQuery) {
    const dailyBlocks = g.blocks / windowDays;
    const base = { queryid, blocks: g.blocks, calls: g.calls, rolnames: [...g.rolnames].sort(), dailyBlocks };
    const prev = known.get(queryid);
    if (!prev) out.alert.push({ ...base, kind: 'new' });
    else if (dailyBlocks >= READ_VOLUME_JUMP_FACTOR * prev.reportedDailyBlocks) {
      out.alert.push({ ...base, kind: 'jump', previousDailyBlocks: prev.reportedDailyBlocks });
    } else out.repeat.push({ ...base, kind: 'repeat', previousDailyBlocks: prev.reportedDailyBlocks });
  }
  out.alert.sort((a, b) => b.blocks - a.blocks);
  out.repeat.sort((a, b) => b.blocks - a.blocks);
  return out;
}

/** Query text fit for an email: a password literal blanked, whitespace collapsed, cut to `max` characters. */
export function redactQueryText(text: string, max = READ_VOLUME_TEXT_CHARS): string {
  const t = text.replace(/(PASSWORD\s+)'(?:[^']|'')*'/gi, "$1'***'").replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
}

const callsText = (calls: number | null) =>
  calls === null ? 'an unknown number of calls' : `${calls.toLocaleString('en-US')} call${calls === 1 ? '' : 's'}`;

const gb = (blocks: number) => ((blocks * 8192) / 1e9).toFixed(1);

/** Job-health problems for this check (rule (l)): only new offenders and jumps, and a check that could not run. */
export function readVolumeProblems(input: {
  result?: ReadVolumeResult; classified?: ClassifiedHits; texts?: Map<string, string>; error?: string;
}): Array<{ job: string; what: string; since: Date | null }> {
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
  // Without a reported list every hit is new (the read-only script's --all view).
  const classified = input.classified ?? classifyReadHits(r, [], r.since ?? new Date());
  const window = windowText(r);
  const out = classified.alert.slice(0, READ_VOLUME_MAX_LINES).map((h) => ({
    job: READ_VOLUME_JOB,
    what:
      (h.kind === 'jump'
        ? `jumped: a query already reported went from ${gb(h.previousDailyBlocks ?? 0)} GB a day to ${gb(h.dailyBlocks)} GB a day ` +
          `(${READ_VOLUME_JUMP_FACTOR}x or more); it read ${gb(h.blocks)} GB`
        : `new: one query read ${gb(h.blocks)} GB from disk (${h.blocks.toLocaleString('en-US')} blocks of 8 kB)`) +
      ` in ${callsText(h.calls)} ${window}, as ${h.rolnames.join(', ')}: ` +
      `"${redactQueryText(input.texts?.get(h.queryid) ?? '(text not available)')}". Action: find what ran it (a migration, ` +
      'a script, a job or an app query); if it will run again, give it a filter an index LEADS and EXPLAIN it first ' +
      '(CLAUDE.md "Never aggregate the big tables")',
    since: r.since,
  }));
  const more = classified.alert.length - READ_VOLUME_MAX_LINES;
  if (more > 0) {
    out.push({
      job: READ_VOLUME_JOB,
      what: `and ${more} more new or jumped quer${more === 1 ? 'y' : 'ies'} over 1 GB ${window}; they are listed in the next ` +
        'emails (or now: npx tsx scripts/read-volume-check.ts in backend/)',
      since: r.since,
    });
  }
  return out;
}

/** The log-only lines: queries over the line that were already reported and did not jump. */
export function readVolumeLogLines(classified: ClassifiedHits, texts?: Map<string, string>): string[] {
  return classified.repeat.map((h) =>
    `read volume (already reported ${gb(h.previousDailyBlocks ?? 0)} GB a day; not emailed): ${gb(h.blocks)} GB, ` +
    `${gb(h.dailyBlocks)} GB a day, ${callsText(h.calls)}, as ${h.rolnames.join(', ')}, queryid ${h.queryid}: ` +
    `"${redactQueryText(texts?.get(h.queryid) ?? '(text not available)', 120)}"`);
}

const windowText = (r: ReadVolumeResult) =>
  r.basis === 'snapshot' ? 'since the last daily check' : 'since pg_stat_statements was last reset';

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
    userid: number; dbid: number; queryid: string; toplevel: boolean; shared_blks_read: string; calls: string | null; stats_reset: Date | null; taken_at: Date;
  }>('SELECT userid, dbid, queryid::text AS queryid, toplevel, shared_blks_read, calls, stats_reset, taken_at FROM ops.statement_read_snapshot');
  return rows.map((r) => ({
    userid: Number(r.userid), dbid: Number(r.dbid), queryid: r.queryid, toplevel: r.toplevel,
    sharedBlksRead: Number(r.shared_blks_read), calls: r.calls === null ? null : Number(r.calls),
    statsReset: r.stats_reset, takenAt: r.taken_at,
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
      `INSERT INTO ops.statement_read_snapshot (userid, dbid, queryid, toplevel, shared_blks_read, calls, stats_reset, taken_at)
       SELECT u, d, q, t, b, n, $7, $8
         FROM unnest($1::oid[], $2::oid[], $3::bigint[], $4::boolean[], $5::bigint[], $6::bigint[]) AS x(u, d, q, t, b, n)
       ON CONFLICT DO NOTHING`,
      [
        counters.map((c) => c.userid), counters.map((c) => c.dbid), counters.map((c) => c.queryid),
        counters.map((c) => c.toplevel), counters.map((c) => c.sharedBlksRead), counters.map((c) => c.calls),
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

/** The queries already emailed (CA_0710). */
export async function fetchReported(db: Queryable): Promise<ReportedRow[]> {
  const { rows } = await db.query<{ queryid: string; first_reported_at: Date; last_reported_at: Date; reported_daily_blocks: string }>(
    'SELECT queryid::text AS queryid, first_reported_at, last_reported_at, reported_daily_blocks FROM ops.statement_read_reported',
  );
  return rows.map((r) => ({
    queryid: r.queryid, firstReportedAt: r.first_reported_at, lastReportedAt: r.last_reported_at, reportedDailyBlocks: Number(r.reported_daily_blocks),
  }));
}

/**
 * Record what this run emailed (the listed new offenders and jumps: their daily read becomes the base for the next jump)
 * and when each repeat was last seen. Call only after the email went out.
 */
export async function saveReported(pool: PoolLike, emailed: ClassifiedHit[], repeats: ClassifiedHit[], texts: Map<string, string>, now: Date): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    if (emailed.length > 0) {
      await client.query(
        `INSERT INTO ops.statement_read_reported (queryid, first_reported_at, last_reported_at, reported_daily_blocks, reason, query_text)
         SELECT q, $4, $4, b, k, t FROM unnest($1::bigint[], $2::bigint[], $3::text[], $5::text[]) AS x(q, b, k, t)
         ON CONFLICT (queryid) DO UPDATE
           SET last_reported_at = EXCLUDED.last_reported_at, reported_daily_blocks = EXCLUDED.reported_daily_blocks,
               reason = EXCLUDED.reason, query_text = COALESCE(EXCLUDED.query_text, ops.statement_read_reported.query_text)`,
        [
          emailed.map((h) => h.queryid), emailed.map((h) => Math.max(1, Math.round(h.dailyBlocks))), emailed.map((h) => h.kind), now,
          emailed.map((h) => (texts.has(h.queryid) ? redactQueryText(texts.get(h.queryid) as string, 500) : null)),
        ],
      );
    }
    if (repeats.length > 0) {
      await client.query(
        `UPDATE ops.statement_read_reported r SET last_seen_at = $3, last_seen_daily_blocks = x.b
           FROM unnest($1::bigint[], $2::bigint[]) AS x(q, b) WHERE r.queryid = x.q`,
        [repeats.map((h) => h.queryid), repeats.map((h) => Math.round(h.dailyBlocks)), now],
      );
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Read counters, snapshot and the reported list; compute the growth; split it into emailed and logged; fetch the text
 * of the queries over the line. Writes nothing.
 */
export async function runReadVolumeCheck(db: Queryable, thresholdBlocks = READ_VOLUME_ALERT_BLOCKS, now = new Date()): Promise<{
  counters: ReadCounter[]; result: ReadVolumeResult; classified: ClassifiedHits; texts: Map<string, string>;
}> {
  const counters = await fetchReadCounters(db);
  const previous = await fetchSnapshot(db);
  const reported = await fetchReported(db);
  const result = readVolumeDeltas(previous, counters, thresholdBlocks);
  const classified = classifyReadHits(result, reported, now);
  const ids = [...classified.alert.slice(0, READ_VOLUME_MAX_LINES), ...classified.repeat].map((h) => h.queryid);
  const texts = await fetchQueryTexts(db, [...new Set(ids)]);
  return { counters, result, classified, texts };
}
