import { describe, it, expect } from 'vitest';
import {
  READ_VOLUME_ALERT_BLOCKS,
  READ_VOLUME_JUMP_FACTOR,
  classifyReadHits,
  readVolumeDeltas,
  readVolumeLogLines,
  runReadVolumeCheck,
  saveReported,
  readVolumeProblems,
  redactQueryText,
  saveSnapshot,
  type ReadCounter,
  type ReadVolumeResult,
  type ReportedRow,
  type SnapshotRow,
} from './readVolume.js';

// Big-table read guard 3 (2026-12-10). pg_stat_statements counts blocks read per query since its last reset, which is
// shared and must never be reset by us. So the daily check keeps yesterday's counters (ops.statement_read_snapshot,
// CA_0706) and reports the difference. CA_0704's temp-table build read ~5.5 GB per run (4 runs, ~22 GB).

const RESET = new Date('2026-12-08T02:38:20Z');
const YESTERDAY = new Date('2026-12-09T13:00:00Z');
const NOW = new Date('2026-12-10T13:00:00Z');
const GB = 131_072; // 8 kB blocks in 1 GiB

const counter = (over: Partial<ReadCounter>): ReadCounter => ({
  userid: 10, dbid: 5, queryid: '111', toplevel: true, sharedBlksRead: 0, calls: 1, rolname: 'postgres', statsReset: RESET, ...over,
});
const snap = (over: Partial<SnapshotRow>): SnapshotRow => ({
  userid: 10, dbid: 5, queryid: '111', toplevel: true, sharedBlksRead: 0, calls: 0, statsReset: RESET, takenAt: YESTERDAY, ...over,
});

describe('READ_VOLUME_ALERT_BLOCKS', () => {
  it('is 1 GiB of 8 kB blocks', () => expect(READ_VOLUME_ALERT_BLOCKS).toBe(131_072));
});

describe('readVolumeDeltas', () => {
  it('reports the growth since the snapshot, and only above the line', () => {
    const r = readVolumeDeltas(
      [snap({ queryid: 'a', sharedBlksRead: 10 * GB }), snap({ queryid: 'b', sharedBlksRead: 10 * GB })],
      [counter({ queryid: 'a', sharedBlksRead: 10 * GB + GB + 1 }), counter({ queryid: 'b', sharedBlksRead: 10 * GB + GB })],
      READ_VOLUME_ALERT_BLOCKS,
    );
    expect(r.basis).toBe('snapshot');
    expect(r.since).toEqual(YESTERDAY);
    expect(r.hits.map((h) => [h.queryid, h.blocks])).toEqual([['a', GB + 1]]);
  });

  it('counts a query new since the snapshot in full', () => {
    const r = readVolumeDeltas([snap({ queryid: 'a', sharedBlksRead: 5 })], [counter({ queryid: 'new', sharedBlksRead: 3 * GB })], GB);
    expect(r.hits.map((h) => [h.queryid, h.blocks])).toEqual([['new', 3 * GB]]);
  });

  it('keys on user, database, query id AND top-level, not the query id alone', () => {
    const r = readVolumeDeltas(
      [snap({ queryid: 'a', userid: 10, sharedBlksRead: 50 * GB })],
      [counter({ queryid: 'a', userid: 10, sharedBlksRead: 50 * GB }), counter({ queryid: 'a', userid: 99, sharedBlksRead: 2 * GB })],
      GB,
    );
    expect(r.hits.map((h) => [h.userid, h.blocks])).toEqual([[99, 2 * GB]]);
  });

  it('reads a counter smaller than its snapshot as evicted and re-added: its whole value is new', () => {
    const r = readVolumeDeltas([snap({ queryid: 'a', sharedBlksRead: 9 * GB })], [counter({ queryid: 'a', sharedBlksRead: 2 * GB })], GB);
    expect(r.hits[0].blocks).toBe(2 * GB);
  });

  it('after a reset of pg_stat_statements, takes the counters whole, since the reset', () => {
    const later = new Date('2026-12-10T01:00:00Z');
    const r = readVolumeDeltas(
      [snap({ queryid: 'a', sharedBlksRead: 1 * GB })],
      [counter({ queryid: 'a', sharedBlksRead: 1.5 * GB, statsReset: later })],
      GB,
    );
    expect(r.basis).toBe('stats-reset');
    expect(r.since).toEqual(later);
    expect(r.hits[0].blocks).toBe(1.5 * GB);
  });

  it('with no snapshot yet, takes the counters whole, since their reset', () => {
    const r = readVolumeDeltas([], [counter({ queryid: 'a', sharedBlksRead: 22 * GB })], GB);
    expect(r.basis).toBe('no-snapshot');
    expect(r.since).toEqual(RESET);
    expect(r.hits[0].blocks).toBe(22 * GB);
  });

  it('sorts the biggest first and examines every counter', () => {
    const r = readVolumeDeltas([], [
      counter({ queryid: 'x', sharedBlksRead: 2 * GB }), counter({ queryid: 'y', sharedBlksRead: 7 * GB }), counter({ queryid: 'z', sharedBlksRead: 1 }),
    ], GB);
    expect(r.hits.map((h) => h.queryid)).toEqual(['y', 'x']);
    expect(r.examined).toBe(3);
  });
});

// 2026-12-29: the email printed the calls since pg_stat_statements was reset as "calls since the last daily check".
describe('calls in the window', () => {
  const diff = (before: Partial<SnapshotRow>, now: Partial<ReadCounter>) =>
    readVolumeDeltas([snap(before)], [counter(now)], GB).hits[0].calls;

  it('counts the calls since the snapshot, not since the reset', () =>
    expect(diff({ sharedBlksRead: 10 * GB, calls: 9000 }, { sharedBlksRead: 12 * GB, calls: 9003 })).toBe(3));
  it('a counter evicted and re-added: all its calls are new', () =>
    expect(diff({ sharedBlksRead: 9 * GB, calls: 5 }, { sharedBlksRead: 2 * GB, calls: 8 })).toBe(8));
  it('evicted and re-added, and already past its old reads: fewer calls than saved shows it, so reads and calls are both taken whole', () => {
    const r = readVolumeDeltas([snap({ sharedBlksRead: 2 * GB, calls: 500 })], [counter({ sharedBlksRead: 5 * GB, calls: 4 })], GB);
    expect(r.hits.map((h) => [h.blocks, h.calls])).toEqual([[5 * GB, 4]]);
  });
  it('a query not in the snapshot: all its calls are new', () =>
    expect(diff({ queryid: 'other' }, { sharedBlksRead: 2 * GB, calls: 8 })).toBe(8));
  it('a snapshot saved before calls were kept: not known, never the running total', () => {
    const r = readVolumeDeltas([snap({ sharedBlksRead: GB, calls: null })], [counter({ sharedBlksRead: 3 * GB, calls: 9000 })], GB);
    expect(r.hits[0].calls).toBeNull();
    const what = readVolumeProblems({ result: r })[0].what;
    expect(what).toMatch(/in an unknown number of calls since the last daily check/);
    expect(what).not.toMatch(/9000|9,000/);
  });
  it('one role not known makes the sum over roles not known', () => {
    const hit = { userid: 10, dbid: 5, queryid: 'a', toplevel: true, blocks: 2 * GB, rolname: 'ev_api' };
    const c = classifyReadHits({ basis: 'snapshot', since: YESTERDAY, examined: 9, hits: [{ ...hit, calls: null }, { ...hit, userid: 11, calls: 4 }] }, [], NOW);
    expect(c.alert[0].calls).toBeNull();
  });
  it('saves the calls beside the blocks for tomorrow', async () => {
    const sent: Array<[string, unknown[] | undefined]> = [];
    const client = { query: async <T,>(sql: string, v?: unknown[]): Promise<{ rows: T[] }> => { sent.push([sql, v]); return { rows: [] }; }, release: () => {} };
    await saveSnapshot({ query: client.query, connect: async () => client }, [counter({ sharedBlksRead: 7, calls: 42 })], NOW);
    const insert = sent.find(([q]) => q.includes('INSERT'))!;
    expect(insert[0]).toMatch(/shared_blks_read, calls, stats_reset/);
    expect(insert[1]!.slice(4, 6)).toEqual([[7], [42]]);
  });
});

describe('redactQueryText', () => {
  it('blanks a password literal and collapses whitespace', () => {
    expect(redactQueryText("ALTER ROLE ev_api   WITH\n PASSWORD 'hunter2'", 300)).toBe("ALTER ROLE ev_api WITH PASSWORD '***'");
  });
  it('cuts long text with an ellipsis', () => {
    expect(redactQueryText('x'.repeat(500), 100)).toHaveLength(101);
  });
});

describe('readVolumeProblems', () => {
  const hit = { userid: 10, dbid: 5, queryid: 'a', toplevel: true, blocks: Math.round(5.5 * GB), calls: 1, rolname: 'postgres' };

  it('one line per query over the line, with its size, role, text and the action', () => {
    const p = readVolumeProblems({
      result: { basis: 'snapshot', since: YESTERDAY, hits: [hit], examined: 2000 },
      texts: new Map([['a', 'CREATE TEMP TABLE ca0704_rows ON COMMIT DROP AS SELECT v.id FROM essentials.legislative_votes v WHERE …']]),
    });
    expect(p).toHaveLength(1);
    expect(p[0].since).toEqual(YESTERDAY);
    expect(p[0].what).toMatch(/5\.9 GB/);
    expect(p[0].what).toMatch(/postgres/);
    expect(p[0].what).toMatch(/ca0704_rows/);
    expect(p[0].what).toMatch(/Action:/);
  });

  it('nothing over the line: no problem (the email stays silent)', () => {
    expect(readVolumeProblems({ result: { basis: 'snapshot', since: YESTERDAY, hits: [], examined: 2000 }, texts: new Map() })).toEqual([]);
  });

  it('a check that could not run is a problem, never a silent pass', () => {
    const p = readVolumeProblems({ error: 'function ops.statement_read_counters() does not exist' });
    expect(p).toHaveLength(1);
    expect(p[0].what).toMatch(/could not run.*does not exist/);
  });

  it('a check that examined no counters at all is a problem too (pg_stat_statements off or unreadable)', () => {
    const p = readVolumeProblems({ result: { basis: 'snapshot', since: YESTERDAY, hits: [], examined: 0 }, texts: new Map() });
    expect(p).toHaveLength(1);
    expect(p[0].what).toMatch(/0 counters/);
  });

  it('lists at most 10 queries and says how many more there are', () => {
    const hits = Array.from({ length: 13 }, (_, i) => ({ ...hit, queryid: String(i) }));
    const p = readVolumeProblems({ result: { basis: 'snapshot', since: YESTERDAY, hits, examined: 2000 }, texts: new Map() });
    expect(p).toHaveLength(11);
    expect(p[10].what).toMatch(/3 more/);
  });

  it('says when the window is "since the counters were reset" rather than since yesterday', () => {
    const p = readVolumeProblems({ result: { basis: 'no-snapshot', since: RESET, hits: [hit], examined: 5 }, texts: new Map() });
    expect(p[0].what).toMatch(/since pg_stat_statements was last reset/);
  });
});

// Chris, 2026-12-10: email only NEW offenders. A query (queryid) is emailed the first time it reads more than 1 GiB in a
// window, and again only when its daily read reaches READ_VOLUME_JUMP_FACTOR (3x) the daily read it was last emailed at.
// Everything else over the line goes to the job log. The reported list is ops.statement_read_reported (CA_0710).
describe('classifyReadHits', () => {
  const hitOf = (queryid: string, blocks: number, over: Partial<ReadVolumeResult['hits'][number]> = {}) =>
    ({ userid: 10, dbid: 5, queryid, toplevel: true, blocks, calls: 100, rolname: 'ev_api', ...over });
  const result = (hits: ReadVolumeResult['hits'], since: Date | null = YESTERDAY): ReadVolumeResult =>
    ({ basis: 'snapshot', since, hits, examined: 3000 });
  const reported = (queryid: string, dailyBlocks: number): ReportedRow =>
    ({ queryid, firstReportedAt: YESTERDAY, lastReportedAt: YESTERDAY, reportedDailyBlocks: dailyBlocks });

  it('is a factor of 3', () => expect(READ_VOLUME_JUMP_FACTOR).toBe(3));

  it('a query never reported is new and emailed', () => {
    const c = classifyReadHits(result([hitOf('a', 2 * GB)]), [], NOW);
    expect(c.alert.map((h) => [h.queryid, h.kind])).toEqual([['a', 'new']]);
    expect(c.repeat).toEqual([]);
  });

  it('a query already reported, reading about the same, goes to the log only', () => {
    const c = classifyReadHits(result([hitOf('a', 2 * GB)]), [reported('a', 2 * GB)], NOW);
    expect(c.alert).toEqual([]);
    expect(c.repeat.map((h) => [h.queryid, h.kind])).toEqual([['a', 'repeat']]);
  });

  it('a query already reported that now reads 3x its reported daily read or more is a jump and emailed', () => {
    const c = classifyReadHits(result([hitOf('a', 6 * GB), hitOf('b', 6 * GB - 1)]), [reported('a', 2 * GB), reported('b', 2 * GB)], NOW);
    expect(c.alert.map((h) => [h.queryid, h.kind, h.previousDailyBlocks])).toEqual([['a', 'jump', 2 * GB]]);
    expect(c.repeat.map((h) => h.queryid)).toEqual(['b']);
  });

  it('measures a daily read: a window of several days is divided by its length', () => {
    // 2026-12-08T02:38 to 2026-12-10T13:00 is ~2.43 days; 24.3 GB in it is ~10 GB a day, not 24.3.
    const c = classifyReadHits({ basis: 'no-snapshot', since: RESET, hits: [hitOf('a', Math.round(24.3 * GB))], examined: 5 }, [reported('a', 4 * GB)], NOW);
    expect(c.repeat[0].dailyBlocks / GB).toBeCloseTo(10, 0);
    expect(c.repeat.map((h) => h.kind)).toEqual(['repeat']);
  });

  it('keys on the query id alone: the same query under two roles is one offender, its reads summed', () => {
    const c = classifyReadHits(result([hitOf('a', 2 * GB, { userid: 10 }), hitOf('a', 3 * GB, { userid: 99, rolname: 'postgres' })]), [], NOW);
    expect(c.alert).toHaveLength(1);
    expect(c.alert[0].blocks).toBe(5 * GB);
    expect(c.alert[0].rolnames).toEqual(['ev_api', 'postgres']);
  });

  it('sorts each list biggest first', () => {
    const c = classifyReadHits(result([hitOf('s', 2 * GB), hitOf('b', 9 * GB)]), [], NOW);
    expect(c.alert.map((h) => h.queryid)).toEqual(['b', 's']);
  });
});

describe('readVolumeProblems with the reported list (email only new offenders)', () => {
  const NEW = { queryid: 'n', blocks: 2 * GB, calls: 7, rolnames: ['ev_api'], dailyBlocks: 2 * GB, kind: 'new' as const };
  const JUMP = { queryid: 'j', blocks: 9 * GB, calls: 7, rolnames: ['ev_api'], dailyBlocks: 9 * GB, kind: 'jump' as const, previousDailyBlocks: 2 * GB };
  const REPEAT = { queryid: 'r', blocks: 70 * GB, calls: 2280, rolnames: ['ev_api'], dailyBlocks: 70 * GB, kind: 'repeat' as const };
  const res: ReadVolumeResult = { basis: 'snapshot', since: YESTERDAY, hits: [], examined: 3000 };

  it('emails a new offender and says it is new', () => {
    const p = readVolumeProblems({ result: res, classified: { alert: [NEW], repeat: [REPEAT] }, texts: new Map() });
    expect(p).toHaveLength(1);
    expect(p[0].what).toMatch(/^new: /);
  });

  it('emails a jump with the old and new daily read', () => {
    const p = readVolumeProblems({ result: res, classified: { alert: [JUMP], repeat: [] }, texts: new Map() });
    expect(p).toHaveLength(1);
    expect(p[0].what).toMatch(/jumped.*2\.1 GB a day.*9\.7 GB a day/);
  });

  it('repeats alone: no email', () => {
    expect(readVolumeProblems({ result: res, classified: { alert: [], repeat: [REPEAT] }, texts: new Map() })).toEqual([]);
  });

  it('repeats go to the log, one line each, with the text', () => {
    const lines = readVolumeLogLines({ alert: [], repeat: [REPEAT] }, new Map([['r', 'SELECT 1 FROM essentials.geofence_boundaries']]));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/already reported/);
    expect(lines[0]).toMatch(/geofence_boundaries/);
  });

  it('a check that could not run is still emailed', () => {
    expect(readVolumeProblems({ error: 'relation "ops.statement_read_reported" does not exist' })[0].what).toMatch(/could not run/);
  });
});

describe('runReadVolumeCheck and saveReported (database edges)', () => {
  const fakeDb = (reportedRows: unknown[] | Error) => ({
    query: async <T,>(sql: string): Promise<{ rows: T[] }> => ({ rows: (await answer(sql, reportedRows)) as T[] }),
  });
  const answer = async (sql: string, reportedRows: unknown[] | Error): Promise<unknown[]> => {
    const r = await (async () => {
      if (sql.includes('statement_read_counters')) {
        return { rows: [{ userid: 10, dbid: 5, queryid: 'a', toplevel: true, shared_blks_read: String(3 * GB), calls: '5', rolname: 'ev_api', stats_reset: RESET }] };
      }
      if (sql.includes('statement_read_snapshot')) return { rows: [] };
      if (sql.includes('statement_read_reported')) {
        if (reportedRows instanceof Error) throw reportedRows;
        return { rows: reportedRows };
      }
      if (sql.includes('statement_query_text')) return { rows: [{ queryid: 'a', query: 'SELECT 1' }] };
      throw new Error(`unexpected ${sql}`);
    })();
    return r.rows;
  };

  it('reads the reported list: a reported query is a repeat', async () => {
    const r = await runReadVolumeCheck(fakeDb([{ queryid: 'a', first_reported_at: YESTERDAY, last_reported_at: YESTERDAY, reported_daily_blocks: String(2 * GB) }]), GB, NOW);
    expect(r.classified.alert).toEqual([]);
    expect(r.classified.repeat.map((h) => h.queryid)).toEqual(['a']);
    expect(r.texts.get('a')).toBe('SELECT 1');
  });

  it('a reported list it cannot read fails the check (which is then emailed), never treats everything as known', async () => {
    await expect(runReadVolumeCheck(fakeDb(new Error('relation "ops.statement_read_reported" does not exist')), GB, NOW)).rejects.toThrow(/does not exist/);
  });

  it('saveReported writes the emailed rows with their daily read and kind, and the repeats\' sighting, in one transaction', async () => {
    const calls: Array<[string, unknown[] | undefined]> = [];
    const client = { query: async <T,>(sql: string, v?: unknown[]): Promise<{ rows: T[] }> => { calls.push([sql.trim().split(/\s+/)[0], v]); return { rows: [] }; }, release: () => {} };
    const pool = { query: client.query, connect: async () => client };
    const emailed = [{ queryid: 'n', blocks: 2 * GB, calls: 1, rolnames: ['ev_api'], dailyBlocks: 2 * GB + 0.4, kind: 'new' as const }];
    const repeats = [{ queryid: 'r', blocks: GB * 70, calls: 1, rolnames: ['ev_api'], dailyBlocks: 70 * GB, kind: 'repeat' as const, previousDailyBlocks: 60 * GB }];
    await saveReported(pool, emailed, repeats, new Map([['n', "ALTER ROLE x PASSWORD 'p'"]]), NOW);
    expect(calls.map((c) => c[0])).toEqual(['BEGIN', 'INSERT', 'UPDATE', 'COMMIT']);
    expect(calls[1][1]).toEqual([['n'], [2 * GB], ['new'], NOW, ["ALTER ROLE x PASSWORD '***'"]]);
    expect(calls[2][1]).toEqual([['r'], [70 * GB], NOW]);
  });
});

void NOW;
