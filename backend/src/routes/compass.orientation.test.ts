import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// ---------------------------------------------------------------------------
// GET/PUT /api/compass/orientation, and the reset clearing it.
//
// A spoke the user flipped by hand is a standing setting (CC_0601). The wire shape is snake_case
// ({ topic_id, inverted }); the service speaks camelCase, so these tests pin the conversion both ways.
//
// The 60-item PUT is the one to keep honest: the client write path is deliberately silent, so a cap
// below the season's question count would discard a whole Stance Max batch invisibly.
// ---------------------------------------------------------------------------

const USER = '11111111-1111-4111-8111-111111111111';
const TOPIC_A = '22222222-2222-4222-8222-222222222222';
const TOPIC_B = '33333333-3333-4333-8333-333333333333';

const state = vi.hoisted(() => ({ signedIn: true }));
const getMock = vi.hoisted(() => vi.fn());
const putMock = vi.hoisted(() => vi.fn());
const clearMock = vi.hoisted(() => vi.fn());
const resetCompassAnswersMock = vi.hoisted(() => vi.fn());
const requireAdminMock = vi.hoisted(() => vi.fn());
const noPromoted = vi.hoisted(() => {
  class NoPromotedTopicsError extends Error {
    readonly code = 'NO_PROMOTED_TOPICS' as const;
  }
  return NoPromotedTopicsError;
});

vi.mock('../lib/supabase.js', () => ({
  adminRpc: vi.fn(),
  supabaseAdmin: {},
  supabaseAnon: { schema: () => ({ from: () => ({ select: () => ({}) }) }) },
  createUserClient: vi.fn(),
  requestDb: vi.fn(),
}));

vi.mock('../lib/compassService.js', () => ({
  getCompassCompleteness: vi.fn(),
  getCompassTopics: vi.fn(),
  getCompassCategories: vi.fn(),
  getCompassLenses: vi.fn(),
  getCompassPoliticians: vi.fn(),
  getCompassPoliticianIds: vi.fn(),
  getCandidates: vi.fn(),
  getCandidateAnswers: vi.fn(),
  getPoliticianAnswers: vi.fn(),
  getResearchStates: vi.fn(),
  getCandidateResearchStates: vi.fn(),
  getPoliticianContext: vi.fn(),
  getPoliticianContextAll: vi.fn(),
  validateTopicIds: vi.fn(),
  isNoPromotedTopicsError: (e: unknown) => e instanceof noPromoted,
  saveSelectedTopics: vi.fn(),
  getSelectedTopics: vi.fn(),
  resetCompassAnswers: resetCompassAnswersMock,
  clearCompassAnswer: vi.fn(),
  compareWithPoliticians: vi.fn(),
  getUserVerdicts: vi.fn(),
  getBatchPoliticianAnswers: vi.fn(),
  getPoliticianCitations: vi.fn(),
}));

vi.mock('../lib/compassUserLensService.js', () => ({
  getUserLenses: vi.fn(),
  replaceUserLenses: vi.fn(),
  findUnknownTopicIds: vi.fn(),
  getRecalibrationFlags: vi.fn(),
  getAllRecalibrationFlags: vi.fn(),
  isLensKeyConflictError: vi.fn(),
  isUnacknowledgedLensDeletionError: vi.fn(),
}));

vi.mock('../lib/compassSpokeOrientationService.js', () => ({
  getSpokeOrientation: getMock,
  putSpokeOrientation: putMock,
  clearSpokeOrientation: clearMock,
}));

vi.mock('../middleware/requireAdmin.js', () => ({ requireAdmin: requireAdminMock }));

vi.mock('../middleware/auth.js', () => ({
  optionalAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    if (state.signedIn) (req as express.Request & { userId: string }).userId = USER;
    next();
  },
  requireAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    (req as express.Request & { userId: string }).userId = USER;
    next();
  },
}));

import compassRouter from './compass.js';

const app = express();
app.use(express.json());
app.use('/api/compass', compassRouter);

const items = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    topic_id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    inverted: i % 2 === 0,
  }));

beforeEach(() => {
  vi.clearAllMocks();
  state.signedIn = true;
  getMock.mockResolvedValue([]);
  putMock.mockImplementation(async (_owner: string, rows: unknown[]) => rows);
  clearMock.mockResolvedValue(0);
  resetCompassAnswersMock.mockResolvedValue(undefined);
  requireAdminMock.mockImplementation((_req: unknown, _res: unknown, next: () => void) => next());
});

describe('GET /api/compass/orientation', () => {
  it('returns the service rows as snake_case { topic_id, inverted }', async () => {
    getMock.mockResolvedValue([
      { topicId: TOPIC_A, inverted: true },
      { topicId: TOPIC_B, inverted: false },
    ]);

    const res = await request(app).get('/api/compass/orientation');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([
      { topic_id: TOPIC_A, inverted: true },
      { topic_id: TOPIC_B, inverted: false },
    ]);
    expect(getMock).toHaveBeenCalledWith(USER);
  });

  it('answers 200 null when signed out, without touching the service', async () => {
    state.signedIn = false;

    const res = await request(app).get('/api/compass/orientation');

    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
    expect(getMock).not.toHaveBeenCalled();
  });
});

describe('PUT /api/compass/orientation', () => {
  it('converts snake_case to camelCase for the service and back for the response', async () => {
    const res = await request(app)
      .put('/api/compass/orientation')
      .send({ items: [{ topic_id: TOPIC_A, inverted: true }] });

    expect(res.status).toBe(200);
    expect(putMock).toHaveBeenCalledWith(USER, [{ topicId: TOPIC_A, inverted: true }]);
    expect(res.body).toEqual([{ topic_id: TOPIC_A, inverted: true }]);
  });

  it('answers 200 null when signed out, without touching the service', async () => {
    state.signedIn = false;

    const res = await request(app)
      .put('/api/compass/orientation')
      .send({ items: [{ topic_id: TOPIC_A, inverted: true }] });

    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
    expect(putMock).not.toHaveBeenCalled();
  });

  // The zod schema carries no .min(1), so an empty batch is a well-formed request and
  // reachable from any client that computes its diff and finds nothing changed. It is a
  // no-op: 200 [], and the service is never asked (so no promoted-topics read either).
  it('answers 200 [] for an empty item list, without calling the service', async () => {
    const res = await request(app).put('/api/compass/orientation').send({ items: [] });

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
    expect(putMock).not.toHaveBeenCalled();
  });

  it('rejects a non-uuid topic_id with 422 VALIDATION_ERROR', async () => {
    const res = await request(app)
      .put('/api/compass/orientation')
      .send({ items: [{ topic_id: 'not-a-uuid', inverted: true }] });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(putMock).not.toHaveBeenCalled();
  });

  it('accepts 60 items (a Season 2 Stance Max batch) and passes all 60 to the service', async () => {
    const res = await request(app).put('/api/compass/orientation').send({ items: items(60) });

    expect(res.status).toBe(200);
    expect(putMock).toHaveBeenCalledTimes(1);
    expect(putMock.mock.calls[0][1]).toHaveLength(60);
    expect(res.body).toHaveLength(60);
  });

  it('accepts exactly 100 items and rejects 101 with 422', async () => {
    const ok = await request(app).put('/api/compass/orientation').send({ items: items(100) });
    expect(ok.status).toBe(200);

    putMock.mockClear();
    const tooMany = await request(app).put('/api/compass/orientation').send({ items: items(101) });
    expect(tooMany.status).toBe(422);
    expect(tooMany.body.code).toBe('VALIDATION_ERROR');
    expect(putMock).not.toHaveBeenCalled();
  });

  it('answers 503 with the error code when no season is open, like PUT /selected-topics', async () => {
    putMock.mockRejectedValue(new noPromoted('no promoted topics'));

    const res = await request(app)
      .put('/api/compass/orientation')
      .send({ items: [{ topic_id: TOPIC_A, inverted: true }] });

    expect(res.status).toBe(503);
    expect(res.body.code).toBe('NO_PROMOTED_TOPICS');
  });

  it('answers 500 INTERNAL_ERROR for any other failure', async () => {
    putMock.mockRejectedValue(new Error('boom'));

    const res = await request(app)
      .put('/api/compass/orientation')
      .send({ items: [{ topic_id: TOPIC_A, inverted: true }] });

    expect(res.status).toBe(500);
    expect(res.body.code).toBe('INTERNAL_ERROR');
  });
});

describe('DELETE /api/compass/answers/me clears orientation', () => {
  it('clears the caller’s orientation on an ordinary reset', async () => {
    const res = await request(app).delete('/api/compass/answers/me');

    expect(res.status).toBe(200);
    expect(resetCompassAnswersMock).toHaveBeenCalledWith(USER, false);
    expect(clearMock).toHaveBeenCalledWith(USER);
  });

  it('clears the caller’s orientation on the admin ?full=true reset too', async () => {
    const res = await request(app).delete('/api/compass/answers/me?full=true');

    expect(res.status).toBe(200);
    expect(resetCompassAnswersMock).toHaveBeenCalledWith(USER, true);
    expect(clearMock).toHaveBeenCalledWith(USER);
  });

  // 🔴 THE RESET AND THE CLEAR CANNOT SHARE A TRANSACTION — reset_compass_answers goes
  // out over PostgREST, the clear over the pg pool. So the clear can fail AFTER the reset
  // has already committed. A shared catch would answer 500 for work that actually happened
  // and invite the client to retry a destructive operation. The answers reset is this
  // route's contract; a surviving orientation row is harmless (no FK, and the values are
  // the user's own mixed choices, so no orphan can produce a uniform compass).
  it('still answers 200 when clearing orientation fails after the reset committed', async () => {
    clearMock.mockRejectedValue(new Error('pool down'));

    const res = await request(app).delete('/api/compass/answers/me');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reset: true });
    expect(resetCompassAnswersMock).toHaveBeenCalledWith(USER, false);
  });

  it('still answers 200 when the clear fails on the admin ?full=true reset', async () => {
    clearMock.mockRejectedValue(new Error('pool down'));

    const res = await request(app).delete('/api/compass/answers/me?full=true');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ reset: true });
    expect(resetCompassAnswersMock).toHaveBeenCalledWith(USER, true);
  });

  // And the reset itself failing is still a 500: nothing happened, and the client should
  // see that. The new try/catch must not swallow this one too.
  it('answers 500 when the answers reset itself fails', async () => {
    resetCompassAnswersMock.mockRejectedValue(new Error('rpc down'));

    const res = await request(app).delete('/api/compass/answers/me');

    expect(res.status).toBe(500);
    expect(res.body.code).toBe('INTERNAL_ERROR');
    expect(clearMock).not.toHaveBeenCalled();
  });

  it('does not clear anything when requireAdmin refuses the full reset', async () => {
    requireAdminMock.mockImplementation((_req: unknown, res: express.Response) => {
      res.status(403).json({ code: 'FORBIDDEN' });
    });

    const res = await request(app).delete('/api/compass/answers/me?full=true');

    expect(res.status).toBe(403);
    expect(clearMock).not.toHaveBeenCalled();
  });
});
