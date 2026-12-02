import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const envMock = vi.hoisted(() => ({ env: { NODE_ENV: 'test', SIGNUP_REDESIGN: 'false' } as Record<string, string> }));
vi.mock('express-rate-limit', () => ({
  default: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock('../lib/env.js', () => envMock);
vi.mock('../lib/db.js', () => ({ pool: { query: vi.fn() } }));
vi.mock('../middleware/auth.js', () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import signupRedesignRouter from './signupRedesign.js';

function app() {
  const a = express();
  a.use(express.json());
  a.use('/api/signup', signupRedesignRouter);
  return a;
}

describe('flag off: nothing new is reachable', () => {
  beforeEach(() => { envMock.env.SIGNUP_REDESIGN = 'false'; });

  it('config answers enabled:false', async () => {
    const res = await request(app()).get('/api/signup/config');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ enabled: false });
  });

  for (const path of ['check-code', 'check-address', 'suggest-name', 'check-name', 'finish']) {
    it(`POST /${path} is 404`, async () => {
      const res = await request(app()).post(`/api/signup/${path}`).send({});
      expect(res.status).toBe(404);
    });
  }
});

describe('flag on', () => {
  beforeEach(() => { envMock.env.SIGNUP_REDESIGN = 'true'; });
  it('config answers enabled:true', async () => {
    const res = await request(app()).get('/api/signup/config');
    expect(res.body).toEqual({ enabled: true });
  });
  it('an unknown path is still 404', async () => {
    const res = await request(app()).post('/api/signup/nope').send({});
    expect(res.status).toBe(404);
  });
});
