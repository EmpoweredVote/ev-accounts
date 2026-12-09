import { describe, it, expect, vi, beforeEach } from 'vitest';

const sync = vi.fn();
vi.mock('./memberIdSync.js', () => ({ syncMemberIds: (...a: unknown[]) => sync(...a) }));
const skipped = vi.fn();
vi.mock('./billHistory/skippedVotesCheck.js', () => ({ measureSkippedVotes: (...a: unknown[]) => skipped(...a) }));

import { formatMemberIdHealth, measureMemberIdHealth, runMemberIdsJob, UNSTABLE_ID_TYPE } from './memberIdHealth.js';

/** A pool that answers every health query with `answer(sql)` and records the run-log insert. */
function fakePool(answer: (sql: string) => { rows: unknown[] } | Error = () => ({ rows: [] })) {
  const inserts: { ok: boolean; metrics: Record<string, unknown> }[] = [];
  const pool = {
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('INSERT INTO ops.job_run_log')) {
        inserts.push({ ok: params![0] as boolean, metrics: JSON.parse(params![1] as string) });
        return { rows: [] };
      }
      const a = answer(sql);
      if (a instanceof Error) throw a;
      return a;
    }),
  };
  return { pool, inserts };
}

const syncResult = (over = {}) => ({ fresh: [{}, {}], confirmed: 1, conflicts: ['x'], blind: [], written: true, ...over });

describe('runMemberIdsJob', () => {
  beforeEach(() => {
    sync.mockReset();
    skipped.mockReset();
    skipped.mockResolvedValue({ count: 0, examples: [], loaded: 3, waiting: 900, pending: [] });
  });

  it('logs one ok row with the sync numbers and the health counts', async () => {
    sync.mockResolvedValue(syncResult());
    const { pool, inserts } = fakePool((sql) =>
      sql.includes("match_method = 'name'") ? { rows: [{ id_type: 'legiscan', n: 247 }] } : { rows: [] });
    await runMemberIdsJob(pool as never);
    expect(inserts).toHaveLength(1);
    expect(inserts[0].ok).toBe(true);
    expect(inserts[0].metrics).toMatchObject({ new_rows: 2, confirmed: 1, conflicts: 1, blind: [], health_error: null });
    expect((inserts[0].metrics.health as { counts: Record<string, number> }).counts).toEqual({
      ids_on_two_people: 0, people_two_ids_one_type: 0, state_legislators_no_openstates: 0, congress_no_bioguide: 0,
      'name_rows:legiscan': 247, skipped_votes_not_loaded: 0,
    });
  });

  it('adds the skipped-votes check (auto-fill on add) to the health counts, with who', async () => {
    sync.mockResolvedValue(syncResult());
    skipped.mockResolvedValue({ count: 1, examples: ['Dan Stacy (MO 2018 legiscan-supplement, 40 votes; legiscan:2)'], loaded: 0, waiting: 5, pending: [] });
    const { pool, inserts } = fakePool();
    await runMemberIdsJob(pool as never);
    const h = inserts[0].metrics.health as { counts: Record<string, number>; examples: Record<string, string[]> };
    expect(h.counts.skipped_votes_not_loaded).toBe(1);
    expect(h.examples.skipped_votes_not_loaded).toEqual(['Dan Stacy (MO 2018 legiscan-supplement, 40 votes; legiscan:2)']);
    expect(inserts[0].ok).toBe(true);
  });

  it('a skipped-votes check that could not run is a failed health check, never a silent pass', async () => {
    sync.mockResolvedValue(syncResult());
    skipped.mockRejectedValue(new Error('list unreadable'));
    const { pool, inserts } = fakePool();
    await expect(runMemberIdsJob(pool as never)).rejects.toThrow('list unreadable');
    expect(inserts[0]).toMatchObject({ ok: false, metrics: { health_error: expect.stringContaining('list unreadable') } });
  });

  it('logs the row BEFORE throwing when an Open States file could not be read', async () => {
    sync.mockResolvedValue(syncResult({ blind: ['nh'] }));
    const { pool, inserts } = fakePool();
    await expect(runMemberIdsJob(pool as never)).rejects.toThrow('no Open States file read for nh');
    expect(inserts).toHaveLength(1);
    expect(inserts[0].ok).toBe(false);
    expect(inserts[0].metrics.blind).toEqual(['nh']);
  });

  it('logs the row with the error, then throws, when the health check fails', async () => {
    sync.mockResolvedValue(syncResult());
    const { pool, inserts } = fakePool(() => new Error('boom'));
    await expect(runMemberIdsJob(pool as never)).rejects.toThrow('health check failed: boom');
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ ok: false, metrics: { health: null, health_error: 'boom' } });
  });
});

describe('measureMemberIdHealth', () => {
  it('has no bioguide column check: the column is gone (CA_0550)', async () => {
    const seen: string[] = [];
    const { pool } = fakePool((sql) => { seen.push(sql); return sql.includes('information_schema') ? { rows: [{}] } : { rows: [] }; });
    const h = await measureMemberIdHealth(pool as never);
    expect(h.counts).not.toHaveProperty('bioguide_column_differs');
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.filter((q) => q.includes('bioguide_id'))).toEqual([]);
  });

  it('refuses a table name that is not a plain identifier', async () => {
    const { pool } = fakePool();
    await expect(measureMemberIdHealth(pool as never, { map: 'x; drop table y' })).rejects.toThrow('not a table name');
  });

  it('keeps at most 10 examples and says when there are more', async () => {
    const labels = Array.from({ length: 12 }, (_, i) => ({ label: `p${i}` }));
    const { pool } = fakePool((sql) => (sql.includes('HAVING count(DISTINCT politician_id) > 1') ? { rows: labels } : { rows: [] }));
    const h = await measureMemberIdHealth(pool as never);
    expect(h.counts.ids_on_two_people).toBe(12);
    expect(h.examples.ids_on_two_people).toHaveLength(10);
    expect(formatMemberIdHealth(h).find((l) => l.startsWith('ids_on_two_people'))).toMatch(/= 12: p0; .*p9; …$/);
  });

  it('exempts exactly the states that reissue member ids', () => {
    const re = new RegExp(UNSTABLE_ID_TYPE);
    for (const t of ['az-member', 'sd-member', 'wi-member', 'va-member', 'ks-member', 'ma-member', 'md-member']) expect(re.test(t)).toBe(true);
    for (const t of ['legiscan', 'openstates', 'bioguide', 'ga-member', 'id-member', 'pa-member', 'sc-member', 'mn-lrl']) expect(re.test(t)).toBe(false);
  });
});
