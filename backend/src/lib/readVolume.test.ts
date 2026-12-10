import { describe, it, expect } from 'vitest';
import {
  READ_VOLUME_ALERT_BLOCKS,
  readVolumeDeltas,
  readVolumeProblems,
  redactQueryText,
  type ReadCounter,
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
  userid: 10, dbid: 5, queryid: '111', toplevel: true, sharedBlksRead: 0, statsReset: RESET, takenAt: YESTERDAY, ...over,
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

void NOW;
