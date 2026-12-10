import { beforeEach, describe, expect, it, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

const MID = '11111111-1111-1111-1111-111111111111';
const POL = '22222222-2222-2222-2222-222222222222';

const { mockQuery, mockReadJson, mockSignedUrl, mockListReviews, mockPropose, mockSetRejected, mockListMerges, mockLog, mockIsAdmin, mockAddMerge, mockApplyMerge, mockConnect, mockClient, mockApprove } =
  vi.hoisted(() => ({
    mockQuery: vi.fn(),
    mockReadJson: vi.fn(),
    mockSignedUrl: vi.fn(),
    mockListReviews: vi.fn(),
    mockPropose: vi.fn(),
    mockSetRejected: vi.fn(),
    mockListMerges: vi.fn(),
    mockLog: vi.fn(),
    mockIsAdmin: vi.fn(),
    mockAddMerge: vi.fn(),
    mockApplyMerge: vi.fn(),
    mockConnect: vi.fn(),
    mockClient: { query: vi.fn(), release: vi.fn() },
    mockApprove: vi.fn(),
  }));

vi.mock('../lib/db.js', () => ({ pool: { query: mockQuery, connect: mockConnect } }));
vi.mock('../lib/meetingReview/reviewFiles.js', () => ({
  readReviewJson: mockReadJson,
  signedAudioUrl: mockSignedUrl,
}));
vi.mock('../lib/meetingReview/reviewStore.js', () => ({
  listReviews: mockListReviews,
  proposeChange: mockPropose,
  setRejectedSuggestion: mockSetRejected,
  listPendingMerges: mockListMerges,
  addPendingMerge: mockAddMerge,
}));
vi.mock('../lib/meetingReview/merge.js', async (orig) => ({
  ...(await orig<typeof import('../lib/meetingReview/merge.js')>()),
  applyMerge: mockApplyMerge,
}));
vi.mock('../lib/meetingReview/approve.js', () => ({ approveMeeting: mockApprove }));
vi.mock('../lib/adminService.js', () => ({ logAdminAction: mockLog }));

let authImpl = (req: any, _res: any, next: any) => { req.userId = 'rev-1'; next(); };
let reviewerImpl = (_req: any, _res: any, next: any) => next();
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (req: any, res: any, next: any) => authImpl(req, res, next),
}));
let adminImpl = (_req: any, _res: any, next: any) => next();
vi.mock('../middleware/requireAdmin.js', () => ({
  requireAdmin: (req: any, res: any, next: any) => adminImpl(req, res, next),
}));
vi.mock('../middleware/requireMeetingReviewer.js', () => ({
  requireMeetingReviewer: (req: any, res: any, next: any) => reviewerImpl(req, res, next),
  isAdminUser: mockIsAdmin,
}));

import router from './adminMeetingReview.js';

const app = express();
app.use(express.json());
app.use('/api/admin/meetings', router);

interface SpeakerRow {
  label: string; display_name: string | null; politician_id: string | null; politician_slug: string | null;
  local_slug: string | null; id_method: string | null; confidence: number | null;
}
const spk = (label: string, o: Partial<SpeakerRow> = {}): SpeakerRow => ({
  label, display_name: null, politician_id: null, politician_slug: null, local_slug: null,
  id_method: null, confidence: null, ...o,
});

let speakers: SpeakerRow[];
let segments: Array<{ label: string; start_time: number; end_time: number }>;
let localPeople: Array<{ slug: string; name: string; role: string }>;
let meeting: any;

function sqlRouter(sql: string, params: unknown[] = []) {
  if (/FROM meetings\.meetings/.test(sql)) return { rows: meeting ? [meeting] : [] };
  if (/FROM meetings\.segments/.test(sql)) return { rows: segments };
  if (/FROM meetings\.local_people/.test(sql) && /ILIKE/i.test(sql)) return { rows: localPeople };
  if (/FROM meetings\.local_people/.test(sql)) {
    const wanted = (params[0] as string[] | string);
    const list = Array.isArray(wanted) ? wanted : [wanted];
    return { rows: localPeople.filter((p) => list.includes(p.slug)) };
  }
  if (/FROM meetings\.speakers/.test(sql)) {
    if (/label = ANY/.test(sql)) return { rows: speakers.filter((s) => (params[1] as string[]).includes(s.label)) };
    if (/label = \$2/.test(sql)) return { rows: speakers.filter((s) => s.label === params[1]) };
    return { rows: speakers };
  }
  return { rows: [] };
}

const fakeReview = (label: string, o: any = {}) => ({
  meetingId: MID, label, status: 'proposed', speakerStatus: null, displayName: null, politicianId: null,
  politicianSlug: null, localSlug: null, learnVoice: false, acceptedSuggestion: false, rejectedSuggestion: null, proposedBy: 'rev-1',
  proposedAt: null, approvedBy: null, approvedAt: null, ...o,
});

beforeEach(() => {
  vi.resetAllMocks();
  authImpl = (req: any, _res: any, next: any) => { req.userId = 'rev-1'; next(); };
  reviewerImpl = (_req: any, _res: any, next: any) => next();
  adminImpl = (_req: any, _res: any, next: any) => next();
  speakers = [spk('SPEAKER_00', { display_name: 'Jane Doe' })];
  segments = [];
  localPeople = [];
  meeting = {
    status: 'draft', event_kind: 'council', playback_kind: 'audio', audio_source: '/data/m.wav',
    processing_metadata: { gate_verdict: 'pass', gate_coverage: 0.93 },
  };
  mockQuery.mockImplementation(async (sql: string, params: unknown[]) => sqlRouter(sql, params));
  mockReadJson.mockResolvedValue(null);
  mockSignedUrl.mockResolvedValue('https://signed/audio');
  mockListReviews.mockResolvedValue([]);
  mockListMerges.mockResolvedValue([]);
  mockIsAdmin.mockResolvedValue(false);
  mockConnect.mockResolvedValue(mockClient);
  mockClient.query.mockResolvedValue({ rows: [] });
  mockApplyMerge.mockResolvedValue({ movedSegments: 7 });
  mockAddMerge.mockImplementation(async (m: any) => ({ id: 'pm1', appliedAt: null, ...m }));
  mockPropose.mockImplementation(async (_m: string, label: string, patch: any) => fakeReview(label, patch));
  mockSetRejected.mockImplementation(async (_m: string, label: string, rejected: string | null) =>
    fakeReview(label, { status: 'unreviewed', rejectedSuggestion: rejected }));
});

describe('GET /:id/review', () => {
  it('merges current speakers, reviews and suggestions', async () => {
    speakers = [spk('SPEAKER_00', { display_name: 'Jane Doe', politician_id: POL, politician_slug: 'jane-doe', id_method: 'roster', confidence: 0.9 })];
    mockListReviews.mockResolvedValue([fakeReview('SPEAKER_00', { displayName: 'Jane Q Doe' })]);
    mockReadJson.mockImplementation(async (_id: string, name: string) =>
      name === 'name_suggestions.json'
        ? { suggestions: [{ label: 'SPEAKER_00', prefill_name: 'Jane Doe', lookup: { source: 'roster', politician_id: POL, local_slug: null } }] }
        : { speakers: {} });
    mockIsAdmin.mockResolvedValue(true);
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      meetingId: MID, status: 'draft', eventKind: 'council', playbackKind: 'audio',
      gate: { verdict: 'pass', coverage: 0.93 }, audioUrl: 'https://signed/audio', filesPresent: true, viewerIsAdmin: true,
    });
    const s = res.body.speakers[0];
    expect(s.current).toEqual({ displayName: 'Jane Doe', politicianId: POL, politicianSlug: 'jane-doe', localSlug: null, idMethod: 'roster', confidence: 0.9 });
    expect(s.review.displayName).toBe('Jane Q Doe');
    expect(s.suggestion).toEqual({ name: 'Jane Doe', source: 'roster', politicianId: POL, localSlug: null });
    expect(res.body.pendingMerges).toEqual([]);
  });

  it('with no bucket files returns 200, filesPresent false, suggestion null, names present', async () => {
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    expect(res.status).toBe(200);
    expect(res.body.filesPresent).toBe(false);
    expect(res.body.speakers[0].suggestion).toBeNull();
    expect(res.body.speakers[0].current.displayName).toBe('Jane Doe');
  });

  it('clips are the 3 longest segments', async () => {
    segments = [
      { label: 'SPEAKER_00', start_time: 0, end_time: 2 },
      { label: 'SPEAKER_00', start_time: 10, end_time: 40 },
      { label: 'SPEAKER_00', start_time: 50, end_time: 55 },
      { label: 'SPEAKER_00', start_time: 60, end_time: 80 },
    ];
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    expect(res.body.speakers[0].segmentCount).toBe(4);
    expect(res.body.speakers[0].clips).toEqual([
      { start: 10, end: 40 }, { start: 60, end: 80 }, { start: 50, end: 55 },
    ]);
  });

  it('audioUrl is null when audio_source is not a local path', async () => {
    meeting.audio_source = 'https://youtube.com/x';
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    expect(res.body.audioUrl).toBeNull();
    expect(mockSignedUrl).not.toHaveBeenCalled();
  });

  it('canLearnVoice rule', async () => {
    speakers = [
      spk('POL', { politician_id: POL, politician_slug: 'p' }),
      spk('PUB', { local_slug: 'pub', display_name: 'Pat' }),
      spk('STAFF', { local_slug: 'clerk', display_name: 'Clerk' }),
      spk('FREE', { display_name: 'Someone' }),
      spk('NON', { politician_id: POL, politician_slug: 'p' }),
    ];
    localPeople = [{ slug: 'pub', name: 'Pat', role: 'public_comment' }, { slug: 'clerk', name: 'Clerk', role: 'staff' }];
    mockListReviews.mockResolvedValue([fakeReview('NON', { speakerStatus: 'non_speaker' })]);
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    const by = Object.fromEntries(res.body.speakers.map((s: any) => [s.label, s.canLearnVoice]));
    expect(by).toEqual({ POL: true, PUB: false, STAFF: true, FREE: false, NON: false });
  });

  it('canLearnVoice is false once a review row clears the politician or local person', async () => {
    speakers = [
      spk('UNL', { politician_id: POL, politician_slug: 'p', display_name: 'P' }),
      spk('CLR', { local_slug: 'clerk', display_name: 'Clerk' }),
    ];
    localPeople = [{ slug: 'clerk', name: 'Clerk', role: 'staff' }];
    mockListReviews.mockResolvedValue([
      fakeReview('UNL', { politicianId: null, politicianSlug: null }),
      fakeReview('CLR', { localSlug: null }),
    ]);
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    const by = Object.fromEntries(res.body.speakers.map((s: any) => [s.label, s.canLearnVoice]));
    expect(by).toEqual({ UNL: false, CLR: false });
  });

  it('bad uuid -> 422, unknown meeting -> 404', async () => {
    expect((await request(app).get('/api/admin/meetings/nope/review')).status).toBe(422);
    meeting = null;
    const res = await request(app).get(`/api/admin/meetings/${MID}/review`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('non-reviewer -> 403', async () => {
    reviewerImpl = (_req, res) => res.status(403).json({ error: 'no' });
    expect((await request(app).get(`/api/admin/meetings/${MID}/review`)).status).toBe(403);
  });
});

describe('GET /review/local-people', () => {
  it('returns up to 20 matches', async () => {
    localPeople = [{ slug: 'a', name: 'Alice', role: 'staff' }];
    const res = await request(app).get('/api/admin/meetings/review/local-people?q=ali');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([{ slug: 'a', name: 'Alice', role: 'staff' }]);
    const call = mockQuery.mock.calls.find((c) => /ILIKE/i.test(c[0]))!;
    expect(call[0]).toMatch(/LIMIT 20/);
    expect(call[1]).toEqual(['%ali%']);
  });
});

const base = `/api/admin/meetings/${MID}/review`;

describe('mutations', () => {
  it('name route rejects empty and over-long names with 422', async () => {
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/name`).send({ name: '  ' })).status).toBe(422);
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/name`).send({ name: 'x'.repeat(201) })).status).toBe(422);
    expect(mockPropose).not.toHaveBeenCalled();
  });

  it('passes the current speaker as seed', async () => {
    speakers = [spk('SPEAKER_00', { display_name: 'Jane', politician_id: POL, politician_slug: 'jd' })];
    await request(app).post(`${base}/speakers/SPEAKER_00/unlink`);
    expect(mockPropose.mock.calls[0][4]).toEqual({
      displayName: 'Jane', politicianId: POL, politicianSlug: 'jd', localSlug: null, speakerStatus: null,
    });
  });

  it('name clears politician and local', async () => {
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/name`).send({ name: 'Jane' });
    expect(res.status).toBe(200);
    expect(mockPropose).toHaveBeenCalledWith(MID, 'SPEAKER_00', {
      displayName: 'Jane', politicianId: null, politicianSlug: null, localSlug: null, speakerStatus: null,
    }, 'rev-1', expect.any(Object));
  });

  it('link requires politicianId and name; politicianSlug is optional', async () => {
    const r1 = await request(app).post(`${base}/speakers/SPEAKER_00/link`).send({ politicianSlug: 's', name: 'J' });
    expect(r1.status).toBe(422);
    const r3 = await request(app).post(`${base}/speakers/SPEAKER_00/link`).send({ politicianId: POL, politicianSlug: 5, name: 'J' });
    expect(r3.status).toBe(422);
    expect(mockPropose).not.toHaveBeenCalled();
    for (const body of [{ politicianId: POL, politicianSlug: null, name: 'J' }, { politicianId: POL, name: 'J' }]) {
      mockPropose.mockClear();
      const r = await request(app).post(`${base}/speakers/SPEAKER_00/link`).send(body);
      expect(r.status).toBe(200);
      expect(mockPropose.mock.calls[0][2]).toMatchObject({ politicianId: POL, politicianSlug: null, displayName: 'J' });
    }
    mockPropose.mockClear();
    const r2 = await request(app).post(`${base}/speakers/SPEAKER_00/link`).send({ politicianId: 'bad', politicianSlug: 's', name: 'J' });
    expect(r2.status).toBe(422);
    const ok = await request(app).post(`${base}/speakers/SPEAKER_00/link`).send({ politicianId: POL, politicianSlug: 's', name: 'J' });
    expect(ok.status).toBe(200);
    const patch = mockPropose.mock.calls[0][2];
    expect(patch).toMatchObject({ politicianId: POL, politicianSlug: 's', displayName: 'J' });
    expect(patch.localSlug).toBeUndefined();
  });

  it('local-person with unknown slug -> 422', async () => {
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/local-person`).send({ localSlug: 'ghost', name: 'G' });
    expect(res.status).toBe(422);
    expect(mockPropose).not.toHaveBeenCalled();
  });

  it('local-person with known slug proposes without politician fields', async () => {
    localPeople = [{ slug: 'clerk', name: 'Clerk', role: 'staff' }];
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/local-person`).send({ localSlug: 'clerk', name: 'Clerk' });
    expect(res.status).toBe(200);
    const patch = mockPropose.mock.calls[0][2];
    expect(patch).toMatchObject({ localSlug: 'clerk', displayName: 'Clerk' });
    expect(patch.politicianId).toBeUndefined();
    expect(patch.politicianSlug).toBeUndefined();
  });

  it('every speaker save returns canLearnVoice for the row it wrote, so the page need not reload', async () => {
    // Starts with no link (GET would say false); linking a politician makes it true at once.
    const link = await request(app).post(`${base}/speakers/SPEAKER_00/link`).send({ politicianId: POL, name: 'J' });
    expect(link.body).toMatchObject({ label: 'SPEAKER_00', politicianId: POL, canLearnVoice: true });
    // A typed name clears the link: false.
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/name`).send({ name: 'Rabbi X' })).body.canLearnVoice).toBe(false);
    // A local person: true unless their role is public_comment.
    localPeople = [{ slug: 'clerk', name: 'Clerk', role: 'staff' }, { slug: 'pc', name: 'Pat', role: 'public_comment' }];
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/local-person`).send({ localSlug: 'clerk', name: 'Clerk' })).body.canLearnVoice).toBe(true);
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/local-person`).send({ localSlug: 'pc', name: 'Pat' })).body.canLearnVoice).toBe(false);
    // Marked: false even with a politician on the row.
    mockPropose.mockImplementationOnce(async (_m: string, label: string) => fakeReview(label, { politicianId: POL, speakerStatus: 'unidentified' }));
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/mark`).send({ status: 'unidentified' })).body.canLearnVoice).toBe(false);
    // The learn switch itself keeps reporting the row's rule.
    mockPropose.mockImplementationOnce(async (_m: string, label: string) => fakeReview(label, { politicianId: POL, learnVoice: true }));
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/learn`).send({ learn: true })).body).toMatchObject({ learnVoice: true, canLearnVoice: true });
  });

  it('mark validates status', async () => {
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/mark`).send({ status: 'weird' })).status).toBe(422);
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/mark`).send({ status: null })).status).toBe(200);
  });

  it('mark with a status clears every identity field; mark null leaves identity untouched', async () => {
    for (const status of ['unidentified', 'non_speaker']) {
      mockPropose.mockClear();
      const res = await request(app).post(`${base}/speakers/SPEAKER_00/mark`).send({ status });
      expect(res.status).toBe(200);
      expect(mockPropose.mock.calls[0][2]).toEqual({
        speakerStatus: status, displayName: null, politicianId: null, politicianSlug: null, localSlug: null,
      });
    }
    mockPropose.mockClear();
    await request(app).post(`${base}/speakers/SPEAKER_00/mark`).send({ status: null });
    expect(mockPropose.mock.calls[0][2]).toEqual({ speakerStatus: null });
  });

  it('seeds a placeholder-named speaker as marked with no identity', async () => {
    for (const [name, status] of [['Unidentified Speaker', 'unidentified'], ['  non-speaker ', 'non_speaker']]) {
      mockPropose.mockClear();
      speakers = [spk('SPEAKER_00', { display_name: name, politician_id: POL, politician_slug: 'x', local_slug: 'y' })];
      await request(app).post(`${base}/speakers/SPEAKER_00/learn`).send({ learn: false });
      expect(mockPropose.mock.calls[0][4]).toEqual({
        displayName: null, politicianId: null, politicianSlug: null, localSlug: null, speakerStatus: status,
      });
    }
  });

  it('learn requires a boolean', async () => {
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/learn`).send({ learn: 'yes' })).status).toBe(422);
  });

  it('unknown label -> 404', async () => {
    const res = await request(app).post(`${base}/speakers/NOPE/unlink`);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('non-reviewer -> 403', async () => {
    reviewerImpl = (_req, res) => res.status(403).json({ error: 'no' });
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/unlink`)).status).toBe(403);
  });

  it('accept-suggestion 422 when none, accepts when present', async () => {
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/accept-suggestion`)).status).toBe(422);
    mockReadJson.mockResolvedValue({ suggestions: [{ label: 'SPEAKER_00', prefill_name: 'Jane Doe', lookup: { source: 'web', politician_id: null, local_slug: null } }] });
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/accept-suggestion`);
    expect(res.status).toBe(200);
    expect(mockPropose.mock.calls[0][2]).toMatchObject({ displayName: 'Jane Doe', acceptedSuggestion: true, rejectedSuggestion: null });
  });

  it('accept-suggestions accepts every suggestion', async () => {
    speakers = [spk('A'), spk('B')];
    mockReadJson.mockResolvedValue({ suggestions: [
      { label: 'A', prefill_name: 'Ann', lookup: { source: 'web' } },
      { label: 'B', prefill_name: null, lookup: { source: 'transcript' } },
    ] });
    const res = await request(app).post(`${base}/accept-suggestions`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accepted: ['A'] });
    expect(mockLog).toHaveBeenCalledWith('rev-1', 'meeting_review_accept_suggestions', null, expect.objectContaining({ meetingId: MID }));
  });

  it('each mutation calls logAdminAction with meeting_review_*', async () => {
    localPeople = [{ slug: 'clerk', name: 'Clerk', role: 'staff' }];
    mockReadJson.mockResolvedValue({ suggestions: [{ label: 'SPEAKER_00', prefill_name: 'J', lookup: { source: 'web' } }] });
    const calls: Array<[string, any, string]> = [
      ['name', { name: 'J' }, 'meeting_review_name'],
      ['link', { politicianId: POL, politicianSlug: 's', name: 'J' }, 'meeting_review_link'],
      ['unlink', {}, 'meeting_review_unlink'],
      ['local-person', { localSlug: 'clerk', name: 'Clerk' }, 'meeting_review_local_person'],
      ['clear-local-person', {}, 'meeting_review_clear_local_person'],
      ['mark', { status: 'non_speaker' }, 'meeting_review_mark'],
      ['learn', { learn: true }, 'meeting_review_learn'],
      ['accept-suggestion', {}, 'meeting_review_accept_suggestion'],
      ['reject-suggestion', {}, 'meeting_review_reject_suggestion'],
      ['unreject-suggestion', {}, 'meeting_review_unreject_suggestion'],
    ];
    for (const [path, body, action] of calls) {
      mockLog.mockClear();
      const res = await request(app).post(`${base}/speakers/SPEAKER_00/${path}`).send(body);
      expect(res.status, path).toBe(200);
      expect(mockLog).toHaveBeenCalledWith('rev-1', action, null, expect.objectContaining({ meetingId: MID, label: 'SPEAKER_00' }));
    }
  });
});

describe('reject suggestion (on-the-record#325, follow-up 05)', () => {
  const base = `/api/admin/meetings/${MID}/review`;
  const janeFile = { suggestions: [{ label: 'SPEAKER_00', prefill_name: 'Jane Doe', lookup: { source: 'roster' } }] };

  it('reject 422 when there is no suggestion, and nothing is written', async () => {
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/reject-suggestion`);
    expect(res.status).toBe(422);
    expect(mockSetRejected).not.toHaveBeenCalled();
  });

  it('reject stores the suggested name with the speaker seed, never as a proposal, and logs it', async () => {
    mockReadJson.mockResolvedValue(janeFile);
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/reject-suggestion`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ label: 'SPEAKER_00', rejectedSuggestion: 'Jane Doe', status: 'unreviewed' });
    expect(mockSetRejected).toHaveBeenCalledWith(MID, 'SPEAKER_00', 'Jane Doe', expect.objectContaining({ displayName: 'Jane Doe' }));
    expect(mockPropose).not.toHaveBeenCalled();
    expect(mockLog).toHaveBeenCalledWith('rev-1', 'meeting_review_reject_suggestion', null,
      { meetingId: MID, label: 'SPEAKER_00', suggestion: 'Jane Doe' });
  });

  it('undo clears the rejection (null), even when the suggestion file is gone', async () => {
    const res = await request(app).post(`${base}/speakers/SPEAKER_00/unreject-suggestion`);
    expect(res.status).toBe(200);
    expect(mockSetRejected).toHaveBeenCalledWith(MID, 'SPEAKER_00', null, expect.anything());
    expect(mockPropose).not.toHaveBeenCalled();
  });

  it('reviewer and admin may reject; a non-reviewer gets 403 and nothing is written', async () => {
    mockReadJson.mockResolvedValue(janeFile);
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/reject-suggestion`)).status).toBe(200);
    mockIsAdmin.mockResolvedValue(true);
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/reject-suggestion`)).status).toBe(200);
    mockSetRejected.mockClear();
    reviewerImpl = (_req, res) => res.status(403).json({ error: 'no' });
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/reject-suggestion`)).status).toBe(403);
    expect((await request(app).post(`${base}/speakers/SPEAKER_00/unreject-suggestion`)).status).toBe(403);
    expect(mockSetRejected).not.toHaveBeenCalled();
  });

  it('reject: bad uuid 422, unknown label 404', async () => {
    expect((await request(app).post(`/api/admin/meetings/nope/review/speakers/SPEAKER_00/reject-suggestion`)).status).toBe(422);
    expect((await request(app).post(`${base}/speakers/SPEAKER_99/reject-suggestion`)).status).toBe(404);
  });

  it('accept-suggestions skips a rejected suggestion but takes one whose name changed since', async () => {
    speakers = [spk('A'), spk('B'), spk('C')];
    mockReadJson.mockResolvedValue({ suggestions: [
      { label: 'A', prefill_name: 'Ann', lookup: { source: 'web' } },
      { label: 'B', prefill_name: 'Bob', lookup: { source: 'web' } },
      { label: 'C', prefill_name: 'Cy', lookup: { source: 'web' } },
    ] });
    mockListReviews.mockResolvedValue([
      fakeReview('A', { rejectedSuggestion: 'Ann' }),
      fakeReview('C', { rejectedSuggestion: 'Someone Else' }),
    ]);
    const res = await request(app).post(`${base}/accept-suggestions`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ accepted: ['B', 'C'] });
    expect(mockPropose.mock.calls.map((c) => c[1])).toEqual(['B', 'C']);
  });

  it('GET still sends a rejected suggestion, with the rejected name on the review, so the page can offer Undo', async () => {
    speakers = [spk('A')];
    mockReadJson.mockImplementation(async (_id: string, f: string) => f === 'name_suggestions.json'
      ? { suggestions: [{ label: 'A', prefill_name: 'Ann', lookup: { source: 'web' } }] } : null);
    mockListReviews.mockResolvedValue([fakeReview('A', { rejectedSuggestion: 'Ann' })]);
    const res = await request(app).get(base);
    expect(res.status).toBe(200);
    expect(res.body.speakers[0].suggestion).toMatchObject({ name: 'Ann' });
    expect(res.body.speakers[0].review.rejectedSuggestion).toBe('Ann');
  });
});

describe('merge', () => {
  const base = `/api/admin/meetings/${MID}/review`;
  beforeEach(() => {
    speakers = [spk('A'), spk('B')];
    // A and B near-identical; A and C opposite -> mismatch.
    mockReadJson.mockImplementation(async (_id: string, name: string) =>
      name === 'embeddings.json' ? { A: [1, 0], B: [1, 0.1], C: [-1, 0] } : null);
  });

  it('merge-check returns similarity, verdict, blocked', async () => {
    const ok = await request(app).get(`${base}/merge-check?source=A&target=B`);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ verdict: 'match', blocked: false });
    expect(ok.body.similarity).toBeGreaterThan(0.9);
    speakers = [spk('A'), spk('C')];
    const bad = await request(app).get(`${base}/merge-check?source=A&target=C`);
    expect(bad.body).toMatchObject({ verdict: 'mismatch', blocked: true });
  });

  it('merge-check with no embeddings is unknown and not blocked', async () => {
    mockReadJson.mockResolvedValue(null);
    const res = await request(app).get(`${base}/merge-check?source=A&target=B`);
    expect(res.body).toEqual({ similarity: null, verdict: 'unknown', blocked: false });
  });

  it('merge-check on an embeddings file with null (former NaN) vectors is unknown, 200', async () => {
    mockReadJson.mockImplementation(async (_id: string, name: string) =>
      name === 'embeddings.json' ? { A: [null, 0.5], B: [1, 1] } : null);
    const res = await request(app).get(`${base}/merge-check?source=A&target=B`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ similarity: null, verdict: 'unknown', blocked: false });
  });

  it('merge-check rejects missing params, same label and unknown labels', async () => {
    expect((await request(app).get(`${base}/merge-check?source=A`)).status).toBe(422);
    expect((await request(app).get(`${base}/merge-check?source=A&target=A`)).status).toBe(422);
    expect((await request(app).get(`${base}/merge-check?source=A&target=Z`)).status).toBe(404);
  });

  it('reviewer merge stores pending, does not touch segments', async () => {
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'B' });
    expect(res.status).toBe(202);
    expect(mockAddMerge).toHaveBeenCalledWith(expect.objectContaining({
      meetingId: MID, sourceLabel: 'A', targetLabel: 'B', verdict: 'match', proposedBy: 'rev-1',
    }));
    expect(mockApplyMerge).not.toHaveBeenCalled();
    expect(mockConnect).not.toHaveBeenCalled();
    expect(mockLog).toHaveBeenCalledWith('rev-1', 'meeting_review_merge_proposed', null, expect.objectContaining({
      source: 'A', target: 'B', verdict: 'match', confirmMismatch: false,
    }));
  });

  it('admin merge applies', async () => {
    mockIsAdmin.mockResolvedValue(true);
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'B' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ movedSegments: 7 });
    expect(mockApplyMerge).toHaveBeenCalledWith(mockClient, MID, 'A', 'B');
    const sqls = mockClient.query.mock.calls.map((c: any[]) => c[0]);
    expect(sqls[0]).toBe('BEGIN');
    expect(sqls).toContain('COMMIT');
    expect(mockClient.release).toHaveBeenCalled();
    expect(mockAddMerge).not.toHaveBeenCalled();
    expect(mockLog).toHaveBeenCalledWith('rev-1', 'meeting_review_merge_applied', null, expect.objectContaining({ source: 'A', target: 'B' }));
  });

  it('admin merge records itself in pending_merges inside the transaction, before applying', async () => {
    mockIsAdmin.mockResolvedValue(true);
    const order: string[] = [];
    mockClient.query.mockImplementation(async (sql: string) => { order.push(sql.trim().split(/\s+/).slice(0, 3).join(' ')); return { rows: [] }; });
    mockApplyMerge.mockImplementation(async () => { order.push('applyMerge'); return { movedSegments: 7 }; });
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'B' });
    expect(res.status).toBe(200);
    expect(order).toEqual(['BEGIN', 'INSERT INTO meetings.pending_merges', 'applyMerge', 'COMMIT']);
    const insert = mockClient.query.mock.calls.find((c: any[]) => /INSERT INTO meetings\.pending_merges/.test(c[0]))!;
    expect(insert[1]).toEqual([MID, 'A', 'B', expect.any(Number), 'match', 'rev-1']);
  });

  it('admin merge still returns 200 when the audit log write fails after COMMIT', async () => {
    mockIsAdmin.mockResolvedValue(true);
    mockLog.mockRejectedValue(new Error('log down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'B' });
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ movedSegments: 7 });
  });

  it('admin merge rolls back and returns 500 when apply throws', async () => {
    mockIsAdmin.mockResolvedValue(true);
    mockApplyMerge.mockRejectedValue(new Error('storage down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'B' });
    errSpy.mockRestore();
    expect(res.status).toBe(500);
    const sqls = mockClient.query.mock.calls.map((c: any[]) => c[0]);
    expect(sqls).toContain('ROLLBACK');
    expect(sqls).not.toContain('COMMIT');
    expect(mockClient.release).toHaveBeenCalled();
  });

  it('mismatch without confirm -> 409 for reviewer and admin', async () => {
    speakers = [spk('A'), spk('C')];
    for (const admin of [false, true]) {
      mockIsAdmin.mockResolvedValue(admin);
      const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'C' });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('VOICE_MISMATCH');
    }
    expect(mockAddMerge).not.toHaveBeenCalled();
    expect(mockApplyMerge).not.toHaveBeenCalled();
  });

  it('reviewer cannot bypass via confirmMismatch to apply', async () => {
    speakers = [spk('A'), spk('C')];
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'C', confirmMismatch: true });
    expect(res.status).toBe(202);
    expect(mockApplyMerge).not.toHaveBeenCalled();
    expect(mockAddMerge).toHaveBeenCalledWith(expect.objectContaining({ verdict: 'mismatch' }));
  });

  it('admin with confirmMismatch applies a mismatch', async () => {
    speakers = [spk('A'), spk('C')];
    mockIsAdmin.mockResolvedValue(true);
    const res = await request(app).post(`${base}/merge`).send({ source: 'A', target: 'C', confirmMismatch: true });
    expect(res.status).toBe(200);
    expect(mockApplyMerge).toHaveBeenCalled();
  });

  it('validates body and labels; non-reviewer 403', async () => {
    expect((await request(app).post(`${base}/merge`).send({ source: 'A' })).status).toBe(422);
    expect((await request(app).post(`${base}/merge`).send({ source: 'A', target: 'A' })).status).toBe(422);
    expect((await request(app).post(`${base}/merge`).send({ source: 'A', target: 'Z' })).status).toBe(404);
    reviewerImpl = (_r: any, res: any) => res.status(403).json({});
    expect((await request(app).post(`${base}/merge`).send({ source: 'A', target: 'B' })).status).toBe(403);
    expect((await request(app).get(`${base}/merge-check?source=A&target=B`)).status).toBe(403);
  });
});

describe('approve', () => {
  const url = `/api/admin/meetings/${MID}/review/approve`;
  const okResult = { ok: true, approvedLabels: ['A'], mergesApplied: 1, status: 'published', forcedGate: false, skippedMerges: [], unappliedLabels: ['G'] };

  it('reviewer (non-admin) -> 403 and nothing runs', async () => {
    adminImpl = (_req, res) => void res.status(403).json({ error: 'Admin access required' });
    const res = await request(app).post(url).send({ publish: false });
    expect(res.status).toBe(403);
    expect(mockApprove).not.toHaveBeenCalled();
  });

  it('admin approves: 200 with result, logs meeting_review_approve', async () => {
    mockApprove.mockResolvedValue(okResult);
    const res = await request(app).post(url).send({ publish: true });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, approvedLabels: ['A'], status: 'published' });
    expect(mockApprove).toHaveBeenCalledWith(MID, { publish: true, forceGate: false, actor: 'rev-1' });
    expect(mockLog).toHaveBeenCalledWith('rev-1', 'meeting_review_approve', null, expect.objectContaining({
      meetingId: MID, approvedLabels: ['A'], mergesApplied: 1, publish: true, forcedGate: false, unappliedLabels: ['G'],
    }));
  });

  it('forceGate is passed through and logged as forcedGate true', async () => {
    mockApprove.mockResolvedValue({ ...okResult, forcedGate: true });
    const res = await request(app).post(url).send({ publish: true, forceGate: true });
    expect(res.status).toBe(200);
    expect(mockApprove).toHaveBeenCalledWith(MID, { publish: true, forceGate: true, actor: 'rev-1' });
    expect(mockLog).toHaveBeenCalledWith('rev-1', 'meeting_review_approve', null, expect.objectContaining({ forcedGate: true }));
  });

  it('GATE_BLOCKED and DUPLICATE_NAMES -> 409 with the result body, no log', async () => {
    mockApprove.mockResolvedValueOnce({ ok: false, code: 'GATE_BLOCKED', verdict: 'review', unreviewedLabels: ['B'] });
    const a = await request(app).post(url).send({ publish: true });
    expect(a.status).toBe(409);
    expect(a.body).toEqual({ ok: false, code: 'GATE_BLOCKED', verdict: 'review', unreviewedLabels: ['B'] });
    mockApprove.mockResolvedValueOnce({ ok: false, code: 'DUPLICATE_NAMES', groups: { x: ['A', 'B'] } });
    const b = await request(app).post(url).send({ publish: false });
    expect(b.status).toBe(409);
    expect(b.body.groups).toEqual({ x: ['A', 'B'] });
    expect(mockLog).not.toHaveBeenCalled();
  });

  it('a logging failure still returns 200', async () => {
    mockApprove.mockResolvedValue(okResult);
    mockLog.mockRejectedValue(new Error('log down'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(url).send({ publish: false });
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
    expect(res.status).toBe(200);
  });

  it('validates id, publish flag and meeting existence', async () => {
    expect((await request(app).post('/api/admin/meetings/nope/review/approve').send({ publish: true })).status).toBe(422);
    expect((await request(app).post(url).send({})).status).toBe(422);
    expect((await request(app).post(url).send({ publish: true, forceGate: 'yes' })).status).toBe(422);
    meeting = null;
    expect((await request(app).post(url).send({ publish: true })).status).toBe(404);
    expect(mockApprove).not.toHaveBeenCalled();
  });

  it('an unexpected failure returns 500', async () => {
    mockApprove.mockRejectedValue(new Error('boom'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await request(app).post(url).send({ publish: false });
    errSpy.mockRestore();
    expect(res.status).toBe(500);
  });
});
