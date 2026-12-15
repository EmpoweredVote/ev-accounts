/**
 * Task 2 of docs/superpowers/plans/2026-12-14-invite-keys-phase-0.md.
 *
 * 🔴 THESE ARE THE TESTS WHOSE ABSENCE LET THE DEFECT SHIP. Before this file, nothing in
 * the repo referenced /api/invites/generate, generateInviteCodeIfAllowed, or
 * /api/invites/my-invitees — so a route that returned 500 on every single call looked
 * exactly like a route nobody had broken.
 *
 * The contract pinned here is deliberately narrow: every failure carries a `message` a
 * person can act on. The original bug was not only that the route failed; it was that the
 * failure was unreadable by the time it reached the screen.
 */
import { vi, describe, it, expect, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const h = vi.hoisted(() => ({ generate: vi.fn(), myInvitees: vi.fn() }));

vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn(), connect: vi.fn() } }));
vi.mock('../lib/supabase.js', () => ({ supabaseAdmin: {}, adminRpc: vi.fn() }));
vi.mock('../lib/inviteService.js', () => ({
  createInviteCodes: vi.fn(), getMyInviteCodes: vi.fn(), claimInviteCode: vi.fn(),
}));
vi.mock('../lib/inviteQuotaService.js', () => ({
  generateInviteCodeIfAllowed: h.generate,
  getMyInvitees: h.myInvitees,
}));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (q: { userId?: string }, _r: unknown, n: () => void) => { q.userId = 'user-1'; n(); },
}));
vi.mock('../middleware/tierGuards.js', () => ({
  requireConnected: (_q: unknown, _r: unknown, n: () => void) => n(),
}));
// The limiter uses a shared Redis store in production; keep it in-memory here.
vi.mock('../lib/rateLimitStore.js', () => ({ createSharedRateLimitStore: () => undefined }));
// ⚠ AND THEN DISABLE THE LIMITER ITSELF. It allows 10 sends per user per 24 h, keyed on
// userId, and every test here is the same user — so without this the 11th test in the file
// gets a 429 and the failure looks like the assertion, not like the limiter. The 429 path
// is covered where a person actually meets it: inviteFeedback.test.ts in the admin app.
vi.mock('express-rate-limit', () => ({
  default: () => (_q: unknown, _r: unknown, n: () => void) => n(),
  ipKeyGenerator: (ip: string) => ip,
}));

import invitesRouter from './invites.js';

const app = express();
app.use(express.json());
app.use('/api/invites', invitesRouter);

const CODE_FORMAT = /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/;

function ok(code = 'ABCD-2345', active_count = 1, cap = 5) {
  return { ok: true, code, error: null, active_count, cap };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.generate.mockResolvedValue(ok());
});

describe('POST /api/invites/generate', () => {
  it('201s with a code in the documented format', async () => {
    const res = await request(app).post('/api/invites/generate').send({ label: 'Abe' });

    expect(res.status).toBe(201);
    expect(res.body.code).toMatch(CODE_FORMAT);
    expect(res.body).toMatchObject({ active_count: 1, cap: 5 });
  });

  it('passes the trimmed label through to the service', async () => {
    await request(app).post('/api/invites/generate').send({ label: '  Abe  ' });

    expect(h.generate).toHaveBeenCalledWith('user-1', 'Abe');
  });

  it.each([[''], ['   '], [undefined], [null]])('passes null when the label is %j', async (label) => {
    await request(app).post('/api/invites/generate').send({ label });

    expect(h.generate).toHaveBeenCalledWith('user-1', null);
  });

  // Review Focus 1 — invite_codes.label is unbounded text and the 50-character limit
  // lives only in the browser, so any API caller could store an essay.
  it('422s a label longer than 50 characters and does not call the service', async () => {
    const res = await request(app).post('/api/invites/generate').send({ label: 'A'.repeat(51) });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(h.generate).not.toHaveBeenCalled();
  });

  it('accepts a label of exactly 50 characters', async () => {
    const res = await request(app).post('/api/invites/generate').send({ label: 'A'.repeat(50) });

    expect(res.status).toBe(201);
  });

  it('409s CAP_REACHED with the active_count and cap', async () => {
    h.generate.mockResolvedValue({ ok: false, code: null, error: 'CAP_REACHED', active_count: 5, cap: 5 });

    const res = await request(app).post('/api/invites/generate').send({});

    expect(res.status).toBe(409);
    expect(res.body).toMatchObject({ code: 'CAP_REACHED', active_count: 5, cap: 5 });
  });

  it('403s NOT_CONNECTED', async () => {
    h.generate.mockResolvedValue({ ok: false, code: null, error: 'NOT_CONNECTED', active_count: 0, cap: 0 });

    const res = await request(app).post('/api/invites/generate').send({});

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NOT_CONNECTED');
  });

  it('500s INTERNAL_ERROR when the service throws, and does not leak the error text', async () => {
    h.generate.mockRejectedValue(new Error('connect ECONNREFUSED 10.0.0.1:5432'));

    const res = await request(app).post('/api/invites/generate').send({});

    expect(res.status).toBe(500);
    expect(res.body.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(res.body)).not.toMatch(/ECONNREFUSED|5432/);
  });

  // The guard against the original failure mode: an error the screen cannot explain.
  it.each([
    ['CAP_REACHED', 409],
    ['NOT_CONNECTED', 403],
  ])('never returns %s without a human-readable message', async (error, status) => {
    h.generate.mockResolvedValue({ ok: false, code: null, error, active_count: 0, cap: 0 });

    const res = await request(app).post('/api/invites/generate').send({});

    expect(res.status).toBe(status);
    expect(typeof res.body.message).toBe('string');
    expect(res.body.message.length).toBeGreaterThan(0);
    expect(res.body.message).not.toBe(error); // a message, not the code echoed back
  });

  it('gives the 500 a message too', async () => {
    h.generate.mockRejectedValue(new Error('boom'));

    const res = await request(app).post('/api/invites/generate').send({});

    expect(typeof res.body.message).toBe('string');
    expect(res.body.message.length).toBeGreaterThan(0);
  });
});
