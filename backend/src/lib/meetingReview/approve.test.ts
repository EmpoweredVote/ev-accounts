import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockConnect, mockApplyMerge } = vi.hoisted(() => ({ mockConnect: vi.fn(), mockApplyMerge: vi.fn() }));
vi.mock('../db.js', () => ({ pool: { connect: mockConnect } }));
vi.mock('./merge.js', () => ({ applyMerge: mockApplyMerge }));

import { approveMeeting } from './approve.js';

const MID = '11111111-1111-1111-1111-111111111111';
const POL = '22222222-2222-2222-2222-222222222222';

interface Spk { id: string; label: string; display_name: string | null; politician_id: string | null; politician_slug: string | null; local_slug: string | null; id_method: string | null; confidence: number | null }
interface Rev { label: string; status: string; speaker_status: string | null; display_name: string | null; politician_id: string | null; politician_slug: string | null; local_slug: string | null }

let speakers: Spk[];
let reviews: Rev[];
let merges: Array<{ id: string; source_label: string; target_label: string; applied_at: string | null }>;
let meta: Record<string, unknown>;
let status: string;
let segmentWrites: unknown[][];
let calls: string[];
let politicianSlugs: Record<string, string>;
let localPeople: Record<string, { name: string; role: string | null }>;

const spk = (label: string, o: Partial<Spk> = {}): Spk => ({
  id: `id-${label}`, label, display_name: null, politician_id: null, politician_slug: null, local_slug: null,
  id_method: null, confidence: null, ...o,
});
const rev = (label: string, o: Partial<Rev> = {}): Rev => ({
  label, status: 'proposed', speaker_status: null, display_name: null, politician_id: null, politician_slug: null,
  local_slug: null, ...o,
});

// Snapshot/restore stands in for BEGIN/ROLLBACK so "nothing written" is observable.
let snapshot: string | null = null;
const clone = () => JSON.stringify({ speakers, reviews, merges, status, segmentWrites });
const restore = (s: string) => ({ speakers, reviews, merges, status, segmentWrites } = JSON.parse(s));

const client = {
  release: vi.fn(),
  query: async (sql: string, p: unknown[] = []) => {
    const q = sql.replace(/\s+/g, ' ').trim();
    calls.push(q.split(' ')[0] + (q.startsWith('UPDATE') || q.startsWith('SELECT') ? ' ' + (q.match(/(?:UPDATE|FROM) (\S+)/)?.[1] ?? '') : ''));
    if (q === 'BEGIN') { snapshot = clone(); return { rows: [] }; }
    if (q === 'ROLLBACK') { if (snapshot) restore(snapshot); return { rows: [] }; }
    if (q === 'COMMIT') return { rows: [] };
    if (/FROM meetings\.meetings/.test(q) && q.startsWith('SELECT')) return { rows: [{ status, processing_metadata: meta }] };
    if (/FROM meetings\.pending_merges/.test(q) && q.startsWith('SELECT')) {
      return { rows: merges.filter((m) => !m.applied_at).map((m) => ({ ...m })) };
    }
    if (/UPDATE meetings\.pending_merges/.test(q)) {
      const m = merges.find((x) => x.id === p[0]); if (m) m.applied_at = 'now'; return { rows: [] };
    }
    if (/DELETE FROM meetings\.pending_merges/.test(q)) {
      merges = merges.filter((x) => x.id !== p[0]); return { rows: [] };
    }
    if (/FROM meetings\.speakers s/.test(q) && /NOT EXISTS/.test(q)) {
      const approved = new Set(reviews.filter((r) => r.status === 'approved').map((r) => r.label));
      return { rows: speakers.filter((s) => !approved.has(s.label)).map((s) => ({ label: s.label })).sort((a, b) => a.label.localeCompare(b.label)) };
    }
    if (/FROM meetings\.speaker_reviews/.test(q) && /speaker_status IS NOT NULL/.test(q)) {
      return { rows: reviews.filter((r) => r.speaker_status).map((r) => ({ label: r.label })) };
    }
    if (/FROM meetings\.speaker_reviews/.test(q) && q.startsWith('SELECT')) {
      return { rows: reviews.filter((r) => r.status === 'proposed') };
    }
    if (/UPDATE meetings\.speaker_reviews/.test(q)) {
      const r = reviews.find((x) => x.label === p[p.length - 1]);
      if (r) {
        r.status = 'approved';
        [, r.display_name, r.politician_id, r.politician_slug, r.local_slug] = p as Array<string | null>;
      }
      return { rows: [] };
    }
    if (/INSERT INTO meetings\.local_people/.test(q)) {
      const [slug, name] = p as string[];
      if (!/ON CONFLICT \(slug\) DO UPDATE SET name = COALESCE\(meetings\.local_people\.name, EXCLUDED\.name\)$/.test(q)) {
        throw new Error('unexpected local_people upsert: ' + q);
      }
      localPeople[slug] = localPeople[slug] ? { ...localPeople[slug], name: localPeople[slug].name ?? name } : { name, role: null };
      return { rows: [] };
    }
    if (/FROM essentials\.politicians/.test(q)) {
      const slug = politicianSlugs[p[0] as string]; return { rows: slug ? [{ slug }] : [] };
    }
    if (/FROM meetings\.speakers/.test(q) && /ANY\(\$2\)/.test(q)) return { rows: speakers.filter((s) => (p[1] as string[]).includes(s.label)) };
    if (/FROM meetings\.speakers/.test(q) && /label = \$2/.test(q)) return { rows: speakers.filter((s) => s.label === p[1]) };
    if (/FROM meetings\.speakers/.test(q)) return { rows: speakers.map((s) => ({ ...s })) };
    if (/UPDATE meetings\.speakers/.test(q)) {
      const s = speakers.find((x) => x.id === p[p.length - 1])!;
      [s.display_name, s.politician_id, s.politician_slug, s.local_slug] = p as string[];
      s.id_method = 'human_review'; s.confidence = 1.0; return { rows: [] };
    }
    if (/UPDATE meetings\.segments/.test(q)) { segmentWrites.push(p); return { rows: [] }; }
    if (/UPDATE meetings\.meetings/.test(q)) { status = 'published'; return { rows: [] }; }
    return { rows: [] };
  },
};

beforeEach(() => {
  vi.resetAllMocks();
  speakers = [spk('A', { display_name: 'Old A' }), spk('B')];
  reviews = [];
  merges = [];
  meta = { gate_verdict: 'pass' };
  status = 'draft';
  segmentWrites = [];
  calls = [];
  politicianSlugs = {};
  localPeople = {};
  snapshot = null;
  mockConnect.mockResolvedValue(client);
  mockApplyMerge.mockResolvedValue({ movedSegments: 1 });
});

const opts = { publish: false, forceGate: false, actor: 'admin-1' };

describe('approveMeeting', () => {
  it('writes proposed identities to speakers and segments', async () => {
    reviews = [rev('A', { display_name: 'Jane Doe', politician_id: POL, politician_slug: 'jane-doe' })];
    const r = await approveMeeting(MID, opts);
    expect(r).toMatchObject({ ok: true, approvedLabels: ['A'], mergesApplied: 0, status: 'draft' });
    expect(speakers[0]).toMatchObject({ display_name: 'Jane Doe', politician_id: POL, politician_slug: 'jane-doe', id_method: 'human_review', confidence: 1 });
    expect(segmentWrites).toEqual([['Jane Doe', 'jane-doe', MID, 'id-A']]);
    expect(reviews[0].status).toBe('approved');
    expect(calls).toContain('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('fills politician_slug from essentials.politicians when only the id is set', async () => {
    politicianSlugs[POL] = 'jane-from-db';
    reviews = [rev('A', { display_name: 'Jane Doe', politician_id: POL })];
    await approveMeeting(MID, opts);
    expect(speakers[0].politician_slug).toBe('jane-from-db');
  });

  it('writes the filled politician_slug back to the review row', async () => {
    politicianSlugs[POL] = 'jane-from-db';
    reviews = [rev('A', { display_name: 'Jane Doe', politician_id: POL })];
    await approveMeeting(MID, opts);
    expect(reviews[0]).toMatchObject({ status: 'approved', politician_id: POL, politician_slug: 'jane-from-db' });
  });

  it('creates a missing local_people row for a proposed local_slug (no role)', async () => {
    reviews = [rev('A', { display_name: 'Pat Smith', local_slug: 'pat-smith' })];
    const r = await approveMeeting(MID, opts);
    expect(r).toMatchObject({ ok: true, approvedLabels: ['A'] });
    expect(localPeople['pat-smith']).toEqual({ name: 'Pat Smith', role: null });
    expect(speakers[0].local_slug).toBe('pat-smith');
  });

  it('keeps an existing local_people name and role', async () => {
    localPeople['pat-smith'] = { name: 'Patricia Smith', role: 'candidate' };
    reviews = [rev('A', { display_name: 'Pat Smith', local_slug: 'pat-smith' })];
    await approveMeeting(MID, opts);
    expect(localPeople['pat-smith']).toEqual({ name: 'Patricia Smith', role: 'candidate' });
  });

  it('a marked speaker loses every identity link, on the speaker and the review row', async () => {
    reviews = [rev('A', { speaker_status: 'unidentified', display_name: 'Jane', politician_id: POL, politician_slug: 'jane', local_slug: 'jane-l' })];
    await approveMeeting(MID, opts);
    // The public page shows the placeholder; NULL made it fall back to the raw label (SPEAKER_34
    // on 2026-12-03-house-floor). The review row keeps no identity at all.
    expect(speakers[0]).toMatchObject({ display_name: 'Unidentified Speaker', politician_id: null, politician_slug: null, local_slug: null });
    expect(reviews[0]).toMatchObject({ display_name: null, politician_id: null, politician_slug: null, local_slug: null });
    expect(segmentWrites).toEqual([['Unidentified Speaker', null, MID, 'id-A']]);
    expect(localPeople).toEqual({});
  });

  it('non_speaker and unidentified get the Mac placeholder names (review.py), not the typed name', async () => {
    reviews = [rev('A', { display_name: 'Ignored', speaker_status: 'non_speaker' }), rev('B', { display_name: 'X', speaker_status: 'unidentified' })];
    await approveMeeting(MID, opts);
    expect(speakers.map((s) => s.display_name)).toEqual(['Non-speaker', 'Unidentified Speaker']);
    expect(reviews.map((r) => r.display_name)).toEqual([null, null]);
    expect(speakers).toHaveLength(2);
  });

  it('leaves already-approved reviews untouched', async () => {
    reviews = [rev('A', { status: 'approved', display_name: 'Done' })];
    const r = await approveMeeting(MID, opts);
    expect(r).toMatchObject({ ok: true, approvedLabels: [] });
    expect(speakers[0].display_name).toBe('Old A');
  });

  it('applies pending merges first, in order, and skips merges whose source is gone', async () => {
    merges = [
      { id: 'm1', source_label: 'B', target_label: 'A', applied_at: null },
      { id: 'm2', source_label: 'GONE', target_label: 'A', applied_at: null },
    ];
    reviews = [rev('A', { display_name: 'Jane Doe' })];
    const order: string[] = [];
    mockApplyMerge.mockImplementation(async () => { order.push('merge'); return { movedSegments: 2 }; });
    const r = await approveMeeting(MID, opts);
    expect(mockApplyMerge).toHaveBeenCalledTimes(1);
    expect(mockApplyMerge).toHaveBeenCalledWith(client, MID, 'B', 'A');
    expect(r).toMatchObject({ ok: true, mergesApplied: 1, skippedMerges: ['GONE'] });
    // A skipped merge is deleted, not marked applied: applied rows are replayed by a Mac re-publish.
    expect(merges.find((m) => m.id === 'm2')).toBeUndefined();
    // merges run before any review write
    const firstMerge = calls.findIndex((c) => c === 'SELECT meetings.pending_merges');
    const firstWrite = calls.findIndex((c) => c === 'UPDATE meetings.speakers');
    expect(firstMerge).toBeGreaterThan(-1);
    expect(firstWrite).toBeGreaterThan(firstMerge);
  });

  it('chain: B->C then A->B resolves A into C, both applied, approval succeeds', async () => {
    speakers = [spk('A'), spk('B'), spk('C')];
    merges = [
      { id: 'm1', source_label: 'B', target_label: 'C', applied_at: null },
      { id: 'm2', source_label: 'A', target_label: 'B', applied_at: null },
    ];
    mockApplyMerge.mockImplementation(async (_c: unknown, _m: string, src: string) => {
      speakers = speakers.filter((s) => s.label !== src);
      return { movedSegments: 1 };
    });
    const r = await approveMeeting(MID, opts);
    expect(mockApplyMerge.mock.calls.map((c) => [c[2], c[3]])).toEqual([['B', 'C'], ['A', 'C']]);
    expect(r).toMatchObject({ ok: true, mergesApplied: 2, skippedMerges: [] });
    // Every applied row is marked by id, including A->B that ran as A->C, so a re-publish replays it.
    expect(merges.map((m) => [m.id, m.applied_at])).toEqual([['m1', 'now'], ['m2', 'now']]);
  });

  it('opposite pair: A->B applied, B->A skipped and removed, approval succeeds', async () => {
    speakers = [spk('A'), spk('B')];
    merges = [
      { id: 'm1', source_label: 'A', target_label: 'B', applied_at: null },
      { id: 'm2', source_label: 'B', target_label: 'A', applied_at: null },
    ];
    mockApplyMerge.mockImplementation(async (_c: unknown, _m: string, src: string) => {
      speakers = speakers.filter((s) => s.label !== src);
      return { movedSegments: 1 };
    });
    const r = await approveMeeting(MID, opts);
    expect(mockApplyMerge).toHaveBeenCalledTimes(1);
    expect(r).toMatchObject({ ok: true, mergesApplied: 1, skippedMerges: ['B'] });
    expect(merges.map((m) => m.id)).toEqual(['m1']);
  });

  it('a merge whose target is missing is skipped, not fatal', async () => {
    merges = [{ id: 'm1', source_label: 'A', target_label: 'ZZ', applied_at: null }];
    const r = await approveMeeting(MID, opts);
    expect(mockApplyMerge).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: true, skippedMerges: ['A'] });
  });

  it('placeholder names and reviewed non-speakers are not duplicates', async () => {
    speakers = [spk('A', { display_name: 'Unidentified Speaker' }), spk('B', { display_name: 'unidentified speaker' }),
      spk('C', { display_name: 'Non-speaker' }), spk('D', { display_name: 'Non-speaker' }),
      spk('E', { display_name: 'Chair' }), spk('F', { display_name: 'Chair' })];
    reviews = [rev('E', { status: 'approved', speaker_status: 'non_speaker' }), rev('F', { status: 'approved', speaker_status: 'unidentified' })];
    expect((await approveMeeting(MID, opts)).ok).toBe(true);
  });

  it('reports proposed reviews whose speaker is missing as unappliedLabels', async () => {
    reviews = [rev('A', { display_name: 'Jane Doe' }), rev('GHOST', { display_name: 'Nobody' })];
    const r = await approveMeeting(MID, opts);
    expect(r).toMatchObject({ ok: true, approvedLabels: ['A'], unappliedLabels: ['GHOST'] });
    expect(reviews.find((x) => x.label === 'GHOST')!.status).toBe('proposed');
  });

  it('duplicate non-CREC names -> DUPLICATE_NAMES and nothing written', async () => {
    reviews = [rev('A', { display_name: 'Jane Doe' }), rev('B', { display_name: '  jane doe ' })];
    const r = await approveMeeting(MID, { ...opts, publish: true });
    expect(r).toEqual({ ok: false, code: 'DUPLICATE_NAMES', groups: { 'jane doe': ['A', 'B'] } });
    expect(calls).toContain('ROLLBACK');
    expect(calls).not.toContain('COMMIT');
    expect(speakers[0].display_name).toBe('Old A');
    expect(reviews.every((x) => x.status === 'proposed')).toBe(true);
    expect(client.release).toHaveBeenCalled();
  });

  it('a duplicate rolls back merges too', async () => {
    merges = [{ id: 'm1', source_label: 'B', target_label: 'A', applied_at: null }];
    speakers = [spk('A'), spk('B'), spk('C', { display_name: 'Jane Doe' })];
    reviews = [rev('A', { display_name: 'Jane Doe' })];
    const r = await approveMeeting(MID, opts);
    expect(r).toMatchObject({ ok: false, code: 'DUPLICATE_NAMES' });
    expect(merges[0].applied_at).toBeNull();
  });

  it('two CREC labels with the same name are allowed', async () => {
    speakers = [spk('A', { display_name: 'Jane Doe', id_method: 'congressional_record' }), spk('B', { display_name: 'Jane Doe', id_method: 'congressional_record' })];
    const r = await approveMeeting(MID, opts);
    expect(r.ok).toBe(true);
  });

  it('a group mixing CREC and non-CREC is still a duplicate', async () => {
    speakers = [spk('A', { display_name: 'Jane Doe', id_method: 'congressional_record' }), spk('B', { display_name: 'Jane Doe', id_method: 'roster' })];
    expect((await approveMeeting(MID, opts)).ok).toBe(false);
  });

  it("gate verdict 'review' + an unreviewed speaker + publish without force -> GATE_BLOCKED naming it, rolled back", async () => {
    meta = { gate_verdict: 'review' };
    reviews = [rev('A', { display_name: 'Jane Doe' })];
    const r = await approveMeeting(MID, { ...opts, publish: true });
    expect(r).toEqual({ ok: false, code: 'GATE_BLOCKED', verdict: 'review', unreviewedLabels: ['B'] });
    expect(calls).toContain('ROLLBACK');
    expect(speakers[0].display_name).toBe('Old A');
    expect(reviews[0].status).toBe('proposed');
    expect(status).toBe('draft');
  });

  it("gate verdict 'review' + every speaker reviewed -> publishes without force, forcedGate false", async () => {
    meta = { gate_verdict: 'review' };
    // A is proposed now (approved in this run); B was approved in an earlier run.
    reviews = [rev('A', { display_name: 'Jane Doe' }), rev('B', { status: 'approved', speaker_status: 'unidentified' })];
    const r = await approveMeeting(MID, { ...opts, publish: true });
    expect(r).toMatchObject({ ok: true, status: 'published', forcedGate: false });
    expect(status).toBe('published');
  });

  it("gate verdict 'review': a review row still 'unreviewed' does not count", async () => {
    meta = { gate_verdict: 'review' };
    reviews = [rev('A', { display_name: 'Jane Doe' }), rev('B', { status: 'unreviewed' })];
    const r = await approveMeeting(MID, { ...opts, publish: true });
    expect(r).toEqual({ ok: false, code: 'GATE_BLOCKED', verdict: 'review', unreviewedLabels: ['B'] });
    expect(status).toBe('draft');
  });

  it("gate verdict 'failed' stays blocked even when every speaker is reviewed", async () => {
    meta = { gate_verdict: 'failed' };
    reviews = [rev('A', { display_name: 'Jane Doe' }), rev('B', { speaker_status: 'non_speaker' })];
    const r = await approveMeeting(MID, { ...opts, publish: true });
    expect(r).toEqual({ ok: false, code: 'GATE_BLOCKED', verdict: 'failed', unreviewedLabels: [] });
    expect(status).toBe('draft');
  });

  it("with forceGate publishes and reports forcedGate ('review' with an unreviewed speaker, and 'failed')", async () => {
    meta = { gate_verdict: 'review' };
    const r = await approveMeeting(MID, { ...opts, publish: true, forceGate: true });
    expect(r).toMatchObject({ ok: true, status: 'published', forcedGate: true });
    expect(status).toBe('published');
    status = 'draft'; meta = { gate_verdict: 'failed' };
    expect(await approveMeeting(MID, { ...opts, publish: true, forceGate: true })).toMatchObject({ ok: true, status: 'published', forcedGate: true });
  });

  it("forceGate on a 'review' meeting that is fully reviewed reports forcedGate false", async () => {
    meta = { gate_verdict: 'review' };
    reviews = [rev('A', { display_name: 'Jane Doe' }), rev('B', { speaker_status: 'unidentified' })];
    expect(await approveMeeting(MID, { ...opts, publish: true, forceGate: true })).toMatchObject({ ok: true, forcedGate: false });
  });

  it('publishes on pass without forcing; no gate_verdict at all counts as pass', async () => {
    expect(await approveMeeting(MID, { ...opts, publish: true })).toMatchObject({ ok: true, status: 'published', forcedGate: false });
    status = 'draft'; meta = {};
    expect(await approveMeeting(MID, { ...opts, publish: true })).toMatchObject({ ok: true, status: 'published', forcedGate: false });
  });

  it('publish=false leaves status unchanged even when the gate failed', async () => {
    meta = { gate_verdict: 'fail' };
    const r = await approveMeeting(MID, opts);
    expect(r).toMatchObject({ ok: true, status: 'draft' });
    expect(status).toBe('draft');
  });

  it('rolls back and rethrows when a merge throws', async () => {
    merges = [{ id: 'm1', source_label: 'B', target_label: 'A', applied_at: null }];
    mockApplyMerge.mockRejectedValue(new Error('storage down'));
    await expect(approveMeeting(MID, opts)).rejects.toThrow('storage down');
    expect(calls).toContain('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });
});
