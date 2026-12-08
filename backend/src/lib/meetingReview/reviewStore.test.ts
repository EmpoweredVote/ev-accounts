import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../db.js', () => ({ pool: { query: vi.fn() } }));

import { pool } from '../db.js';
import { proposeChange, listPendingMerges, addPendingMerge, listReviews, setRejectedSuggestion } from './reviewStore.js';

const query = pool.query as unknown as ReturnType<typeof vi.fn>;

const row = (over: Record<string, unknown> = {}) => ({
  meeting_id: 'm1', label: 'SPEAKER_01', status: 'proposed', speaker_status: null,
  display_name: null, politician_id: null, politician_slug: null, local_slug: null,
  learn_voice: true, accepted_suggestion: false, rejected_suggestion: null, proposed_by: 'a@x.org',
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
    expect(params).toEqual(['m1', 'S', 'a', 'p1', 'jane-doe', null, false]);
  });

  it('setting localSlug nulls politician fields', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { localSlug: 'bob' }, 'a');
    const [, params] = query.mock.calls[0];
    expect(params).toEqual(['m1', 'S', 'a', null, null, 'bob', false]);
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

describe('proposeChange seed', () => {
  it('first insert writes seed values for columns the patch does not set; patch wins', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { learnVoice: true, displayName: 'New' }, 'a', {
      displayName: 'Old', politicianId: 'p1', politicianSlug: 'pol', localSlug: null, speakerStatus: null,
    });
    const [sql, params] = query.mock.calls[0];
    const insertPart = sql.split('ON CONFLICT')[0];
    expect(insertPart).toContain('politician_id');
    expect(insertPart).toContain('speaker_status');
    expect(params).toEqual(['m1', 'S', 'a', null, 'New', 'p1', 'pol', null, true]);
  });

  it('ON CONFLICT update does not touch seed-only columns', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { learnVoice: true }, 'a', { politicianId: 'p1', displayName: 'Old' });
    const updatePart = query.mock.calls[0][0].split('DO UPDATE SET')[1].split('RETURNING')[0];
    expect(updatePart).toContain('learn_voice = EXCLUDED.learn_voice');
    expect(updatePart).not.toContain('politician_id');
    expect(updatePart).not.toContain('display_name');
  });

  it('a patch identity still excludes the other identity in the seeded insert', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { localSlug: 'bob' }, 'a', { politicianId: 'p1', politicianSlug: 'pol' });
    expect(query.mock.calls[0][1]).toEqual(['m1', 'S', 'a', null, null, 'bob', false]);
  });
});

describe('proposeChange learn voice default (on-the-record#325)', () => {
  it('a new row without learnVoice in the patch stores learn_voice = false', async () => {
    query.mockResolvedValue({ rows: [row({ learn_voice: false })] });
    await proposeChange('m1', 'S', { displayName: 'Jane' }, 'a', { displayName: null, politicianId: null });
    const [sql, params] = query.mock.calls[0];
    const insertPart = sql.split('ON CONFLICT')[0];
    const cols = insertPart.slice(insertPart.indexOf('(') + 1, insertPart.indexOf(')')).split(',').map((c: string) => c.trim());
    const i = cols.indexOf('learn_voice');
    expect(i).toBeGreaterThan(-1);
    // VALUES are $1..$3 then literals for status/proposed_at/updated_at; column i past those maps to params[i - 3].
    expect(params[i - 3]).toBe(false);
  });

  it('an edit to an existing row does not reset learn_voice', async () => {
    query.mockResolvedValue({ rows: [row({ learn_voice: true, display_name: 'New' })] });
    await proposeChange('m1', 'S', { displayName: 'New' }, 'a');
    const updatePart = query.mock.calls[0][0].split('DO UPDATE SET')[1].split('RETURNING')[0];
    expect(updatePart).not.toContain('learn_voice');
  });

  it('a patch that sets learnVoice true still wins on insert', async () => {
    query.mockResolvedValue({ rows: [row()] });
    await proposeChange('m1', 'S', { learnVoice: true }, 'a');
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('learn_voice = EXCLUDED.learn_voice');
    expect(params).toEqual(['m1', 'S', 'a', true]);
  });
});

describe('setRejectedSuggestion', () => {
  it('a new row is seeded, unreviewed, learn voice off, and carries the rejected name', async () => {
    query.mockResolvedValue({ rows: [row({ status: 'unreviewed', rejected_suggestion: 'Jane', display_name: 'Cur' })] });
    const r = await setRejectedSuggestion('m1', 'S', 'Jane', { displayName: 'Cur', politicianId: null });
    const [sql, params] = query.mock.calls[0];
    const insertPart = sql.split('ON CONFLICT')[0];
    const cols = insertPart.slice(insertPart.indexOf('(') + 1, insertPart.indexOf(')')).split(',').map((c: string) => c.trim());
    expect(insertPart).toContain(`'unreviewed'`);
    expect(insertPart).not.toContain('proposed');
    // VALUES are $1,$2 then literals for status/updated_at; column i past those maps to params[i - 2].
    expect(params[cols.indexOf('rejected_suggestion') - 2]).toBe('Jane');
    expect(params[cols.indexOf('display_name') - 2]).toBe('Cur');
    expect(params[cols.indexOf('learn_voice') - 2]).toBe(false);
    expect(r).toMatchObject({ status: 'unreviewed', rejectedSuggestion: 'Jane', displayName: 'Cur' });
  });

  it('an existing row only changes rejected_suggestion: status, approval and identity stay', async () => {
    query.mockResolvedValue({ rows: [row({ status: 'approved', rejected_suggestion: null })] });
    await setRejectedSuggestion('m1', 'S', null, { displayName: 'Cur' });
    const updatePart = query.mock.calls[0][0].split('DO UPDATE')[1].split('RETURNING')[0];
    expect(updatePart.replace(/\s+/g, ' ').trim()).toBe('SET rejected_suggestion = EXCLUDED.rejected_suggestion, updated_at = now()');
    expect(query.mock.calls[0][1]).toContain(null);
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
