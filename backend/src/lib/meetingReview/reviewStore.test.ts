import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../db.js', () => ({ pool: { query: vi.fn() } }));

import { pool } from '../db.js';
import { proposeChange, listPendingMerges, addPendingMerge, listReviews } from './reviewStore.js';

const query = pool.query as unknown as ReturnType<typeof vi.fn>;

const row = (over: Record<string, unknown> = {}) => ({
  meeting_id: 'm1', label: 'SPEAKER_01', status: 'proposed', speaker_status: null,
  display_name: null, politician_id: null, politician_slug: null, local_slug: null,
  learn_voice: true, accepted_suggestion: false, proposed_by: 'a@x.org',
  proposed_at: new Date('2026-01-02T03:04:05Z'), approved_by: null, approved_at: null, ...over,
});

beforeEach(() => query.mockReset());

describe('proposeChange', () => {
  it('sets status proposed and actor', async () => {
    query.mockResolvedValue({ rows: [row({ display_name: 'Jane' })] });
    const r = await proposeChange('m1', 'SPEAKER_01', { displayName: 'Jane' }, 'a@x.org');
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('ON CONFLICT (meeting_id, label) DO UPDATE');
    expect(sql).toContain(`status = 'proposed'`);
    expect(sql).toContain('proposed_by = EXCLUDED.proposed_by');
    expect(sql).toContain('approved_by = NULL');
    expect(sql).toContain('approved_at = NULL');
    expect(params.slice(0, 3)).toEqual(['m1', 'SPEAKER_01', 'a@x.org']);
    expect(params).toContain('Jane');
    expect(r).toMatchObject({ meetingId: 'm1', status: 'proposed', displayName: 'Jane', proposedAt: '2026-01-02T03:04:05.000Z' });
  });

  it('linking a politician nulls localSlug', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { politicianId: 'p1', politicianSlug: 'jane-doe' }, 'a');
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('local_slug = EXCLUDED.local_slug');
    expect(sql).toContain('politician_id = EXCLUDED.politician_id');
    expect(params).toEqual(['m1', 'S', 'a', 'p1', 'jane-doe', null]);
  });

  it('setting localSlug nulls politician fields', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { localSlug: 'bob' }, 'a');
    const [, params] = query.mock.calls[0];
    expect(params).toEqual(['m1', 'S', 'a', null, null, 'bob']);
  });

  it('leaves untouched columns out of the update', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { learnVoice: false }, 'a');
    const [sql] = query.mock.calls[0];
    expect(sql).toContain('learn_voice = EXCLUDED.learn_voice');
    expect(sql).not.toContain('display_name = EXCLUDED');
    expect(sql).not.toContain('politician_id = EXCLUDED');
  });
});

describe('pending merges', () => {
  it('listPendingMerges excludes applied', async () => {
    query.mockResolvedValue({ rows: [{ id: 'x', meeting_id: 'm1', source_label: 'A', target_label: 'B', similarity: 0.9, verdict: 'same', proposed_by: 'a', applied_at: null }] });
    const out = await listPendingMerges('m1');
    expect(query.mock.calls[0][0]).toContain('applied_at IS NULL');
    expect(out[0]).toEqual({ id: 'x', meetingId: 'm1', sourceLabel: 'A', targetLabel: 'B', similarity: 0.9, verdict: 'same', proposedBy: 'a', appliedAt: null });
  });

  it('addPendingMerge inserts and maps', async () => {
    query.mockResolvedValue({ rows: [{ id: 'x', meeting_id: 'm1', source_label: 'A', target_label: 'B', similarity: null, verdict: 'v', proposed_by: 'a', applied_at: null }] });
    const out = await addPendingMerge({ meetingId: 'm1', sourceLabel: 'A', targetLabel: 'B', similarity: null, verdict: 'v', proposedBy: 'a' });
    expect(query.mock.calls[0][1]).toEqual(['m1', 'A', 'B', null, 'v', 'a']);
    expect(out.id).toBe('x');
  });
});

describe('listReviews', () => {
  it('maps rows', async () => {
    query.mockResolvedValue({ rows: [row()] });
    const out = await listReviews('m1');
    expect(out[0].label).toBe('SPEAKER_01');
  });
});
