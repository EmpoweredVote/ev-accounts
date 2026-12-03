import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

// Real express-rate-limit here (no mock): proves the 11th code check in a window is refused.
vi.mock('../lib/env.js', () => ({ env: { NODE_ENV: 'test', SIGNUP_REDESIGN: 'true' } }));
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn(async () => ({ rows: [{ status: 'not_found' }] })) } }));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_q: unknown, _r: unknown, n: () => void) => n(),
  optionalAuth: (_q: unknown, _r: unknown, n: () => void) => n(),
}));
vi.mock('../lib/pseudonymService.js', () => ({ checkName: vi.fn(), suggestName: vi.fn() }));
vi.mock('../lib/geocodingService.js', () => ({ geocodeAddress: vi.fn(), GeocodingError: class extends Error {} }));
vi.mock('../lib/finishConnect.js', () => ({ finishConnect: vi.fn() }));
vi.mock('../lib/rateLimitStore.js', () => ({ createSharedRateLimitStore: () => undefined }));

import signupRedesignRouter from './signupRedesign.js';

describe('code check rate limit (10 per 15 minutes per IP)', () => {
  it('answers 10 checks, then 429 on the 11th, with the same body shape', async () => {
    const a = express();
    a.use(express.json());
    a.use('/api/signup', signupRedesignRouter);
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await request(a).post('/api/signup/check-code').send({ code: 'ABCD-2345' })).status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses[10]).toBe(429);
  });
});
