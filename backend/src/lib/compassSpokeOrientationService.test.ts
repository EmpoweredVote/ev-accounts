import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockQuery } = vi.hoisted(() => ({ mockQuery: vi.fn() }));
vi.mock('./db.js', () => ({ pool: { query: mockQuery } }));
vi.mock('./supabase.js', () => ({
  supabaseAnon: {},
  supabaseService: {},
  adminRpc: vi.fn(),
}));

import {
  getSpokeOrientation,
  putSpokeOrientation,
  clearSpokeOrientation,
} from './compassSpokeOrientationService.js';

beforeEach(() => mockQuery.mockReset());

const OWNER = 'owner-1';
const promoted = (...ids: string[]) => ({
  rows: ids.map(id => ({
    id, topic_key: `k-${id}`, title: 'T', short_title: 'T', question_text: 'Q?',
    version: 1, effective_revision_id: `rev-${id}`, fc_community_slug: null,
    judicial_role: null, is_live: true, office_scope: null,
  })),
});

/** The statements sent that touch the orientation table (not the promoted-topics read). */
const orientationCalls = () =>
  mockQuery.mock.calls.filter(c => (c[0] as string).includes('compass_spoke_orientation'));

describe('getSpokeOrientation', () => {
  it('scopes by owner', async () => {
    mockQuery.mockResolvedValue({ rows: [] });
    await getSpokeOrientation(OWNER);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toContain('owner_id = $1');
    expect(params[0]).toBe(OWNER);
  });

  it('maps rows to { topicId, inverted }', async () => {
    mockQuery.mockResolvedValue({
      rows: [{ topic_id: 't1', inverted: true }, { topic_id: 't2', inverted: false }],
    });
    expect(await getSpokeOrientation(OWNER)).toEqual([
      { topicId: 't1', inverted: true },
      { topicId: 't2', inverted: false },
    ]);
  });
});

describe('putSpokeOrientation', () => {
  it('upserts on the primary key and bumps updated_at', async () => {
    mockQuery.mockResolvedValueOnce(promoted('t1'));
    mockQuery.mockResolvedValueOnce({ rows: [{ topic_id: 't1', inverted: true }] });
    const out = await putSpokeOrientation(OWNER, [{ topicId: 't1', inverted: true }]);

    const [sql, params] = orientationCalls()[0];
    expect(sql).toMatch(/on conflict \(owner_id, topic_id\) do update/i);
    expect(sql).toMatch(/updated_at\s*=\s*now\(\)/i);
    expect(params).toEqual([OWNER, ['t1'], [true]]);
    expect(out).toEqual([{ topicId: 't1', inverted: true }]);
  });

  it('skips a topic the open season does not ask, and writes the valid one beside it', async () => {
    mockQuery.mockResolvedValueOnce(promoted('t1'));
    mockQuery.mockResolvedValueOnce({ rows: [{ topic_id: 't1', inverted: false }] });
    const out = await putSpokeOrientation(OWNER, [
      { topicId: 'retired', inverted: true },
      { topicId: 't1', inverted: false },
    ]);

    expect(orientationCalls()).toHaveLength(1);
    expect(orientationCalls()[0][1]).toEqual([OWNER, ['t1'], [false]]);
    expect(out).toEqual([{ topicId: 't1', inverted: false }]);
  });

  it('writes every surviving item in ONE statement', async () => {
    mockQuery.mockResolvedValueOnce(promoted('t1', 't2', 't3'));
    mockQuery.mockResolvedValueOnce({
      rows: [
        { topic_id: 't1', inverted: true },
        { topic_id: 't2', inverted: false },
        { topic_id: 't3', inverted: true },
      ],
    });
    await putSpokeOrientation(OWNER, [
      { topicId: 't1', inverted: true },
      { topicId: 't2', inverted: false },
      { topicId: 't3', inverted: true },
    ]);
    expect(orientationCalls()).toHaveLength(1);
    expect(orientationCalls()[0][1]).toEqual([OWNER, ['t1', 't2', 't3'], [true, false, true]]);
  });

  // 🔴 THE SAME TOPIC TWICE IN ONE BATCH. Postgres refuses to let ON CONFLICT DO
  // UPDATE touch one row twice in a single statement (21000, 'command cannot affect
  // row a second time'). The service collapses repeats through a Map before it builds
  // the unnest; remove that Map and every batch carrying a repeat throws on a write
  // path the client swallows, so it reaches users as 'flips stopped saving' with
  // nothing to see anywhere. Last value wins.
  it('collapses a repeated topic id into one row, last value winning', async () => {
    mockQuery.mockResolvedValueOnce(promoted('t1'));
    mockQuery.mockResolvedValueOnce({ rows: [{ topic_id: 't1', inverted: false }] });
    const out = await putSpokeOrientation(OWNER, [
      { topicId: 't1', inverted: true },
      { topicId: 't1', inverted: false },
    ]);

    expect(orientationCalls()).toHaveLength(1);
    expect(orientationCalls()[0][1]).toEqual([OWNER, ['t1'], [false]]);
    expect(out).toEqual([{ topicId: 't1', inverted: false }]);
  });

  it('writes nothing when every item is unknown', async () => {
    mockQuery.mockResolvedValueOnce(promoted('t1'));
    expect(await putSpokeOrientation(OWNER, [{ topicId: 'gone', inverted: true }])).toEqual([]);
    expect(orientationCalls()).toHaveLength(0);
  });

  it('writes nothing and returns [] for an empty item list', async () => {
    expect(await putSpokeOrientation(OWNER, [])).toEqual([]);
    expect(mockQuery).not.toHaveBeenCalled();
  });

  // The route maps this to a 503 through isNoPromotedTopicsError, and that mapping is
  // tested at the route against a MOCKED rejection — which proves nothing about whether
  // the service ever raises it. This does, against the real getPromotedTopics.
  it('propagates NoPromotedTopicsError when the open season asks nothing', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [] });

    await expect(putSpokeOrientation(OWNER, [{ topicId: 't1', inverted: true }]))
      .rejects.toMatchObject({ code: 'NO_PROMOTED_TOPICS' });
    expect(orientationCalls()).toHaveLength(0);
  });
});

describe('clearSpokeOrientation', () => {
  it('scopes by owner and returns the deleted count', async () => {
    mockQuery.mockResolvedValue({ rowCount: 4, rows: [] });
    const n = await clearSpokeOrientation(OWNER);
    const [sql, params] = mockQuery.mock.calls[0];
    expect(sql).toMatch(/delete from inform\.compass_spoke_orientation/i);
    expect(sql).toContain('owner_id = $1');
    expect(params).toEqual([OWNER]);
    expect(n).toBe(4);
  });
});
